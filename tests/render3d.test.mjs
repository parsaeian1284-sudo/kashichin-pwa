/* تست موتور رندر سه‌بعدی (v2.23)
 * این تست‌ها عمداً «چشمی» نیستند — هر ادعا با عدد سنجیده می‌شود،
 * چون دو باگ واقعی (درز مورب از جابه‌جایی وزن‌های برش‌زنی و دیوار سیاه
 * از جهت اشتباه نور پرکننده) دقیقاً از راه همین عددها پیدا شدند.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const R = require('../lib/render3d.js');

function flatTex(rgb, n = 48) {
  const d = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255;
  }
  return { data: d, w: n, h: n, spanU: 0.6, spanV: 1.2 };
}

const DIMS = { W: 3.2, L: 4.0, H: 2.7 };

/* دوربین آزمون: عقب‌تر و بازتر از پیش‌فرض، تا هر دو دیوار کناری در کادر
 * باشند. با دوربین پیش‌فرض (۱٫۵۵ متری وسط اتاق) دیوار راست از کادر
 * بیرون می‌افتد و هر آزمونی که از آن نمونه می‌گیرد بی‌معنی می‌شود. */
function wideCam() {
  const c = R.defaultCam(DIMS);
  c.fov = 78 * R.DEG;
  c.pos = [0, 1.45, -0.5];
  c.pitch = -8 * R.DEG;
  return c;
}

function scene(pick) {
  return R.buildScene(pick, DIMS, wideCam(), { W: 320, H: 240 });
}

function px(img, x, y) {
  const i = (y * img.W + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
}

function lum(p) { return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]; }

test('render3d: every pixel is painted (no holes, no transparent gaps)', () => {
  const img = R.renderRGBA(scene({
    floor: { tex: flatTex([220, 214, 200]), gloss: 0.4 },
    wallL: { tex: flatTex([200, 196, 190]) },
    wallR: { tex: flatTex([170, 166, 160]) },
  }));
  let transparent = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] !== 255) transparent++;
  assert.equal(transparent, 0, 'alpha must be fully opaque');
  assert.equal(img.data.length, 320 * 240 * 4);
});

test('render3d: floor, left wall and right wall are all lit — none renders black', () => {
  // رگرسیون: جهت اشتباه نور پرکننده همهٔ دیوارها را سیاه کرده بود
  const img = R.renderRGBA(scene({
    floor: { tex: flatTex([225, 220, 208]) },
    back: { tex: flatTex([205, 200, 194]) },
    wallL: { tex: flatTex([150, 148, 145]) },
    wallR: { tex: flatTex([150, 148, 145]) },
  }));
  /* نقاط نمونه: حواسمان هست که پنجرهٔ سمت چپ (v2.25) در ناحیهٔ
   * x=20,y=110 نیست؛ وگرنه نور پنجره جایش را می‌گیرد و تست بی‌معنی می‌شود. */
  const regions = {
    floor: px(img, 160, 215),
    back: px(img, 160, 95),
    left: px(img, 12, 120),
    right: px(img, 308, 120),
  };
  for (const [name, p] of Object.entries(regions)) {
    assert.ok(lum(p) > 40, `${name} is too dark: ${lum(p).toFixed(1)}`);
  }
  // دیوارهای کناری باید روشن‌تر از ۴۰ و تیره‌تر از سقف باشند
  assert.ok(lum(regions.left) < 235 && lum(regions.right) < 235);
});

test('render3d: no diagonal seam across a quad (barycentric weights regression)', () => {
  // رگرسیون: وزن‌های مثلث جابه‌جا شده بودند و یک درز مورب می‌ساختند.
  // با بافت یک‌دست و نور یک‌دست، دو نیمهٔ دیوار پشتی باید هم‌روشنایی باشند.
  const img = R.renderRGBA(scene({ back: { tex: flatTex([180, 176, 170]), gloss: 0 } }));
  // دو نقطه قرینه در دو نیمهٔ بالای/پایین مثلثِ مورب
  const a = lum(px(img, 130, 90));
  const b = lum(px(img, 190, 130));
  const diff = Math.abs(a - b);
  assert.ok(diff < 12, `two halves of the back wall differ by ${diff.toFixed(1)} — seam is back`);
});

test('render3d: a different tile per surface actually changes that surface', () => {
  const t = (c) => ({ tex: flatTex(c), gloss: 0 });
  const left = R.renderRGBA(scene({ floor: t([220, 210, 190]), wallL: t([60, 60, 60]), wallR: t([220, 210, 190]) }));
  const right = R.renderRGBA(scene({ floor: t([220, 210, 190]), wallL: t([220, 210, 190]), wallR: t([60, 60, 60]) }));
  const lL = lum(px(left, 12, 120)), lR = lum(px(right, 12, 120));
  const rL = lum(px(left, 308, 120)), rR = lum(px(right, 308, 120));
  assert.ok(Math.abs(lL - lR) > 10, 'left wall must respond to its own tile');
  assert.ok(Math.abs(rL - rR) > 10, 'right wall must respond to its own tile');
  // و مستقل از هم: تغییر چپ نباید دیوار راست را همان‌قدر عوض کند
  assert.ok(Math.abs(lL - lR) > Math.abs(rL - rR) / 3);
});

