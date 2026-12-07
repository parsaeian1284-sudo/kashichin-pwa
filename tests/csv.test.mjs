import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../lib/csv.js');

/* ---------------- BOM ---------------- */

test('output starts with a BOM so Excel reads Persian correctly', () => {
  /* بدون BOM، اکسل فایل را با انکودینگ سیستم می‌خواند و فارسی
   * به garbled تبدیل می‌شود. این شایع‌ترین باگ خروجی فارسی است. */
  const out = C.build([['نام', 'قیمت']]);
  assert.equal(out.charCodeAt(0), 0xFEFF, 'missing BOM');
  assert.ok(out.startsWith('\uFEFF'));
});

test('BOM can be turned off explicitly', () => {
  const out = C.build([['a']], { bom: false });
  assert.notEqual(out.charCodeAt(0), 0xFEFF);
  assert.equal(out, 'a\n');
});

/* ---------------- فرار ---------------- */

test('plain cells are not quoted', () => {
  assert.equal(C.escapeCell('مرمر کرم'), 'مرمر کرم');
  assert.equal(C.escapeCell(123), '123');
  assert.equal(C.escapeCell(''), '');
});

test('cells containing the delimiter are quoted', () => {
  assert.equal(C.escapeCell('مرمر, کرم'), '"مرمر, کرم"');
  // کنترل منفی: با جداکنندهٔ ; نباید , را quote کند
  assert.equal(C.escapeCell('مرمر, کرم', ';'), 'مرمر, کرم');
  assert.equal(C.escapeCell('الف;ب', ';'), '"الف;ب"');
});

test('quotes inside a cell are doubled — the RFC 4180 rule', () => {
  assert.equal(C.escapeCell('کاشی 60"x60"'), '"کاشی 60""x60"""');
  assert.equal(C.escapeCell('"نقل قول"'), '"""نقل قول"""');
});

test('newlines inside a cell force quoting', () => {
  assert.equal(C.escapeCell('خط\nدوم'), '"خط\nدوم"');
  assert.equal(C.escapeCell('a\r\nb'), '"a\r\nb"');
});

test('null and undefined become empty, not "null" — negative control', () => {
  assert.equal(C.escapeCell(null), '');
  assert.equal(C.escapeCell(undefined), '');
  // اگر این‌ها رشتهٔ "null" می‌دادند، اکسل ستون‌های کثیف نشان می‌داد
  assert.notEqual(C.escapeCell(null), 'null');
});

/* ---------------- تزریق فرمول ---------------- */

test('formula-like cells are neutralised — the security case', () => {
  /* ⚠️ اگر نام کاشی با = شروع شود و ما خنثی نکنیم، اکسل آن را فرمول
   * اجرا می‌کند. این یک آسیب‌پذیری واقعی CSV injection است. */
  const out = C.build([['=1+1']], { bom: false });
  assert.ok(out.startsWith("'=1+1"), `formula not neutralised: ${out}`);
  for (const dangerous of ['+cmd', '-2+3', '@SUM(A1)']) {
    const cell = C.escapeCell(dangerous);
    assert.ok(cell.startsWith("'"), `${dangerous} not neutralised: ${cell}`);
  }
  // کنترل منفی: متن معمولی نباید آپاستروف بگیرد
  assert.equal(C.escapeCell('مرمر'), 'مرمر');
  assert.equal(C.escapeCell('60x60'), '60x60');
});

/* ---------------- ساخت ---------------- */

test('build joins rows with the right separator', () => {
  const out = C.build([['الف', 'ب'], ['۱', '۲']], { bom: false });
  assert.equal(out, 'الف,ب\n۱,۲\n');
});

test('build supports semicolon and CRLF', () => {
  const out = C.build([['a', 'b'], ['c', 'd']], { bom: false, delimiter: ';', eol: '\r\n' });
  assert.equal(out, 'a;b\r\nc;d\r\n');
});

test('build survives junk input without throwing', () => {
  for (const j of [null, undefined, [], [null], [undefined], 'abc', 5]) {
    assert.doesNotThrow(() => C.build(j), `threw on ${JSON.stringify(j)}`);
  }
  assert.equal(C.build([]), C.BOM, 'empty input yields just the BOM');
});

/* ---------------- جدول پیشنهاد ---------------- */

const ROWS = [
  { name: 'مرمر کرم', brand: 'گهرفام', w: 60, h: 60, areaM2: 19.2, wastePct: 10, withWasteM2: 21.12,
    boxes: 15, tiles: 60, pricePerM2: 350000, pricePerBox: 504000, total: 7560000 },
  { name: 'سنگ طوسی', brand: 'حافظ', w: 60, h: 120, areaM2: 12, wastePct: 10, withWasteM2: 13.2,
    boxes: 10, tiles: 60, pricePerM2: 420000, pricePerBox: 604800, total: 6048000 },
];
const TOT = { boxes: 25, tiles: 120, subtotal: 13608000, discount: 0, discountPct: 0, vat: 0, vatPct: 0, grand: 13608000 };

