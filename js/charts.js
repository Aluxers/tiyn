// Лёгкие SVG-графики без библиотек.
import { compact, MONTHS_SHORT } from './data.js';

// Столбцы по дням месяца: values[i] — сумма, todayIdx — текущий день, selected — выбранный
export function dayBars(values, { todayIdx = -1, selected = -1, avg = 0, height = 96 } = {}) {
  const n = values.length;
  const max = Math.max(1, ...values, avg * 1.2);
  const W = 100, gap = 0.9, bw = (W - gap * (n - 1)) / n;
  const bars = values.map((v, i) => {
    const h = v > 0 ? Math.max(2.5, (v / max) * (height - 4)) : 1.2;
    const x = i * (bw + gap);
    const cls = i === selected ? 'bar sel' : i > todayIdx && todayIdx >= 0 ? 'bar future' : v > avg * 1.8 && avg > 0 ? 'bar hi' : 'bar';
    return `<rect class="${cls}" data-i="${i}" x="${x.toFixed(2)}" y="${(height - h).toFixed(2)}" width="${bw.toFixed(2)}" height="${h.toFixed(2)}" rx="${Math.min(1.2, bw / 2).toFixed(2)}"/>
            <rect class="hit" data-i="${i}" x="${x.toFixed(2)}" y="0" width="${(bw + gap).toFixed(2)}" height="${height}"/>`;
  }).join('');
  const avgY = height - (avg / max) * (height - 4);
  const avgLine = avg > 0 ? `<line class="avgline" x1="0" x2="${W}" y1="${avgY.toFixed(2)}" y2="${avgY.toFixed(2)}"/>` : '';
  const labels = [0, 9, 19, n - 1].map((i) => `<span style="left:${((i * (bw + gap) + bw / 2)).toFixed(2)}%">${i + 1}</span>`).join('');
  return `<svg class="daybars" viewBox="0 0 ${W} ${height}" preserveAspectRatio="none">${avgLine}${bars}</svg><div class="day-labels">${labels}</div>`;
}

// Месяцы за год
export function monthBars(series, { height = 120, current = -1 } = {}) {
  // series: [{label, value, month}]
  const max = Math.max(1, ...series.map((s) => s.value));
  const n = series.length;
  const W = 100, gap = 2.2, bw = (W - gap * (n - 1)) / n;
  const bars = series.map((s, i) => {
    const h = s.value > 0 ? Math.max(2, (s.value / max) * (height - 26)) : 1;
    const x = i * (bw + gap);
    return `<rect class="bar ${i === current ? 'sel' : ''}" x="${x.toFixed(2)}" y="${(height - 14 - h).toFixed(2)}" width="${bw.toFixed(2)}" height="${h.toFixed(2)}" rx="1.4"/>`;
  }).join('');
  const labels = series.map((s, i) => `<span style="left:${((i * (bw + gap) + bw / 2)).toFixed(2)}%">${s.label}</span>`).join('');
  const peak = series.reduce((a, b) => (b.value > a.value ? b : a), series[0]);
  return `<div class="monthbars"><svg viewBox="0 0 ${W} ${height - 12}" preserveAspectRatio="none">${bars}</svg><div class="mb-labels">${labels}</div>
    <div class="mb-peak">макс. ${compact(peak.value)}</div></div>`;
}

export function sparkline(values, { w = 64, h = 22, up = null } = {}) {
  if (values.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
  const min = Math.min(...values), max = Math.max(...values);
  const rng = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / rng) * (h - 6)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const last = pts[pts.length - 1];
  const cls = up === null ? '' : up ? 'up' : 'down';
  return `<svg class="spark ${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.2"/></svg>`;
}

