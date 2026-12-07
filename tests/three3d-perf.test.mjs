import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

/* کد app.js را نمی‌توان import کرد (به DOM نیاز دارد)، پس بدنهٔ توابع خالص را
 * با شمارش آکولاد بیرون می‌کشم و در یک سندباکس با stub اجرا می‌کنم.
 * این کار عمداً روی *متن واقعی app.js* است، نه یک کپی — اگر روزی کسی
 * تابع را از app.js حذف کند، تست می‌شکند. */
function extract(startMarker) {
  const i = SRC.indexOf(startMarker);
  assert.ok(i >= 0, `not found in app.js: ${startMarker}`);
  const open = SRC.indexOf('{', i);
  let depth = 0;
  for (let j = open; j < SRC.length; j++) {
    if (SRC[j] === '{') depth++;
    else if (SRC[j] === '}') { depth--; if (depth === 0) return SRC.slice(i, j + 1); }
  }
  throw new Error('unbalanced braces for ' + startMarker);
}

function sandbox(extraBody, overrides = {}) {
  const body = [
    extract('const _texCache ='),
    extract('function pixelRatioFor('),
    extract('function texCacheKey('),
    extract('function cachedTex('),
    extract('function cachedWallTex('),
    ...extraBody,
  ].join('\n');
  const window = { devicePixelRatio: overrides.dpr ?? 3 };
  const THREE = { CanvasTexture: class { constructor(c) { this.image = c; this.disposed = 0; } dispose() { this.disposed++; } } };
  const R3 = { maxAniso: 4 };
  const makeTex = (cv) => { const t = new THREE.CanvasTexture(cv); t.kind = 'made'; return t; };
  let built = 0;
  const surfaceCanvas = (t, w, h, o, g, img, opt) => { built++; return { id: 'surf' + built, w, h }; };
  const wallSurfaceCanvas = (a, b, w, h, s) => { built++; return { id: 'wall' + built, w, h, s }; };
  const fn = new Function('window', 'THREE', 'R3', 'makeTex', 'surfaceCanvas', 'wallSurfaceCanvas', '_built',
    body + '\nreturn { pixelRatioFor, texCacheKey, cachedTex, cachedWallTex, _texCache, _texCacheLimit };');
  const api = fn(window, THREE, R3, makeTex, surfaceCanvas, wallSurfaceCanvas, () => built);
  api.builtCount = () => built;
  return api;
}

test('pixelRatioFor caps DPR on small screens and never exceeds device DPR', () => {
  const s = sandbox([]);
  // موبایل ۳۶۰px با DPR ۳ → ۱٫۵ (نه ۳)
  assert.equal(s.pixelRatioFor(360), 1.5);
  assert.equal(s.pixelRatioFor(399), 1.5);
  assert.equal(s.pixelRatioFor(400), 1.75);
  assert.equal(s.pixelRatioFor(899), 1.75);
  assert.equal(s.pixelRatioFor(900), 2);
  // کنترل منفی: روی صفحهٔ ۴K با DPR ۱ باید ۱ باشد، نه ۲
  const low = sandbox([], { dpr: 1 });
  assert.equal(low.pixelRatioFor(1600), 1, 'cap must never raise the ratio above the device DPR');
  const mid = sandbox([], { dpr: 1.25 });
  assert.equal(mid.pixelRatioFor(360), 1.25);
  // ورودی نامعتبر نباید NaN بدهد
  assert.equal(s.pixelRatioFor(undefined), 1.5);
  assert.equal(s.pixelRatioFor('abc'), 1.5);
});