test('quoteRows produces a header block, a table, and a total', () => {
  const rows = C.quoteRows(ROWS, TOT, { shop: 'کاشی سامان', client: 'آقای رضایی', number: 'Q-1', jalali: '1405/09/17' });
  const flat = rows.map(r => r.join('|'));
  assert.ok(flat.some(l => l.includes('کاشی سامان')), 'shop missing');
  assert.ok(flat.some(l => l.includes('آقای رضایی')), 'client missing');
  assert.ok(flat.some(l => l.includes('نام کاشی')), 'no table header');
  assert.ok(flat.some(l => l.includes('مبلغ نهایی')), 'no grand total row');
});

test('every tile gets exactly one data row', () => {
  const rows = C.quoteRows(ROWS, TOT, {});
  const dataRows = rows.filter(r => r[0] === 1 || r[0] === 2);
  assert.equal(dataRows.length, 2, `expected 2 data rows, got ${dataRows.length}`);
  assert.equal(dataRows[0][1], 'مرمر کرم');
  assert.equal(dataRows[1][1], 'سنگ طوسی');
});

test('the grand total equals the sum of the rows — the number that matters', () => {
  const csv = C.build(C.quoteRows(ROWS, TOT, {}), { bom: false });
  const lines = csv.trim().split('\n');
  const last = lines[lines.length - 1];
  assert.ok(last.includes(String(TOT.grand)), `grand total missing from: ${last}`);
  // و کنترل منفی: جمع ردیف‌ها باید با subtotal برابر باشد
  assert.equal(ROWS.reduce((s, r) => s + r.total, 0), TOT.subtotal);
});

test('dimensions render as 60×60, not undefined', () => {
  const rows = C.quoteRows(ROWS, TOT, {});
  const data = rows.find(r => r[0] === 1);
  assert.equal(data[3], '60×60');
  // کنترل منفی: کاشی بدون ابعاد نباید NaN بدهد
  const broken = C.quoteRows([{ name: 'x', total: 0 }], TOT, {});
  const bad = broken.find(r => r[0] === 1);
  assert.equal(bad[3], '0×0', `unexpected: ${bad[3]}`);
});

test('discount and VAT rows appear only when non-zero — negative control', () => {
  const plain = C.build(C.quoteRows(ROWS, TOT, {}), { bom: false });
  assert.ok(!plain.includes('تخفیف'), 'discount row appeared with 0 discount');
  assert.ok(!plain.includes('مالیات'), 'VAT row appeared with 0 VAT');

  const withBoth = C.build(C.quoteRows(ROWS, { ...TOT, discount: 1360800, discountPct: 10, vat: 1100000, vatPct: 9 }, {}), { bom: false });
  assert.ok(withBoth.includes('تخفیف'), 'discount row missing');
  assert.ok(withBoth.includes('مالیات'), 'VAT row missing');
  // تخفیف باید منفی نوشته شود تا در اکسل جمع درست بماند
  assert.ok(withBoth.includes('-1360800'), 'discount not negative');
});

test('quoteRows survives missing totals and rows', () => {
  for (const [r, t] of [[[], null], [null, null], [[], {}], [null, TOT]]) {
    assert.doesNotThrow(() => C.quoteRows(r, t, {}), `threw on ${JSON.stringify(r)}/${JSON.stringify(t)}`);
  }
});

/* ---------------- نام فایل ---------------- */

test('safeFileName strips characters that break Windows and Android', () => {
  assert.equal(C.safeFileName('پیشنهاد Q-1'), 'پیشنهاد-Q-1.csv');
  for (const bad of ['a/b', 'a\\b', 'a:b', 'a*b', 'a?b', 'a"b', 'a<b', 'a>b', 'a|b']) {
    assert.ok(!/[\/\\:*?"<>|]/.test(C.safeFileName(bad)), `unsafe name: ${C.safeFileName(bad)}`);
  }
});

test('safeFileName never returns an empty name — negative control', () => {
  for (const j of ['', null, undefined, '   ', '///']) {
    const n = C.safeFileName(j);
    assert.ok(n.length > 4, `empty-ish name: ${n}`);
    assert.match(n, /\.csv$/);
  }
});

test('safeFileName respects a custom extension', () => {
  assert.match(C.safeFileName('x', 'txt'), /\.txt$/);
});
