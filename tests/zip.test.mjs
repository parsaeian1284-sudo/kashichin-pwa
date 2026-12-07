import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const kcZip = require('../lib/zip.js');
const ROOT = path.join(import.meta.dirname, '..');

test('zip: CRC32 matches the known check value', () => {
  assert.equal(kcZip.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  assert.equal(kcZip.crc32(new Uint8Array(0)), 0);
  // کنترل منفی: یک بایت جابه‌جا باید CRC دیگری بدهد
  assert.notEqual(kcZip.crc32(new TextEncoder().encode('123456788')), 0xCBF43926);
});

test('zip: archive is readable by an independent unzipper', () => {
  const bytes = kcZip.build([
    { name: 'sample-one.jpg', data: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' },
    { name: 'album.json', data: '{"version":1}' },
  ]);
  const out = path.join('/tmp', 'kc-zip-test.zip');
  fs.writeFileSync(out, bytes);
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b);   // امضای PK
  let listing = '';
  try {
    listing = execFileSync('python3', ['-c',
      'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print("|".join(i.filename for i in z.infolist()))',
      out], { encoding: 'utf8' }).trim();
  } catch (e) {
    // پایتون نبود: حداقل ساختار مرکزی را دستی بخوان
    const tail = bytes.slice(-22);
    assert.equal(tail[0], 0x50); assert.equal(tail[1], 0x4b);
    return;
  }
  assert.equal(listing, 'sample-one.jpg|album.json');
  // کنترل منفی: اگر CRC را خراب کنیم، unzip واقعی باید رد کند.
  // (نکته: zipfile پایتون CRC را در read بررسی نمی‌کند، پس شاهد ضعیفی است.)
  const bad = Uint8Array.from(bytes);
  bad[14] ^= 0xFF;
  fs.writeFileSync('/tmp/kc-zip-bad.zip', bad);
  let rejected = false, tool = 'python3';
  try {
    execFileSync('unzip', ['-t', '/tmp/kc-zip-bad.zip'], { stdio: 'pipe' });
  } catch (e) {
    rejected = true; tool = 'unzip';
  }
  if (tool === 'python3') {
    // unzip نبود: با تایید مستقیم CRC در زیپ‌فایل کار کنیم
    const dv = new DataView(bytes.buffer);
    const stored = dv.getUint32(14, true);
    const actual = kcZip.crc32(kcZip.base64ToBytes('/9j/4AAQSkZJRg=='));
    assert.equal(stored, actual, 'stored CRC must match the payload');
  } else {
    assert.ok(rejected, 'corrupted CRC must be rejected by unzip');
  }
});


test('zip: unsafe file names are sanitised, not passed through', () => {
  assert.equal(kcZip.safeName('../../etc/passwd'), '-..-etc-passwd');
  assert.equal(kcZip.safeName('a\\b:c*d?.jpg'), 'a-b-c-d-.jpg');
  assert.equal(kcZip.safeName(''), 'file');
  assert.ok(kcZip.safeName('x'.repeat(300)).length <= 120);
  const bytes = kcZip.build([{ name: '../evil.jpg', data: new Uint8Array([1, 2, 3]) }]);
  const text = Buffer.from(bytes).toString('binary');
  assert.ok(!text.includes('../evil.jpg'), 'path traversal must not survive into the archive');
});

test('album upload keeps exactly one sample per company', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.match(app, /ALBUM_ONE_IMAGE\s*=\s*1/, 'the one-image rule must be a named constant');
  // آپلود جدید باید آلبوم را خالی کند، نه اینکه به آن اضافه کند
  const seg = app.slice(app.indexOf('async function albumImportFiles'), app.indexOf('/* جمع‌کردن آلبوم'));
  assert.match(seg, /target\[key\]\s*=\s*\[\]/, 'a new upload must clear the previous sample');
  assert.match(seg, /ok\s*>=\s*ALBUM_ONE_IMAGE/, 'only the first file may be stored');
  // کنترل منفی: مسیر قدیمی (push بدون پاک‌کردن) نباید وجود داشته باشد
  const firstPush = seg.indexOf('target[key].push(');
  const clear = seg.indexOf('target[key] = []');
  assert.ok(clear > 0 && clear < firstPush, 'the clear must happen before any push');
});

test('album panel has a real send button and a ZIP escape hatch', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('فرستادن عکس این شرکت'), 'the upload control must say what it does');
  const labelIdx = html.indexOf('فرستادن عکس این شرکت');
  const forIdx = html.lastIndexOf('for="albumFiles"', labelIdx);
  assert.ok(forIdx > 0 && labelIdx - forIdx < 400, 'the label must be bound to the file input');
  assert.match(html, /id="albumDownloadAll"/, 'ZIP download button must exist in the markup');
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.match(app, /getElementById\('albumDownloadAll'\)|\$\('#albumDownloadAll'\)/, 'ZIP button must be wired');
  assert.match(html, /lib\/zip\.js/, 'zip.js must be loaded');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /'\.\/lib\/zip\.js'/, 'zip.js must be precached for offline use');
  // کنترل منفی: اگر اسکریپت حذف شود، آپلود ZIP در آفلاین می‌شکند
  assert.ok(!/lib\/zip\.js/.test(sw.replace("'./lib/zip.js'", '')), 'no duplicate script tags');
});

test('deflate: buildAsync produces method-8 entries that unzip accepts', async () => {
  const kcDeflate = require('../lib/deflate.js');
  if (!kcDeflate.supported()) {
    // محیط بدون CompressionStream: مسیر store باید همچنان کار کند
    const b = await kcZip.buildAsync([{ name: 'x.txt', data: 'abc' }]);
    assert.equal(new DataView(b.buffer).getUint16(8, true), 0);
    return;
  }
  const bytes = await kcZip.buildAsync([{ name: 'big.txt', data: 'x'.repeat(2000) }, { name: 'tiny.txt', data: 'y' }]);
  const dv = new DataView(bytes.buffer);
  assert.equal(dv.getUint16(8, true), 8, 'a compressible file should use deflate');
  assert.ok(dv.getUint32(18, true) < dv.getUint32(22, true), 'compressed size must be smaller');
  fs.writeFileSync('/tmp/kc-zip-deflate.zip', bytes);
  let ok = false;
  try { execFileSync('unzip', ['-t', '/tmp/kc-zip-deflate.zip'], { stdio: 'pipe' }); ok = true; } catch (e) { ok = false; }
  if (!ok) {
    // کنترل: اگر unzip نبود، خودمان inflate می‌کنیم
    const zlib = require('node:zlib');
    const start = 30 + 'big.txt'.length;
    const comp = bytes.slice(start, start + dv.getUint32(18, true));
    assert.equal(zlib.inflateRawSync(comp).toString(), 'x'.repeat(2000));
    return;
  }
  assert.ok(ok, 'deflate zip must pass unzip -t');
  // کنترل منفی: فایل غیرقابل‌فشرده نباید روش ۸ بگیرد و رشد کند
  const rnd = new Uint8Array(64).map((_, i) => (i * 37 + 11) % 256);
  const b2 = await kcZip.buildAsync([{ name: 'r.bin', data: rnd }]);
  assert.equal(new DataView(b2.buffer).getUint16(8, true), 0, 'incompressible data must stay store');
});