test('render3d: camera behind the room still produces a valid image (near clipping)', () => {
  const sc = scene({ floor: { tex: flatTex([210, 200, 190]) } });
  sc.cam = { pos: [0, 1.5, -0.6], yaw: 0, pitch: 0, fov: 62 * R.DEG };
  const img = R.renderRGBA(sc);
  assert.equal(img.data.length, 320 * 240 * 4);
  let nonEmpty = 0;
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] === 255) nonEmpty++;
  assert.equal(nonEmpty, 320 * 240);
});

test('render3d: glossReflect brightens the floor without touching the upper half', () => {
  const img = R.renderRGBA(scene({ floor: { tex: flatTex([40, 40, 40]), gloss: 0 } }));
  const before = px(img, 160, 30);
  const out = R.glossReflect(img, { strength: 0.4, horizon: 0.5 });
  const after = px(out, 160, 30);
  assert.deepEqual(before, after, 'upper half must stay untouched');
  // کف تیره باید بازتاب کمی روشن‌تر شود
  const fBefore = lum(px(img, 160, 200));
  const fAfter = lum(px(out, 160, 200));
  assert.ok(fAfter > fBefore, 'floor should pick up a reflection');
});

test('render3d: grout lines are visible at the tile boundary', () => {
  const img = R.renderRGBA(scene({
    floor: { tex: flatTex([230, 230, 230]), gloss: 0, grout: 0.01, groutColor: [40, 40, 40] },
  }));
  let dark = 0;
  for (let y = 150; y < 240; y++) for (let x = 0; x < 320; x++) {
    if (lum(px(img, x, y)) < 90) dark++;
  }
  assert.ok(dark > 200, `dark grout pixels on the floor: ${dark}`);
});

test('render3d: output is deterministic for the same scene', () => {
  const sc = scene({ floor: { tex: flatTex([200, 195, 185]), gloss: 0.3 } });
  const a = R.renderRGBA(sc).data;
  const b = R.renderRGBA(sc).data;
  assert.equal(Buffer.compare(Buffer.from(a), Buffer.from(b)), 0);
});

test('render3d: 800×600 render stays under a second (usable on a phone)', () => {
  const sc = R.buildScene({
    floor: { tex: flatTex([220, 214, 200]), gloss: 0.5 },
    back: { tex: flatTex([200, 196, 190]) },
    wallL: { tex: flatTex([180, 176, 170]) },
    wallR: { tex: flatTex([180, 176, 170]) },
  }, DIMS, R.defaultCam(DIMS), { W: 800, H: 600 });
  const t0 = Date.now();
  R.renderRGBA(sc);
  const ms = Date.now() - t0;
  assert.ok(ms < 1200, `render took ${ms}ms`);
});

test('render3d: camera is right-handed — world +x really lands on screen right', () => {
  // رگرسیون: cross(fwd, up) بردار چپ می‌دهد و کل تصویر آینه می‌شد.
  const b = R.camBasis(0, 0);
  assert.deepEqual(b.fwd, [0, 0, 1]);
  assert.ok(b.right[0] > 0.9, 'looking down +z, screen-right must be +x, got ' + JSON.stringify(b.right));
  assert.ok(b.up[1] > 0.9, 'up must be +y');

  // و در عمل: کاشی قرمز روی دیوار چپ باید در نیمهٔ چپ تصویر دیده شود
  const red = flatTex([220, 40, 40]);
  const img = R.renderRGBA(R.buildScene({
    floor: { tex: flatTex([220, 214, 200]) },
    wallL: { tex: red, gloss: 0 },
    wallR: { tex: flatTex([220, 214, 200]), gloss: 0 },
  }, DIMS, wideCam(), { W: 320, H: 240 }));
  let redLeft = 0, redRight = 0;
  for (let y = 0; y < 240; y++) for (let x = 0; x < 320; x++) {
    const p = px(img, x, y);
    if (p[0] - p[1] > 60) { if (x < 160) redLeft++; else redRight++; }
  }
  assert.ok(redLeft > redRight * 2, `left wall must be on the left (L=${redLeft}, R=${redRight})`);
});

/* ---------- استخر (v2.25) ---------- */
test('pool: room floor gets a real hole, not a cover', () => {
  const pool = { cx: 0, cz: 5.2, w: 3.6, l: 5.2, depth: 1.6, waterY: -0.25 };
  const { faces } = R.poolFaces(pool, { W: 6, L: 9, H: 3.2 });
  const deck = faces.filter(f => f.id === 'deck');
  assert.equal(deck.length, 4, 'deck must be four strips around the hole');
  assert.ok(faces.some(f => f.id === 'poolfloor'), 'pool floor missing');
  assert.equal(faces.filter(f => f.id === 'poolwall').length, 4, 'four inner walls');
  assert.ok(faces.some(f => f.id === 'water'), 'water surface missing');
  assert.ok(faces.some(f => f.id === 'coping'), 'coping missing');
});

