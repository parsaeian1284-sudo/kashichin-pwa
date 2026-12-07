import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const F = require('../lib/tilefilter.js');

const TILES = [
  { id: 'a', name: 'مرمر کرم شاهان', brand: 'گهرفام', w: 60, h: 60, pattern: 'marble', added: 100 },
  { id: 'b', name: 'گرانیت مشکی یزد', brand: 'گهرفام', w: 80, h: 80, pattern: 'speckle', added: 300 },
  { id: 'c', name: 'چوب بلوط روشن', brand: 'حافظ', w: 20, h: 120, pattern: 'wood', added: 200 },
  { id: 'd', name: 'مرمر سفید کلاکاتا', brand: 'حافظ', w: 60, h: 60, pattern: 'marble', added: 400 },
  { id: 'e', name: 'سفید مات', brand: 'ستاره', w: 30, h: 60, pattern: 'solid', added: 50 },
];

/* ---------------- نرمال‌سازی فارسی ---------------- */

test('normalizeFa unifies Arabic and Persian letters — the real-world case', () => {
  // کاربر با ک عربی تایپ می‌کند، داده با ک فارسی ذخیره شده
  assert.equal(F.normalizeFa('كاشي'), F.normalizeFa('کاشی'));
  assert.equal(F.normalizeFa('علي'), F.normalizeFa('علی'));
  assert.equal(F.normalizeFa('آب'), F.normalizeFa('اب'));
  assert.equal(F.normalizeFa('ة'), 'ه');
});

test('normalizeFa strips diacritics and half-space', () => {
  assert.equal(F.normalizeFa('کِتاب'), 'کتاب');
  assert.equal(F.normalizeFa('می‌رود'), 'می رود');
});

test('normalizeFa converts Persian digits to Latin', () => {
  assert.equal(F.normalizeFa('۶۰x۶۰'), '60x60');
  assert.equal(F.normalizeFa('۱۲۳'), '123');
});

test('normalizeFa never throws on junk', () => {
  for (const j of [null, undefined, '', 0, {}, [], NaN]) {
    assert.equal(typeof F.normalizeFa(j), 'string');
  }
});

/* ---------------- توکن‌سازی ---------------- */

test('tokenize splits on whitespace and drops empties', () => {
  assert.deepEqual(F.tokenize('مرمر سفید'), ['مرمر', 'سفید']);
  assert.deepEqual(F.tokenize('  مرمر   سفید  '), ['مرمر', 'سفید']);
  assert.deepEqual(F.tokenize(''), []);
  assert.deepEqual(F.tokenize(null), []);
});

/* ---------------- تطبیق جست‌وجو ---------------- */

test('matchesQuery requires ALL words, not any — negative control', () => {
  const tokens = F.tokenize('مرمر سفید');
  // «مرمر کرم شاهان» فقط «مرمر» دارد → نباید تطبیق کند
  assert.equal(F.matchesQuery(TILES[0], tokens), false, 'AND semantics broken');
  assert.equal(F.matchesQuery(TILES[3], tokens), true, 'should match both words');
  // کنترل منفی: تک‌کلمه‌ای باید هر دو را بگیرد
  assert.equal(F.matchesQuery(TILES[0], F.tokenize('مرمر')), true);
});

test('matchesQuery with no tokens matches everything', () => {
  for (const t of TILES) assert.equal(F.matchesQuery(t, []), true);
  for (const t of TILES) assert.equal(F.matchesQuery(t, null), true);
});

test('matchesQuery searches brand and pattern too', () => {
  assert.equal(F.matchesQuery(TILES[2], F.tokenize('حافظ')), true);
  assert.equal(F.matchesQuery(TILES[2], F.tokenize('wood')), true);
});

/* ---------------- فهرست اندازه‌ها ---------------- */

test('listSizes dedupes and sorts small to large by area', () => {
  const sizes = F.listSizes(TILES);
  assert.equal(sizes.length, 4, `got ${sizes.join(',')}`);
  // مساحت‌ها: 30x60=1800 < 20x120=2400 < 60x60=3600 < 80x80=6400
  assert.equal(sizes[0], '30x60', 'smallest area must come first');
  assert.equal(sizes[sizes.length - 1], '80x80');
});

test('listSizes ignores junk tiles — negative control', () => {
  assert.deepEqual(F.listSizes(null), []);
  assert.deepEqual(F.listSizes([]), []);
  assert.deepEqual(F.listSizes([{ w: 0, h: 60 }, { w: NaN }, null, { w: 60, h: 60 }]), ['60x60']);
});

