Aluxers
tiyn
Repository navigation
Code
Issues
Pull requests
Actions
Projects
Wiki
Security and quality
Insights
Settings
Files
Go to file
t
T
css
icons
js
app.js
charts.js
data.js
db.js
demo.js
parsers.js
sync.js
config.js
index.html
manifest.webmanifest
sw.js
tiyn/js
/
parsers.js
in
main

Edit

Preview
Indent mode

Spaces
Indent size

2
Line wrap mode

No wrap
Editing parsers.js file contents
309
310
311
312
313
314
315
316
317
318
319
320
321
322
323
324
325
326
327
328
329
330
331
332
333
334
335
336
337
338
339
340
341
342
343
344
345
346
347
348
349
350
351
352
353
354
355
356
357
358
359
360
361
362
363
364
365
366
367
368
369
370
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

export const _test = { parseKaspiLines, parseGenericLines, parseTable, parseCSV, parseReceiptText, parseFiscalQR, parseAmount, findFiscalLink };

Use Control + Shift + m to toggle the tab key moving focus. Alternatively, use esc then tab to move to the next interactive element on the page.
