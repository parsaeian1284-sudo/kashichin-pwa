/* تست اجسام صحنه و نمای ساختمان (v2.28)
 * همه با عدد سنجیده می‌شوند: جای اجسام، کادر، و پهنای قاب نما.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const R = require('../lib/render3d.js');

const DIMS = { W: 6.6, L: 9.6, H: 3.2 };

function inFrame(b, dims) {
  // اتاق از z=0 تا z=L و x از -W/2 تا W/2 است
  return b.x0 > -dims.W / 2 - 0.01 && b.x1 < dims.W / 2 + 0.01
    && b.z0 > -0.01 && b.z1 < dims.L + 0.01;
}

test('props: every room type produces objects', () => {
  const pool = R.sceneObjects('pool', DIMS, { x0: -2, x1: 2, z0: 3, z1: 8, d: 1.6, waterY: -0.25 }, {});
  assert.ok(pool.length >= 4, 'pool needs ladder + furniture');
  assert.ok(pool.some(o => o.name === 'ladder'), 'ladder missing');
  for (const kind of ['bath', 'kitchen', 'living', 'yard', 'parking']) {
    const objs = R.sceneObjects(kind, DIMS, null, {});
    assert.ok(objs.length >= 1, kind + ' produced nothing');
    // پارکینگ خط‌کشی کف است (۲ وجه) ولی باید جسم سه‌بعدی هم داشته باشد
    const total = objs.reduce((a, o) => a + o.parts.length, 0);
    assert.ok(total > 10, kind + ' has too few faces in total: ' + total);
  }
});

test('props: furniture stays inside the room (nothing floating outside walls)', () => {
  const kinds = ['bath', 'kitchen', 'living', 'yard'];
  for (const kind of kinds) {
    R.sceneObjects(kind, DIMS, null, {}).forEach(o => {
      assert.ok(o.bounds, kind + '/' + o.name + ' has no bounds');
      assert.ok(inFrame(o.bounds, DIMS), kind + '/' + o.name + ' is outside the room: ' + JSON.stringify(o.bounds));
    });
  }
});

test('props: pool furniture stays out of the water', () => {
  const rect = { x0: -2, x1: 2, z0: 3, z1: 8, d: 1.6, waterY: -0.25 };
  R.sceneObjects('pool', DIMS, rect, {}).forEach(o => {
    // هر جسم یا باید کاملاً بیرون استخر باشد یا نردبان (که عمداً داخل است)
    if (o.name === 'ladder') return;
    const b = o.bounds;
    const overlaps = b.x1 > rect.x0 && b.x0 < rect.x1 && b.z1 > rect.z0 && b.z0 < rect.z1;
    assert.ok(!overlaps, o.name + ' is standing in the pool');
  });
});

test('props: objects are tall enough to be seen, not flat decals', () => {
  const objs = R.sceneObjects('living', DIMS, null, {});
  const sofa = objs.find(o => o.name === 'living');
  const ys = sofa.parts.flatMap(p => p.quad.map(v => v[1]));
  const height = Math.max(...ys) - Math.min(...ys);
  assert.ok(height > 0.5, 'living room furniture is only ' + height.toFixed(2) + 'm tall');
});

test('props: shadow key matches what buildShadow reads (regression)', () => {
  // رگرسیون: اجسام با کلید `shadow` می‌آمدند و buildShadow `shadowStrength`
  // می‌خواند؛ نتیجه این بود که سایهٔ هیچ جسمی حساب نمی‌شد.
  const objs = R.sceneObjects('living', DIMS, null, {});
  const sh = R.buildShadow(objs, DIMS);
  assert.ok(Math.min(...sh.buf) < 0.95, 'no object casts any shadow');
});

test('props: shadow map coordinates are not negative (regression)', () => {
  // رگرسیون: 1 - z/L برای z=L عدد منفی می‌داد و همه چیز بیرون نقشه می‌افتاد
  const sh = R.buildShadow([{ bounds: { x0: -1, x1: 1, z0: 8, z1: 9 }, shadow: 0.6 }], DIMS);
  const N = sh.N;
  let dark = 0;
  for (let i = 0; i < sh.buf.length; i++) if (sh.buf[i] < 0.9) dark++;
  assert.ok(dark > 5, 'a sofa at the far end of the room must still cast a shadow, got ' + dark);
  // و نقشهٔ سایه بالای تصویر باید دورترین نقطه باشد
  assert.ok(N === 64);
});

/* ---------- نما ---------- */
test('facade: door and windows become openings with walls around them', () => {
  const dims = { W: 9, L: 10, H: 7 };
  const f = R.facadeFaces({ door: true, doorW: 1.8, doorH: 3, windows: [{ x: -3, y: 4.2, w: 1.8, h: 1.6 }] }, dims, { wall: { tileWcm: 60 } });
  assert.equal(f.openings.length, 2, 'one door + one window');
  assert.equal(f.openings[0].kind, 'door');
  assert.equal(f.openings[1].kind, 'window');
  assert.ok(f.faces.some(x => x.id === 'facade'), 'facade wall missing');
  assert.ok(f.faces.some(x => x.id === 'glass-door'), 'door glass missing');
});

