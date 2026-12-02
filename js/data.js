// Категории, иконки, форматирование, автокатегоризация и аналитика.

// ---------- Иконки (линейные, 24×24) ----------
const P = {
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  coffee: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  film: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  swap: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  dots: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  plusc: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>',
  study: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  // интерфейс
  chart: '<path d="M3 3v18h18"/><path d="M7 16V9M12 16V5M17 16v-4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6M9 15l3 3 3-3"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  chevl: '<path d="m15 18-6-6 6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M2 7h20v3a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  apple: '<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/><path d="M10 2c1 .5 2 2 2 5"/>',
};

export function icon(name, size = 22, extra = '') {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || P.dots}</svg>`;
}
export const ICON_NAMES = ['cart', 'coffee', 'car', 'home', 'bag', 'heart', 'film', 'repeat', 'swap', 'study', 'gift', 'paw', 'plane', 'wallet', 'plusc', 'dots'];

// ---------- Категории по умолчанию ----------
export const DEFAULT_CATEGORIES = [
  { id: 'food', name: 'Продукты', icon: 'cart', color: '#2F7D5B', kind: 'expense' },
  { id: 'cafe', name: 'Кафе и доставка', icon: 'coffee', color: '#B7742C', kind: 'expense' },
  { id: 'transport', name: 'Транспорт', icon: 'car', color: '#3A6EA5', kind: 'expense' },
  { id: 'home', name: 'Дом и связь', icon: 'home', color: '#6C5BA7', kind: 'expense' },
  { id: 'shopping', name: 'Покупки', icon: 'bag', color: '#B4506B', kind: 'expense' },
  { id: 'health', name: 'Здоровье', icon: 'heart', color: '#C2453A', kind: 'expense' },
  { id: 'fun', name: 'Развлечения', icon: 'film', color: '#8A5BB0', kind: 'expense' },
  { id: 'subs', name: 'Подписки', icon: 'repeat', color: '#2E8C95', kind: 'expense' },
  { id: 'study', name: 'Образование', icon: 'study', color: '#4E7A2E', kind: 'expense' },
  { id: 'gifts', name: 'Подарки', icon: 'gift', color: '#C0663E', kind: 'expense' },
  { id: 'travel', name: 'Путешествия', icon: 'plane', color: '#2C7BB6', kind: 'expense' },
  { id: 'transfers', name: 'Переводы', icon: 'swap', color: '#7A7F87', kind: 'expense' },
  { id: 'other', name: 'Другое', icon: 'dots', color: '#9096A0', kind: 'expense' },
  { id: 'salary', name: 'Зарплата', icon: 'wallet', color: '#1E6B57', kind: 'income' },
  { id: 'income_other', name: 'Другой доход', icon: 'plusc', color: '#3F8F6F', kind: 'income' },
].map((c, i) => ({ ...c, sort: i, budget: null, deleted: false }));

// ключевые слова → категория (нижний регистр)
const RULES = [
  ['food', ['magnum', 'магнум', 'small', 'смолл', 'galmart', 'галмарт', 'anvar', 'анвар', 'metro', 'ramstore', 'рамстор', 'interfood', 'toimart', 'arbuz', 'арбуз', 'продукт', 'маркет', 'market', 'супермаркет', 'minimarket', 'skif', 'скиф', 'dostyk', 'astykzhan', 'fix price', 'gross', 'kaspi магазин продукт', 'airba fresh', 'airbafresh', 'mart']],
  ['cafe', ['coffee', 'кофе', 'cafe', 'кафе', 'ресторан', 'restaurant', 'kfc', 'burger', 'бургер', 'mcdonald', 'salam bro', 'del papa', 'starbucks', 'chocofood', 'wolt', 'glovo', 'яндекс еда', 'yandex eda', 'pizza', 'пицц', 'doner', 'донер', 'шаурм', 'sushi', 'суши', 'bar ', 'бар ', 'паб', 'pub', 'kebab', 'bakery', 'пекарн']],
  ['transport', ['yandex go', 'яндекс go', 'yandex.go', 'yandextaxi', 'taxi', 'такси', 'onay', 'индрайв', 'indrive', 'азс', 'helios', 'гелиос', 'sinooil', 'qazaq oil', 'gazprom', 'газпром', 'kmg', 'компасс', 'compass', 'royal petrol', 'parking', 'парков', 'автобус', 'metro almaty', 'avtobys', 'бензин', 'шиномонтаж', 'автомойк']],
  ['home', ['beeline', 'билайн', 'kcell', 'activ', 'tele2', 'altel', 'kazakhtelecom', 'казахтелеком', 'алсеко', 'alseco', 'коммунал', 'иврц', 'ерц', 'интернет', 'электр', 'алматы су', 'алматыэнерго', 'газ', 'ksk', 'кск', 'osi', 'оси ', 'аренда', 'leroy', 'леруа', 'ikea', 'икеа', 'hoff']],
  ['shopping', ['wildberries', 'ozon', 'lamoda', 'technodom', 'технодом', 'sulpak', 'сулпак', 'mechta', 'мечта', 'zara', 'lc waikiki', 'h&m', 'adidas', 'nike', 'dns', 'alser', 'белый ветер', 'kaspi.kz магазин', 'kaspi магазин', 'flip', 'mega', 'дисконт', 'одежд', 'обув', 'decathlon', 'uniqlo', 'летуаль', 'золотое яблоко']],
  ['health', ['аптек', 'apteka', 'pharm', 'фарм', 'europharma', 'еврофарм', 'sadykhan', 'садыхан', 'клиник', 'clinic', 'dent', 'дент', 'стомат', 'медицин', 'invivo', 'инвиво', 'olymp', 'олимп', 'анализ', 'fitness', 'фитнес', 'gym']],
  ['fun', ['kinopark', 'кинопарк', 'chaplin', 'чаплин', 'cinema', 'кино', 'steam', 'playstation', 'ticketon', 'тикетон', 'kassir', 'театр', 'концерт', 'боулинг', 'bowling', 'karaoke', 'караоке', 'sxodim']],
  ['subs', ['netflix', 'spotify', 'apple.com', 'itunes', 'youtube', 'яндекс плюс', 'yandex plus', 'icloud', 'openai', 'chatgpt', 'anthropic', 'claude', 'kinopoisk', 'кинопоиск', 'ivi', 'okko', 'google one', 'google *', 'notion', 'adobe', 'canva', 'telegram premium']],
  ['study', ['udemy', 'coursera', 'skillbox', 'курс', 'школа', 'университет', 'книг', 'меломан', 'marwin', 'мarwin']],
  ['travel', ['air astana', 'эйр астана', 'fly arystan', 'scat', 'aviata', 'авиата', 'chocotravel', 'booking', 'airbnb', 'отель', 'hotel', 'ктж', 'temir zholy', 'тур ']],
  ['transfers', ['перевод', 'transfer', 'p2p']],
];

export function guessCategory(text, learned) {
  const t = (text || '').toLowerCase();
  if (!t) return null;
  const key = merchantKey(text);
  if (learned && learned.has(key)) return learned.get(key);
  for (const [cat, words] of RULES) if (words.some((w) => t.includes(w))) return cat;
  return null;
}

export function merchantKey(s) {
  return (s || '').toLowerCase()
    .replace(/(тоо|ип|ао|too|llp|ltd|филиал|ф-л)\b/g, '')
    .replace(/["«»'`.,№#*]/g, ' ')
    .replace(/\d{3,}/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 40);
}

