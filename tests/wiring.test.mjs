/* تست سیم‌کشی: چیزهایی که Node می‌تواند ببیند ولی unit test نه.
 *
 * چرا این فایل لازم است: در v2.17 ماسک اشیا کامل پیاده شد، ولی با یک خط
 * `const userMask = null` می‌شد بی‌صدا همه‌اش را خاموش کرد و تمام تست‌های
 * lib/ سبز می‌ماندند. اینجا خودِ کد منبع بررسی می‌شود.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const liveSpace = read('liveSpace.js');
const indexHtml = read('index.html');
const swJs = read('sw.js');

test('the user mask actually reaches lsWarp — the silent-failure guard', () => {
  /* اگر این خط به null تغییر کند، ماسک ساخته می‌شود ولی هرگز استفاده نمی‌شود.
   * نه خطای سینتکسی، نه تستی در lib/ — فقط کاربر می‌بیند کاشی روی مبل است. */
  assert.match(liveSpace, /const userMask = lsRoomMask\(sp\)/,
    'render must build the mask from the room, not hard-code null');
  // هر دو سطح از همان ماسک استفاده می‌کنند؛ ممکن است در یک خط باشند
  assert.match(liveSpace, /mF = userMask \|\| lsMaskGet\(sp\.maskF\)/,
    'the mask must be passed to the floor surface');
  assert.match(liveSpace, /mW = userMask \|\| lsMaskGet\(sp\.maskW\)/,
    'the mask must be passed to the wall surface');
});

test('lsRoomMask is defined and returns null without strokes', () => {
  assert.match(liveSpace, /function lsRoomMask\(sp\)/);
  // کنترل منفی: نباید بی‌قید ماسک بسازد، وگرنه هر اتاق یک ماسک خالی می‌گیرد
  assert.match(liveSpace, /if \(!sp \|\| !sp\.userStrokes \|\| !sp\.userStrokes\.length\) return null/);
});

test('strokes — not the raster mask — are what gets stored', () => {
  /* ذخیرهٔ ماسک رستری چند صد کیلوبایت JSON می‌سازد و localStorage را
   * پر می‌کند. قرارداد: فقط مسیرها ذخیره شوند. */
  assert.match(liveSpace, /userStrokes:/, 'strokes must be persisted');
  assert.doesNotMatch(liveSpace, /userMask:\s*mask,/, 'raster mask must NOT be persisted');
});

test('every library the page uses is actually loaded, before its consumer', () => {
  const libs = ['lib/albums.js', 'lib/relief.js', 'lib/roomupload.js', 'lib/objectmask.js'];
  for (const lib of libs) {
    assert.ok(indexHtml.includes(lib), `${lib} is not referenced in index.html`);
    assert.ok(indexHtml.indexOf(lib) < indexHtml.indexOf('liveSpace.js'),
      `${lib} must load before liveSpace.js`);
    assert.ok(indexHtml.indexOf(lib) < indexHtml.indexOf('src="app.js"'),
      `${lib} must load before app.js`);
  }
});

test('every precached asset exists on disk', () => {
  const body = swJs.slice(swJs.indexOf('const ASSETS'), swJs.indexOf('];', swJs.indexOf('const ASSETS')));
  const entries = body.split('\n')
    .map(l => l.trim())
    .filter(l => l.startsWith("'./"))
    .map(l => l.replace(/^'/, '').replace(/',$/, '').replace(/'$/, ''))
    .map(p => p.replace(/^\.\//, ''))
    .filter(Boolean);
  assert.ok(entries.length > 20, `suspiciously few assets: ${entries.length}`);
  const missing = entries.filter(f => !fs.existsSync(path.join(root, f)));
  assert.deepEqual(missing, [], `precache lists missing files: ${missing.join(', ')}`);
});

test('every id referenced by getElementById exists in the markup', () => {
  const ids = new Set([...indexHtml.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  const used = [...new Set([...liveSpace.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]))];
  const missing = used.filter(i => !ids.has(i));
  assert.deepEqual(missing, [], `code targets non-existent ids: ${missing.join(', ')}`);
});

test('the service worker cache name was bumped past the last shipped version', () => {
  const m = swJs.match(/const CACHE = '([^']+)'/);
  assert.ok(m, 'no CACHE constant');
  const ver = m[1].match(/v(\d+)\.(\d+)/);
  assert.ok(ver, `unparseable cache name: ${m[1]}`);
  const [maj, min] = [Number(ver[1]), Number(ver[2])];
  assert.ok(maj > 2 || (maj === 2 && min >= 17),
    `cache ${m[1]} is older than the code it ships`);
});

test('tool buttons and brush controls are wired, not just present', () => {
  for (const id of ['ruTools', 'ruAddPiece', 'ruMaskClear', 'ruBrush', 'ruPieceInfo']) {
    assert.ok(indexHtml.includes(`id="${id}"`), `${id} missing from markup`);
    assert.ok(liveSpace.includes(`getElementById('${id}')`), `${id} never bound in code`);
  }
  assert.ok(indexHtml.includes('data-tool="mascara"'), 'brush tool button missing');
});