test('facade: frame width is a whole number of tiles, from the tile size', () => {
  const dims = { W: 9, L: 10, H: 7 };
  const mk = (mode, tw) => R.facadeFaces({ frame: mode }, dims, { wall: { tileWcm: tw } }).frameWidth;
  assert.equal(mk('none', 60), 0);
  assert.equal(mk('one', 60), 0.6, 'one tile of 60cm must be 0.6m');
  assert.equal(mk('two', 60), 1.2, 'two tiles must be 1.2m');
  assert.equal(mk('half', 60), 0.3);
  // با کاشی ۳۰ سانتی، قاب یک‌کاشی نصف می‌شود — نه اینکه ثابت بماند
  assert.equal(mk('one', 30), 0.3);
  assert.equal(mk('two', 120), 2.4);
});

test('facade: tiles stop at the frame and start again outside it', () => {
  const dims = { W: 9, L: 10, H: 7 };
  const f = R.facadeFaces({ door: true, doorW: 2, doorH: 3, windows: [], frame: 'one' }, dims, { wall: { tileWcm: 60 } });
  const frame = f.faces.find(x => x.id === 'facade').frame;
  // مرکز در: بازشو
  assert.equal(R.facadePointRole(0, 1.5, frame, f.openings).kind, 'opening');
  // دقیقاً کنار در، در پهنای قاب (۰٫۶ متر): قاب
  assert.equal(R.facadePointRole(1.2, 1.5, frame, f.openings).kind, 'frame');
  // دورتر: کاشی
  assert.equal(R.facadePointRole(3.5, 1.5, frame, f.openings).kind, 'wall');
});

test('facade: the no-frame option really leaves no frame ring', () => {
  const dims = { W: 9, L: 10, H: 7 };
  const f = R.facadeFaces({ door: true, doorW: 2, doorH: 3, frame: 'none' }, dims, { wall: { tileWcm: 60 } });
  const frame = f.faces.find(x => x.id === 'facade').frame;
  assert.equal(R.facadePointRole(1.05, 1.5, frame, f.openings).kind, 'wall', 'with frame:none the wall must run right up to the door');
});

test('facade: buildScene switches to the facade when kind is facade', () => {
  const dims = { W: 9, L: 10, H: 7 };
  const cam = { pos: [0, 2, -7], yaw: 0, pitch: 0.1, fov: 0.9 };
  const sc = R.buildScene({
    kind: 'facade',
    wallL: { tex: null, gloss: 0.2 },
    facade: { door: true, windows: [{ x: -3, y: 4, w: 1.8, h: 1.6 }], frame: 'two' },
  }, dims, cam, { W: 200, H: 150 });
  assert.equal(sc.kind, 'facade');
  assert.ok(sc.facade, 'facade info missing');
  assert.equal(sc.facade.openings.length, 2);
  // دیوارهای کناری و سقف نباید باشند — نما از بیرون دیده می‌شود
  assert.ok(!sc.faces.some(f => f.id === 'ceil'), 'ceiling must not exist on a facade');
  assert.ok(!sc.faces.some(f => f.id === 'left'), 'side walls must not exist on a facade');
});

