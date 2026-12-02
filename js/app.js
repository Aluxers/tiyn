import * as db from './db.js';
import * as D from './data.js';
import * as C from './charts.js';
import * as PR from './parsers.js';
import { cloud, initCloud, signIn, signUp, signOut, syncNow, getIngestToken, rotateIngestToken, receiptUrl, fetchOfd, normalizeNames } from './sync.js';
import { makeDemo } from './demo.js';

const { icon, money, esc } = D;
const VERSION = '1.0.0';

// ============================================================
//  Состояние
// ============================================================
const now0 = new Date();
const S = {
  transactions: [], categories: [], items: [],
  view: 'overview',
  month: { y: now0.getFullYear(), m: now0.getMonth() },
  selDay: -1,
  opsFilter: { q: '', kind: 'all', cat: null, month: null, limit: 120 },
  prodSort: 'recent', prodQ: '',
  learned: new Map(),
  aliases: {},
};

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const ls = {
  get(k, f = null) { try { const v = localStorage.getItem('tiyn_' + k); return v == null ? f : JSON.parse(v); } catch { return f; } },
  set(k, v) { try { localStorage.setItem('tiyn_' + k, JSON.stringify(v)); } catch { /* приватный режим */ } },
};

const activeTx = () => S.transactions.filter((t) => !t.deleted);
const cats = () => S.categories.filter((c) => !c.deleted).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
const catById = (id) => S.categories.find((c) => c.id === id) || S.categories.find((c) => c.id === 'other') || D.DEFAULT_CATEGORIES[12];

// ============================================================
//  Сохранение
// ============================================================
async function save(table, rec) {
  rec._dirty = 1; rec._rev = (rec._rev || 0) + 1;
  const arr = S[table];
  if (!arr.includes(rec)) {
    const i = arr.findIndex((r) => r.id === rec.id);
    if (i >= 0) arr[i] = rec; else arr.push(rec);
  }
  await db.put(table, rec);
  scheduleSync();
}
async function saveMany(table, recs) {
  for (const rec of recs) {
    rec._dirty = 1; rec._rev = (rec._rev || 0) + 1;
    if (!S[table].includes(rec)) S[table].push(rec);
  }
  await db.putMany(table, recs);
  scheduleSync();
}

function rebuildLearned() {
  const m = new Map();
  const list = activeTx().filter((t) => t.merchant && t.category_id && t.category_id !== 'other')
    .sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at));
  for (const t of list) m.set(D.merchantKey(t.merchant), t.category_id);
  S.learned = m;
}

async function autoCategorize() {
  const fix = activeTx().filter((t) => !t.category_id);
  if (!fix.length) return;
  for (const t of fix) t.category_id = D.guessCategory(t.merchant, S.learned) || (t.kind === 'income' ? 'income_other' : 'other');
  await saveMany('transactions', fix);
}

let syncTimer = null;
function scheduleSync(delay = 1500) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(runSync, delay);
}
async function runSync(manual = false) {
  if (!cloud.user) return;
  setSyncDot('busy');
  try {
    const r = await syncNow(S, () => { rebuildLearned(); render(); });
    await autoCategorize();
    setSyncDot('ok');
    if (manual) toast(r.pulled || r.pushed ? `Синхронизировано: ↑${r.pushed} ↓${r.pulled}` : 'Всё уже синхронизировано');
  } catch (e) {
    setSyncDot('err');
    if (manual) toast('Ошибка синхронизации: ' + (e.message || e), 'err');
  }
}
function setSyncDot(st) { const d = $('#syncdot'); if (d) d.dataset.state = st; }

// ============================================================
//  Запуск
// ============================================================
async function boot() {
  await db.openDB();
  const [t, c, i] = await Promise.all([db.getAll('transactions'), db.getAll('categories'), db.getAll('items')]);
  S.transactions = t; S.categories = c; S.items = i;
  if (!S.categories.length) await saveMany('categories', D.DEFAULT_CATEGORIES.map((x) => ({ ...x })));
  S.view = ls.get('view', 'overview');
  rebuildLearned();
  S.aliases = await db.getMeta('aliases', {}) || {};

  const params = new URLSearchParams(location.search);
  if (params.has('demo') && !S.transactions.length) await loadDemo(true);

  bindGlobal();
  render();

  const cfg = window.TIYN_CONFIG || {};
  const url = ls.get('sb_url') || cfg.supabaseUrl, key = ls.get('sb_key') || cfg.supabaseAnonKey;
  if (url && key) {
    try { await initCloud(url, key); render(); if (cloud.user) runSync(); } catch (e) { console.warn(e); }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') runSync(); });
  setInterval(() => { if (document.visibilityState === 'visible') runSync(); }, 60000);

  if ('serviceWorker' in navigator && location.protocol === 'https:' && !params.has('demo')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// ============================================================
//  Рендер
// ============================================================
function render() {
  const main = $('#main');
  const views = { overview: viewOverview, ops: viewOps, products: viewProducts, more: viewMore };
  main.innerHTML = (views[S.view] || viewOverview)();
  main.dataset.view = S.view;
  $$('.tab[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === S.view));
  afterRender();
}

function afterRender() {
  const q = $('#opsSearch');
  if (q && document.activeElement !== q && S._focusSearch) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); S._focusSearch = false; }
}

// ---------- Обзор ----------
function monthData(y, m) {
  const [a, b] = D.monthRange(y, m);
  const list = activeTx().filter((t) => { const d = new Date(t.occurred_at); return d >= a && d < b; });
  const exp = list.filter((t) => t.kind === 'expense');
  return { list, exp, inc: list.filter((t) => t.kind === 'income'), spent: D.sumBy(exp, (t) => t.amount), income: D.sumBy(list.filter((t) => t.kind === 'income'), (t) => t.amount) };
}

function viewOverview() {
  const { y, m } = S.month;
  const today = new Date();
  const isCurrent = y === today.getFullYear() && m === today.getMonth();
  const isFuture = new Date(y, m, 1) > today;
  const days = new Date(y, m + 1, 0).getDate();
  const dayIdx = isCurrent ? today.getDate() : isFuture ? 0 : days;
  const cur = monthData(y, m);
  const prevD = new Date(y, m - 1, 1);
  const prev = monthData(prevD.getFullYear(), prevD.getMonth());
  const prevToDay = D.sumBy(prev.exp.filter((t) => new Date(t.occurred_at).getDate() <= dayIdx), (t) => t.amount);
  const budget = D.sumBy(cats().filter((c) => c.kind === 'expense'), (c) => Number(c.budget) || 0);

  // сравнение
  let compare = '';
  if (cur.spent && prevToDay) {
    const diff = (cur.spent - prevToDay) / prevToDay;
    const word = isCurrent ? `чем к ${today.getDate()} ${D.MONTHS_GEN[prevD.getMonth()]}` : `чем в ${monthPrep(prevD.getMonth())}`;
    compare = Math.abs(diff) < 0.03 ? `Столько же, сколько в ${monthPrep(prevD.getMonth())}`
      : `<b class="${diff > 0 ? 'neg' : 'pos'}">${diff > 0 ? 'На' : 'На'} ${Math.abs(Math.round(diff * 100))}% ${diff > 0 ? 'больше' : 'меньше'}</b>, ${word}`;
  } else if (!cur.spent) compare = isFuture ? 'Этот месяц ещё не начался' : 'Трат пока нет';

  // линейка: доля бюджета (или прошлого месяца) + отметка «сегодня»
  const ref = budget || prev.spent;
  const fill = ref ? Math.min(1.15, cur.spent / ref) : 0;
  const mark = dayIdx / days;
  const over = ref && cur.spent > ref;
  const forecast = isCurrent && dayIdx >= 3 ? Math.round(cur.spent / dayIdx * days) : null;
  const ruler = ref ? `
    <div class="ruler ${over ? 'over' : ''}" role="img" aria-label="Потрачено ${Math.round(fill * 100)}% от ${budget ? 'бюджета' : 'прошлого месяца'}">
      <div class="ruler-track"><div class="ruler-fill" style="width:${Math.min(100, fill * 100).toFixed(1)}%"></div>
        ${isCurrent ? `<div class="ruler-today" style="left:${(mark * 100).toFixed(1)}%"></div>` : ''}</div>
      <div class="ruler-ticks">${Array.from({ length: days }, (_, i) => `<i class="${i % 5 === 4 ? 'big' : ''}"></i>`).join('')}</div>
      <div class="ruler-legend"><span>${budget ? `${Math.round(cur.spent / budget * 100)}% бюджета` : `${Math.round(cur.spent / ref * 100)}% от ${monthGen(prevD.getMonth())}`}</span>
        <span>${budget ? `осталось ${money(Math.max(0, budget - cur.spent))}` : money(ref)}</span></div>
    </div>` : '';

  // по дням
  const byDay = Array(days).fill(0);
  cur.exp.forEach((t) => { byDay[new Date(t.occurred_at).getDate() - 1] += t.amount; });
  const avgDay = dayIdx ? cur.spent / dayIdx : 0;
  const sel = S.selDay >= 0 && S.selDay < days ? S.selDay : -1;
  const selInfo = sel >= 0 ? (() => {
    const list = cur.exp.filter((t) => new Date(t.occurred_at).getDate() === sel + 1);
    return `<button class="dayread" data-act="openDay" data-day="${sel + 1}"><span>${sel + 1} ${D.MONTHS_GEN[m]}</span><b>${money(byDay[sel])}</b><span class="muted">${list.length ? plural(list.length, 'операция', 'операции', 'операций') : 'без трат'}</span>${icon('chev', 16)}</button>`;
  })() : `<div class="dayread idle"><span>В среднем в день</span><b>${money(avgDay)}</b><span class="muted">нажми на столбик</span></div>`;

  // категории
  const byCat = new Map();
  cur.exp.forEach((t) => byCat.set(t.category_id, (byCat.get(t.category_id) || 0) + t.amount));
  const budgetCats = cats().filter((c) => c.kind === 'expense' && c.budget);
  budgetCats.forEach((c) => { if (!byCat.has(c.id)) byCat.set(c.id, 0); });
  const catRows = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...catRows.map((r) => r[1]));
  const catHtml = catRows.length ? catRows.map(([id, sum]) => {
    const c = catById(id);
    const b = Number(c.budget) || 0;
    const share = cur.spent ? Math.round(sum / cur.spent * 100) : 0;
    const barW = b ? Math.min(100, sum / b * 100) : sum / maxCat * 100;
    const warn = b && sum > b;
    return `<button class="row cat-row" data-act="filterCat" data-cat="${esc(id)}">
      ${catIcon(c)}
      <div class="row-main"><div class="row-top"><span class="row-title">${esc(c.name)}</span><span class="amt">${money(sum)}</span></div>
        <div class="catbar ${b ? 'budget' : ''} ${warn ? 'warn' : ''}"><i style="width:${barW.toFixed(1)}%;background:${c.color}"></i></div>
        <div class="row-sub"><span>${b ? (warn ? `перерасход ${money(sum - b)}` : `из ${money(b)}`) : `${share}%`}</span></div></div>
    </button>`;
  }).join('') : `<div class="empty-inline">Добавь первую трату — здесь появится разбивка по категориям.</div>`;

  // топ мест
  const byMer = new Map();
  cur.exp.forEach((t) => { if (!t.merchant) return; const k = D.merchantKey(t.merchant); const e = byMer.get(k) || { name: t.merchant, sum: 0, n: 0, cat: t.category_id }; e.sum += t.amount; e.n++; byMer.set(k, e); });
  const topMer = [...byMer.values()].sort((a, b) => b.sum - a.sum).slice(0, 5);

  // год
  const series = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(y, m - k, 1);
    const md = monthData(d.getFullYear(), d.getMonth());
    series.push({ label: D.MONTHS_SHORT[d.getMonth()].slice(0, 1).toUpperCase(), value: md.spent });
  }
  const yearTotal = D.sumBy(series, (s) => s.value);
  const monthsWithData = series.filter((s) => s.value > 0).length || 1;

  // тепловая карта
  const heatMap = new Map();
  activeTx().forEach((t) => { if (t.kind !== 'expense') return; const k = D.dateKey(t.occurred_at); heatMap.set(k, (heatMap.get(k) || 0) + t.amount); });

  const insights = buildInsights(cur, y, m, isCurrent, dayIdx, days);

  return `
  <header class="top">
    <div class="month-switch">
      <button class="icon-btn" data-act="month" data-d="-1" aria-label="Предыдущий месяц">${icon('chevl', 20)}</button>
      <h1>${D.cap(D.MONTHS[m])}${y !== today.getFullYear() ? ` <span class="yr">${y}</span>` : ''}</h1>
      <button class="icon-btn" data-act="month" data-d="1" aria-label="Следующий месяц" ${isCurrent ? 'disabled' : ''}>${icon('chev', 20)}</button>
    </div>
    <span id="syncdot" class="syncdot" data-state="${cloud.user ? 'ok' : 'off'}" title="Синхронизация"></span>
  </header>

  <section class="hero">
    <div class="hero-label">Потрачено</div>
    <div class="hero-amount">${heroMoney(cur.spent)}</div>
    <div class="hero-sub">${compare}</div>
    ${ruler}
    <div class="hero-stats">
      <div><span>Доходы</span><b>${money(cur.income)}</b></div>
      <div><span>Остаток</span><b class="${cur.income - cur.spent < 0 ? 'neg' : ''}">${money(cur.income - cur.spent)}</b></div>
      <div><span>${forecast ? 'Прогноз' : 'Операций'}</span><b>${forecast ? '≈ ' + money(forecast) : cur.list.length}</b></div>
    </div>
  </section>

  <section class="block">
    <div class="days" data-act="dayTap">${C.dayBars(byDay, { todayIdx: isCurrent ? dayIdx - 1 : -1, selected: sel, avg: avgDay })}</div>
    ${selInfo}
  </section>

  <section class="block">
    <h2>Категории</h2>
    <div class="group">${catHtml}</div>
  </section>

  ${insights.length ? `<section class="block"><h2>Заметки</h2><div class="group insights">${insights.join('')}</div></section>` : ''}

  ${topMer.length ? `<section class="block"><h2>Где тратишь больше всего</h2><div class="group">${topMer.map((e, i) => `
    <button class="row" data-act="searchOps" data-q="${esc(e.name)}">
      <span class="rank">${i + 1}</span>
      <div class="row-main"><div class="row-top"><span class="row-title">${esc(e.name)}</span><span class="amt">${money(e.sum)}</span></div>
      <div class="row-sub"><span>${plural(e.n, 'раз', 'раза', 'раз')}, в среднем ${money(e.sum / e.n)}</span></div></div>
    </button>`).join('')}</div></section>` : ''}

  <section class="block">
    <h2>12 месяцев</h2>
    <div class="group pad">
      <div class="kv"><span>Всего</span><b>${money(yearTotal)}</b></div>
      <div class="kv"><span>В среднем за месяц</span><b>${money(yearTotal / monthsWithData)}</b></div>
      ${C.monthBars(series, { current: 11 })}
    </div>
  </section>

  <section class="block">
    <h2>Полгода по дням</h2>
    <div class="group pad heatwrap" data-act="heatTap">${C.heatmap(heatMap)}
      <div class="heat-legend"><span>меньше</span><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>больше</span></div>
    </div>
  </section>
  <div class="bottom-space"></div>`;
}

