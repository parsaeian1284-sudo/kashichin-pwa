import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const U = require('../lib/roomupload.js');

/* ---------------- مساحت ---------------- */

test('polygonArea matches known shapes', () => {
  const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
  assert.equal(U.polygonArea(sq), 1);
  assert.equal(U.polygonArea([[0, 0], [2, 0], [2, 2], [0, 2]]), 4);
  // مثلث نصف مستطیل است
  assert.equal(U.polygonArea([[0, 0], [2, 0], [0, 2]]), 2);
  // کنترل منفی: ترتیب ساعتگرد و پادساعتگرد باید همان مساحت بدهند
  assert.equal(U.polygonArea(sq), U.polygonArea([...sq].reverse()));
  // و نقاط تباه نباید NaN بدهند
  for (const junk of [null, [], [[0, 0]], [[0, 0], [1, 1]], undefined]) {
    assert.equal(U.polygonArea(junk), 0, `junk ${JSON.stringify(junk)}`);
  }
});

/* ---------------- محدب بودن ---------------- */

test('isConvexQuad accepts a real quad and rejects a crossed one', () => {
  const good = [[0, 0], [1, 0], [1, 1], [0, 1]];
  assert.equal(U.isConvexQuad(good), true);
  // کنترل منفی: این همان چهار نقطه با ترتیب ضربدری (TL, BR, TR, BL) است
  const crossed = [[0, 0], [1, 1], [1, 0], [0, 1]];
  assert.equal(U.isConvexQuad(crossed), false, 'crossed quad must be rejected');
});

test('isConvexQuad rejects wrong length, NaN, and degenerate shapes', () => {
  assert.equal(U.isConvexQuad([[0, 0], [1, 0], [1, 1]]), false, 'triangle');
  assert.equal(U.isConvexQuad([[0, 0], [1, 0], [1, 1], [0, 1], [2, 2]]), false, '5 points');
  assert.equal(U.isConvexQuad(null), false);
  assert.equal(U.isConvexQuad([[0, 0], [1, 0], [1, 1], [NaN, 1]]), false);
  // همه روی یک خط → مساحت صفر
  assert.equal(U.isConvexQuad([[0, 0], [0.5, 0], [0.6, 0], [1, 0]]), false);
});

/* ---------------- مرتب‌سازی ---------------- */

test('orderQuad returns a clockwise quad starting top-left — whatever the click order', () => {
  const canonical = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const shuffled = [
    [[0, 0], [1, 0], [1, 1], [0, 1]],
    [[1, 1], [0, 1], [0, 0], [1, 0]],
    [[1, 0], [1, 1], [0, 1], [0, 0]],
    [[0, 1], [0, 0], [1, 0], [1, 1]],
  ];
  for (const pts of shuffled) {
    const out = U.orderQuad(pts);
    assert.deepEqual(out, canonical, `failed for order ${JSON.stringify(pts)}`);
  }
});

test('orderQuad starts at the top-left corner, not just any corner', () => {
  // نقطهٔ (0.1, 0.1) بالا-چپ است و باید اول بیاید
  const out = U.orderQuad([[0.9, 0.8], [0.1, 0.1], [0.9, 0.1], [0.1, 0.8]]);
  assert.deepEqual(out[0], [0.1, 0.1]);
});

test('orderQuad is a no-op on already-ordered input — negative control', () => {
  const q = [[0, 0], [1, 0], [1, 1], [0, 1]];
  assert.deepEqual(U.orderQuad(q), q);
  assert.deepEqual(U.orderQuad(q), U.orderQuad(q), 'must be idempotent');
});

/* ---------------- اعتبارسنجی ---------------- */

test('validateQuad accepts a normal selection', () => {
  const r = U.validateQuad([[0.1, 0.5], [0.9, 0.5], [0.95, 0.95], [0.05, 0.95]]);
  assert.equal(r.ok, true, r.reason);
  assert.ok(r.areaPct > 2);
  assert.equal(r.quad.length, 4);
});

test('validateQuad rejects a tiny selection — the common user mistake', () => {
  // کاربر فقط کلیک می‌کند و گوشه‌ها تقریباً روی هم می‌افتند
  const r = U.validateQuad([[0.5, 0.5], [0.501, 0.5], [0.501, 0.501], [0.5, 0.501]]);
  assert.equal(r.ok, false);
  assert.match(r.reason, /کوچک/);
});