// История цены товара: точки по времени
export function priceChart(points, { height = 170 } = {}) {
  if (!points.length) return '';
  let smooth = false;
  if (points.length > 14) {
    const by = new Map();
    for (const p of points) { const k = p.date.getFullYear() * 12 + p.date.getMonth(); const e = by.get(k) || { sum: 0, n: 0, t: 0 }; e.sum += p.price; e.n++; e.t += p.date.getTime(); by.set(k, e); }
    points = [...by.values()].map((e) => ({ date: new Date(e.t / e.n), price: e.sum / e.n }));
    smooth = true;
  }
  const W = 340, padL = 8, padR = 44, padT = 14, padB = 22;
  const t0 = points[0].date.getTime(), t1 = points[points.length - 1].date.getTime();
  const span = Math.max(1, t1 - t0);
  const prices = points.map((p) => p.price);
  let min = Math.min(...prices), max = Math.max(...prices);
  if (min === max) { min *= 0.9; max *= 1.1; }
  const pad = (max - min) * 0.15; min -= pad; max += pad;
  const X = (t) => padL + ((t - t0) / span) * (W - padL - padR) || padL;
  const Y = (v) => padT + (1 - (v - min) / (max - min)) * (height - padT - padB);
  const xy = points.map((p) => [points.length === 1 ? W / 2 : X(p.date.getTime()), Y(p.price)]);
  // ступенчатая линия — цена держится до следующей покупки
  let d = `M${xy[0][0].toFixed(1)} ${xy[0][1].toFixed(1)}`;
  for (let i = 1; i < xy.length; i++) d += smooth ? ` L${xy[i][0].toFixed(1)} ${xy[i][1].toFixed(1)}` : ` H${xy[i][0].toFixed(1)} V${xy[i][1].toFixed(1)}`;
  const area = d + ` H${xy[xy.length - 1][0].toFixed(1)} V${height - padB} H${xy[0][0].toFixed(1)} Z`;
  const dots = xy.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === xy.length - 1 ? 3.6 : 2.4}" class="${i === xy.length - 1 ? 'last' : ''}"/>`).join('');
  const grid = [max - pad, (max + min) / 2, min + pad].map((v) => `<line x1="${padL}" x2="${W - padR + 4}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${W - padR + 8}" y="${(Y(v) + 3.5).toFixed(1)}">${Math.round(v)}</text>`).join('');
  // подписи месяцев
  const ticks = [];
  const start = new Date(t0); start.setDate(1); start.setHours(0, 0, 0, 0);
  const months = Math.max(1, Math.round(span / (30 * 864e5)));
  const step = months > 9 ? 3 : months > 4 ? 2 : 1;
  for (let m = new Date(start); m.getTime() <= t1; m.setMonth(m.getMonth() + step)) {
    if (m.getTime() < t0) continue;
    ticks.push(`<text x="${X(m.getTime()).toFixed(1)}" y="${height - 6}" text-anchor="middle">${MONTHS_SHORT[m.getMonth()]}${m.getMonth() === 0 ? ' ' + String(m.getFullYear()).slice(2) : ''}</text>`);
  }
  return `<svg class="pricechart" viewBox="0 0 ${W} ${height}"><g class="grid">${grid}</g><path class="area" d="${area}"/><path class="line" d="${d}"/>${dots}<g class="ticks">${ticks.join('')}</g></svg>`;
}

// Сетка «тепловая карта» года: 53 недели × 7 дней
export function heatmap(byDay, { weeks = 26 } = {}) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const end = new Date(today); end.setDate(end.getDate() + (7 - ((end.getDay() + 6) % 7) - 1));
  const start = new Date(end); start.setDate(start.getDate() - weeks * 7 + 1);
  const vals = [...byDay.values()].filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => vals[Math.floor(p * (vals.length - 1))] || 0;
  const th = [q(0.25), q(0.5), q(0.75), q(0.93)];
  const cell = 11, g = 3;
  let rects = '';
  for (let d = new Date(start), i = 0; d <= end; d.setDate(d.getDate() + 1), i++) {
    const col = Math.floor(i / 7), row = i % 7;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const v = byDay.get(key) || 0;
    const lvl = d > today ? -1 : v <= 0 ? 0 : v <= th[0] ? 1 : v <= th[1] ? 2 : v <= th[2] ? 3 : 4;
    rects += `<rect x="${col * (cell + g)}" y="${row * (cell + g)}" width="${cell}" height="${cell}" rx="2.5" class="l${lvl}" data-day="${key}"/>`;
  }
  const w = weeks * (cell + g) - g, h = 7 * (cell + g) - g;
  return `<svg class="heat" viewBox="0 0 ${w} ${h}" width="100%">${rects}</svg>`;
}