function buildInsights(cur, y, m, isCurrent, dayIdx, days) {
  const out = [];
  const row = (ic, color, title, text, act = '') => `<div class="row insight" ${act}><span class="cat-ic" style="--c:${color}">${icon(ic, 18)}</span><div class="row-main"><div class="row-title">${title}</div><div class="row-sub wrap">${text}</div></div></div>`;

  // 1. категория выше нормы
  const hist = new Map();
  for (let k = 1; k <= 3; k++) {
    const d = new Date(y, m - k, 1);
    monthData(d.getFullYear(), d.getMonth()).exp.forEach((t) => hist.set(t.category_id, (hist.get(t.category_id) || 0) + t.amount / 3));
  }
  const curBy = new Map();
  cur.exp.forEach((t) => curBy.set(t.category_id, (curBy.get(t.category_id) || 0) + t.amount));
  const factor = isCurrent ? dayIdx / days : 1;
  let best = null;
  for (const [id, sum] of curBy) {
    const norm = (hist.get(id) || 0) * factor;
    if (norm < 3000) continue;
    const r = sum / norm;
    if (r > 1.3 && sum - norm > 5000 && (!best || sum - norm > best.d)) best = { id, r, d: sum - norm };
  }
  if (best) {
    const c = catById(best.id);
    out.push(row('trend', '#C9452F', `${c.name}: на ${Math.round((best.r - 1) * 100)}% выше обычного`, `Обычно к этому дню ${money((hist.get(best.id) || 0) * factor)}, сейчас ${money(curBy.get(best.id))}.`));
  }

  // 2. регулярные платежи
  const rec = D.detectRecurring(activeTx());
  if (rec.length) {
    const total = D.sumBy(rec, (r) => r.amount);
    const next = [...rec].sort((a, b) => a.next - b.next)[0];
    out.push(row('repeat', '#2E8C95', `Регулярные платежи: ${money(total)} в месяц`,
      `${rec.slice(0, 4).map((r) => esc(r.merchant)).join(', ')}${rec.length > 4 ? ` и ещё ${rec.length - 4}` : ''}. Ближайший: ${esc(next.merchant)}, ${next.next.getDate()} ${D.MONTHS_GEN[next.next.getMonth()]}.`, 'data-act="showRecurring"'));
  }

  // 3. личная инфляция
  const stats = D.productStats(S.items);
  const inf = D.personalInflation(stats);
  if (inf) {
    const riser = stats.filter((s) => s.baseIsYear).sort((a, b) => b.change - a.change)[0];
    out.push(row('cart', '#2F7D5B', `Твоя корзина за год: ${D.pct(inf.value)}`,
      `По ${plural(inf.n, 'товару', 'товарам', 'товарам')}, которые ты покупал и год назад. Сильнее всего подорожало: ${esc(riser.name)} (${D.pct(riser.change)}).`, 'data-act="goProducts"'));
  }

  // 4. самый дорогой день недели (90 дней)
  const since = new Date(); since.setDate(since.getDate() - 90);
  const wd = Array(7).fill(0), wdN = Array(7).fill(0);
  const seenDays = new Set();
  activeTx().forEach((t) => {
    const d = new Date(t.occurred_at);
    if (t.kind !== 'expense' || d < since) return;
    wd[d.getDay()] += t.amount;
    const k = D.dateKey(d); if (!seenDays.has(k)) { seenDays.add(k); wdN[d.getDay()]++; }
  });
  if (seenDays.size > 20) {
    const avg = wd.map((v, i) => (wdN[i] ? v / wdN[i] : 0));
    const mx = avg.indexOf(Math.max(...avg));
    const mean = avg.reduce((a, b) => a + b, 0) / 7;
    if (avg[mx] > mean * 1.25) out.push(row('calendar', '#6C5BA7', `Самый дорогой день: ${D.WEEKDAYS[mx]}`, `В среднем ${money(avg[mx])} против ${money(mean)} в обычный день — за последние 90 дней.`));
  }

  // 5. крупнейшая трата месяца
  const big = [...cur.exp].sort((a, b) => b.amount - a.amount)[0];
  if (big && cur.spent && big.amount / cur.spent > 0.12) {
    out.push(row('bolt', '#B7742C', `Крупнейшая трата: ${money(big.amount)}`, `${esc(big.merchant || catById(big.category_id).name)}, ${D.dayLabel(big.occurred_at).toLowerCase()} — ${Math.round(big.amount / cur.spent * 100)}% месяца.`, `data-act="openTx" data-id="${big.id}"`));
  }
  return out;
}

// ---------- Операции ----------
function filteredOps() {
  const f = S.opsFilter;
  const q = f.q.trim().toLowerCase();
  let list = activeTx();
  if (f.kind === 'expense' || f.kind === 'income') list = list.filter((t) => t.kind === f.kind);
  if (f.kind === 'receipt') list = list.filter((t) => t._hasFile || t.receipt_path || S.items.some((i) => i.transaction_id === t.id && !i.deleted));
  if (f.kind === 'auto') list = list.filter((t) => t.source !== 'manual');
  if (f.cat) list = list.filter((t) => t.category_id === f.cat);
  if (f.month) { const [a, b] = D.monthRange(f.month.y, f.month.m); list = list.filter((t) => { const d = new Date(t.occurred_at); return d >= a && d < b; }); }
  if (f.day) list = list.filter((t) => D.dateKey(t.occurred_at) === f.day);
  if (q) {
    const itemTx = new Set(S.items.filter((i) => !i.deleted && i.name.toLowerCase().includes(q)).map((i) => i.transaction_id));
    const numQ = PR.parseAmount(q);
    list = list.filter((t) => (t.merchant || '').toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q)
      || catById(t.category_id).name.toLowerCase().includes(q) || itemTx.has(t.id) || (numQ && Math.round(t.amount) === Math.round(numQ)));
  }
  return list.sort((a, b) => new Date(b.occurred_at) - new Date(a.occurred_at));
}

function viewOps() {
  const f = S.opsFilter;
  const list = filteredOps();
  const total = D.sumBy(list.filter((t) => t.kind === 'expense'), (t) => t.amount);
  const shown = list.slice(0, f.limit);
  const groups = [];
  let curKey = null;
  for (const t of shown) {
    const k = D.dateKey(t.occurred_at);
    if (k !== curKey) { groups.push({ key: k, date: t.occurred_at, list: [] }); curKey = k; }
    groups[groups.length - 1].list.push(t);
  }
  const chip = (k, label) => `<button class="chip ${f.kind === k ? 'on' : ''}" data-act="opsKind" data-k="${k}">${label}</button>`;
  const activeFilters = [];
  if (f.cat) activeFilters.push(`<button class="chip on removable" data-act="clearFilter" data-f="cat">${esc(catById(f.cat).name)} ${icon('x', 14)}</button>`);
  if (f.month) activeFilters.push(`<button class="chip on removable" data-act="clearFilter" data-f="month">${D.cap(D.MONTHS[f.month.m])} ${icon('x', 14)}</button>`);
  if (f.day) { const d = new Date(f.day); activeFilters.push(`<button class="chip on removable" data-act="clearFilter" data-f="day">${d.getDate()} ${D.MONTHS_GEN[d.getMonth()]} ${icon('x', 14)}</button>`); }

  return `
  <header class="top"><h1>Операции</h1></header>
  <div class="search">${icon('search', 18)}<input id="opsSearch" type="search" placeholder="Магазин, товар, сумма…" value="${esc(f.q)}" autocomplete="off"></div>
  <div class="chips">${activeFilters.join('')}${chip('all', 'Все')}${chip('expense', 'Расходы')}${chip('income', 'Доходы')}${chip('receipt', 'С чеком')}${chip('auto', 'Автоматически')}</div>
  ${list.length ? `<div class="ops-summary"><span>${plural(list.length, 'операция', 'операции', 'операций')}</span><span>расходы ${money(total)}</span></div>` : ''}
  ${groups.length ? groups.map((g) => {
    const dayExp = D.sumBy(g.list.filter((t) => t.kind === 'expense'), (t) => t.amount);
    return `<section class="day-group"><div class="day-head"><span>${D.dayLabel(g.date)}</span><span>${dayExp ? money(dayExp) : ''}</span></div>
      <div class="group">${g.list.map(txRow).join('')}</div></section>`;
  }).join('') : emptyState(f.q || f.cat || f.kind !== 'all' ? 'Ничего не нашлось' : 'Операций пока нет', f.q || f.cat || f.kind !== 'all' ? 'Попробуй изменить запрос или сбросить фильтры.' : 'Нажми «+» внизу, чтобы добавить трату, отсканировать чек или загрузить выписку.')}
  ${list.length > f.limit ? `<button class="btn ghost wide" data-act="moreOps">Показать ещё</button>` : ''}
  <div class="bottom-space"></div>`;
}