/* ---------------- فیلتر ---------------- */

test('filterTiles by brand', () => {
  const r = F.filterTiles(TILES, { brand: 'گهرفام' });
  assert.equal(r.length, 2);
  assert.ok(r.every(t => t.brand === 'گهرفام'));
});

test('filterTiles by size excludes near-misses', () => {
  const r = F.filterTiles(TILES, { size: '60x60' });
  assert.equal(r.length, 2);
  assert.ok(r.every(t => t.w === 60 && t.h === 60));
  // کنترل منفی: ۶۰x۶۰ نباید ۸۰x۸۰ را بگیرد
  assert.ok(!r.some(t => t.id === 'b'));
});

test('filterTiles by favourites uses the id set', () => {
  const r = F.filterTiles(TILES, { brand: '__fav', fav: new Set(['a', 'e']) });
  assert.deepEqual(r.map(t => t.id).sort(), ['a', 'e']);
  // کنترل منفی: مجموعهٔ خالی باید هیچ بدهد، نه همه
  assert.equal(F.filterTiles(TILES, { brand: '__fav', fav: new Set() }).length, 0);
});

test('filterTiles combines every criterion (AND across filters)', () => {
  const r = F.filterTiles(TILES, { brand: 'حافظ', size: '60x60', query: 'مرمر' });
  assert.equal(r.length, 1);
  assert.equal(r[0].id, 'd');
  // کنترل منفی: برند نادرست نباید نتیجه بدهد
  assert.equal(F.filterTiles(TILES, { brand: 'ستاره', size: '60x60' }).length, 0);
});

test('filterTiles returns a new array and never mutates the input', () => {
  const snapshot = TILES.map(t => t.id).join(',');
  const r = F.filterTiles(TILES, { sort: 'size' });
  assert.notEqual(r, TILES, 'must not return the same reference');
  assert.equal(TILES.map(t => t.id).join(','), snapshot, 'input was mutated');
});

/* ---------------- مرتب‌سازی ---------------- */

test('sort=size puts the largest first', () => {
  const r = F.filterTiles(TILES, { sort: 'size' });
  assert.equal(r[0].id, 'b', '80x80 = 6400 is the largest');
  // 30x60=1800 کوچک‌ترین است، نه 20x120=2400
  assert.equal(r[r.length - 1].id, 'e', '30x60 = 1800 is the smallest');
  assert.deepEqual(r.map(t => t.w * t.h), [6400, 3600, 3600, 2400, 1800]);
});

test('sort=name is alphabetical and Persian-aware', () => {
  const r = F.filterTiles(TILES, { sort: 'name' });
  assert.equal(r.length, TILES.length);
  // فقط بررسی می‌کنیم که پایدار و کامل است، نه ترتیب دقیق الفبای فارسی
  const names = r.map(t => F.normalizeFa(t.name));
  const sorted = names.slice().sort((a, b) => a.localeCompare(b, 'fa'));
  assert.deepEqual(names, sorted);
});

test('sort=new puts the newest first — negative control on missing dates', () => {
  const r = F.filterTiles(TILES, { sort: 'new' });
  assert.equal(r[0].id, 'd', 'added=400 is newest');
  assert.equal(r[r.length - 1].id, 'e', 'added=50 is oldest');
  // کاشی بدون تاریخ نباید اول بیاید
  const withMissing = F.filterTiles([{ id: 'x', name: 'x' }, { id: 'y', name: 'y', added: 999 }], { sort: 'new' });
  assert.equal(withMissing[0].id, 'y');
});

test('an unknown sort falls back to default order', () => {
  const r = F.filterTiles(TILES, { sort: 'nonsense' });
  assert.deepEqual(r.map(t => t.id), TILES.map(t => t.id), 'default keeps input order');
});

/* ---------------- توضیح شمارش ---------------- */

test('describe reads naturally in Persian', () => {
  assert.equal(F.describe(307, 307), '307 کاشی');
  assert.equal(F.describe(307, 12), '12 از 307 کاشی');
  assert.equal(F.describe(1, 1), 'یک کاشی');
  assert.equal(F.describe(0, 0), '');
  // کنترل منفی: عدد تباه نباید «NaN کاشی» بدهد
  assert.equal(F.describe(null, 5), '');
});

test('SORTS is non-empty and every id is usable', () => {
  assert.ok(F.SORTS.length >= 3);
  for (const s of F.SORTS) {
    assert.equal(typeof s.id, 'string');
    assert.doesNotThrow(() => F.filterTiles(TILES, { sort: s.id }));
  }
});
