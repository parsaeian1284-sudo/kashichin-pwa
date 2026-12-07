/* تست ماژول فضاها و کدگذاری عکس (v2.26) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const S = require('../lib/spaces.js');

const Q = [[0.1, 0.5], [0.9, 0.5], [0.95, 1], [0.05, 1]];

test('spaces: the six requested rooms plus the facade exist with stable ids', () => {
  const ids = S.SPACES.map(s => s.id);
  // v2.28: «نمای ساختمان» هفتمین فضا است (کاربر جداگانه خواست).
  // شناسه‌ها نباید عوض شوند چون کلید ذخیره‌سازی عکس‌های قبلی‌اند.
  assert.deepEqual(ids, ['pool', 'bath', 'living', 'kitchen', 'yard', 'parking', 'facade']);
  for (const s of S.SPACES) {
    assert.ok(s.fa && s.fa.length > 1, s.id + ' has no Persian name');
    assert.ok(s.icon, s.id + ' has no icon');
  }
});

test('spaces: every room declares which parts can be tiled', () => {
  for (const s of S.SPACES) {
    const parts = S.partsFor(s.id);
    assert.ok(parts.length >= 2, s.id + ' needs at least two parts');
    // نما دیوار اول است (کف ندارد)، بقیه اتاق‌ها کف اول
    if (s.id === 'facade') assert.equal(parts[0], 'wall', 'facade defaults to its wall');
    else assert.equal(parts[0], 'floor', 'floor must be the default part');
    for (const p of parts) assert.ok(S.partLabel(p), p + ' has no Persian label');
  }
  // استخر باید هم بدنه و هم کف و هم لبه داشته باشد
  const pool = S.partsFor('pool');
  for (const p of ['poolWall', 'poolFloor', 'coping', 'deck']) {
    assert.ok(pool.includes(p), 'pool is missing ' + p);
  }
});

test('spaces: a record needs a valid room id, otherwise it is refused', () => {
  assert.equal(S.makeRecord({ spaceId: 'nope', quads: [Q] }), null);
  assert.equal(S.makeRecord({}), null);
  const ok = S.makeRecord({ spaceId: 'bath', quads: [Q] });
  assert.equal(ok.spaceId, 'bath');
  assert.equal(ok.quads.length, 1);
  assert.equal(ok.part, 'floor', 'default part must be the floor');
});

test('spaces: bad quads are dropped, not the whole record', () => {
  const rec = S.makeRecord({
    spaceId: 'living',
    quads: [
      Q,
      [[0.1, 0.1], [0.2, 0.2]],                 // three corners
      [[NaN, 0], [1, 1], [1, 0], [0, 1]],       // not finite
      'nonsense',
    ],
  });
  assert.equal(rec.quads.length, 1, 'only the complete quad survives; three-corner, NaN and junk are dropped');
});

test('spaces: quads are clamped into the image, never negative', () => {
  const rec = S.makeRecord({
    spaceId: 'kitchen',
    quads: [[[-0.5, 0.5], [1.4, 0.5], [1.6, 1.2], [-0.2, 1.0]]],
  });
  for (const p of rec.quads[0]) {
    assert.ok(p[0] >= 0 && p[0] <= 1, 'x out of range: ' + p[0]);
    assert.ok(p[1] >= 0 && p[1] <= 1, 'y out of range: ' + p[1]);
  }
});

test('spaces: listing filters by room and counts correctly', () => {
  let arr = [];
  arr = S.add(arr, { spaceId: 'pool', quads: [Q], title: 'استخر ۱' });
  arr = S.add(arr, { spaceId: 'pool', quads: [Q], title: 'استخر ۲' });
  arr = S.add(arr, { spaceId: 'bath', quads: [Q] });
  assert.equal(S.list(arr, 'pool').length, 2);
  assert.equal(S.list(arr, 'bath').length, 1);
  assert.equal(S.list(arr).length, 3);
  const c = S.countBySpace(arr);
  assert.equal(c.pool, 2);
  assert.equal(c.bath, 1);
  assert.equal(c.kitchen, 0, 'rooms with no photo must still appear with zero');
});

test('spaces: removing one photo leaves the neighbours untouched', () => {
  let arr = [];
  arr = S.add(arr, { spaceId: 'pool', quads: [Q], title: 'A' });
  arr = S.add(arr, { spaceId: 'pool', quads: [Q], title: 'B' });
  const idA = arr[0].id;
  const after = S.remove(arr, idA);
  assert.equal(after.length, 1);
  assert.equal(after[0].title, 'B');
  // حذف شناسهٔ ناموجود بی‌اثر است
  assert.equal(S.remove(after, 'does-not-exist').length, 1);
});

test('spaces: replace updates in place and appends when unknown', () => {
  let arr = S.add([], { spaceId: 'yard', quads: [Q], title: 'حیاط' });
  const id = arr[0].id;
  const q2 = [[0, 0.5], [1, 0.5], [1, 1], [0, 1]];
  const updated = S.replace(arr, { id, spaceId: 'yard', quads: [Q, q2], title: 'حیاط بزرگ' });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].quads.length, 2);
  assert.equal(updated[0].title, 'حیاط بزرگ');
  const appended = S.replace(updated, { id: 'brand-new', spaceId: 'parking', quads: [Q] });
  assert.equal(appended.length, 2);
});

test('spaces: a record becomes a live space the existing engine can open', () => {
  const rec = S.makeRecord({ spaceId: 'pool', part: 'poolFloor', quads: [Q], img: 'data:image/png;base64,AAA' });
  const live = S.toLiveSpace(rec);
  assert.ok(live, 'conversion failed');
  assert.equal(live.room, 'pool');
  assert.ok(live.floor, 'floor quad missing');
  assert.equal(live.user, true);
  assert.equal(live.spaceId, 'pool');
  // عکس بدون هیچ ناحیه‌ای نباید فضای زنده بسازد (رندر چیزی ندارد)
  assert.equal(S.toLiveSpace(S.makeRecord({ spaceId: 'bath' })), null);
});

test('spaces: a wall-coded photo maps to the wall, not the floor', () => {
  const rec = S.makeRecord({ spaceId: 'bath', part: 'wall', quads: [Q] });
  const live = S.toLiveSpace(rec);
  assert.equal(live.floor, null);
  assert.ok(live.wall, 'wall quad missing');
});

test('spaces: the short code round-trips and tolerates sloppy typing', () => {
  const rec = S.makeRecord({ spaceId: 'pool', quads: [Q] });
  const code = S.codeFor(rec);
  assert.ok(/^POO-\d+$/.test(code), 'unexpected code: ' + code);
  assert.equal(S.parseCode(code), 'pool');
  assert.equal(S.parseCode('poo 4'), 'pool');
  assert.equal(S.parseCode('BAT-1'), 'bath');
  assert.equal(S.parseCode('kitch'), 'kitchen');
  assert.equal(S.parseCode('yz'), null);
  assert.equal(S.parseCode(''), null);
});

test('spaces: filename hints catch the common names and stay quiet otherwise', () => {
  assert.equal(S.guessSpaceFromName('pool-1.jpg'), 'pool');
  assert.equal(S.guessSpaceFromName('حمام.png'), 'bath');
  assert.equal(S.guessSpaceFromName('IMG_kitchen.jpg'), 'kitchen');
  assert.equal(S.guessSpaceFromName('حیاط ویلا.jpeg'), 'yard');
  assert.equal(S.guessSpaceFromName('parking.jpg'), 'parking');
  // حدسِ اشتباه بهتر از نبودِ حدس نیست: نام بی‌ربط باید null بدهد
  assert.equal(S.guessSpaceFromName('IMG_2043.jpg'), null);
  assert.equal(S.guessSpaceFromName(''), null);
});

test('spaces: saving drops the base64 photo but keeps the geometry', () => {
  let arr = S.add([], {
    spaceId: 'living', quads: [Q], title: 'پذیرایی',
    img: 'data:image/jpeg;base64,' + 'A'.repeat(500),
  });
  const json = S.serialize(arr);
  assert.ok(!JSON.stringify(json).includes('base64'), 'photo must not go into localStorage');
  assert.equal(json[0].quads.length, 1, 'geometry must survive');
  const back = S.deserialize(json);
  assert.equal(back.length, 1);
  assert.equal(back[0].spaceId, 'living');
  assert.equal(back[0].title, 'پذیرایی');
});

test('spaces: deserialize survives broken storage instead of throwing', () => {
  assert.deepEqual(S.deserialize('{not json'), []);
  assert.deepEqual(S.deserialize(null), []);
  assert.deepEqual(S.deserialize([{ spaceId: 'unknown' }]), []);
  const ok = S.deserialize(JSON.stringify([{ spaceId: 'bath', quads: [Q] }]));
  assert.equal(ok.length, 1);
});

test('spaces: all six rooms are offered as drop targets in the page', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="spacesGrid"'), 'space grid missing');
  assert.ok(html.includes('id="spacesDrop"'), 'drop zone missing');
  assert.ok(html.includes('id="spzSpace"'), 'room picker missing from the encode modal');
  assert.ok(html.includes('id="spzPart"'), 'part picker missing');
  assert.ok(html.includes('id="spzCanvas"'), 'drawing canvas missing');
});

test('spaces: both the pure module and the UI script are loaded and precached', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const iLib = html.indexOf('lib/spaces.js');
  // دقیق: src="spaces.js" نه lib/spaces.js که همان پسوند را دارد
  const iUi = html.indexOf('src="spaces.js"');
  assert.ok(iLib > 0, 'lib/spaces.js not loaded');
  assert.ok(iUi > iLib, 'spaces.js (UI) must load after lib/spaces.js');
  assert.ok(sw.includes('./lib/spaces.js'), 'lib/spaces.js missing from precache');
  assert.ok(sw.includes('./spaces.js'), 'spaces.js missing from precache');
});

test('spaces: the photo lives in IndexedDB, the geometry in localStorage', () => {
  const ui = readFileSync(new URL('../spaces.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('indexedDB.open'), 'photos must go to IndexedDB');
  assert.ok(ui.includes("createObjectStore(STORE)"), 'object store must be created');
  // localStorage فقط برای متادیتا
  assert.ok(ui.includes('S.serialize'), 'metadata must be serialised (photos stripped)');
});

test('spaces: a room can be bound to a specific tile for the 3D preset', () => {
  const rec = S.makeRecord({ spaceId: 'pool', quads: [Q], tileId: 't-123' });
  assert.equal(rec.tileId, 't-123');
  // ذخیره‌سازی و بازخوانی این پیوند را نگه می‌دارد
  const back = S.deserialize(S.serialize([rec]));
  assert.equal(back[0].tileId, 't-123');
  // و ورودی نامعتبر پیوند نمی‌سازد
  assert.equal(S.makeRecord({ spaceId: 'pool', quads: [Q], tileId: 42 }).tileId, undefined);
});

test('render3d: applyTilePreset covers floor, all walls and every pool surface', () => {
  const R = require('../lib/render3d.js');
  const t = { tex: null, gloss: 0.5, grout: 0.003 };
  const out = R.applyTilePreset({}, {
    floor: t, wall: t, poolWall: t, poolFloor: t, coping: t, deck: t,
  });
  assert.equal(out.floor, t);
  assert.equal(out.wallL, t, 'left wall');
  assert.equal(out.wallR, t, 'right wall');
  assert.equal(out.back, t, 'far wall');
  assert.equal(out.poolWall, t);
  assert.equal(out.poolFloor, t);
  assert.equal(out.coping, t);
  assert.equal(out.deck, t);
});

test('render3d: a partial preset leaves the other surfaces alone', () => {
  const R = require('../lib/render3d.js');
  const floor = { tex: null, gloss: 0.2 };
  const keep = { tex: null, gloss: 0.9 };
  const out = R.applyTilePreset({ floor: floor, wallL: keep }, { poolFloor: floor });
  assert.equal(out.floor, floor, 'floor must be untouched');
  assert.equal(out.wallL, keep, 'wall must be untouched');
  assert.equal(out.poolFloor, floor, 'only the requested surface changes');
});