function txRow(t) {
  const c = catById(t.category_id);
  const hasReceipt = t._hasFile || t.receipt_path;
  const nItems = S.items.filter((i) => i.transaction_id === t.id && !i.deleted).length;
  const srcIcon = t.source === 'applepay' ? icon('apple', 12) : t.source === 'qr' ? icon('qr', 12) : t.source === 'statement' ? icon('file', 12) : '';
  return `<button class="row tx" data-act="openTx" data-id="${t.id}">
    ${catIcon(c)}
    <div class="row-main"><div class="row-top"><span class="row-title">${esc(t.merchant || c.name)}</span>
      <span class="amt ${t.kind === 'income' ? 'pos' : ''}">${t.kind === 'income' ? '+' : ''}${money(t.amount)}</span></div>
      <div class="row-sub"><span>${esc(t.merchant ? c.name : (t.note || ''))}${t.account ? `<span class="sep"></span>${esc(t.account)}` : ''}</span>
      <span class="badges">${srcIcon}${hasReceipt ? icon('receipt', 12) : ''}${nItems ? `<em>${nItems}</em>` : ''}<span class="time">${D.timeLabel(t.occurred_at)}</span></span></div></div>
  </button>`;
}

// ---------- Продукты ----------
function viewProducts() {
  let stats = D.productStats(S.items);
  const inf = D.personalInflation(stats);
  const q = S.prodQ.trim().toLowerCase();
  if (q) stats = stats.filter((s) => s.key.includes(q) || s.name.toLowerCase().includes(q));
  const sorters = {
    recent: (a, b) => b.lastDate - a.lastDate,
    up: (a, b) => b.change - a.change,
    down: (a, b) => a.change - b.change,
    often: (a, b) => b.count - a.count,
  };
  stats.sort(sorters[S.prodSort]);
  if (S.prodSort === 'up') stats = stats.filter((s) => s.change > 0);
  if (S.prodSort === 'down') stats = stats.filter((s) => s.change < 0);
  const chip = (k, label) => `<button class="chip ${S.prodSort === k ? 'on' : ''}" data-act="prodSort" data-k="${k}">${label}</button>`;
  const totalProducts = new Set(S.items.filter((i) => !i.deleted).map((i) => i.norm || D.normName(i.name))).size;

  return `
  <header class="top"><h1>Цены</h1></header>
  ${totalProducts ? `<section class="hero compact">
    <div class="hero-label">Личная инфляция за год</div>
    <div class="hero-amount ${inf ? (inf.value > 0 ? 'neg' : 'pos') : ''}">${inf ? D.pct(inf.value) : '—'}</div>
    <div class="hero-sub">${inf ? `Рост цен на то, что покупаешь именно ты, по ${plural(inf.n, 'товару', 'товарам', 'товарам')}` : 'Появится, когда накопятся покупки за год'}. Всего отслеживается ${plural(totalProducts, 'товар', 'товара', 'товаров')}.</div>
  </section>` : ''}
  <div class="search">${icon('search', 18)}<input id="prodSearch" type="search" placeholder="Молоко, хлеб, кофе…" value="${esc(S.prodQ)}" autocomplete="off"></div>
  <div class="chips">${chip('recent', 'Недавние')}${chip('up', 'Подорожали')}${chip('down', 'Подешевели')}${chip('often', 'Частые')}</div>
  ${stats.length ? `<div class="group">${stats.slice(0, 200).map((s) => `
    <button class="row prod" data-act="openProduct" data-key="${esc(s.key)}">
      <div class="row-main"><div class="row-top"><span class="row-title">${esc(s.name)}</span><span class="amt">${money(s.last, { exact: true })}</span></div>
      <div class="row-sub"><span>${D.dayLabel(s.lastDate)}${s.points[s.points.length - 1].merchant ? `<span class="sep"></span>${esc(s.points[s.points.length - 1].merchant)}` : ''}</span>
        <span class="chg ${s.change > 0.005 ? 'neg' : s.change < -0.005 ? 'pos' : ''}">${s.count > 1 ? D.pct(s.change) + (s.baseIsYear ? ' за год' : '') : 'впервые'}</span></div></div>
      ${C.sparkline(s.points.slice(-12).map((p) => p.price), { up: s.change > 0.005 ? true : s.change < -0.005 ? false : null })}
    </button>`).join('')}</div>`
    : emptyState(q ? 'Такого товара нет' : 'История цен пока пуста', q ? 'Попробуй другое слово.' : 'Отсканируй QR-код на чеке — все позиции с ценами попадут сюда. Можно и сфотографировать чек или ввести позиции вручную.', q ? '' : `<button class="btn" data-act="scanQR">${icon('qr', 18)} Сканировать чек</button>`)}
  <div class="bottom-space"></div>`;
}

// ---------- Ещё ----------
function viewMore() {
  const cfgOk = !!cloud.sb;
  const last = ls.get('lastSyncShown');
  let cloudBlock;
  if (!cfgOk) {
    cloudBlock = `<div class="group pad">
      <p class="note">Подключи бесплатный проект Supabase, чтобы данные хранились в облаке, синхронизировались между устройствами и работала автоматика Apple Pay. Как это сделать — в инструкции.</p>
      <label class="field"><span>Project URL</span><input id="sbUrl" placeholder="https://xxxx.supabase.co" value="${esc(ls.get('sb_url') || '')}" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
      <label class="field"><span>Anon public key</span><input id="sbKey" placeholder="eyJhbGciOi…" value="${esc(ls.get('sb_key') || '')}" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
      <button class="btn wide" data-act="saveCloud">Подключить</button></div>`;
  } else if (!cloud.user) {
    cloudBlock = `<div class="group pad">
      <label class="field"><span>Email</span><input id="authEmail" type="email" autocomplete="username" placeholder="you@mail.com"></label>
      <label class="field"><span>Пароль</span><input id="authPass" type="password" autocomplete="current-password" placeholder="не меньше 6 символов"></label>
      <div class="btn-row"><button class="btn" data-act="signIn">Войти</button><button class="btn ghost" data-act="signUp">Создать аккаунт</button></div>
      <button class="link" data-act="resetCloud">Сменить проект Supabase</button></div>`;
  } else {
    cloudBlock = `<div class="group">
      <div class="row static">${iconBox('cloud', '#1E5B4F')}<div class="row-main"><div class="row-title">${esc(cloud.user.email)}</div><div class="row-sub"><span>${cloud.lastError ? '<span class="neg">Ошибка: ' + esc(cloud.lastError) + '</span>' : 'Данные синхронизируются автоматически'}</span></div></div></div>
      <button class="row" data-act="syncNow">${iconBox('repeat', '#3A6EA5')}<div class="row-main"><div class="row-title">Синхронизировать сейчас</div></div>${icon('chev', 16)}</button>
      <button class="row" data-act="applePay">${iconBox('apple', '#16181D')}<div class="row-main"><div class="row-title">Apple Pay → автоматически</div><div class="row-sub"><span>Траты сами появляются после оплаты телефоном</span></div></div>${icon('chev', 16)}</button>
      <button class="row" data-act="signOut">${iconBox('logout', '#9096A0')}<div class="row-main"><div class="row-title">Выйти</div></div></button></div>`;
  }
  void last;
  const nTx = activeTx().length, nItems = S.items.filter((i) => !i.deleted).length;
  return `
  <header class="top"><h1>Ещё</h1></header>
  <section class="block"><h2>Облако</h2>${cloudBlock}</section>
  <section class="block"><h2>Планирование</h2><div class="group">
    <button class="row" data-act="budgets">${iconBox('target', '#2F7D5B')}<div class="row-main"><div class="row-title">Бюджеты</div><div class="row-sub"><span>Лимиты по категориям на месяц</span></div></div>${icon('chev', 16)}</button>
    <button class="row" data-act="categories">${iconBox('tag', '#8A5BB0')}<div class="row-main"><div class="row-title">Категории</div></div>${icon('chev', 16)}</button>
    <button class="row" data-act="showRecurring">${iconBox('repeat', '#2E8C95')}<div class="row-main"><div class="row-title">Регулярные платежи</div></div>${icon('chev', 16)}</button>
  </div></section>
  <section class="block"><h2>Данные</h2><div class="group">
    <button class="row" data-act="importStatement">${iconBox('file', '#3A6EA5')}<div class="row-main"><div class="row-title">Импорт выписки</div><div class="row-sub"><span>Kaspi, Нурбанк: PDF, Excel или CSV</span></div></div>${icon('chev', 16)}</button>
    <button class="row" data-act="exportCsv">${iconBox('download', '#6C5BA7')}<div class="row-main"><div class="row-title">Экспорт в CSV</div><div class="row-sub"><span>Откроется в Excel или Numbers</span></div></div></button>
    <button class="row" data-act="backup">${iconBox('copy', '#B7742C')}<div class="row-main"><div class="row-title">Резервная копия</div><div class="row-sub"><span>${plural(nTx, 'операция', 'операции', 'операций')}, ${plural(nItems, 'позиция', 'позиции', 'позиций')} чеков</span></div></div></button>
    <label class="row">${iconBox('upload', '#2C7BB6')}<div class="row-main"><div class="row-title">Восстановить из копии</div></div><input type="file" accept=".json,application/json" hidden data-change="restore"></label>
    ${nTx ? '' : `<button class="row" data-act="demo">${iconBox('chart', '#9096A0')}<div class="row-main"><div class="row-title">Загрузить демо-данные</div><div class="row-sub"><span>Чтобы посмотреть, как всё выглядит</span></div></div></button>`}
    <button class="row danger" data-act="wipe">${iconBox('trash', '#C9452F')}<div class="row-main"><div class="row-title">Удалить данные на этом устройстве</div></div></button>
  </div></section>
  <p class="foot">Тиын ${VERSION}. Данные хранятся на телефоне${cloud.user ? ' и в твоём Supabase' : ''}.</p>
  <div class="bottom-space"></div>`;
}

// ============================================================
//  Мелкие части
// ============================================================
function catIcon(c) { return `<span class="cat-ic" style="--c:${c.color}">${icon(c.icon, 18)}</span>`; }
function iconBox(name, color) { return `<span class="cat-ic solid" style="--c:${color}">${icon(name, 17)}</span>`; }
function heroMoney(v) {
  const s = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(v)).replace(/ /g, ' ');
  return `${s}<span class="cur">₸</span>`;
}
function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  const w = a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many;
  return `${new Intl.NumberFormat('ru-RU').format(n)} ${w}`;
}
const monthPrep = (m) => ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'][m];
const monthGen = (m) => ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][m];
function emptyState(title, text, action = '') {
  return `<div class="empty"><div class="empty-mark">${icon('receipt', 28)}</div><h3>${title}</h3><p>${text}</p>${action}</div>`;
}