test('validateQuad REPAIRS crossed click order instead of rejecting it', () => {
  /* کاربر گوشه‌ها را به هر ترتیبی کلیک می‌کند. رد کردنش آزاردهنده است؛
   * orderQuad ترتیب را درست می‌کند. مهم این است که خروجی محدب و مرتب باشد
   * — نه اینکه ورودی «خوب» بوده باشد. */
  const r = U.validateQuad([[0.1, 0.1], [0.9, 0.9], [0.9, 0.1], [0.1, 0.9]]);
  assert.equal(r.ok, true, 'crossed input should be repaired, not rejected');
  assert.equal(U.isConvexQuad(r.quad), true, 'repaired quad must be convex');
  // و ترتیب باید ساعتگرد از بالا-چپ باشد
  assert.deepEqual(r.quad[0], [0.1, 0.1]);
  assert.deepEqual(r.quad[1], [0.9, 0.1]);
  // کنترل منفی: اگر orderQuad بی‌اثر باشد، مساحت غلط یا چهارگوش غیرمحدب می‌دهد
  assert.ok(Math.abs(r.areaPct - 64) < 1e-9, `area wrong: ${r.areaPct}`);
});

test('validateQuad survives junk without throwing', () => {
  for (const junk of [null, undefined, [], [[0, 0]], 'abc', 42]) {
    const r = U.validateQuad(junk);
    assert.equal(r.ok, false, `${JSON.stringify(junk)} must not pass`);
    assert.equal(typeof r.reason, 'string');
    assert.ok(r.reason.length > 0, 'must explain why');
  }
});

test('validateQuad threshold is respected at the boundary', () => {
  // مربع ۰.۱×۰.۱ = ۱٪ از تصویر
  const onePct = [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2], [0.1, 0.2]];
  assert.equal(U.validateQuad(onePct, 2).ok, false, '1% must fail a 2% rule');
  assert.equal(U.validateQuad(onePct, 0.5).ok, true, '1% must pass a 0.5% rule');
});

/* ---------------- اندازهٔ عکس ---------------- */

test('fitRoomSize shrinks only when needed — negative control on upscaling', () => {
  assert.deepEqual(U.fitRoomSize(4000, 3000, 1600), { w: 1600, h: 1200, scale: 0.4 });
  // عکس کوچک نباید بزرگ شود (بزرگ‌کردن فقط حافظه می‌خورد و کیفیت نمی‌دهد)
  assert.deepEqual(U.fitRoomSize(800, 600, 1600), { w: 800, h: 600, scale: 1 });
  assert.deepEqual(U.fitRoomSize(1600, 1200, 1600), { w: 1600, h: 1200, scale: 1 }, 'exact fit untouched');
});

test('fitRoomSize preserves aspect ratio and never returns zero', () => {
  const r = U.fitRoomSize(4000, 1000, 1000);
  assert.equal(r.w, 1000);
  assert.equal(r.h, 250);
  const tiny = U.fitRoomSize(0, 0, 1600);
  assert.ok(tiny.w >= 1 && tiny.h >= 1, 'zero input must not divide by zero');
  const tall = U.fitRoomSize(500, 4000, 1000);
  assert.equal(tall.h, 1000);
  assert.equal(tall.w, 125);
});

/* ---------------- حدس اندازهٔ فضا ---------------- */

test('guessRoomDims returns sane centimetres for a normal quad', () => {
  const q = [[0.1, 0.5], [0.9, 0.5], [0.95, 0.95], [0.05, 0.95]];
  const d = U.guessRoomDims(q, 400);
  assert.equal(d.W, 400);
  assert.ok(d.L >= 120 && d.L <= 1200, `depth out of range: ${d.L}`);
  assert.equal(d.wallH, 260);
  // کنترل منفی: اگر عمق با عرض برابر شود، اتاق «مربع» شده و پرسپکتیو نادیده گرفته
  assert.notEqual(d.L, d.W);
});

test('guessRoomDims clamps extreme aspect ratios', () => {
  // چهارگوش بسیار کشیده → عمق نباید از بازه بیرون بزند
  const stretched = [[0.45, 0.45], [0.55, 0.45], [0.55, 0.99], [0.45, 0.99]];
  const d = U.guessRoomDims(stretched, 350);
  assert.ok(d.L <= 1200 && d.L >= 120, `unclamped depth: ${d.L}`);
  assert.equal(U.guessRoomDims(null), null);
  assert.equal(U.guessRoomDims([[0, 0], [0, 0], [0, 0], [0, 0]]), null, 'degenerate → null');
});

/* ---------------- کلید ---------------- */

