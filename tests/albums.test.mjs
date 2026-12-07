import test from 'node:test';
import assert from 'node:assert/strict';
import AL from '../lib/albums.js';

const imgs = (n, kb) => Array.from({ length: n }, () => ({ kb }));

test('albumStatus counts images and sizes correctly and reports head-room', () => {
  const st = AL.albumStatus(imgs(10, 100), { count: 20, sizeKB: 2000 });
  assert.equal(st.count, 10);
  assert.equal(st.sizeKB, 1000);
  assert.equal(st.over, false);
  assert.equal(st.room.count, 10);
  assert.equal(st.room.sizeKB, 1000);
  assert.equal(st.pctCount, 50);
  assert.equal(st.pctSize, 50);
});

test('albumStatus flags an over-full album by count', () => {
  const st = AL.albumStatus(imgs(151, 1), { count: 150, sizeKB: 999999 });
  assert.equal(st.overCount, true);
  assert.equal(st.overSize, false);
  assert.equal(st.over, true);
});

test('albumStatus flags an over-full album by size', () => {
  const st = AL.albumStatus(imgs(2, 3000), { count: 150, sizeKB: 5120 });
  assert.equal(st.overSize, true);
  assert.equal(st.overCount, false);
  assert.equal(st.over, true);
});

test('albumStatus treats an empty album as ok — negative control for a broken "always over" rule', () => {
  const st = AL.albumStatus([], null);
  assert.equal(st.count, 0);
  assert.equal(st.over, false);
  assert.equal(st.overCount, false);
  assert.equal(st.overSize, false);
  assert.ok(st.room.count > 0 && st.room.sizeKB > 0);
});

test('canAddImage allows an image that fits both count and size', () => {
  const r = AL.canAddImage(imgs(5, 100), 200, { count: 10, sizeKB: 2000 });
  assert.equal(r.ok, true);
  assert.equal(r.reason, null);
});

test('canAddImage refuses when the count cap is reached', () => {
  const r = AL.canAddImage(imgs(10, 10), 10, { count: 10, sizeKB: 99999 });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'count');
});

test('canAddImage refuses when the image alone exceeds remaining size', () => {
  const r = AL.canAddImage(imgs(1, 1900), 500, { count: 10, sizeKB: 2000 });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'size');
});

test('canAddImage does NOT block on size when the album is empty — negative control', () => {
  // آلبوم خالی نباید "پر" گزارش شود فقط چون عکس بزرگ است
  const r = AL.canAddImage([], 4000, { count: 10, sizeKB: 5120 });
  assert.equal(r.ok, true);
});

test('compressionPlan leaves small images untouched', () => {
  const p = AL.compressionPlan(800, 600, 120);
  assert.equal(p.needed, false);
});

test('compressionPlan shrinks large images and estimates under the target', () => {
  const p = AL.compressionPlan(4000, 3000, 3000);
  assert.equal(p.needed, true);
  assert.ok(p.maxEdge <= 1400, 'edge must respect the limit');
  assert.ok(p.quality <= 0.86 && p.quality >= 0.5, 'quality must stay sane');
  assert.ok(p.estimatedKB <= 260 * 1.6, `estimate too high: ${p.estimatedKB}`);
});

test('compressionPlan never upscales — negative control', () => {
  const p = AL.compressionPlan(300, 200, 500); // small pixels but over size budget
  assert.equal(p.needed, true);
  assert.ok(p.maxEdge <= 300, 'must not enlarge a small image');
});

test('safeImageName produces unique, filesystem-safe names', () => {
  // قرارداد: خروجی امن است و هرگز با فهرست موجود برخورد نمی‌کند (بازنویسی عکس ممنوع)
  const taken = new Set(['my-photo.jpg', 'my-photo-2.jpg']);
  const a = AL.safeImageName('My Photo.JPG', taken);
  assert.match(a, /^[a-z0-9\u0600-\u06FF-]+\.jpg$/, `unsafe name: ${a}`);
  assert.ok(!taken.has(a), 'must never reuse an existing filename');
  assert.notEqual(a, 'my-photo.jpg');

  const b = AL.safeImageName('عکس جدید', taken);
  assert.match(b, /\.jpg$/);
  assert.ok(!/[\/\\:*?"<>|]/.test(b), 'must not contain unsafe characters');
  assert.notEqual(AL.safeImageName('a b.png', ['a-b.jpg']), 'a-b.jpg');

  // و مهم‌تر: دو فایل مختلف با نام امن یکسان، دو نام متفاوت بگیرند
  assert.notEqual(AL.safeImageName('x y.jpg', ['x-y.jpg']), 'x-y.jpg');
});

test('safeImageName never returns a name already taken — negative control', () => {
  // اگر sanitizer هیچ کاری نکند، دو فایل مختلف می‌توانند یک نام بگیرند و همدیگر را
  // پاک کنند. این تست تضمین می‌کند برخورد هرگز رخ ندهد.
  const taken = new Set();
  const inputs = ['a b.jpg', 'a-b.jpg', 'a  b.png', 'A-B.JPG', 'a b (2).jpg'];
  for (const name of inputs) {
    const got = AL.safeImageName(name, taken);
    assert.ok(!taken.has(got), `name collision: ${got} (from ${name})`);
    taken.add(got);
  }
  assert.equal(taken.size, inputs.length, 'all five files must survive with distinct names');
});

test('DEFAULT_LIMITS are ordered so an album fits inside its brand', () => {
  assert.ok(AL.DEFAULT_LIMITS.album.count <= AL.DEFAULT_LIMITS.brand.count);
  assert.ok(AL.DEFAULT_LIMITS.album.sizeKB <= AL.DEFAULT_LIMITS.brand.sizeKB);
  // کنترل منفی: اگر این رابطه وارونه شود، طراحی سقف‌ها غلط است
  assert.ok(!(AL.DEFAULT_LIMITS.album.count > AL.DEFAULT_LIMITS.brand.count));
});
