import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Q = require('../lib/quote.js');

const TILE = { id: 't1', name: 'مرمر کرم', brand: 'گهرفام', w: 60, h: 60, perBox: 4, boxM2: 1.44, priceM2: 350000 };

/* ---------------- ردیف ---------------- */

test('a normal row computes boxes by ceiling, never a fraction', () => {
  const r = Q.row(TILE, 10, { wastePct: 10 });
  // ۱۰ متر + ۱۰٪ = ۱۱ متر؛ ۱۱ / ۱٫۴۴ = ۷٫۶۴ → ۸ کارتن
  assert.equal(r.withWasteM2, 11);
  assert.equal(r.boxes, 8, 'must round UP to a whole box');
  assert.equal(r.tiles, 32, '4 per box × 8 boxes');
  assert.equal(r.m2PerBox, 1.44);
  assert.equal(r.areaM2, 10);
});

test('boxes are always whole — negative control on Math.ceil', () => {
  /* اگر از Math.round استفاده شود، ۱٫۲ کارتن به ۱ تبدیل می‌شود و
   * مشتری کاشی کم می‌آورد. این تست دقیقاً همان را می‌گیرد. */
  for (const m2 of [1.44, 1.45, 2.0, 2.87]) {
    const r = Q.row(TILE, m2, { wastePct: 0 });
    assert.ok(Number.isInteger(r.boxes), `fractional boxes: ${r.boxes} for ${m2}m2`);
    assert.ok(r.boxes * 1.44 >= m2 - 1e-9, `under-ordered: ${r.boxes} boxes for ${m2}m2`);
  }
  // و کوچک‌ترین مقدار باید ۱ کارتن بدهد، نه ۰
  assert.equal(Q.row(TILE, 0.1, { wastePct: 0 }).boxes, 1);
});

test('an explicit box count wins over the calculation', () => {
  const r = Q.row(TILE, 10, { wastePct: 10, boxesOverride: 5 });
  assert.equal(r.boxes, 5, 'seller said 5, respect it');
  // کنترل منفی: بدون override همان محاسبه باید بماند
  assert.equal(Q.row(TILE, 10, { wastePct: 10 }).boxes, 8);
});

test('waste is clamped so a typo cannot inflate the quote', () => {
  const sane = Q.row(TILE, 10, { wastePct: 10 });
  const crazy = Q.row(TILE, 10, { wastePct: 500 });
  assert.ok(crazy.withWasteM2 <= 10 * 1.6, `waste not clamped: ${crazy.withWasteM2}`);
  assert.ok(sane.withWasteM2 < crazy.withWasteM2 || sane.withWasteM2 === crazy.withWasteM2);
  // درصد منفی هم نباید سطح را کم کند
  const neg = Q.row(TILE, 10, { wastePct: -50 });
  assert.ok(neg.withWasteM2 >= 10, 'negative waste shrank the area');
});

test('price is computed from whole boxes, not raw area', () => {
  const r = Q.row(TILE, 10, { wastePct: 10 });
  // ۸ کارتن × (۳۵۰٬۰۰۰ × ۱٫۴۴) = ۸ × ۵۰۴٬۰۰۰
  assert.equal(r.pricePerBox, 504000);
  assert.equal(r.total, 8 * 504000);
});

test('a tile without a price yields zero, not NaN — negative control', () => {
  const r = Q.row({ ...TILE, priceM2: 0 }, 10, { wastePct: 10 });
  assert.equal(r.total, 0);
  assert.equal(r.pricePerM2, 0);
  // و کاشی با priceM2 ناموجود (فیلد غایب)
  const r2 = Q.row({ id: 'x', name: 'x', boxM2: 1.44 }, 10);
  assert.equal(r2.total, 0);
  assert.ok(Number.isFinite(r2.total));
});

test('a zero-area row does not produce Infinity or NaN', () => {
  const r = Q.row(TILE, 0);
  assert.equal(r.boxes, 0);
  assert.equal(r.total, 0);
  assert.ok(Number.isFinite(r.withWasteM2));
});

test('boxM2 of zero does not divide by zero', () => {
  const r = Q.row({ ...TILE, boxM2: 0 }, 10);
  assert.ok(Number.isFinite(r.boxes), `boxes = ${r.boxes}`);
  assert.ok(r.boxes > 0, 'should still order something');
});

test('junk tile and area never throw', () => {
  for (const t of [null, undefined, {}, 'x']) {
    assert.doesNotThrow(() => Q.row(t, 10), `threw on ${String(t)}`);
  }
  for (const a of [null, undefined, NaN, 'abc', -5]) {
    assert.doesNotThrow(() => Q.row(TILE, a), `threw on area ${String(a)}`);
  }
});

/* ---------------- جمع کل ---------------- */

test('totals sum every column', () => {
  const rows = [
    Q.row(TILE, 10, { wastePct: 10 }),
    Q.row({ ...TILE, id: 't2', boxM2: 1.0, priceM2: 200000, perBox: 2 }, 5, { wastePct: 10 }),
  ];
  const t = Q.totals(rows);
  assert.equal(t.rows, 2);
  assert.equal(t.areaM2, 15);
  assert.equal(t.withWasteM2, 16.5);
  assert.equal(t.boxes, 8 + 6);
  assert.equal(t.subtotal, rows[0].total + rows[1].total);
  assert.equal(t.grand, t.subtotal, 'no discount, no vat by default');
});

