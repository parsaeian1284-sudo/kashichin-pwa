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

/* ---------------- v2.18: فیلتر کاشی و لینک اشتراک ---------------- */

test('the tile filter engine is wired into renderTiles, with a fallback', () => {
  const app = read('app.js');
  assert.match(app, /kcTileFilter/, 'renderTiles must use the filter engine');
  // اگر کتابخانه بار نشود، برنامه باید با فیلتر قدیمی کار کند، نه خالی شود
  assert.match(app, /:\s*\(db\.tiles \|\| \[\]\)\.filter/, 'missing fallback path');
  // و کنترل‌ها واقعاً bind شده‌اند
  for (const id of ['tileSize', 'tileSort', 'tileShown']) {
    assert.ok(indexHtml.includes(`id="${id}"`), `${id} missing from markup`);
    assert.ok(app.includes(`'#${id}'`), `${id} never referenced in app.js`);
  }
});

test('the share button and URL restore are both wired', () => {
  assert.ok(indexHtml.includes('id="lsShare"'), 'share button missing');
  assert.match(liveSpace, /getElementById\('lsShare'\)/, 'share button never bound');
  assert.match(liveSpace, /sh\.onclick = lsShare/, 'share handler not attached');
  // بازیابی از لینک باید در بارگذاری صدا زده شود، وگرنه لینک بی‌اثر است
  assert.match(liveSpace, /lsRestoreFromUrl\(\)/, 'restore never called on load');
  assert.match(liveSpace, /kcShareLink/, 'share engine not referenced');
});

test('an uploaded room is refused for sharing, not silently broken', () => {
  /* عکس آپلودی در URL جا نمی‌شود. کد باید صریح بگوید، نه اینکه
   * لینکی بسازد که برای مشتری ناقص باز می‌شود. */
  assert.match(liveSpace, /if \(sp\.user\)/, 'no guard for user-uploaded rooms');
  assert.match(liveSpace, /جا نمی‌شود/, 'no user-facing explanation');
});

/* ---------------- v2.19: پیشنهاد فروش PDF ---------------- */

test('the quote button is present, bound, and guarded', () => {
  const app = read('app.js');
  const plan = read('plan.js');
  assert.ok(indexHtml.includes('id="rmQuote"'), 'quote button missing from markup');
  assert.match(app, /getElementById\('rmQuote'\)|#rmQuote/, 'quote button never bound');
  assert.match(plan, /function planExportQuote\(/, 'export function missing');
  assert.match(plan, /function planDrawQuoteSheet\(/, 'sheet renderer missing');
  // اگر lib بار نشود، دکمه باید پیام بدهد نه اینکه بی‌صدا هیچ کند
  assert.match(app, /planExportQuote/, 'button does not call the exporter');
});

test('the quote validates before printing — no blank paper for the customer', () => {
  const plan = read('plan.js');
  /* این مهم است: کاغذی که «۰ تومان» دارد بدتر از نبودنش است. */
  assert.match(plan, /kcQuote/, 'quote engine not used');
  assert.match(plan, /validate\(rows, tot\)/, 'no validation before export');
  assert.match(plan, /toast\('پیشنهاد صادر نشد/, 'no user-facing failure message');
});

test('quote data comes from the real plan, not invented numbers', () => {
  const plan = read('plan.js');
  assert.match(plan, /computeStats\(\)/, 'floor stats not used');
  assert.match(plan, /wallSummary\(\)/, 'wall stats not used');
  // کنترل منفی: باید مسیر جایگزین داشته باشد تا کاغذ خالی صادر نشود
  assert.match(plan, /if \(!rows\.length/, 'no fallback when the plan has no tiles');
});

test('quote.js is loaded before plan.js uses it', () => {
  assert.ok(indexHtml.indexOf('lib/quote.js') < indexHtml.indexOf('plan.js'),
    'quote.js must load before plan.js');
});

/* ---------------- v2.20: خروجی اکسل ---------------- */

test('the PDF no longer promises a file that does not exist', () => {
  /* در v2.19 نوشته بودم «جزئیات کامل در فایل اکسل» ولی هیچ اکسلی
   * ساخته نمی‌شد. این تست جلوی تکرارش را می‌گیرد. */
  const plan = read('plan.js');
  const claimsExcel = /فایل اکسل/.test(plan);
  const buildsExcel = /function planExportQuoteCsv/.test(plan) && /kcCsv/.test(plan);
  assert.ok(!claimsExcel || buildsExcel,
    'PDF mentions an Excel file but no exporter exists');
});

test('the Excel button exists, is bound, and uses the CSV engine', () => {
  const app = read('app.js');
  const plan = read('plan.js');
  assert.ok(indexHtml.includes('id="rmQuoteCsv"'), 'Excel button missing from markup');
  assert.match(app, /rmQuoteCsv/, 'Excel button never bound');
  assert.match(plan, /planExportQuoteCsv/, 'exporter function missing');
  assert.ok(indexHtml.indexOf('lib/csv.js') < indexHtml.indexOf('plan.js'),
    'csv.js must load before plan.js');
});

test('the Excel export validates too — same guard as the PDF', () => {
  const plan = read('plan.js');
  const fn = plan.slice(plan.indexOf('function planExportQuoteCsv'));
  const body = fn.slice(0, fn.indexOf('\nfunction '));
  assert.match(body, /validate\(rows, tot\)/, 'CSV export skips validation');
  assert.match(body, /text\/csv;charset=utf-8/, 'wrong or missing MIME type');
});