let toastTimer;
function toast(msg, kind = '') {
  const el = $('#toast');
  el.textContent = msg; el.className = 'toast show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast ' + kind; }, kind === 'err' ? 9000 : 2800);
}

function localInputValue(d) {
  const x = new Date(d); const p = (n) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
}

// ============================================================
//  Шторки
// ============================================================
const sheets = [];
function openSheet(html, { cls = '', onClose = null } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop" data-act="closeSheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grabber"></div><div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(wrap);
  sheets.push({ el: wrap, onClose });
  requestAnimationFrame(() => wrap.classList.add('open'));
  enableDragClose(wrap);
  return wrap;
}
function closeSheet() {
  const s = sheets.pop();
  if (!s) return;
  s.onClose?.();
  s.el.classList.remove('open');
  setTimeout(() => s.el.remove(), 280);
}
function topSheet() { return sheets[sheets.length - 1]?.el; }
function setSheetBody(wrap, html) { $('.sheet-body', wrap).innerHTML = html; }

function enableDragClose(wrap) {
  const sheet = $('.sheet', wrap), grab = $('.grabber', wrap);
  let y0 = null, dy = 0;
  const start = (e) => { const body = $('.sheet-body', wrap); if (e.target !== grab && body.scrollTop > 0) return; y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; };
  const move = (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 0 && e.target.closest('.sheet-body')?.scrollTop === 0) sheet.style.transform = `translateY(${dy}px)`; };
  const end = () => { if (y0 == null) return; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 110) closeSheet(); y0 = null; };
  sheet.addEventListener('touchstart', start, { passive: true });
  sheet.addEventListener('touchmove', move, { passive: true });
  sheet.addEventListener('touchend', end);
}

// ============================================================
//  Меню «+»
// ============================================================
function openAddMenu() {
  openSheet(`
    <h2 class="sheet-title">Добавить</h2>
    <div class="add-grid">
      <button class="add-opt" data-act="newTx">${icon('pencil', 24)}<b>Вручную</b><span>сумма и категория</span></button>
      <button class="add-opt" data-act="scanQR">${icon('qr', 24)}<b>QR на чеке</b><span>все позиции и цены</span></button>
      <label class="add-opt">${icon('camera', 24)}<b>Фото чека</b><span>распознаю сам</span><input type="file" accept="image/*" hidden data-change="photoReceipt"></label>
      <button class="add-opt" data-act="importStatement">${icon('file', 24)}<b>Выписка</b><span>Kaspi, Нурбанк</span></button>
      <button class="add-opt" data-act="pasteText">${icon('copy', 24)}<b>Текст чека</b><span>вставь скопированный</span></button>
    </div>`, { cls: 'short' });
}

// ============================================================
//  Редактор операции
// ============================================================
let F = null; // состояние формы

function openTxEditor(tx = null, draft = {}) {
  const isNew = !tx;
  const base = tx ? { ...tx } : {
    id: D.uuid(), kind: 'expense', amount: '', category_id: null, merchant: '', note: '',
    occurred_at: new Date().toISOString(), source: 'manual', account: ls.get('lastAccount', ''), receipt_path: null, fiscal: null, hash: null, deleted: false,
    ...draft,
  };
  F = {
    isNew, rec: base, original: tx,
    items: S.items.filter((i) => i.transaction_id === base.id && !i.deleted).map((i) => ({ ...i })).concat(draft._items || []),
    photoBlob: draft._photo || null, photoUrl: null, userPickedCat: !!base.category_id, loading: draft._loading || null,
  };
  delete base._items; delete base._photo; delete base._loading;
  const wrap = openSheet('', { cls: 'tall', onClose: () => { if (F?.photoUrl?.startsWith('blob:')) URL.revokeObjectURL(F.photoUrl); F = null; } });
  renderEditor(wrap);
  loadPhotoPreview(wrap);
  if (isNew && !draft.amount && draft.source !== 'qr') setTimeout(() => $('#fAmount', wrap)?.focus(), 350);
  return wrap;
}

async function loadPhotoPreview(wrap) {
  if (!F) return;
  if (F.photoBlob) { F.photoUrl = URL.createObjectURL(F.photoBlob); }
  else {
    const f = await db.get('files', F.rec.id);
    if (f?.blob) F.photoUrl = URL.createObjectURL(f.blob);
    else if (F.rec.receipt_path) F.photoUrl = await receiptUrl(F.rec.receipt_path);
  }
  if (F?.photoUrl) renderEditor(wrap, true);
}

function readForm(wrap) {
  if (!F) return;
  const v = (id) => $(id, wrap)?.value;
  const amt = PR.parseAmount(v('#fAmount'));
  F.rec.amount = isNaN(amt) ? '' : amt;
  F.rec.merchant = v('#fMerchant')?.trim() ?? F.rec.merchant;
  F.rec.note = v('#fNote')?.trim() ?? F.rec.note;
  F.rec.account = v('#fAccount')?.trim() ?? F.rec.account;
  const dt = v('#fDate'); if (dt) F.rec.occurred_at = new Date(dt).toISOString();
  $$('.item-row', wrap).forEach((r, i) => {
    const it = F.items[i]; if (!it) return;
    it.name = $('.i-name', r).value.trim();
    it.qty = PR.parseAmount($('.i-qty', r).value) || 1;
    it.price = PR.parseAmount($('.i-price', r).value) || 0;
    it.total = Math.round(it.qty * it.price * 100) / 100;
  });
}

function renderEditor(wrap, keepValues = false) {
  if (!F) return;
  if (keepValues) readForm(wrap);
  const r = F.rec;
  const kindCats = cats().filter((c) => c.kind === r.kind);
  const merchants = [...new Set(activeTx().map((t) => t.merchant).filter(Boolean))].slice(-200);
  const accounts = [...new Set(['Kaspi Gold', 'Нурбанк', 'Наличные', ...activeTx().map((t) => t.account).filter(Boolean)])];
  const itemsSum = D.sumBy(F.items, (i) => (Number(i.qty) || 1) * (Number(i.price) || 0));
  const scroll = $('.sheet-body', wrap).scrollTop;
  setSheetBody(wrap, `
    <div class="sheet-head">
      <button class="link" data-act="closeSheet">Отмена</button>
      <b>${F.isNew ? 'Новая операция' : 'Операция'}</b>
      <button class="link strong" data-act="saveTx">Готово</button>
    </div>
    <div class="seg" role="tablist">
      <button class="${r.kind === 'expense' ? 'on' : ''}" data-act="setKind" data-k="expense">Расход</button>
      <button class="${r.kind === 'income' ? 'on' : ''}" data-act="setKind" data-k="income">Доход</button>
    </div>
    <label class="amount-input ${r.kind}"><input id="fAmount" inputmode="decimal" placeholder="0" value="${r.amount === '' ? '' : esc(String(r.amount).replace('.', ','))}" autocomplete="off"><span>₸</span></label>
    ${F.loading ? `<div class="loading-line"><span class="spinner"></span>${esc(F.loading)}</div>` : ''}
    <div class="cat-grid">${kindCats.map((c) => `<button class="cat-chip ${r.category_id === c.id ? 'on' : ''}" style="--c:${c.color}" data-act="pickCat" data-cat="${c.id}">${icon(c.icon, 18)}<span>${esc(c.name)}</span></button>`).join('')}</div>
    <div class="group form">
      <label class="frow"><span>Где</span><input id="fMerchant" list="merchantList" placeholder="Магазин или получатель" value="${esc(r.merchant || '')}" autocomplete="off"></label>
      <label class="frow"><span>Когда</span><input id="fDate" type="datetime-local" value="${localInputValue(r.occurred_at)}"></label>
      <label class="frow"><span>Счёт</span><input id="fAccount" list="accountList" placeholder="Kaspi Gold" value="${esc(r.account || '')}" autocomplete="off"></label>
      <label class="frow"><span>Заметка</span><input id="fNote" placeholder="Необязательно" value="${esc(r.note || '')}"></label>
    </div>
    <datalist id="merchantList">${merchants.map((m) => `<option value="${esc(m)}">`).join('')}</datalist>
    <datalist id="accountList">${accounts.map((m) => `<option value="${esc(m)}">`).join('')}</datalist>

    <h3 class="sub-h">Чек</h3>
    <div class="receipt-box">
      ${F.photoUrl ? `<button class="receipt-thumb" data-act="viewPhoto"><img src="${esc(F.photoUrl)}" alt="Фото чека"></button>` : ''}
      <div class="receipt-actions">
        <label class="btn ghost small">${icon('camera', 16)} ${F.photoUrl ? 'Заменить фото' : 'Прикрепить фото'}<input type="file" accept="image/*" hidden data-change="attachPhoto"></label>
        ${F.photoUrl ? `<button class="btn ghost small" data-act="recognize">${icon('bolt', 16)} Распознать</button><button class="btn ghost small icon-only" data-act="removePhoto" aria-label="Удалить фото">${icon('trash', 16)}</button>` : ''}
        <button class="btn ghost small" data-act="scanQRForm">${icon('qr', 16)} QR</button>
        <button class="btn ghost small" data-act="pasteText">${icon('copy', 16)} Текст</button>
      </div>
      ${r.fiscal ? `<div class="fiscal-note">${icon('check', 14)} Фискальный чек ${esc(r.fiscal.i || '')}${r.fiscal.url ? ` · <a href="${esc(r.fiscal.url)}" target="_blank" rel="noopener">открыть в ОФД</a>` : ''}</div>` : ''}
    </div>

    <h3 class="sub-h sub-h-row"><span>Позиции <span class="muted">${F.items.length ? '· ' + money(itemsSum, { exact: true }) : ''}</span></span>${F.items.length ? `<button class="link small-link" data-act="improveNames">${icon('bolt', 14)} Умные названия</button>` : ''}</h3>
    <div class="items-edit">
      ${F.items.map((it, i) => `<div class="item-row">
        <input class="i-name" placeholder="Товар" value="${esc(it.name)}">
        <input class="i-qty" inputmode="decimal" value="${esc(String(it.qty ?? 1).replace('.', ','))}" aria-label="Количество">
        <span class="x">×</span>
        <input class="i-price" inputmode="decimal" placeholder="Цена" value="${it.price ? esc(String(it.price).replace('.', ',')) : ''}" aria-label="Цена">
        <button class="icon-btn" data-act="delItem" data-i="${i}" aria-label="Удалить позицию">${icon('x', 16)}</button></div>`).join('')}
      <button class="btn ghost small" data-act="addItem">${icon('plus', 16)} Добавить позицию</button>
      ${F.items.length && Math.abs(itemsSum - (Number(r.amount) || 0)) > 0.5 ? `<button class="link" data-act="useItemsSum">Сумма позиций ${money(itemsSum, { exact: true })} — подставить в операцию</button>` : ''}
    </div>
    ${!F.isNew ? `<button class="btn danger wide" data-act="deleteTx">${icon('trash', 18)} Удалить операцию</button>` : ''}
    <div class="sheet-space"></div>`);
  $('.sheet-body', wrap).scrollTop = scroll;
  const m = $('#fMerchant', wrap);
  m?.addEventListener('change', () => {
    if (!F || F.userPickedCat) return;
    const g = D.guessCategory(m.value, S.learned);
    if (g) { readForm(wrap); F.rec.category_id = g; renderEditor(wrap); }
  });
}