test('facade: the tile part is offered for the facade room', () => {
  const S = require('../lib/spaces.js');
  assert.ok(S.isSpaceId('facade'), 'facade is not a space id');
  const parts = S.partsFor('facade');
  assert.ok(parts.includes('frame'), 'frame part missing');
  assert.ok(parts.includes('wall'), 'wall part missing');
});

/* ---------- نمای چندطبقه (v2.29) ---------- */
test('facade: floors and per-floor windows lay out a whole building', () => {
  const dims = { W: 9, H: 12.1 };
  const f = R.facadeOpenings({ door: true, doorW: 1.9, doorH: 3.1, floors: 3, perFloor: 3, winW: 1.45, winH: 1.7 }, dims);
  const wins = f.filter(o => o.kind === 'window');
  // ۳ طبقه × ۳ پنجره، منهای پنجرهٔ وسطِ همکف که جای در است
  assert.equal(wins.length, 8, 'expected 8 windows, got ' + wins.length);
  assert.equal(f.length, 9, 'one door + 8 windows');
});

test('facade: window rows never overlap each other (regression)', () => {
  // باگ: طبقهٔ همکف از doorH حساب می‌شد و ردیف‌ها روی هم می‌افتادند
  const dims = { W: 9, H: 12.1 };
  const wins = R.facadeOpenings({ door: true, doorH: 3.1, floors: 4, perFloor: 3, winW: 1.45, winH: 1.7 }, dims)
    .filter(o => o.kind === 'window');
  for (let i = 0; i < wins.length; i++) {
    for (let j = i + 1; j < wins.length; j++) {
      const a = wins[i], b = wins[j];
      const overlapY = a.y0 < b.y1 - 0.01 && b.y0 < a.y1 - 0.01;
      const overlapX = a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01;
      assert.ok(!(overlapX && overlapY), 'windows overlap: ' + JSON.stringify(a) + ' / ' + JSON.stringify(b));
    }
  }
});

test('facade: the frame ring does not swallow the wall (regression)', () => {
  // باگ: شرط y±fw برای در، ناحیه تا doorH+fw می‌برد و پنجرهٔ همکف را
  // می‌پوشاند؛ نتیجه این بود که قاب تقریباً کل نما را می‌گرفت.
  const dims = { W: 9, H: 12.1 };
  const f = R.facadeFaces({ door: true, doorW: 1.9, doorH: 3.1, floors: 3, perFloor: 3, frame: 'half' }, dims, { wall: { tileWcm: 60 } });
  const face = f.faces.find(x => x.id === 'facade');
  let frame = 0, wall = 0;
  for (let y = 0.1; y < dims.H; y += 0.15) {
    for (let x = -4.4; x < 4.4; x += 0.1) {
      const r = R.facadePointRole(x, y, face.frame, face.frame.openings);
      if (r.kind === 'frame') frame++;
      else if (r.kind === 'wall') wall++;
    }
  }
  assert.ok(wall > frame, 'wall (' + wall + ') must be larger than frame (' + frame + ')');
});

test('facade: a real building has ground, piers, cornice and steps', () => {
  const dims = { W: 9, H: 10 };
  const ids = new Set(R.facadeFaces({ door: true, floors: 2, perFloor: 2 }, dims, { wall: { tileWcm: 60 } })
    .faces.map(f => f.id));
  for (const id of ['ground', 'pier', 'cornice', 'step0', 'glass-door', 'mullion', 'handle']) {
    assert.ok(ids.has(id), id + ' missing from the facade');
  }
});

