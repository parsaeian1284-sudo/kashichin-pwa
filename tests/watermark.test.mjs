import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const WM = createRequire(import.meta.url)('../lib/watermark.js');

test('MFS black logo: transparent, a bit smaller, on photo bottom corner', () => {
  assert.equal(WM.BRAND, undefined);
  assert.equal(WM.LOGO_SRC, 'assets/mfs-logo-black.png');
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/mfs-logo-black.png')));
  const L = WM.layout(1080, 1080);
  assert.equal(L.logoW, 173); // 16% of width, down from 20%
  assert.ok(L.logoW < 1080 * 0.2, 'smaller than before');
  const src = read('lib/watermark.js');
  assert.match(src, /globalAlpha = 1/);
  assert.doesNotMatch(src, /globalAlpha = 0\./);
  assert.doesNotMatch(src, /fillStyle|roundRect|shadow/); // no light plate behind logo
  assert.match(src, /c\.height = canvas\.height/); // on the photo, no added bar
  assert.match(src, /drawCorner/);
});

test('no Holding Saman text under exported photos; its logo stays at app top', () => {
  const env = read('env.js');
  assert.doesNotMatch(env, /H \+ 110/); // no bar under the photo
  assert.match(env, /drawCorner\(x, W, H/);
  assert.doesNotMatch(read('designer.js'), /طراحی‌شده با استودیوی هوشمند هلدینگ سامان/);
  assert.doesNotMatch(read('plan.js'), /tail \+ ' · مقادیر/);
  assert.match(read('index.html'), /brand-mark[\s\S]*?assets\/saman-logo\.png[\s\S]*?<h1>هلدینگ سامان<\/h1>/); // Holding Saman logo + name together at top
});

test('MFS alone, transparent, in settings bottom and every image export path', () => {
  assert.match(read('index.html'), /mfsSettingsLogo/); assert.match(read('index.html'), /lib\/mfs-logo-data\.js/);
  assert.match(read('styles.css'), /\.mfs-settings-brand\{[^}]*background:transparent\}/);
  assert.match(read('styles.css'), /\.mfs-settings-brand img\{height:34px;width:auto;opacity:1\}/);
  for (const f of ['app.js','env.js','designer.js','liveSpace.js','room3d.js']) assert.match(read(f), /kcWatermark/, f);
  assert.match(read('plan.js'), /assets\/mfs-logo-black\.png/);
  assert.match(read('sw.js'), /lib\/mfs-logo-data\.js/);
});