test('cachedTex returns the same texture on a cache hit and does not rebuild the surface', () => {
  const s = sandbox([]);
  const tile = { id: 'k1', w: 60, h: 60 };
  const img = { naturalWidth: 800 };
  const a = s.cachedTex('floor', tile, 300, 400, 0, 2, img, null);
  const buildsAfterFirst = s.builtCount();
  const b = s.cachedTex('floor', tile, 300, 400, 0, 2, img, null);
  assert.equal(a, b, 'same inputs must return the cached texture');
  assert.equal(s.builtCount(), buildsAfterFirst, 'cache hit must not call surfaceCanvas again');
  // کنترل منفی: تغییر ضخامت بند باید بافت تازه بسازد
  const c = s.cachedTex('floor', tile, 300, 400, 0, 5, img, null);
  assert.notEqual(a, c, 'different grout width must miss the cache');
  assert.equal(s.builtCount(), buildsAfterFirst + 1);
  // کنترل منفی دوم: همان کاشی با ابعاد مختلف سطح
  const d = s.cachedTex('floor', tile, 300, 500, 0, 2, img, null);
  assert.notEqual(a, d, 'different surface size must miss the cache');
});

test('texture cache is bounded, evicts oldest and disposes it', () => {
  const s = sandbox([]);
  const tile = { id: 'k2', w: 60, h: 60 };
  const img = { naturalWidth: 800 };
  const first = s.cachedTex('floor', tile, 100, 100, 0, 2, img, null);
  for (let i = 0; i < s._texCacheLimit; i++) {
    s.cachedTex('wall', tile, 200 + i, 100, 0, 2, img, null);
  }
  assert.ok(s._texCache.size <= s._texCacheLimit + 1, `cache grew to ${s._texCache.size}`);
  assert.ok(s._texCache.size <= s._texCacheLimit, 'cache must stay within its limit');
  assert.equal(first.disposed, 1, 'oldest texture must be disposed on eviction');
  assert.ok(![...s._texCache.values()].includes(first), 'evicted texture must be gone from the map');
});

test('cachedWallTex caches by split height and uses the wall builder', () => {
  const s = sandbox([]);
  const low = { id: 'low' }, top = { id: 'top' };
  const a = s.cachedWallTex(low, top, 400, 240, 90, 0, 2, null, null);
  const n = s.builtCount();
  const b = s.cachedWallTex(low, top, 400, 240, 90, 0, 2, null, null);
  assert.equal(a, b);
  assert.equal(s.builtCount(), n, 'wall cache hit must not rebuild');
  const c = s.cachedWallTex(low, top, 400, 240, 120, 0, 2, null, null);
  assert.notEqual(a, c, 'different split height must miss');
});

test('size3D skips redundant resize work (no setSize when width/height unchanged)', () => {
  const i = SRC.indexOf('function size3D(');
  assert.ok(i > 0, 'size3D must exist');
  const start = SRC.indexOf('{', i);
  let depth = 0, end = start;
  for (let j = start; j < SRC.length; j++) {
    if (SRC[j] === '{') depth++;
    else if (SRC[j] === '}') { depth--; if (depth === 0) { end = j + 1; break; } }
  }
  const body = SRC.slice(i, end);
  assert.match(body, /_lastW/, 'size3D must remember the last width');
  assert.match(body, /_lastH/, 'size3D must remember the last height');
  assert.match(body, /setPixelRatio\(pixelRatioFor\(/, 'size3D must use the capped pixel ratio');
  assert.doesNotMatch(body, /setPixelRatio\(\s*2\s*\)/, 'hardcoded 2x ratio must be gone');
});

test('surface canvases are cached in buildRoom3D, not rebuilt inline', () => {
  const i = SRC.indexOf('function buildRoom3D(');
  const seg = SRC.slice(i, SRC.indexOf('function ', i + 40));
  assert.ok(seg.length > 500, 'buildRoom3D body looks too short');
  assert.ok(!/surfaceCanvas\(/.test(seg.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n')),
    'buildRoom3D should go through cachedTex/cachedWallTex, not call surfaceCanvas directly');
  assert.match(seg, /cachedTex\(/, 'buildRoom3D must use cachedTex');
});