test('discount reduces the total and is clamped to 0..100', () => {
  const rows = [Q.row(TILE, 10, { wastePct: 10 })];
  const sub = Q.totals(rows).subtotal;
  const d10 = Q.totals(rows, { discountPct: 10 });
  assert.equal(d10.discount, Math.round(sub * 0.10));
  assert.equal(d10.grand, sub - d10.discount);
  // کنترل منفی: تخفیف بیش از ۱۰۰٪ نباید مبلغ منفی بدهد
  const d200 = Q.totals(rows, { discountPct: 200 });
  assert.ok(d200.grand >= 0, `negative grand: ${d200.grand}`);
  assert.equal(d200.discount, sub);
});

test('VAT is off by default and applies after discount', () => {
  const rows = [Q.row(TILE, 10, { wastePct: 10 })];
  assert.equal(Q.totals(rows).vat, 0, 'VAT must be opt-in');
  const withVat = Q.totals(rows, { discountPct: 10, vatPct: 9 });
  const sub = Q.totals(rows).subtotal;
  const afterDiscount = sub - Math.round(sub * 0.10);
  assert.equal(withVat.vat, Math.round(afterDiscount * 0.09), 'VAT must follow the discount');
  assert.equal(withVat.grand, afterDiscount + withVat.vat);
});

test('empty or junk rows total to zero, not NaN', () => {
  for (const r of [[], null, undefined, [null], [{}]]) {
    const t = Q.totals(r);
    assert.equal(t.grand, 0, `grand for ${JSON.stringify(r)}`);
    assert.ok(Number.isFinite(t.subtotal));
  }
});

/* ---------------- قالب‌بندی ---------------- */

test('money uses Persian thousands separator', () => {
  /* money عمداً ارقام لاتین می‌دهد تا با faNum ترکیب شود (لایه‌بندی مسئولیت) */
  assert.equal(Q.money(1000), '1٬000');
  assert.equal(Q.faNum(Q.money(1000)), '۱٬۰۰۰', 'combined they read Persian');
  assert.equal(Q.money(0), '0');
  assert.equal(Q.money(999), '999');
  assert.equal(Q.money(1000000), '1٬000٬000');
  assert.equal(Q.money(-1500), '-1٬500');
  assert.equal(Q.money(null), '0', 'junk must read as zero');
  assert.equal(Q.money(NaN), '0');
});

test('money rounds rather than printing decimals', () => {
  assert.equal(Q.money(1234.56), '1٬235');
  assert.equal(Q.money(0.4), '0');
});

test('faNum converts digits but keeps separators', () => {
  assert.equal(Q.faNum('12٬345'), '۱۲٬۳۴۵');
  assert.equal(Q.faNum(''), '');
  assert.equal(Q.faNum(null), '');
});

/* ---------------- اعتبارسنجی ---------------- */

test('validate accepts a complete quote', () => {
  const rows = [Q.row(TILE, 10, { wastePct: 10 })];
  const v = Q.validate(rows, Q.totals(rows));
  assert.equal(v.ok, true, v.problems.join('; '));
});

test('validate blocks a quote with zero boxes — negative control', () => {
  const broken = [{ ...Q.row(TILE, 10), boxes: 0 }];
  const v = Q.validate(broken, Q.totals(broken));
  assert.equal(v.ok, false);
  assert.ok(v.problems.some(p => /صفر/.test(p)), `unhelpful: ${v.problems}`);
});

test('validate blocks an empty quote and reports why', () => {
  for (const r of [[], null]) {
    const v = Q.validate(r, Q.totals(r));
    assert.equal(v.ok, false);
    assert.ok(v.problems.length > 0, 'must explain the problem');
  }
});

test('validate names the offending row, not just "error"', () => {
  const rows = [Q.row(TILE, 10), { ...Q.row(TILE, 5), name: 'کاشی مشکل‌دار', boxes: 0 }];
  const v = Q.validate(rows, Q.totals(rows));
  assert.equal(v.ok, false);
  assert.ok(v.problems.some(p => p.includes('کاشی مشکل‌دار')), `row not named: ${v.problems}`);
});

/* ---------------- شماره و تاریخ ---------------- */

test('quoteNumber is readable and sortable', () => {
  const n = Q.quoteNumber(new Date(2026, 11, 7, 9, 5));
  assert.equal(n, 'Q-20261207-0905');
  assert.match(n, /^Q-\d{8}-\d{4}$/);
});

test('quoteNumber tolerates a bad date', () => {
  assert.match(Q.quoteNumber(null), /^Q-\d{8}-\d{4}$/);
  assert.match(Q.quoteNumber(new Date('nonsense')), /^Q-\d{8}-\d{4}$/);
});

test('toJalali converts known dates correctly — the risky one', () => {
  // نوروز ۱۴۰۴ = ۲۰ مارس ۲۰۲۵
  assert.deepEqual(
    [Q.toJalali(new Date(2025, 2, 20)).y, Q.toJalali(new Date(2025, 2, 20)).m, Q.toJalali(new Date(2025, 2, 20)).d],
    [1404, 1, 1], 'Nowruz 1404 must be 1404/01/01'
  );
  // ۲۱ مارس ۲۰۲۴ = ۲ فروردین ۱۴۰۳
  const d2 = Q.toJalali(new Date(2024, 2, 21));
  assert.deepEqual([d2.y, d2.m, d2.d], [1403, 1, 2]);
  // کنترل منفی: ۱ ژانویه باید در دی/اسفند ۱۴۰۳ باشد، نه ۱۴۰۴
  const jan = Q.toJalali(new Date(2025, 0, 1));
  assert.equal(jan.y, 1403, `Jan 2025 must be 1403, got ${jan.y}`);
});

test('toJalali formats with zero padding', () => {
  const t = Q.toJalali(new Date(2025, 2, 20));
  assert.equal(t.text, '1404/01/01');
  assert.match(t.text, /^\d{4}\/\d{2}\/\d{2}$/);
});
