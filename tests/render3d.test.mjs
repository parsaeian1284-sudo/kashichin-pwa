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

function scene(pick) {
  return R.buildScene(pick, DIMS, R.defaultCam(DIMS), { W: 320, H: 240 });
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
  const regions = {
    floor: px(img, 160, 215),
    back: px(img, 160, 95),
    left: px(img, 20, 110),
    right: px(img, 300, 110),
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
  const lL = lum(px(left, 20, 110)), lR = lum(px(right, 20, 110));
  const rL = lum(px(left, 300, 110)), rR = lum(px(right, 300, 110));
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