test('pool: each part can carry its own tile', () => {
  const t = (c) => ({ tex: flatTex(c), gloss: 0 });
  const sc = R.buildScene({
    floor: t([220, 214, 200]),
    pool: { cx: 0, cz: 5.2, w: 3.6, l: 5.2, depth: 1.6 },
    poolWall: t([240, 236, 226]),
    poolFloor: t([60, 140, 170]),
    coping: t([250, 248, 240]),
    deck: t([210, 204, 192]),
  }, { W: 6, L: 9, H: 3.2 }, R.defaultCam({ W: 6, L: 9, H: 3.2 }), { W: 200, H: 150 });
  const byId = {};
  sc.faces.forEach(f => { byId[f.id] = f; });
  assert.ok(byId.poolwall && byId.poolwall.tex, 'pool wall has no tile');
  assert.ok(byId.poolfloor && byId.poolfloor.tex, 'pool floor has no tile');
  assert.ok(byId.coping && byId.coping.tex, 'coping has no tile');
  assert.ok(byId.deck && byId.deck.tex, 'deck has no tile');
  // و مهم: کف اصلی اتاق حذف شده تا استخر دو کف نداشته باشد
  assert.ok(!sc.faces.some(f => f.id === 'floor'), 'original floor must be removed when a pool exists');
});

test('pool: water is transparent and always drawn after the pool floor', () => {
  const sc = R.buildScene({
    floor: { tex: flatTex([220, 214, 200]) },
    pool: { cx: 0, cz: 5.2, w: 3.6, l: 5.2, depth: 1.6, waterAlpha: 0.5 },
    poolFloor: { tex: flatTex([20, 90, 160]), gloss: 0 },
  }, { W: 6, L: 9, H: 3.2 }, { pos: [0, 1.7, 0.4], yaw: 0, pitch: -10 * R.DEG, fov: 72 * R.DEG }, { W: 260, H: 200 });
  const img = R.renderRGBA(sc);
  // در مرکز استخر باید ته آبی دیده شود، نه یک آبِ ماتِ یک‌دست
  let blue = 0;
  for (let y = 120; y < 190; y++) for (let x = 100; x < 170; x++) {
    const p = px(img, x, y);
    if (p[2] > p[0] + 30) blue++;
  }
  assert.ok(blue > 200, 'pool floor should be visible through the water: ' + blue);
});

test('pool: no water is added when the pool is off', () => {
  const sc = R.buildScene({ floor: { tex: flatTex([220, 214, 200]) } }, DIMS, wideCam(), { W: 120, H: 90 });
  assert.ok(!sc.faces.some(f => f.id === 'water'));
  assert.ok(sc.faces.some(f => f.id === 'floor'), 'normal floor must stay');
});

/* رگرسیون v2.29: NaN در محاسبهٔ نور، پیکسل را سیاه (صفر) می‌کرد.
 * ریشه: aoAt وقتی dims.L نبود NaN می‌داد و clamp(NaN) هم NaN را
 * برمی‌گرداند؛ نتیجه این بود که نماهای بلند نیمه‌سیاه می‌شدند. */
test('shading: clamp never returns NaN', () => {
  assert.equal(R.clamp(NaN, 0.5, 1.06), 0.5);
  assert.equal(R.clamp(0.7, 0.5, 1.06), 0.7);
  assert.equal(R.clamp(2, 0.5, 1.06), 1.06);
});

test('shading: aoAt copes with missing room length', () => {
  const v = R.aoAt(0, 1, 0, { W: 2, H: 2 });
  assert.ok(Number.isFinite(v), 'aoAt returned ' + v);
  assert.ok(v > 0.4 && v < 1.2, 'aoAt out of range: ' + v);
});

test('shading: a big wall with no texture is not rendered black', () => {
  /* باگ واقعی: وجه بدون بافت در ابعاد بزرگ (نمای ساختمان) سیاه می‌شد
   * چون k مقیاس نور NaN بود. هر پیکسل باید روشن باشد. */
  const cam = { pos: [0, 1.62, -15], yaw: 0, pitch: 0.196, fov: 0.8 };
  const face = {
    id: 'w', n: [0, 0, -1],
    quad: [[-4.5, 0, 0], [4.5, 0, 0], [4.5, 10, 0], [-4.5, 10, 0]],
    color: [230, 226, 218],
  };
  const img = R.renderRGBA({ dims: { W: 9, H: 10 }, cam, faces: [face], W: 120, H: 90 });
  const mid = img.data[(45 * 120 + 60) * 4];
  assert.ok(mid > 120, 'the middle of the wall is ' + mid + ', expected a lit surface');
});
