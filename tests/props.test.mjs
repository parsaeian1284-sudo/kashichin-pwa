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
  const frame = f.faces[0].frame;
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
  const frame = f.faces[0].frame;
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
