// Разбор: QR фискального чека, выписки Kaspi / Нурбанк / любой CSV-XLSX-PDF, распознанный текст чека.

const CDN = {
  jsqr: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js',
  pdf: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
};

const loaded = {};
export function loadScript(key) {
  if (loaded[key]) return loaded[key];
  loaded[key] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = CDN[key]; s.async = true;
    s.onload = res;
    s.onerror = () => { loaded[key] = null; rej(new Error('Не удалось загрузить модуль. Проверь интернет.')); };
    document.head.appendChild(s);
  });
  return loaded[key];
}

// ---------- Числа и даты ----------
export function parseAmount(s) {
  if (s == null) return NaN;
  if (typeof s === 'number') return s;
  let t = String(s).replace(/[\s  ]/g, '').replace(/[^\d,.\-−+]/g, '').replace('−', '-');
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  return parseFloat(t);
}

export function parseDate(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  if (typeof s === 'number') { // Excel serial
    return new Date(Math.round((s - 25569) * 864e5));
  }
  const t = String(s).trim();
  let m = t.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    return new Date(y, +m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0));
  }
  m = t.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0));
  return null;
}

// ---------- QR фискального чека ----------
// http://consumer.oofd.kz?i=1462733895&f=010102236118&s=2002.00&t=20261007T153259
export function parseFiscalQR(text) {
  if (!text) return null;
  const clean = text.trim().replace(/&amp;/g, '&');
  let url;
  try { url = new URL(clean.startsWith('http') ? clean : 'https://' + clean); } catch { return null; }
  const p = url.searchParams;
  const s = p.get('s'), t = p.get('t');
  if (!s && !t) return null;
  let date = null;
  const m = (t || '').match(/^(\d{4})(\d{2})(\d{2})T?(\d{2})(\d{2})(\d{2})?/);
  if (m) date = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  return {
    url: clean, host: url.hostname,
    i: p.get('i'), f: p.get('f'), s, t,
    amount: parseAmount(s), date,
  };
}

