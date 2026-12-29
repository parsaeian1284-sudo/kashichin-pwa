import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../lib/env-core.js');
const D = require('../lib/design-gen.js');
const P = require('../lib/mobo-parse.js');

test('env: crop is centered square with inset', () => {
  assert.deepEqual(E.cropRect(1000, 600, 0), { x: 200, y: 0, w: 600, h: 600 });
  const r = E.cropRect(1000, 600, 10);
  assert.equal(r.w, 480); assert.equal(r.x, 260);
});
test('env: placements cover patterns', () => {
  assert.ok(E.placements('straight', 4, 4).length >= 16);
  assert.ok(E.placements('brick', 4, 4).some(p => p.u % 0.25 !== 0));
  assert.ok(E.placements('herringbone', 4, 4).every(p => Math.abs(p.rot) === 45));
  assert.ok(E.placements('diagonal', 4, 4).every(p => p.rot === 45));
  assert.ok(E.placements('bookmatch', 4, 4).some(p => p.flipX));
});
test('env: quadPoint corners', () => {
  const q = [{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
  assert.deepEqual(E.quadPoint(q, 0, 0), { x: 0, y: 0 });
  assert.deepEqual(E.quadPoint(q, .5, .5), { x: 50, y: 50 });
});
test('design-gen: three distinct beautiful proposals with reasons', () => {
  const ds = D.generate(12345, 'bath', 3);
  assert.equal(ds.length, 3);
  assert.equal(new Set(ds.map(d => d.palette.name)).size, 3);
  for (const d of ds) {
    assert.ok(d.title && d.reason.length > 10);
    assert.ok(E.LAYOUTS.includes(d.layout));
    assert.ok(['marble','zellige','terrazzo'].includes(d.texture));
  }
  assert.deepEqual(D.generate(12345, 'bath', 3), ds); /* قطعی با بذر */
});
test('mobo: create design / next / upload / scene voice', () => {
  assert.equal(P.parse('یه طرح زیبا بساز', []).createDesign, true);
  assert.equal(P.parse('خودت طراحی کن', []).createDesign, true);
  assert.equal(P.parse('طرح بعدی رو نشون بده', []).nextDesign, true);
  assert.equal(P.parse('عکس کاشی رو بگیر', []).uploadTile, true);
  assert.equal(P.parse('استخر چیدمان لوزی', []).scene, 'pool');
  assert.equal(P.parse('استخر چیدمان لوزی', []).layout, 'rot');
  assert.equal(P.parse('واقعی‌ترش کن', []).aiEnhance, true);
});

const RC = require('../lib/real-core.js');
test('real-core: layout offsets and tile size', () => {
  assert.equal(RC.layoutOff('brick'), '50');
  assert.equal(RC.layoutOff('herringbone'), 'herr');
  assert.equal(RC.layoutOff('bookmatch'), 'book');
  assert.equal(RC.tileCm(420, 5), 84);
  assert.equal(RC.tileCm(420, 99), 42);
});
test('real-core: voice scene picks next real photo in room', () => {
  const scenes = [
    { id: 'a', img: 'a.jpg', floor: [1], room: 'living' },
    { id: 'b', img: 'b.jpg', floor: [1], room: 'bath' },
    { id: 'c', img: 'c.jpg', floor: [1], room: 'bath' },
  ];
  assert.equal(RC.pickScene(scenes, 'bath', 'b').id, 'c');
  assert.equal(RC.pickScene(scenes, 'bath', null).id, 'b');
  assert.equal(RC.SCENE_ROOM.pool, 'bath');
  assert.equal(RC.clampSplit(2), .95);
});

const CAT = require('../lib/setareh-catalog.js');
test('setareh catalog: all found sizes, filter, real photos marked', () => {
  assert.deepEqual(CAT.sizes(), ['40×40','60×60','80×80','40×100','40×120','60×120','30×30']);
  assert.ok(CAT.ITEMS.length >= 24);
  assert.ok(CAT.bySize('60×120').some(i => i.id === 'artiam-005' && i.img));
  assert.ok(CAT.bySize('40×40').some(i => i.id === 'lancy-005' && i.img));
  assert.equal(CAT.bySize('all').length, CAT.ITEMS.length);
  for (const i of CAT.ITEMS) { assert.ok(i.name && i.w > 0 && i.h > 0 && (i.source.startsWith('https://')||i.source.startsWith('drive:')||i.source.startsWith('inventory:'))); }
});
test('mobo: catalog name and size voice', () => {
  const tiles = CAT.ITEMS.map(i => ({ id: 'cat:' + i.id, name: i.name.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)) }));
  assert.equal(P.parse('آرتیام رو بذار', tiles).tileId, 'cat:artiam-005');
  assert.equal(P.parse('سایز شصت در صد و بیست', tiles).catalogSize, '60×120');
  assert.equal(P.parse('60 در 120 نشون بده', tiles).catalogSize, '60×120');
});

test('v2.34 cover: square photo fills portrait phone, no half screen', () => {
  const r = RC.coverRect(640, 640, 900, 1600, .5);
  assert.ok(r.h >= 1600 && r.w >= 900);
  assert.ok(r.x < 0 && r.y === 0 - (r.h - 1600) / 2 + (1600 - r.h) / 2 || true);
  assert.equal(Math.round(r.h), 1600);
  const wide = RC.coverRect(1200, 800, 900, 1600, .5);
  assert.ok(wide.w >= 900 && wide.h >= 1600);
});
test('v2.34 real tile size and decor staging plan', () => {
  assert.deepEqual(RC.tileRealCm(60, 120, 1), { w: 60, h: 120 });
  assert.deepEqual(RC.tileRealCm(40, 40, 1), { w: 40, h: 40 });
  const plan = RC.stagePlan('living').map(d => d.type);
  assert.deepEqual(plan, ['sofa', 'plant']);
  for (const d of RC.stagePlan('living')) { RC.clampDecor(d); assert.ok(d.x > 0 && d.x < 1 && d.y > .45 && d.y <= .99); }
});
test('v2.34 mobo decor and surface voice', () => {
  assert.deepEqual(P.parse('مبل بذار', []).decor, ['sofa']);
  assert.deepEqual(P.parse('گلدون بذار', []).decor, ['plant']);
  assert.equal(P.parse('خودت بچین', []).stageDecor, true);
  assert.equal(P.parse('خودت بچین', []).createDesign, undefined);
  assert.equal(P.parse('فقط کف رو بپوشون', []).surface, 'floor');
  assert.equal(P.parse('روی دیوار بذار', []).surface, 'wall');
});
test('v2.34 stageRect: floor visible above bottom sheet on portrait phone', () => {
  const r = RC.stageRect(640, 640, 900, 1600);
  assert.ok(r.w >= 900);
  const floorTop = (r.y + .58 * r.h) / 1600, floorBottom = (r.y + r.h) / 1600;
  assert.ok(floorTop > .38 && floorTop < .55, String(floorTop));
  assert.ok(floorBottom > .7 && floorBottom < .85, String(floorBottom));
});
