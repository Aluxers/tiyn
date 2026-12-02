// Демо-данные: 14 месяцев правдоподобных трат в Алматы, с позициями чеков и ростом цен.
import { uuid, normName } from './data.js';

function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const BASKET = [
  ['Молоко 2,5% 1 л', 520, 1.11], ['Хлеб Бородинский', 210, 1.14], ['Яйца С1 10 шт', 690, 1.16],
  ['Сыр Российский 1 кг', 4200, 1.09], ['Куриное филе 1 кг', 1990, 1.12], ['Бананы 1 кг', 890, 1.05],
  ['Кефир 2,5% 900 г', 610, 1.10], ['Гречка 900 г', 690, 1.22], ['Масло сливочное 82% 180 г', 1150, 1.18],
  ['Помидоры 1 кг', 1290, 0.92], ['Огурцы 1 кг', 990, 0.95], ['Кофе молотый 250 г', 2990, 1.15],
  ['Сахар 1 кг', 480, 1.06], ['Вода Tassay 1,5 л', 290, 1.07], ['Творог 5% 400 г', 980, 1.12],
  ['Говядина 1 кг', 3990, 1.13], ['Рис 900 г', 720, 1.08], ['Шоколад 90 г', 650, 1.20],
];
const STORES = ['Magnum Cash&Carry', 'Small', 'Galmart', 'Магнум Express'];
const CAFES = [['Coffee Boom', 1400, 2600], ['Salam Bro', 2500, 4500], ['Del Papa', 6000, 14000], ['Wolt', 4000, 9000], ['Starbucks', 1800, 3200]];

export function makeDemo() {
  const r = rnd(42);
  const txs = [], items = [];
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - 13, 1);
  const add = (date, amount, category_id, merchant, extra = {}) => {
    const t = { id: uuid(), kind: 'expense', amount: Math.round(amount), category_id, merchant, note: null,
      occurred_at: date.toISOString(), source: 'manual', account: 'Kaspi Gold', receipt_path: null, fiscal: null, hash: null, deleted: false, ...extra };
    txs.push(t); return t;
  };
  const totalDays = Math.round((now - start) / 864e5);
  for (let d = 0; d <= totalDays; d++) {
    const day = new Date(start); day.setDate(day.getDate() + d);
    const progress = d / totalDays; // для роста цен
    const at = (h) => { const x = new Date(day); x.setHours(h, Math.floor(r() * 60)); return x; };
    if (day > now) break;
    // продукты 2–3 раза в неделю
    if (r() < 0.38) {
      const store = STORES[Math.floor(r() * STORES.length)];
      const t = add(at(18 + Math.floor(r() * 3)), 0, 'food', store, { source: r() < 0.6 ? 'qr' : 'manual' });
      let sum = 0;
      const n = 3 + Math.floor(r() * 6);
      const used = new Set();
      for (let k = 0; k < n; k++) {
        const [name, base, growth] = BASKET[Math.floor(r() * BASKET.length)];
        if (used.has(name)) continue; used.add(name);
        const storeK = store.startsWith('Small') ? 1.06 : store.startsWith('Galmart') ? 1.12 : 1;
        const price = Math.round(base * (1 + (growth - 1) * progress) * storeK * (0.97 + r() * 0.06) / 5) * 5;
        const qty = r() < 0.85 ? 1 : 2;
        sum += price * qty;
        items.push({ id: uuid(), transaction_id: t.id, name, norm: normName(name), qty, unit: 'шт', price, total: price * qty, merchant: store, occurred_at: t.occurred_at, deleted: false });
      }
      t.amount = sum;
    }
    if (r() < 0.45) { const [m, a, b] = CAFES[Math.floor(r() * CAFES.length)]; add(at(9 + Math.floor(r() * 12)), a + r() * (b - a), 'cafe', m, { source: 'applepay' }); }
    if (r() < 0.5) add(at(8 + Math.floor(r() * 12)), 900 + r() * 2400, 'transport', 'Yandex Go', { source: 'applepay' });
    if (r() < 0.06) add(at(15), 6000 + r() * 4000, 'transport', 'Helios АЗС');
    if (r() < 0.05) add(at(13), 2500 + r() * 9000, 'health', 'Europharma');
    if (r() < 0.07) add(at(16), 5000 + r() * 30000, 'shopping', ['Wildberries', 'Kaspi Магазин', 'Technodom', 'LC Waikiki'][Math.floor(r() * 4)]);
    if (r() < 0.04) add(at(20), 3500 + r() * 6000, 'fun', 'Kinopark');
    if (r() < 0.05) add(at(14), 5000 + r() * 25000, 'transfers', 'Перевод: Айгерим С.', { account: 'Kaspi Gold' });
    const dom = day.getDate();
    if (dom === 5) add(at(10), 4990, 'subs', 'Netflix');
    if (dom === 12) add(at(10), 1690, 'subs', 'Яндекс Плюс');
    if (dom === 18) add(at(10), 2990, 'subs', 'Spotify');
    if (dom === 3) add(at(11), 6990, 'home', 'Beeline');
    if (dom === 20) add(at(11), 26000 + r() * 12000, 'home', 'Алсеко коммунальные', { account: 'Нурбанк' });
    if (dom === 10) txs.push({ id: uuid(), kind: 'income', amount: 680000, category_id: 'salary', merchant: 'Зарплата', note: null, occurred_at: at(10).toISOString(), source: 'statement', account: 'Нурбанк', receipt_path: null, fiscal: null, hash: null, deleted: false });
  }
  return { txs, items };
}