// Поиск QR на фото (jsQR). Пробуем целиком и уменьшенные/обрезанные варианты.
export async function decodeQRFromImage(img) {
  await loadScript('jsqr');
  const tries = [
    { scale: 1, crop: null }, { scale: 0.6, crop: null },
    { scale: 1, crop: [0, 0.5, 1, 0.5] }, { scale: 1, crop: [0.2, 0.55, 0.6, 0.45] },
    { scale: 1.6, crop: [0.25, 0.6, 0.5, 0.4] },
  ];
  const W = img.naturalWidth || img.videoWidth || img.width, H = img.naturalHeight || img.videoHeight || img.height;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  for (const tr of tries) {
    const [cx, cy, cw, ch] = tr.crop ? [tr.crop[0] * W, tr.crop[1] * H, tr.crop[2] * W, tr.crop[3] * H] : [0, 0, W, H];
    const maxSide = 1400 * tr.scale;
    const k = Math.min(1, maxSide / Math.max(cw, ch)) * (tr.scale > 1 ? tr.scale : 1);
    c.width = Math.round(cw * Math.min(k, 3)); c.height = Math.round(ch * Math.min(k, 3));
    ctx.drawImage(img, cx, cy, cw, ch, 0, 0, c.width, c.height);
    const data = ctx.getImageData(0, 0, c.width, c.height);
    const r = window.jsQR(data.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
    if (r?.data) return r.data;
  }
  return null;
}

// ---------- OCR чека (Tesseract, на устройстве) ----------
export async function ocrImage(blob, onProgress) {
  await loadScript('tesseract');
  const worker = await window.Tesseract.createWorker(['rus', 'eng'], 1, {
    logger: (m) => { if (m.status === 'recognizing text' && onProgress) onProgress(m.progress); },
  });
  try {
    const { data } = await worker.recognize(blob);
    return data.text || '';
  } finally { await worker.terminate(); }
}

export function parseReceiptText(text) {
  const lines = text.split(/\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const res = { merchant: null, amount: null, date: null, items: [] };
  const NUM = '(\\d[\\d ]*[.,]\\d{2})';

  // магазин: первая содержательная строка (часто ТОО/ИП)
  const org = lines.find((l) => /(ТОО|ИП|АО|TOO|LLP)\b/i.test(l)) || lines.find((l) => /[A-Za-zА-Яа-я]{3,}/.test(l) && !/чек|кассир|бин|ккм|рнм/i.test(l));
  if (org) res.merchant = org.replace(/^(ТОО|ИП|АО|TOO)\s*/i, '').replace(/["«»]/g, '').trim().slice(0, 60);

  // итог
  for (const l of lines) {
    const m = l.match(new RegExp(`(ИТОГО|ИТОГ|ВСЕГО|К ОПЛАТЕ|БАРЛЫҒЫ|ЖИЫНЫ|TOTAL)[^\\d]*${NUM}`, 'i'));
    if (m) { res.amount = parseAmount(m[2]); break; }
  }
  // дата
  for (const l of lines) {
    const m = l.match(/(\d{2})[./](\d{2})[./](\d{2,4})[ ,]+(\d{2}):(\d{2})/) || l.match(/(\d{2})[./](\d{2})[./](\d{4})/);
    if (m) { res.date = parseDate(m[0]); break; }
  }
  // позиции: «Название» + следующая строка «1 (шт) x 250,00 = 250,00», либо всё в одной строке
  const qtyRe = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:\\(?\\s*(шт|кг|л|уп|г)\\.?\\s*\\)?)?\\s*[xх×*]\\s*${NUM}\\s*=?\\s*${NUM}?`, 'i');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(qtyRe);
    if (!m) continue;
    let name = lines[i].slice(0, m.index).replace(/^\d+[.)]\s*/, '').trim();
    if (name.length < 3 && i > 0) name = lines[i - 1].replace(/^\d+[.)]\s*/, '').trim();
    if (!name || /итог|всего|сдача|наличн|оплат/i.test(name)) continue;
    const qty = parseAmount(m[1]) || 1;
    const price = parseAmount(m[3]);
    const total = m[4] ? parseAmount(m[4]) : price * qty;
    if (price > 0) res.items.push({ name: name.slice(0, 80), qty, unit: m[2] || null, price, total });
  }
  return res;
}

// ---------- Выписки ----------
async function pdfLines(file) {
  await loadScript('pdf');
  const lib = window.pdfjsLib;
  lib.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const rows = new Map();
    for (const it of tc.items) {
      if (!it.str?.trim()) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: it.transform[4], s: it.str });
    }
    [...rows.entries()].sort((a, b) => b[0] - a[0])
      .forEach(([, r]) => out.push(r.sort((a, b) => a.x - b.x).map((x) => x.s).join(' ').replace(/\s+/g, ' ').trim()));
  }
  return out;
}

// Kaspi Gold: «12.03.24  - 1 500,00 ₸  Покупки  MAGNUM CASH&CARRY»
const KASPI_RE = /^(\d{2}\.\d{2}\.\d{2,4})\s*([+\-−])\s*([\d\s ]+,\d{2})\s*₸?\s*(Покупк[аи]|Пополнени[ея]|Перевод[ы]?|Сняти[ея]|Разное|Платеж[и]?|Платёж|Возврат)\s*(.*)$/i;

function parseKaspiLines(lines) {
  const rows = [];
  for (const l of lines) {
    const m = l.match(KASPI_RE);
    if (!m) continue;
    const op = m[4].toLowerCase();
    const sign = m[2] === '+' ? 1 : -1;
    rows.push({
      date: parseDate(m[1]),
      amount: parseAmount(m[3]),
      kind: sign > 0 ? 'income' : 'expense',
      merchant: (m[5] || '').trim() || m[4],
      op: m[4],
      hint: op.startsWith('перевод') ? 'transfers' : null,
    });
  }
  return rows;
}

// Универсальный разбор строк текста: дата + сумма + описание
function parseGenericLines(lines) {
  const rows = [];
  const dateRe = /(\d{2}[./]\d{2}[./]\d{2,4})(?:\s+\d{2}:\d{2}(?::\d{2})?)?/;
  const amtRe = /([+\-−]?\s?\d{1,3}(?:[\s ]\d{3})*(?:[.,]\d{2}))\s*(?:₸|KZT|тг)?/g;
  for (const l of lines) {
    const d = l.match(dateRe);
    if (!d) continue;
    const rest = l.replace(d[0], ' ');
    const amts = [...rest.matchAll(amtRe)].map((m) => m[1]);
    if (!amts.length) continue;
    const raw = amts[0];
    let amount = parseAmount(raw);
    if (!amount) continue;
    const neg = /^[\-−]/.test(raw.trim()) || /списан|покупк|оплат|снят|перевод/i.test(rest);
    const pos = /^\+/.test(raw.trim()) || /зачислен|пополнен|поступлен|возврат/i.test(rest);
    const desc = rest.replace(amtRe, ' ').replace(/\s+/g, ' ').trim();
    rows.push({ date: parseDate(d[0]), amount: Math.abs(amount), kind: pos && !neg ? 'income' : 'expense', merchant: desc.slice(0, 80) || 'Операция' });
  }
  return rows;
}

// Таблицы (CSV/XLSX): ищем колонки по заголовкам
const COLS = {
  date: /дата|date|күні/i,
  amount: /сумма|amount|сомасы|сумма в валюте счета|sum/i,
  debit: /расход|списан|дебет|debit|withdraw/i,
  credit: /приход|зачислен|кредит|credit|deposit/i,
  desc: /описание|назначение|детали|операция|контрагент|description|details|merchant|получател|место/i,
};

function parseTable(rows) {
  const out = [];
  let hi = rows.findIndex((r) => r.some((c) => COLS.date.test(String(c))) && r.some((c) => COLS.amount.test(String(c)) || COLS.debit.test(String(c))));
  if (hi < 0) return parseGenericLines(rows.map((r) => r.join(' ')));
  const head = rows[hi].map((c) => String(c));
  const idx = (re) => head.findIndex((h) => re.test(h));
  const di = idx(COLS.date), ai = idx(COLS.amount), dbi = idx(COLS.debit), cri = idx(COLS.credit);
  const descIdx = head.map((h, i) => (COLS.desc.test(h) ? i : -1)).filter((i) => i >= 0);
  for (const r of rows.slice(hi + 1)) {
    const date = parseDate(r[di]);
    if (!date || isNaN(date)) continue;
    let amount, kind;
    if (dbi >= 0 || cri >= 0) {
      const d = parseAmount(r[dbi]), c = parseAmount(r[cri]);
      if (d && !isNaN(d)) { amount = Math.abs(d); kind = 'expense'; }
      else if (c && !isNaN(c)) { amount = Math.abs(c); kind = 'income'; }
    }
    if (amount == null && ai >= 0) {
      const a = parseAmount(r[ai]);
      if (isNaN(a) || !a) continue;
      amount = Math.abs(a); kind = a < 0 || String(r[ai]).trim().startsWith('-') ? 'expense' : 'income';
      // если в выписке нет знаков — считаем расходом, кроме явных пополнений
      if (!String(r[ai]).match(/[-−+]/)) kind = /пополн|зачисл|поступ/i.test(descIdx.map((i) => r[i]).join(' ')) ? 'income' : 'expense';
    }
    if (!amount) continue;
    const merchant = descIdx.map((i) => r[i]).filter(Boolean).join(' · ').replace(/\s+/g, ' ').trim().slice(0, 80);
    out.push({ date, amount, kind, merchant: merchant || 'Операция' });
  }
  return out;
}

function parseCSV(text) {
  const delim = (text.split('\n')[0].match(/;/g) || []).length >= (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

// Главная функция: возвращает { bank, rows:[{date, amount, kind, merchant, hint}] }
export async function parseStatement(file) {
  const name = file.name.toLowerCase();
  let rows = [], bank = 'Выписка';
  if (name.endsWith('.pdf')) {
    const lines = await pdfLines(file);
    const joined = lines.join('\n');
    if (/kaspi/i.test(joined) || lines.some((l) => KASPI_RE.test(l))) {
      rows = parseKaspiLines(lines); bank = 'Kaspi Gold';
    }
    if (!rows.length) {
      rows = parseGenericLines(lines);
      if (/нурбанк|nurbank/i.test(joined)) bank = 'Нурбанк';
    }
  } else if (/\.(xlsx|xls)$/.test(name)) {
    await loadScript('xlsx');
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const table = window.XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
    rows = parseTable(table);
    if (/нурбанк|nurbank/i.test(JSON.stringify(table.slice(0, 15)))) bank = 'Нурбанк';
  } else {
    const text = await file.text();
    const table = parseCSV(text);
    rows = parseTable(table);
    if (/kaspi/i.test(text.slice(0, 2000))) bank = 'Kaspi Gold';
    if (/нурбанк|nurbank/i.test(text.slice(0, 2000))) bank = 'Нурбанк';
  }
  rows = rows.filter((r) => r.date && !isNaN(r.date) && r.amount > 0);
  return { bank, rows };
}

export const _test = { parseKaspiLines, parseGenericLines, parseTable, parseCSV, parseReceiptText, parseFiscalQR, parseAmount };