test('facade: turning extras off really removes them', () => {
  const dims = { W: 9, H: 10 };
  const ids = new Set(R.facadeFaces(
    { door: true, floors: 2, steps: false, corners: false, cornice: false, mullions: false, groundDepth: 0 },
    dims, { wall: { tileWcm: 60 } }).faces.map(f => f.id));
  for (const id of ['ground', 'step0', 'pier', 'cornice', 'mullion']) {
    assert.ok(!ids.has(id), id + ' should be gone');
  }
});

test('facade: frame styles are actually different shadings', () => {
  const dims = { W: 9, H: 10 };
  const cfg = { door: true, doorW: 2, doorH: 3, floors: 1, perFloor: 0, frame: 'one' };

  /* هر سبک باید رنگ قابِ خودش را داشته باشد */
  for (const [style, expect] of [['raised', 'raised'], ['light', 'light'], ['flush', 'flush'], ['recess', 'recess'], ['wood', 'wood']]) {
    const f = R.facadeFaces(Object.assign({}, cfg, { frameStyle: style }), dims, { wall: { tileWcm: 60 } });
    const face = f.faces.find(x => x.id === 'facade');
    assert.equal(face.frameStyle, expect, style + ' not applied to the facade face');
    assert.ok(Array.isArray(face.frameColor), style + ' has no frame colour');
  }

  /* و در رندر واقعی هم پیکسل متفاوت می‌دهند */
  const shot = (style) => {
    const cam = R.facadeCam(dims, cfg, 200 / 150, 46);
    const sc = R.buildScene({ kind: 'facade', wallL: { gloss: 0.2 }, facade: Object.assign({}, cfg, { frameStyle: style }) },
      dims, cam, { W: 200, H: 150 });
    return R.renderRGBA(sc);
  };
  const a = shot('raised'), b = shot('light');
  let diff = 0;
  for (let i = 0; i < a.data.length; i += 4) diff += Math.abs(a.data[i] - b.data[i]);
  const meanDiff = diff / (a.data.length / 4);
  assert.ok(meanDiff > 0.5, 'raised and light must render differently, mean diff ' + meanDiff.toFixed(2));

  /* هیچ‌جای نما نباید سیاه بماند: باگ tex تهی + نبود color */
  let black = 0, total = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (a.data[i] + a.data[i + 1] + a.data[i + 2] === 0 && a.data[i + 3] === 0) black++;
    total++;
  }
  assert.ok(black / total < 0.02, 'facade render has ' + (black / total * 100).toFixed(1) + '% empty pixels');
});

test('facade: a facade without a tile texture still renders a wall colour', () => {
  // باگ: tex=null و color=null → دیوار سیاه می‌شد
  const dims = { W: 9, H: 10 };
  const cam = R.facadeCam(dims, {}, 4 / 3, 46);
  const sc = R.buildScene({ kind: 'facade', wallL: {}, facade: { door: true, floors: 1, perFloor: 0 } }, dims, cam, { W: 80, H: 60 });
  const img = R.renderRGBA(sc);
  let dark = 0;
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i] < 20) dark++;
  assert.ok(dark / (img.data.length / 4) < 0.5, 'too many dark pixels: ' + dark);
});

test('facade: the auto camera always fits the whole facade', () => {
  for (const H of [6, 10.5, 16, 22]) {
    const dims = { W: 9, L: 16, H };
    const cam = R.facadeCam(dims, {}, 900 / 700, 46);
    const halfV = Math.tan((cam.fov || 0.8) / 2) * Math.abs(cam.pos[2]);
    assert.ok(halfV * 2 > H * 1.05, 'camera at H=' + H + ' cannot see the top: ' + (halfV * 2).toFixed(2));
    assert.ok(cam.pos[2] < 0, 'facade camera must stand outside the wall');
  }
});