test('safeKey produces storage-safe keys', () => {
  assert.equal(U.safeKey('My Room 1'), 'my-room-1');
  assert.equal(U.safeKey('اتاق پذیرایی'), 'room', 'non-latin → fallback, not empty');
  assert.equal(U.safeKey(''), 'room');
  assert.equal(U.safeKey(null), 'room');
  // کنترل منفی: هیچ کاراکتر خطرناکی نباید رد شود
  for (const s of ['../etc/passwd', 'a b\tc', '"quo"', 'emoji😀']) {
    assert.match(U.safeKey(s), /^[a-z0-9_-]*$/, `unsafe key from ${s}`);
  }
});

test('limits are exported and sane', () => {
  assert.ok(U.MAX_ROOMS > 0 && U.MAX_ROOMS <= 20);
  assert.ok(U.MAX_ROOM_KB > 100 && U.MAX_ROOM_KB < 5120);
});

/* ---------------- v2.17: چند تکه ---------------- */

const Q1 = [[0.1, 0.1], [0.4, 0.1], [0.4, 0.4], [0.1, 0.4]];
const Q2 = [[0.6, 0.6], [0.9, 0.6], [0.9, 0.9], [0.6, 0.9]];

test('isQuadList tells a single quad from a list of quads', () => {
  assert.equal(U.isQuadList(Q1), false, 'single quad is not a list');
  assert.equal(U.isQuadList([Q1, Q2]), true, 'pair is a list');
  // کنترل منفی: ورودی‌های تباه نباید «فهرست» شمرده شوند
  for (const junk of [null, undefined, [], [null], [[1, 2]], 'abc', 5]) {
    assert.equal(U.isQuadList(junk), false, `junk ${JSON.stringify(junk)}`);
  }
});

test('unionQuads always returns a list, whatever it is given', () => {
  assert.deepEqual(U.unionQuads(Q1), [Q1]);
  assert.deepEqual(U.unionQuads([Q1, Q2]), [Q1, Q2]);
  assert.deepEqual(U.unionQuads(null), []);
});

test('the FIRST piece stays a bare quad — backward compatibility', () => {
  /* اگر اولین تکه هم به شکل فهرست ذخیره شود، اتاق‌های ذخیره‌شدهٔ
   * نسخهٔ ۲.۱۶ با کد جدید نمی‌خوانند. این قرارداد نباید بشکند. */
  const one = U.addPiece(null, Q1);
  assert.equal(U.isQuadList(one), false, 'single piece must stay a plain quad');
  assert.deepEqual(one, Q1);
});

test('adding a second piece produces a list', () => {
  const two = U.addPiece(U.addPiece(null, Q1), Q2);
  assert.equal(U.isQuadList(two), true);
  assert.equal(two.length, 2);
  assert.deepEqual(two[0], Q1);
  assert.deepEqual(two[1], Q2);
});

test('removing pieces shrinks back to a bare quad', () => {
  const two = [Q1, Q2];
  const one = U.removePiece(two, 0);
  assert.equal(U.isQuadList(one), false, 'one left → bare quad again');
  assert.deepEqual(one, Q2);
  // حذف آخرین تکه → null
  assert.equal(U.removePiece([Q1], 0), null);
  // کنترل منفی: ایندکس نامعتبر نباید چیزی را نابود کند
  assert.deepEqual(U.removePiece(two, 99), two);
  assert.deepEqual(U.removePiece(two, -1), two);
});

test('quadsOverlap flags a self-overlap and clears far pieces — negative control', () => {
  assert.equal(U.quadsOverlap(Q1, Q1), true, 'a quad overlaps itself');
  assert.equal(U.quadsOverlap(Q1, Q2), false, 'distant pieces do not overlap');
  // دو تکه روی هم
  const shift = Q1.map(p => [p[0] + 0.03, p[1] + 0.03]);
  assert.equal(U.quadsOverlap(Q1, shift), true, 'near-identical pieces must flag');
  assert.equal(U.quadsOverlap(null, Q1), false);
  assert.equal(U.quadsOverlap(Q1, [[0, 0]]), false, 'malformed input is not an overlap');
});

test('validateAll checks every piece and names the broken one', () => {
  const ok = U.validateAll([Q1, Q2]);
  assert.equal(ok.ok, true, ok.reason);
  assert.equal(ok.quads.length, 2);

  // تکهٔ دوم خراب (خیلی کوچک) → پیام باید شمارهٔ تکه را بگوید
  const tiny = [[0.5, 0.5], [0.501, 0.5], [0.501, 0.501], [0.5, 0.501]];
  const bad = U.validateAll([Q1, tiny]);
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /تکهٔ 2/, `unhelpful message: ${bad.reason}`);

  // کنترل منفی: فهرست خالی «معتبر» نیست
  assert.equal(U.validateAll([]).ok, false);
  assert.equal(U.validateAll(null).ok, false);
});