async function saveTx(wrap) {
  readForm(wrap);
  const r = F.rec;
  if (!(Number(r.amount) > 0)) { toast('Введи сумму', 'err'); $('#fAmount', wrap)?.focus(); return; }
  r.amount = Math.round(Number(r.amount) * 100) / 100;
  if (!r.category_id) r.category_id = D.guessCategory(r.merchant, S.learned) || (r.kind === 'income' ? 'income_other' : 'other');
  if (r.account) ls.set('lastAccount', r.account);

  // фото
  if (F.photoBlob) {
    await db.put('files', { key: r.id, blob: F.photoBlob });
    r._hasFile = 1; r.receipt_path = null;
  }
  if (F.photoRemoved) { await db.del('files', r.id); r._hasFile = 0; r.receipt_path = null; }

  const target = F.original || r;
  if (F.original) Object.assign(F.original, r);
  await save('transactions', target);

  // позиции
  const keep = F.items.filter((i) => i.name && i.price > 0);
  const keepIds = new Set(keep.map((i) => i.id));
  const removed = S.items.filter((i) => i.transaction_id === r.id && !i.deleted && !keepIds.has(i.id));
  removed.forEach((i) => { i.deleted = true; });
  const upd = keep.map((it) => {
    const existing = S.items.find((x) => x.id === it.id);
    const rec = Object.assign(existing || {}, {
      id: it.id || D.uuid(), transaction_id: r.id, name: it.name, norm: D.normName(it.name), qty: Number(it.qty) || 1, unit: it.unit || null,
      price: Number(it.price), total: Number(it.total) || Number(it.price) * (Number(it.qty) || 1), merchant: r.merchant || null, occurred_at: r.occurred_at, deleted: false,
    });
    return rec;
  });
  await saveMany('items', [...upd, ...removed]);
  rebuildLearned();
  closeSheet();
  render();
  toast(F === null ? 'Сохранено' : 'Сохранено');
}

async function deleteTx() {
  if (!F || !confirm('Удалить эту операцию?')) return;
  const t = F.original;
  t.deleted = true;
  await save('transactions', t);
  const its = S.items.filter((i) => i.transaction_id === t.id && !i.deleted);
  its.forEach((i) => { i.deleted = true; });
  await saveMany('items', its);
  await db.del('files', t.id);
  closeSheet(); render(); toast('Операция удалена');
}

// ---------- Фото ----------
async function compressImage(file, maxSide = 1600) {
  const img = await fileToImage(file);
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
  return { blob, img };
}
function fileToImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Не удалось открыть изображение'));
    img.src = url;
  });
}

async function recognizePhoto(wrap, img, blob) {
  // 1) ищем QR — это самый точный путь
  F.loading = 'Ищу QR-код на чеке…'; renderEditor(wrap, true);
  try {
    const qr = await PR.decodeQRFromImage(img);
    const fiscal = qr && PR.parseFiscalQR(qr);
    if (fiscal) { await applyFiscal(wrap, fiscal); return; }
  } catch (e) { console.warn(e); }
  // 2) распознаём текст
  F.loading = 'Распознаю текст чека… 0%'; renderEditor(wrap, true);
  try {
    const text = await PR.ocrImage(blob, (p) => {
      if (!F) return; const el = $('.loading-line', wrap); if (el) el.lastChild.textContent = `Распознаю текст чека… ${Math.round(p * 100)}%`;
    });
    if (!F) return;
    const res = PR.parseReceiptText(text);
    readForm(wrap);
    if (res.amount && !F.rec.amount) F.rec.amount = res.amount;
    if (res.merchant && !F.rec.merchant) F.rec.merchant = res.merchant;
    if (res.date) F.rec.occurred_at = res.date.toISOString();
    if (res.items.length) F.items = res.items.map(mkItem);
    if (!F.userPickedCat) F.rec.category_id = D.guessCategory(F.rec.merchant, S.learned) || (res.items.length ? 'food' : F.rec.category_id);
    F.rec.source = F.rec.source === 'manual' ? 'ocr' : F.rec.source;
    F.loading = null; renderEditor(wrap);
    if (res.items.length) setTimeout(() => improveItems(wrap), 50);
    toast(res.amount || res.items.length ? `Распознано: ${res.items.length ? plural(res.items.length, 'позиция', 'позиции', 'позиций') : 'сумма'}. Проверь данные.` : 'Текст не распознан чётко — заполни вручную', res.amount ? '' : 'err');
  } catch (e) {
    if (F) { F.loading = null; renderEditor(wrap, true); }
    toast(e.message || 'Не удалось распознать', 'err');
  }
}

// ---------- Текст чека: вставка и разбор ----------
function openPasteSheet(target) {
  if (!target && sheets.length) closeSheet();
  const w = openSheet(`
    <div class="sheet-head"><button class="link" data-act="closeSheet">Отмена</button><b>Текст чека</b><button class="link strong" data-act="parseText">Разобрать</button></div>
    <p class="note">Скопируй текст чека (со страницы ОФД, из письма или сообщения) и вставь сюда. Позиции, цены, сумму и дату я найду сам. Ссылку из QR-кода тоже можно вставить.</p>
    <textarea id="pasteArea" class="paste-area" rows="12" placeholder="Вставь текст чека…" autocapitalize="off" spellcheck="false"></textarea>
    <button class="btn ghost wide" data-act="pasteClipboard">${icon('copy', 18)} Вставить из буфера</button>
    <div class="sheet-space"></div>`, { cls: 'tall' });
  w._target = target;
  setTimeout(() => $('#pasteArea', w)?.focus(), 350);
}

async function applyParsedText(wrap, res, fiscal) {
  if (!F) return;
  readForm(wrap);
  if (fiscal) {
    F.rec.fiscal = { i: fiscal.i, f: fiscal.f, s: fiscal.s, t: fiscal.t, url: fiscal.url };
    F.rec.hash = `fiscal:${fiscal.f}:${fiscal.i}`;
    F.rec.source = 'qr';
    if (fiscal.date) F.rec.occurred_at = fiscal.date.toISOString();
  } else if (res.date) F.rec.occurred_at = res.date.toISOString();
  if (fiscal?.amount) F.rec.amount = fiscal.amount; else if (res.amount) F.rec.amount = res.amount;
  if (res.merchant && !F.rec.merchant) F.rec.merchant = res.merchant;
  if (res.items.length) F.items = res.items.map(mkItem);
  if (!F.userPickedCat) F.rec.category_id = D.guessCategory(F.rec.merchant, S.learned) || (res.items.length > 1 ? 'food' : F.rec.category_id);
  if (!fiscal && F.rec.source === 'manual') F.rec.source = 'ocr';
  renderEditor(wrap);
  if (res.items.length) { toast(`Найдено ${plural(res.items.length, 'позиция', 'позиции', 'позиций')}. Проверь названия и цены.`); improveItems(wrap); }
  else toast('Сумма и дата найдены, а позиции — нет. Добавь их вручную.', 'err');
}

// ---------- Названия товаров: локальная чистка + ИИ ----------
function mkItem(i) {
  const key = D.normName(i.name);
  const al = S.aliases[key];
  return { id: D.uuid(), name: al ? fmtAlias(al) : D.prettyLocal(i.name), _raw: i.name, _ai: !!al, qty: i.qty, unit: i.unit, price: i.price, total: i.total };
}
const fmtAlias = (al) => (al.size ? `${al.name}, ${D.fmtSize(al.size, al.unit || 'шт')}` : al.name);

async function improveItems(wrap, manual = false) {
  if (!F) return;
  readForm(wrap);
  const todo = F.items.filter((it) => it.name && (manual || !it._ai));
  if (!todo.length) return;
  // сначала — то, что уже знаем (память названий)
  const unknown = [];
  for (const it of todo) {
    const key = D.normName(it._raw || it.name);
    const al = S.aliases[key];
    if (al) { it.name = fmtAlias(al); it._ai = true; } else unknown.push(it);
  }
  if (!unknown.length) { renderEditor(wrap); return; }
  if (!cloud.user) { if (manual) toast('Для умных названий войди в аккаунт: Ещё → Облако', 'err'); renderEditor(wrap); return; }
  F.loading = 'Уточняю названия товаров…'; renderEditor(wrap);
  try {
    const raws = [...new Set(unknown.map((it) => it._raw || it.name))].slice(0, 60);
    const out = await normalizeNames(raws);
    raws.forEach((r, k) => {
      const o = out[k]; if (!o?.name) return;
      S.aliases[D.normName(r)] = { name: String(o.name).trim(), size: Number(o.size) > 0 ? Number(o.size) : null, unit: o.unit || null };
    });
    await db.setMeta('aliases', S.aliases);
    if (!F) return;
    readForm(wrap);
    for (const it of F.items) {
      const al = S.aliases[D.normName(it._raw || it.name)];
      if (al && it.name && !it._ai) { it.name = fmtAlias(al); it._ai = true; }
      else if (al && manual) { it.name = fmtAlias(al); it._ai = true; }
    }
    F.loading = null; renderEditor(wrap);
    toast('Названия уточнены');
  } catch (e) {
    if (F) { F.loading = null; renderEditor(wrap); }
    toast('ИИ-названия: ' + (e.message || e), 'err');
  }
}

// ---------- QR ----------
async function handleQRText(text, wrapForm = null) {
  const fiscal = PR.parseFiscalQR(text);
  if (!fiscal || !fiscal.amount) { toast('Это не QR-код фискального чека', 'err'); return; }
  const dup = activeTx().find((t) => t.fiscal && t.fiscal.i === fiscal.i && t.fiscal.f === fiscal.f);
  if (dup && !wrapForm) { toast('Этот чек уже добавлен'); openTxEditor(dup); return; }
  const wrap = wrapForm || openTxEditor(null, { source: 'qr' });
  await applyFiscal(wrap, fiscal);
}

async function applyFiscal(wrap, fiscal) {
  if (!F) return;
  readForm(wrap);
  F.rec.amount = fiscal.amount;
  if (fiscal.date) F.rec.occurred_at = fiscal.date.toISOString();
  F.rec.fiscal = { i: fiscal.i, f: fiscal.f, s: fiscal.s, t: fiscal.t, url: fiscal.url };
  F.rec.source = 'qr';
  F.rec.hash = `fiscal:${fiscal.f}:${fiscal.i}`;
  if (!cloud.user) {
    F.loading = null; renderEditor(wrap);
    toast('Сумма и дата взяты из QR. Подключи облако, чтобы подтягивать позиции чека.');
    return;
  }
  F.loading = 'Загружаю позиции из ОФД…'; renderEditor(wrap);
  try {
    const res = await fetchOfd(fiscal.url);
    if (!F) return;
    readForm(wrap);
    if (res?.ok) {
      if (res.merchant) F.rec.merchant = cleanOrg(res.merchant);
      if (res.total) F.rec.amount = res.total;
      if (res.items?.length) F.items = res.items.map(mkItem);
      if (!F.userPickedCat) F.rec.category_id = D.guessCategory(F.rec.merchant, S.learned) || (res.items?.length > 1 ? 'food' : null);
      toast(res.items?.length ? `Загружено ${plural(res.items.length, 'позиция', 'позиции', 'позиций')}` : 'Чек найден');
      if (res.items?.length) setTimeout(() => improveItems(wrap), 50);
    } else {
      toast('ОФД: ' + (res?.error || 'нет позиций') + '. Сумма и дата сохранены из QR.', 'err');
    }
  } catch (e) {
    toast('Функция чеков: ' + (e.message || e) + '. Сумма и дата сохранены из QR.', 'err');
  }
  if (F) { F.loading = null; renderEditor(wrap); }
}

