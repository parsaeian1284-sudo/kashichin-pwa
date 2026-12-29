import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

test('index.html does not load three.js/GLTFLoader/RGBELoader eagerly (perf: first load stays light)', () => {
  const eager = [...html.matchAll(/<script\s+[^>]*?src="([^"]+)"/g)].map(m => m[1]);
  // کنترل منفیِ رگرسیون: اگر کسی دوباره اسکریپت سه‌بعدی را سمت HTML بیاورد، این‌جا قرمز می‌شود
  assert.ok(!eager.includes('three.min.js'), 'three.min.js must not be an eager <script> in index.html');
  assert.ok(!eager.includes('vendor/GLTFLoader.js'), 'GLTFLoader must not be an eager <script>');
  assert.ok(!eager.includes('vendor/RGBELoader.js'), 'RGBELoader must not be an eager <script>');
  // کنترل مثبت: اگر هیچ اسکریپتی نبود، تست بالا بی‌معنی بود — پوسته باید واقعاً اسکریپت داشته باشد
  assert.ok(eager.length >= 5, 'app shell scripts must still exist');
  assert.ok(eager.includes('lib/backup.js'), 'lib/backup.js must be loaded by the shell');
});

test('every app shell script is deferred', () => {
  const tags = [...html.matchAll(/<script\s+([^>]*src="(?:app|liveSpace|plan|designer|lib\/backup)\.js"[^>]*)>/g)];
  assert.equal(tags.length, 5, 'expected 5 shell scripts (assist removed, only MOBO)');
  for (const [, attrs] of tags) {
    assert.match(attrs, /\bdefer\b/, `script tag missing defer: ${attrs}`);
    assert.ok(!/\basync\b/.test(attrs), `shell scripts must keep order (no async): ${attrs}`);
  }
});

test('app.js lazy-loads the 3D engine on demand and handles the loading state', () => {
  assert.match(app, /function loadThreeDeps\s*\(/, 'app.js must define loadThreeDeps');
  assert.match(app, /THREE_DEPS\s*=\s*\[[^\]]*three\.min\.js/, 'THREE_DEPS must list three.min.js');
  assert.match(app, /loadThreeDeps\(\)\.then/, 'ensure3D must await loadThreeDeps');
  assert.match(app, /function show3DLoader\s*\(/, 'loading overlay helper must exist');
  // ensure3D نباید با نبودِ THREE فوراً failed را روشن کند (کنترل منفی رفتار قدیمی)
  const ensure = app.slice(app.indexOf('function ensure3D'));
  const head = ensure.slice(0, 700);
  assert.ok(!/typeof THREE === 'undefined'\)\s*\{\s*R3\.failed = true/.test(head),
    'ensure3D must NOT permanently fail when THREE is simply not loaded yet');
});

test('tile gallery images are lazy with async decoding', () => {
  assert.match(app, /loading="lazy"\s+decoding="async"/, 'tile card images must be lazy+async');
  // کنترل منفی: کارت گالری نباید img بدون loading="lazy" بسازد
  const card = app.slice(app.indexOf('card.innerHTML'), app.indexOf('card.innerHTML') + 600);
  assert.ok(!/<img[^>]*class="thumb"[^>]*(?!loading="lazy")[^>]*>/.test(card.replace(/loading="lazy"[^>]*/, '')) || /loading="lazy"/.test(card),
    'thumb img must carry loading="lazy"');
});

test('sw.js keeps 3D engine files out of precache (on-demand caching)', () => {
  const match = sw.match(/const\s+ASSETS\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(match, 'ASSETS array must exist in sw.js');
  const entries = [...match[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  // کنترل منفیِ رگرسیون: برگرداندن فایل‌های سنگین به precache باید تست را قرمز کند
  assert.ok(!entries.includes('./three.min.js'), 'three.min.js must NOT be precached');
  assert.ok(!entries.includes('./vendor/GLTFLoader.js'), 'GLTFLoader must NOT be precached');
  assert.ok(!entries.includes('./vendor/RGBELoader.js'), 'RGBELoader must NOT be precached');
  assert.ok(!entries.includes('./assets/pbr/studio_small_08_1k.hdr'), 'HDR env must NOT be precached');
  // کنترل مثبت: پوسته باید همچنان precache شود وگرنه تست بالا بی‌معنی است
  assert.ok(entries.includes('./index.html') && entries.includes('./app.js'), 'shell must remain precached');
  assert.ok(entries.includes('./lib/backup.js'), 'lib/backup.js must be precached');
});