// Нормализация названия товара для истории цен
export function normName(s) {
  return (s || '').toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/^\d+[.)]\s*/, '')
    .replace(/["«»'`*]/g, '')
    .replace(/\b(шт|штук|упак|уп)\b\.?/g, '')
    .replace(/(\d)[,.](\d)/g, '$1.$2')
    .replace(/\s+/g, ' ').trim();
}

// ---------- Формат ----------
const nf0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const money = (n, opts = {}) => {
  const v = Number(n) || 0;
  const s = (opts.exact ? nf2 : nf0).format(Math.abs(v)).replace(/ /g, ' ');
  return `${opts.sign && v > 0 ? '+' : v < 0 ? '−' : ''}${s} ₸`;
};
export const num = (n) => nf2.format(Number(n) || 0);
export const compact = (n) => {
  const v = Math.abs(n);
  if (v >= 1e6) return (n / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.', ',') + ' млн';
  if (v >= 1e3) return Math.round(n / 1e3) + ' тыс';
  return String(Math.round(n));
};
export const pct = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x * 100))}%`;

export const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
export const WD_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function dayLabel(d) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const diff = Math.round((today - x) / 864e5);
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Вчера';
  const base = `${x.getDate()} ${MONTHS_GEN[x.getMonth()]}`;
  return x.getFullYear() === today.getFullYear() ? `${base}, ${WD_SHORT[x.getDay()]}` : `${base} ${x.getFullYear()}`;
}
export const timeLabel = (d) => new Date(d).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
export const dateKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const monthKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Аналитика ----------
export function monthRange(year, month) {
  return [new Date(year, month, 1), new Date(year, month + 1, 1)];
}

export function sumBy(list, fn) { return list.reduce((s, x) => s + fn(x), 0); }

// Регулярные платежи: один и тот же получатель, похожая сумма, интервал ~месяц, ≥3 раза
export function detectRecurring(txs) {
  const groups = new Map();
  for (const t of txs) {
    if (t.kind !== 'expense' || !t.merchant) continue;
    const k = merchantKey(t.merchant);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const out = [];
  const now = Date.now();
  for (const [, list] of groups) {
    if (list.length < 3) continue;
    list.sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at));
    const last = list.slice(-6);
    const gaps = [];
    for (let i = 1; i < last.length; i++) gaps.push((new Date(last[i].occurred_at) - new Date(last[i - 1].occurred_at)) / 864e5);
    const avgGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const amounts = last.map((t) => t.amount);
    const avgAmt = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const spread = Math.max(...amounts) / Math.max(1, Math.min(...amounts));
    const lastDate = new Date(last[last.length - 1].occurred_at);
    const gapsOk = gaps.every((g) => g > 20 && g < 40);
    const stillActive = (now - lastDate) / 864e5 < 45;
    if (avgGap > 25 && avgGap < 35 && gapsOk && spread < 1.35 && stillActive) {
      const next = new Date(lastDate); next.setDate(next.getDate() + Math.round(avgGap));
      out.push({ merchant: last[last.length - 1].merchant, amount: amounts[amounts.length - 1], avg: avgAmt, next, category_id: last[last.length - 1].category_id, count: list.length });
    }
  }
  return out.sort((a, b) => b.amount - a.amount);
}

// Продукты: группировка позиций по нормализованному имени
export function productStats(items) {
  const map = new Map();
  for (const it of items) {
    if (it.deleted || !it.price) continue;
    const k = it.norm || normName(it.name);
    if (!k) continue;
    if (!map.has(k)) map.set(k, { key: k, name: it.name, points: [] });
    const g = map.get(k);
    g.points.push({ date: new Date(it.occurred_at), price: Number(it.price), qty: Number(it.qty) || 1, merchant: it.merchant, unit: it.unit, id: it.id, transaction_id: it.transaction_id });
  }
  const yearAgo = new Date(); yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  const out = [];
  for (const g of map.values()) {
    g.points.sort((a, b) => a.date - b.date);
    const last = g.points[g.points.length - 1];
    g.name = g.points.length ? (g.name) : g.name;
    g.last = last.price;
    g.lastDate = last.date;
    g.min = Math.min(...g.points.map((p) => p.price));
    g.max = Math.max(...g.points.map((p) => p.price));
    g.avg = g.points.reduce((s, p) => s + p.price, 0) / g.points.length;
    g.count = g.points.length;
    g.spent = g.points.reduce((s, p) => s + p.price * p.qty, 0);
    // базовая цена: ближайшая к «год назад», иначе самая первая
    const old = g.points.filter((p) => p.date <= yearAgo);
    g.base = old.length ? old[old.length - 1] : g.points[0];
    g.baseIsYear = old.length > 0;
    g.change = g.base && g.base !== last ? (last.price - g.base.price) / g.base.price : 0;
    // самый дешёвый магазин
    const byStore = new Map();
    for (const p of g.points) if (p.merchant) { const k = p.merchant; byStore.set(k, Math.min(byStore.get(k) ?? Infinity, p.price)); }
    g.cheapest = [...byStore.entries()].sort((a, b) => a[1] - b[1])[0] || null;
    out.push(g);
  }
  return out.sort((a, b) => b.lastDate - a.lastDate);
}

// Личная инфляция: средневзвешенное изменение цен товаров, купленных и год назад, и сейчас
export function personalInflation(stats) {
  const eligible = stats.filter((s) => s.baseIsYear && s.count >= 2);
  if (eligible.length < 3) return null;
  let w = 0, acc = 0;
  for (const s of eligible) { const weight = s.spent; w += weight; acc += s.change * weight; }
  return { value: acc / w, n: eligible.length };
}

// ---------- Локальная чистка названия товара (без ИИ, мгновенно) ----------
const LET = 'A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі';
const PACK_END = /\s+(?:ФЛ\/П|П\/П|Б\/Т|Ш\/[ҚК]|Т\/[ҚК]|Т\/Д|ГР\/УП|Г\/П|Д\/П|Ж\/Б|С\/Б|НАУА|T|Т)$/i;
const UNIT_MAP = { кг: 'кг', гр: 'г', г: 'г', мл: 'мл', л: 'л', шт: 'шт', дана: 'шт', литр: 'л' };
export function fmtSize(v, unit) { return `${String(Math.round(v * 1000) / 1000).replace('.', ',')} ${unit}`; }

export function prettyLocal(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  s = s.replace(/^\d{6,14}\s+/, '');
  for (let i = 0; i < 3; i++) s = s.replace(PACK_END, '');
  // граммовка/объём: «75ГР», «2КГ», «925МЛ», «720 Г», «10 ДАНА»
  let size = null;
  const re = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(кг|гр|г|мл|л|шт|дана|литр)(?![${LET}])`, 'i');
  const m = s.match(re);
  if (m) {
    size = fmtSize(parseFloat(m[1].replace(',', '.')), UNIT_MAP[m[2].toLowerCase()]);
    s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  }
  s = s.replace(new RegExp(`\\s+(?:кг|КГ)$`), '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 2; i++) s = s.replace(PACK_END, '');
  // ВСЕ ЗАГЛАВНЫЕ → нормальный регистр, латинские слова с большой буквы
  if (s && s === s.toUpperCase()) {
    s = s.toLowerCase().split(' ').map((w) => (/^[A-Za-z][A-Za-z0-9&'.-]*$/.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
  }
  s = s.replace(/^[^\wА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]+/, '');
  if (s) s = s[0].toUpperCase() + s.slice(1);
  return size ? `${s}, ${size}` : s;
}