function cleanOrg(s) {
  return s.replace(/^.*?(филиал|ф-л)\s+/i, '').replace(/\b(ТОО|ИП|АО|TOO)\b/gi, '').replace(/["«»]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

let scanStream = null, scanRaf = null;
function openScanner(forForm = null) {
  const wrap = openSheet(`
    <div class="sheet-head"><button class="link" data-act="closeSheet">Закрыть</button><b>QR-код чека</b><span></span></div>
    <div class="scanner"><video id="scanVideo" playsinline muted></video><div class="scan-frame"></div><div class="scan-hint" id="scanHint">Наведи камеру на QR-код внизу чека</div></div>
    <label class="btn ghost wide">${icon('image', 18)} Выбрать фото с QR<input type="file" accept="image/*" hidden data-change="qrFromPhoto"></label>
    <details class="manual-qr"><summary>Ввести ссылку из QR вручную</summary>
      <input id="qrManual" placeholder="http://consumer.oofd.kz?i=…&f=…&s=…&t=…" autocapitalize="off"><button class="btn small" data-act="qrManualGo">Добавить</button></details>
  `, { cls: 'tall dark', onClose: stopScanner });
  wrap._forForm = forForm;
  startScanner(wrap);
}

async function startScanner(wrap) {
  const video = $('#scanVideo', wrap);
  try {
    await PR.loadScript('jsqr');
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
    video.srcObject = scanStream;
    await video.play();
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d', { willReadFrequently: true });
    let last = 0;
    const tick = (ts) => {
      if (!scanStream) return;
      if (ts - last > 160 && video.videoWidth) {
        last = ts;
        const side = Math.min(video.videoWidth, video.videoHeight) * 0.8;
        const sx = (video.videoWidth - side) / 2, sy = (video.videoHeight - side) / 2;
        c.width = c.height = 600;
        ctx.drawImage(video, sx, sy, side, side, 0, 0, 600, 600);
        const r = window.jsQR(ctx.getImageData(0, 0, 600, 600).data, 600, 600, { inversionAttempts: 'dontInvert' });
        if (r?.data) {
          navigator.vibrate?.(40);
          const forForm = wrap._forForm;
          closeSheet();
          handleQRText(r.data, forForm);
          return;
        }
      }
      scanRaf = requestAnimationFrame(tick);
    };
    scanRaf = requestAnimationFrame(tick);
  } catch (e) {
    const h = $('#scanHint', wrap);
    if (h) h.textContent = 'Нет доступа к камере. Разреши его в настройках или выбери фото с QR.';
  }
}
function stopScanner() {
  cancelAnimationFrame(scanRaf);
  scanStream?.getTracks().forEach((t) => t.stop());
  scanStream = null;
}

// ============================================================
//  Импорт выписки
// ============================================================
function openImport() {
  openSheet(`
    <div class="sheet-head"><button class="link" data-act="closeSheet">Закрыть</button><b>Импорт выписки</b><span></span></div>
    <div class="import-intro">
      <p><b>Kaspi:</b> приложение Kaspi → Kaspi Gold → Выписка → выбери период → поделись PDF и сохрани в «Файлы».</p>
      <p><b>Нурбанк:</b> интернет-банкинг или приложение → Выписка по счёту/карте → Excel или PDF.</p>
      <p class="muted">Подходят PDF, XLSX и CSV. Файл разбирается прямо на телефоне, никуда не отправляется. Дубли (например, уже пришедшие через Apple Pay) отмечаются и не импортируются.</p>
    </div>
    <label class="btn wide">${icon('file', 18)} Выбрать файл<input type="file" accept=".pdf,.csv,.xlsx,.xls,.txt,application/pdf,text/csv" hidden data-change="statementFile"></label>
    <div id="importResult"></div>`, { cls: 'tall' });
}

let IMP = null;
async function onStatementFile(file, wrap) {
  const box = $('#importResult', wrap);
  box.innerHTML = `<div class="loading-line"><span class="spinner"></span>Читаю файл…</div>`;
  try {
    const { bank, rows } = await PR.parseStatement(file);
    if (!rows.length) { box.innerHTML = `<div class="empty-inline">Не нашёл операций в этом файле. Если это выписка Нурбанка в PDF, попробуй скачать её в Excel — так надёжнее.</div>`; return; }
    const existing = activeTx();
    IMP = rows.map((r) => {
      const hash = `st:${D.dateKey(r.date)}|${Math.round(r.amount * 100)}|${D.merchantKey(r.merchant)}`;
      const dup = existing.find((t) => t.hash === hash) || existing.find((t) => Math.abs(t.amount - r.amount) < 0.01 && t.kind === r.kind && Math.abs(new Date(t.occurred_at) - r.date) < 1.5 * 864e5);
      const category_id = r.hint || D.guessCategory(r.merchant, S.learned) || (r.kind === 'income' ? 'income_other' : 'other');
      return { ...r, hash, dup: !!dup, on: !dup, category_id };
    });
    IMP.bank = bank;
    renderImport(wrap);
  } catch (e) {
    box.innerHTML = `<div class="empty-inline neg">Не получилось прочитать файл: ${esc(e.message || e)}</div>`;
  }
}

function renderImport(wrap) {
  const box = $('#importResult', wrap);
  const on = IMP.filter((r) => r.on);
  const dups = IMP.filter((r) => r.dup).length;
  box.innerHTML = `
    <div class="import-sum">
      <div><b>${IMP.length}</b><span>найдено</span></div><div><b>${dups}</b><span>уже есть</span></div><div><b>${on.length}</b><span>выбрано</span></div>
    </div>
    <label class="field"><span>Счёт</span><input id="impAccount" value="${esc(IMP.bank)}" list="accountList2"></label>
    <datalist id="accountList2"><option value="Kaspi Gold"><option value="Нурбанк"></datalist>
    <div class="btn-row"><button class="btn ghost small" data-act="impAll" data-v="1">Выбрать все</button><button class="btn ghost small" data-act="impAll" data-v="0">Снять все</button></div>
    <div class="group">${IMP.slice(0, 500).map((r, i) => `
      <label class="row imp ${r.dup ? 'dup' : ''}"><input type="checkbox" data-change="impToggle" data-i="${i}" ${r.on ? 'checked' : ''}>
        <div class="row-main"><div class="row-top"><span class="row-title">${esc(r.merchant)}</span><span class="amt ${r.kind === 'income' ? 'pos' : ''}">${r.kind === 'income' ? '+' : ''}${money(r.amount, { exact: true })}</span></div>
        <div class="row-sub"><span>${D.dayLabel(r.date)}<span class="sep"></span>${esc(catById(r.category_id).name)}</span>${r.dup ? '<span class="tag">дубль</span>' : ''}</div></div></label>`).join('')}</div>
    ${IMP.length > 500 ? `<p class="muted center">Показаны первые 500, импортируются все отмеченные.</p>` : ''}
    <button class="btn wide sticky-cta" data-act="doImport">Импортировать ${on.length}</button>`;
}

async function doImport(wrap) {
  const account = $('#impAccount', wrap)?.value.trim() || IMP.bank;
  const sel = IMP.filter((r) => r.on);
  if (!sel.length) { toast('Ничего не выбрано', 'err'); return; }
  const recs = sel.map((r) => ({
    id: D.uuid(), kind: r.kind, amount: Math.round(r.amount * 100) / 100, category_id: r.category_id, merchant: r.merchant, note: null,
    occurred_at: r.date.toISOString(), source: 'statement', account, receipt_path: null, fiscal: null, hash: r.hash, deleted: false,
  }));
  await saveMany('transactions', recs);
  rebuildLearned();
  IMP = null;
  closeSheet(); if (sheets.length) closeSheet();
  S.view = 'ops'; render();
  toast(`Импортировано ${plural(recs.length, 'операция', 'операции', 'операций')}`);
}

// ============================================================
//  Продукт: детали
// ============================================================
function openProduct(key) {
  const s = D.productStats(S.items).find((x) => x.key === key);
  if (!s) return;
  const pts = s.points;
  const first = pts[0];
  openSheet(`
    <div class="sheet-head"><span></span><b>Товар</b><button class="link" data-act="closeSheet">Закрыть</button></div>
    <h2 class="prod-title">${esc(s.name)}</h2>
    <div class="prod-price"><span class="big">${money(s.last, { exact: true })}</span>
      ${s.count > 1 ? `<span class="chg ${s.change > 0 ? 'neg' : s.change < 0 ? 'pos' : ''}">${D.pct(s.change)} ${s.baseIsYear ? 'за год' : `с ${first.date.getDate()} ${D.MONTHS_GEN[first.date.getMonth()]}`}</span>` : ''}</div>
    <div class="chart-box">${C.priceChart(pts)}</div>
    <div class="stat-grid">
      <div><span>Минимум</span><b>${money(s.min, { exact: true })}</b></div>
      <div><span>Среднее</span><b>${money(s.avg)}</b></div>
      <div><span>Максимум</span><b>${money(s.max, { exact: true })}</b></div>
      <div><span>Покупок</span><b>${s.count}</b></div>
    </div>
    ${s.cheapest ? `<div class="hint-line">${icon('store', 16)}<span>Дешевле всего было в <b>${esc(s.cheapest[0])}</b>: ${money(s.cheapest[1], { exact: true })}</span></div>` : ''}
    ${s.baseIsYear ? `<div class="hint-line">${icon('calendar', 16)}<span>Год назад (${D.dayLabel(s.base.date).toLowerCase()}) стоил ${money(s.base.price, { exact: true })}</span></div>` : ''}
    <h3 class="sub-h">Все покупки</h3>
    <div class="group">${[...pts].reverse().map((p) => `
      <button class="row" data-act="openTx" data-id="${p.transaction_id}">
        <div class="row-main"><div class="row-top"><span class="row-title">${D.dayLabel(p.date)}</span><span class="amt">${money(p.price, { exact: true })}</span></div>
        <div class="row-sub"><span>${esc(p.merchant || '')}</span><span>${p.qty !== 1 ? D.num(p.qty) + ' ' + (p.unit || 'шт') : ''}</span></div></div></button>`).join('')}</div>
    <div class="sheet-space"></div>`, { cls: 'tall' });
}

// ============================================================
//  Бюджеты, категории, регулярные, Apple Pay
// ============================================================
function openBudgets() {
  const list = cats().filter((c) => c.kind === 'expense');
  const avg = new Map();
  const nowD = new Date();
  for (let k = 1; k <= 3; k++) {
    const d = new Date(nowD.getFullYear(), nowD.getMonth() - k, 1);
    monthData(d.getFullYear(), d.getMonth()).exp.forEach((t) => avg.set(t.category_id, (avg.get(t.category_id) || 0) + t.amount / 3));
  }
  openSheet(`
    <div class="sheet-head"><button class="link" data-act="closeSheet">Отмена</button><b>Бюджеты</b><button class="link strong" data-act="saveBudgets">Готово</button></div>
    <p class="note">Лимит на месяц для каждой категории. Под полем — сколько в среднем уходило за последние 3 месяца.</p>
    <div class="group form">${list.map((c) => `
      <label class="frow budget-row">${catIcon(c)}<span class="grow">${esc(c.name)}<small>${avg.get(c.id) ? 'в среднем ' + money(avg.get(c.id)) : 'нет данных'}</small></span>
        <input inputmode="numeric" data-cat="${c.id}" placeholder="—" value="${c.budget ? Math.round(c.budget) : ''}"></label>`).join('')}</div>
    <div class="sheet-space"></div>`, { cls: 'tall' });
}
async function saveBudgets(wrap) {
  const changed = [];
  $$('input[data-cat]', wrap).forEach((inp) => {
    const c = S.categories.find((x) => x.id === inp.dataset.cat);
    const v = PR.parseAmount(inp.value);
    const nv = v > 0 ? v : null;
    if ((c.budget || null) !== nv) { c.budget = nv; changed.push(c); }
  });
  await saveMany('categories', changed);
  closeSheet(); render(); toast('Бюджеты сохранены');
}

const PALETTE = ['#2F7D5B', '#B7742C', '#3A6EA5', '#6C5BA7', '#B4506B', '#C2453A', '#8A5BB0', '#2E8C95', '#4E7A2E', '#C0663E', '#2C7BB6', '#7A7F87'];
function openCategories() {
  const render_ = () => `
    <div class="sheet-head"><span></span><b>Категории</b><button class="link strong" data-act="closeSheet">Готово</button></div>
    ${['expense', 'income'].map((k) => `<h3 class="sub-h">${k === 'expense' ? 'Расходы' : 'Доходы'}</h3><div class="group">${cats().filter((c) => c.kind === k).map((c) => `
      <button class="row" data-act="editCat" data-cat="${c.id}">${catIcon(c)}<div class="row-main"><div class="row-title">${esc(c.name)}</div></div>${icon('chev', 16)}</button>`).join('')}
      <button class="row" data-act="editCat" data-new="${k}">${iconBox('plus', '#9096A0')}<div class="row-main"><div class="row-title">Новая категория</div></div></button></div>`).join('')}
    <div class="sheet-space"></div>`;
  const w = openSheet(render_(), { cls: 'tall' });
  w._rerender = () => setSheetBody(w, render_());
}
function openCatEditor(id, kindNew) {
  const c = id ? { ...S.categories.find((x) => x.id === id) } : { id: 'c' + Date.now().toString(36), name: '', icon: 'dots', color: PALETTE[0], kind: kindNew, budget: null, sort: 100 + S.categories.length, deleted: false };
  const w = openSheet('', { cls: 'tall' });
  const draw = () => setSheetBody(w, `
    <div class="sheet-head"><button class="link" data-act="closeSheet">Отмена</button><b>${id ? 'Категория' : 'Новая категория'}</b><button class="link strong" data-act="saveCat">Готово</button></div>
    <div class="cat-preview">${catIcon(c)}</div>
    <div class="group form"><label class="frow"><span>Название</span><input id="catName" value="${esc(c.name)}" placeholder="Например, Спорт"></label></div>
    <h3 class="sub-h">Иконка</h3><div class="icon-pick">${D.ICON_NAMES.map((n) => `<button class="${c.icon === n ? 'on' : ''}" data-act="catIcon" data-v="${n}" style="--c:${c.color}">${icon(n, 20)}</button>`).join('')}</div>
    <h3 class="sub-h">Цвет</h3><div class="color-pick">${PALETTE.map((p) => `<button class="${c.color === p ? 'on' : ''}" data-act="catColor" data-v="${p}" style="background:${p}" aria-label="Цвет ${p}"></button>`).join('')}</div>
    ${id && !['other', 'income_other'].includes(id) ? `<button class="btn danger wide" data-act="deleteCat">${icon('trash', 18)} Удалить категорию</button>` : ''}
    <div class="sheet-space"></div>`);
  w._cat = c; w._isNew = !id; w._draw = () => { c.name = $('#catName', w)?.value ?? c.name; draw(); };
  draw();
}
async function saveCat(w) {
  const c = w._cat;
  c.name = $('#catName', w).value.trim();
  if (!c.name) { toast('Введи название', 'err'); return; }
  const existing = S.categories.find((x) => x.id === c.id);
  if (existing) { Object.assign(existing, c); await save('categories', existing); } else await save('categories', c);
  closeSheet(); topSheet()?._rerender?.(); render();
}
async function deleteCat(w) {
  const c = S.categories.find((x) => x.id === w._cat.id);
  if (!confirm(`Удалить «${c.name}»? Операции перейдут в «Другое».`)) return;
  c.deleted = true; await save('categories', c);
  const moved = activeTx().filter((t) => t.category_id === c.id);
  moved.forEach((t) => { t.category_id = c.kind === 'income' ? 'income_other' : 'other'; });
  await saveMany('transactions', moved);
  closeSheet(); topSheet()?._rerender?.(); render();
}

function openRecurring() {
  const rec = D.detectRecurring(activeTx());
  const total = D.sumBy(rec, (r) => r.amount);
  openSheet(`
    <div class="sheet-head"><span></span><b>Регулярные платежи</b><button class="link" data-act="closeSheet">Закрыть</button></div>
    ${rec.length ? `<div class="prod-price center"><span class="big">${money(total)}</span><span class="muted">в месяц, ${money(total * 12)} в год</span></div>
    <div class="group">${rec.map((r) => `<button class="row" data-act="searchOps" data-q="${esc(r.merchant)}">${catIcon(catById(r.category_id))}
      <div class="row-main"><div class="row-top"><span class="row-title">${esc(r.merchant)}</span><span class="amt">${money(r.amount)}</span></div>
      <div class="row-sub"><span>следующий ≈ ${r.next.getDate()} ${D.MONTHS_GEN[r.next.getMonth()]}</span><span>${plural(r.count, 'платёж', 'платежа', 'платежей')}</span></div></div></button>`).join('')}</div>`
    : emptyState('Пока не нашёл', 'Регулярные платежи определяются автоматически: один получатель, похожая сумма, раз в месяц, минимум три раза подряд.')}
    <div class="sheet-space"></div>`, { cls: 'tall' });
}

async function openApplePay() {
  const w = openSheet(`<div class="sheet-head"><span></span><b>Apple Pay → Тиын</b><button class="link" data-act="closeSheet">Закрыть</button></div><div class="loading-line"><span class="spinner"></span>Загружаю ключ…</div>`, { cls: 'tall' });
  let token = '';
  try { token = await getIngestToken(); } catch (e) { setSheetBody(w, `<div class="empty-inline neg">Не удалось получить ключ: ${esc(e.message)}. Проверь, что схема базы установлена.</div>`); return; }
  const endpoint = `${cloud.url.replace(/\/$/, '')}/rest/v1/rpc/ingest_transaction`;
  const copyRow = (label, value, mask = false) => `<div class="copy-row"><span>${label}</span><code>${esc(mask ? value.slice(0, 10) + '…' + value.slice(-6) : value)}</code><button class="btn ghost small" data-act="copy" data-v="${esc(value)}">${icon('copy', 15)} Копировать</button></div>`;
  setSheetBody(w, `
    <div class="sheet-head"><span></span><b>Apple Pay → Тиын</b><button class="link" data-act="closeSheet">Закрыть</button></div>
    <p class="note">После каждой оплаты телефоном или часами трата сама появится в приложении, с суммой, магазином и картой. Категория подберётся автоматически. Настраивается один раз в приложении «Команды».</p>
    <h3 class="sub-h">Твои данные для команды</h3>
    <div class="group pad">${copyRow('URL', endpoint)}${copyRow('apikey', cloud.key, true)}${copyRow('p_token', token, true)}</div>
    <h3 class="sub-h">Шаги</h3>
    <ol class="steps">
      <li>Открой <b>Команды</b> → вкладка <b>Автоматизация</b> → <b>+</b> → <b>Транзакция</b>.</li>
      <li>Выбери свои карты в Wallet (Kaspi, Нурбанк) и включи <b>«Выполнять сразу»</b>. Нажми <b>Далее</b> → <b>Новая пустая автоматизация</b>.</li>
      <li>Добавь действие <b>«Получить содержимое URL»</b>. Вставь <b>URL</b> выше. Нажми ▸ и выбери <b>Метод: POST</b>.</li>
      <li><b>Заголовки</b>: добавь <code>apikey</code> со значением ключа выше и <code>Content-Type</code> = <code>application/json</code>.</li>
      <li><b>Тело запроса: JSON</b>, добавь 4 текстовых поля:<br>
        <code>p_token</code> = твой токен<br><code>p_amount</code> = переменная <b>Сумма</b> (Amount)<br>
        <code>p_merchant</code> = переменная <b>Продавец</b> (Merchant)<br><code>p_card</code> = переменная <b>Карта или пропуск</b></li>
      <li>Готово. Оплати что-нибудь — через минуту трата будет в «Операциях».</li>
    </ol>
    <p class="note muted">Токен даёт право только добавлять траты в твой аккаунт. Если он утёк, создай новый — старая команда перестанет работать.</p>
    <button class="btn ghost wide" data-act="rotateToken">${icon('repeat', 16)} Создать новый токен</button>
    <div class="sheet-space"></div>`);
}

// ============================================================
//  Экспорт / копия
// ============================================================
async function shareOrDownload(name, content, type) {
  const blob = new Blob([content], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function exportCsv() {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [['Дата', 'Тип', 'Сумма', 'Категория', 'Где', 'Счёт', 'Заметка', 'Источник'].join(';')];
  activeTx().sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at)).forEach((t) => {
    const d = new Date(t.occurred_at);
    rows.push([d.toLocaleString('ru-RU'), t.kind === 'income' ? 'Доход' : 'Расход', String(t.amount).replace('.', ','), catById(t.category_id).name, t.merchant, t.account, t.note, t.source].map(q).join(';'));
  });
  shareOrDownload(`tiyn-${D.dateKey(new Date())}.csv`, '﻿' + rows.join('\n'), 'text/csv');
}
function backup() {
  const strip = (r) => { const o = { ...r }; delete o._dirty; delete o._rev; return o; };
  const data = { app: 'tiyn', version: 1, exported_at: new Date().toISOString(), transactions: S.transactions.map(strip), categories: S.categories.map(strip), items: S.items.map(strip) };
  shareOrDownload(`tiyn-backup-${D.dateKey(new Date())}.json`, JSON.stringify(data), 'application/json');
}
async function restore(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'tiyn') throw new Error('Это не резервная копия Тиына');
    for (const table of ['categories', 'transactions', 'items']) {
      const idx = new Map(S[table].map((r) => [r.id, r]));
      const incoming = (data[table] || []).map((r) => { const ex = idx.get(r.id); return ex ? Object.assign(ex, r) : r; });
      await saveMany(table, incoming);
    }
    rebuildLearned(); render();
    toast(`Восстановлено ${plural(data.transactions.length, 'операция', 'операции', 'операций')}`);
  } catch (e) { toast(e.message || 'Не удалось восстановить', 'err'); }
}

async function loadDemo(silent = false) {
  const { txs, items } = makeDemo();
  await saveMany('transactions', txs);
  await saveMany('items', items);
  rebuildLearned();
  if (!silent) { render(); toast('Демо-данные загружены'); }
}

// ============================================================
//  События
// ============================================================
const actions = {
  closeSheet: () => closeSheet(),
  tab: (el) => { S.view = el.dataset.view; ls.set('view', S.view); render(); window.scrollTo(0, 0); },
  add: () => openAddMenu(),
  month: (el) => {
    const d = new Date(S.month.y, S.month.m + Number(el.dataset.d), 1);
    if (d > new Date()) return;
    S.month = { y: d.getFullYear(), m: d.getMonth() }; S.selDay = -1; render();
  },
  dayTap: (el, e) => {
    const i = e.target.closest('[data-i]')?.dataset.i;
    if (i == null) return;
    S.selDay = S.selDay === Number(i) ? -1 : Number(i); render();
  },
  openDay: (el) => {
    const d = new Date(S.month.y, S.month.m, Number(el.dataset.day));
    S.opsFilter = { ...S.opsFilter, q: '', cat: null, month: null, day: D.dateKey(d), kind: 'all', limit: 120 };
    S.view = 'ops'; render(); window.scrollTo(0, 0);
  },
  heatTap: (el, e) => {
    const day = e.target.closest('[data-day]')?.dataset.day;
    if (!day) return;
    S.opsFilter = { ...S.opsFilter, q: '', cat: null, month: null, day, kind: 'all', limit: 120 };
    S.view = 'ops'; render(); window.scrollTo(0, 0);
  },
  filterCat: (el) => {
    S.opsFilter = { ...S.opsFilter, q: '', cat: el.dataset.cat, month: { ...S.month }, day: null, kind: 'all', limit: 120 };
    S.view = 'ops'; render(); window.scrollTo(0, 0);
  },
  searchOps: (el) => {
    while (sheets.length) closeSheet();
    S.opsFilter = { q: el.dataset.q, kind: 'all', cat: null, month: null, day: null, limit: 120 };
    S.view = 'ops'; render(); window.scrollTo(0, 0);
  },
  goProducts: () => { S.view = 'products'; render(); window.scrollTo(0, 0); },
  opsKind: (el) => { S.opsFilter.kind = el.dataset.k; S.opsFilter.limit = 120; render(); },
  clearFilter: (el) => { S.opsFilter[el.dataset.f] = null; render(); },
  moreOps: () => { S.opsFilter.limit += 200; render(); },
  prodSort: (el) => { S.prodSort = el.dataset.k; render(); },
  openTx: (el) => { const t = S.transactions.find((x) => x.id === el.dataset.id); if (t) openTxEditor(t); },
  openProduct: (el) => openProduct(el.dataset.key),
  newTx: () => { closeSheet(); openTxEditor(); },
  pasteText: () => openPasteSheet(F ? topSheet() : null),
  pasteClipboard: async () => {
    try { const t = await navigator.clipboard.readText(); if (!t) { toast('Буфер пуст', 'err'); return; } $('#pasteArea', topSheet()).value = t; }
    catch { toast('Нет доступа к буферу. Нажми в поле и выбери «Вставить».', 'err'); }
  },
  parseText: async () => {
    const w = topSheet();
    const text = $('#pasteArea', w).value.trim();
    if (!text) { toast('Вставь текст чека', 'err'); return; }
    const link = PR.findFiscalLink(text);
    const fiscal = link ? PR.parseFiscalQR(link) : null;
    const res = PR.parseReceiptText(text);
    if (!res.items.length && !res.amount && !fiscal) { toast('Не нашёл позиции и сумму. Проверь, что скопирован весь чек.', 'err'); return; }
    const target = w._target;
    closeSheet();
    const ed = target || openTxEditor(null, { source: 'ocr' });
    if (fiscal && !res.items.length && !res.amount) { await applyFiscal(ed, fiscal); return; }
    await applyParsedText(ed, res, fiscal);
  },
  improveNames: () => improveItems(topSheet(), true),
  scanQR: () => { if (sheets.length) closeSheet(); openScanner(); },
  scanQRForm: () => { const w = topSheet(); readForm(w); openScanner(w); },
  qrManualGo: () => { const v = $('#qrManual', topSheet())?.value; const forForm = topSheet()._forForm; closeSheet(); handleQRText(v || '', forForm); },
  importStatement: () => { if (sheets.length) closeSheet(); openImport(); },
  setKind: (el) => { const w = topSheet(); readForm(w); F.rec.kind = el.dataset.k; F.rec.category_id = null; F.userPickedCat = false; renderEditor(w); },
  pickCat: (el) => { const w = topSheet(); readForm(w); F.rec.category_id = el.dataset.cat; F.userPickedCat = true; renderEditor(w); },
  addItem: () => { const w = topSheet(); readForm(w); F.items.push({ id: D.uuid(), name: '', qty: 1, price: 0 }); renderEditor(w); $$('.i-name', w).pop()?.focus(); },
  delItem: (el) => { const w = topSheet(); readForm(w); F.items.splice(Number(el.dataset.i), 1); renderEditor(w); },
  useItemsSum: () => { const w = topSheet(); readForm(w); F.rec.amount = Math.round(D.sumBy(F.items, (i) => (Number(i.qty) || 1) * (Number(i.price) || 0)) * 100) / 100; renderEditor(w); },
  saveTx: () => saveTx(topSheet()),
  deleteTx: () => deleteTx(),
  removePhoto: () => { const w = topSheet(); readForm(w); F.photoBlob = null; F.photoUrl = null; F.photoRemoved = true; renderEditor(w); },
  viewPhoto: () => { if (F?.photoUrl) openSheet(`<div class="sheet-head"><span></span><b>Чек</b><button class="link" data-act="closeSheet">Закрыть</button></div><img class="photo-full" src="${esc(F.photoUrl)}" alt="Фото чека">`, { cls: 'tall' }); },
  recognize: async () => {
    const w = topSheet();
    let blob = F.photoBlob;
    if (!blob) { const f = await db.get('files', F.rec.id); blob = f?.blob; }
    if (!blob && F.photoUrl) { try { blob = await (await fetch(F.photoUrl)).blob(); } catch { /* ignore */ } }
    if (!blob) { toast('Фото недоступно', 'err'); return; }
    const img = await fileToImage(blob);
    recognizePhoto(w, img, blob);
  },
  impAll: (el) => { IMP.forEach((r) => { r.on = el.dataset.v === '1'; }); renderImport(topSheet()); },
  doImport: () => doImport(topSheet()),
  saveCloud: async () => {
    const url = $('#sbUrl').value.trim().replace(/\/$/, ''), key = $('#sbKey').value.trim();
    if (!/^https:\/\/.+\.supabase\.co$/.test(url) || key.length < 30) { toast('Проверь URL и ключ', 'err'); return; }
    ls.set('sb_url', url); ls.set('sb_key', key);
    try { await initCloud(url, key); render(); toast('Проект подключён. Теперь войди или создай аккаунт.'); } catch (e) { toast(e.message, 'err'); }
  },
  resetCloud: () => { ls.set('sb_url', null); ls.set('sb_key', null); cloud.sb = null; cloud.user = null; render(); },
  signIn: async () => {
    try { await signIn($('#authEmail').value.trim(), $('#authPass').value); render(); toast('Вход выполнен'); runSync(true); } catch (e) { toast(authErr(e), 'err'); }
  },
  signUp: async () => {
    try {
      const ok = await signUp($('#authEmail').value.trim(), $('#authPass').value);
      if (ok) { render(); toast('Аккаунт создан'); runSync(true); } else toast('Подтверди email по ссылке из письма, затем нажми «Войти»');
    } catch (e) { toast(authErr(e), 'err'); }
  },
  signOut: async () => { if (!confirm('Выйти из аккаунта? Данные на телефоне останутся.')) return; await signOut(); render(); },
  syncNow: () => runSync(true),
  applePay: () => openApplePay(),
  rotateToken: async () => { if (!confirm('Создать новый токен? Команду нужно будет обновить.')) return; try { await rotateIngestToken(); closeSheet(); openApplePay(); } catch (e) { toast(e.message, 'err'); } },
  copy: async (el) => { try { await navigator.clipboard.writeText(el.dataset.v); toast('Скопировано'); } catch { prompt('Скопируй вручную:', el.dataset.v); } },
  budgets: () => openBudgets(),
  saveBudgets: () => saveBudgets(topSheet()),
  categories: () => openCategories(),
  editCat: (el) => openCatEditor(el.dataset.cat, el.dataset.new),
  catIcon: (el) => { const w = topSheet(); w._cat.icon = el.dataset.v; w._draw(); },
  catColor: (el) => { const w = topSheet(); w._cat.color = el.dataset.v; w._draw(); },
  saveCat: () => saveCat(topSheet()),
  deleteCat: () => deleteCat(topSheet()),
  showRecurring: () => openRecurring(),
  exportCsv: () => exportCsv(),
  backup: () => backup(),
  demo: () => loadDemo(),
  wipe: async () => {
    if (!confirm('Удалить все данные на этом устройстве? Данные в облаке останутся.')) return;
    await db.clearAll(); S.transactions = []; S.items = []; S.categories = [];
    await saveMany('categories', D.DEFAULT_CATEGORIES.map((x) => ({ ...x, _dirty: 0 })));
    const uid = cloud.user?.id;
    if (uid) for (const t of ['categories', 'transactions', 'items']) await db.setMeta('pull_' + t + '_' + uid, '1970-01-01T00:00:00Z');
    render(); toast('Данные удалены');
  },
};

function authErr(e) {
  const m = e.message || String(e);
  if (/Invalid login/i.test(m)) return 'Неверный email или пароль';
  if (/Email not confirmed/i.test(m)) return 'Подтверди email по ссылке из письма';
  if (/Password should be/i.test(m)) return 'Пароль должен быть не короче 6 символов';
  if (/already registered/i.test(m)) return 'Такой email уже зарегистрирован — нажми «Войти»';
  return m;
}

const changes = {
  photoReceipt: async (inp) => {
    const file = inp.files[0]; if (!file) return;
    closeSheet();
    const { blob, img } = await compressImage(file);
    const w = openTxEditor(null, { _photo: blob, source: 'ocr' });
    recognizePhoto(w, img, blob);
  },
  attachPhoto: async (inp) => {
    const file = inp.files[0]; if (!file) return;
    const w = topSheet(); readForm(w);
    const { blob, img } = await compressImage(file);
    F.photoBlob = blob; F.photoRemoved = false;
    if (F.photoUrl?.startsWith('blob:')) URL.revokeObjectURL(F.photoUrl);
    F.photoUrl = URL.createObjectURL(blob);
    renderEditor(w);
    if (!F.rec.amount && !F.items.length) recognizePhoto(w, img, blob);
  },
  qrFromPhoto: async (inp) => {
    const file = inp.files[0]; if (!file) return;
    const forForm = topSheet()._forForm;
    try {
      const img = await fileToImage(file);
      const text = await PR.decodeQRFromImage(img);
      if (!text) { toast('QR-код на фото не найден. Сфотографируй его крупнее.', 'err'); return; }
      closeSheet(); handleQRText(text, forForm);
    } catch (e) { toast(e.message, 'err'); }
  },
  statementFile: (inp) => { const f = inp.files[0]; if (f) onStatementFile(f, topSheet()); },
  impToggle: (inp) => { IMP[Number(inp.dataset.i)].on = inp.checked; const b = $('[data-act="doImport"]', topSheet()); const n = IMP.filter((r) => r.on).length; if (b) b.textContent = `Импортировать ${n}`; },
  restore: (inp) => { const f = inp.files[0]; if (f) restore(f); },
};

function bindGlobal() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = actions[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && changes[el.dataset.change]) changes[el.dataset.change](el, e);
  });
  let st;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'opsSearch') { clearTimeout(st); st = setTimeout(() => { S.opsFilter.q = e.target.value; S.opsFilter.limit = 120; S._focusSearch = true; render(); }, 220); }
    if (e.target.id === 'prodSearch') { clearTimeout(st); st = setTimeout(() => { S.prodQ = e.target.value; render(); const q = $('#prodSearch'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 220); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheets.length) closeSheet(); });
}

boot();
