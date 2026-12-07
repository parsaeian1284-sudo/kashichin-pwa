import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('tiles/catalog.json has valid schema, unique IDs, and existing images', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'tiles/catalog.json'), 'utf8');
  const cat = JSON.parse(raw);
  assert.ok(Array.isArray(cat.tiles) && cat.tiles.length >= 300, 'catalog should have >= 300 tiles');
  const ids = new Set();
  for (const t of cat.tiles) {
    assert.ok(t.id && typeof t.id === 'string', 'tile id must be non-empty string');
    assert.ok(!ids.has(t.id), `duplicate tile id: ${t.id}`);
    ids.add(t.id);
    assert.ok(typeof t.w === 'number' && t.w > 0, `invalid width on ${t.id}`);
    assert.ok(typeof t.h === 'number' && t.h > 0, `invalid height on ${t.id}`);
    assert.ok(typeof t.perBox === 'number' && t.perBox >= 1, `invalid perBox on ${t.id}`);
    assert.ok(typeof t.boxM2 === 'number' && t.boxM2 > 0, `invalid boxM2 on ${t.id}`);
    if (t.img) {
      assert.ok(fs.existsSync(path.join(ROOT, t.img)), `missing tile image: ${t.img}`);
    }
  }
});

test('sw.js ASSETS all exist on disk', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const match = sw.match(/const\s+ASSETS\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(match, 'ASSETS array must exist in sw.js');
  const entries = [...match[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.ok(entries.length >= 35, 'sw.js should precache core assets');
  for (const rel of entries) {
    if (rel === './') continue;
    const p = path.join(ROOT, rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(p), `sw.js precache asset missing on disk: ${rel}`);
  }
  // سیاست v2.13: فایل‌های سنگین موتور سه‌بعدی عمداً precache نمی‌شوند؛
  // در tests/perf-guard.test.mjs هم کنترل شده‌اند — این‌جا فقط نگهبان دوم.
  assert.ok(!entries.includes('./three.min.js'), 'sw.js must NOT precache three.min.js');
  assert.ok(!entries.includes('./vendor/GLTFLoader.js'), 'sw.js must NOT precache GLTFLoader.js');
  assert.ok(!entries.includes('./vendor/RGBELoader.js'), 'sw.js must NOT precache RGBELoader.js');
  assert.ok(entries.includes('./lib/backup.js'), 'sw.js must precache lib/backup.js');
  assert.ok(entries.includes('./maskable-512.png'), 'sw.js must precache maskable-512.png');
});

test('index.html has no inline onclick handlers and references existing files', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!/\sonclick\s*=/.test(html), 'index.html should not contain inline onclick handlers');
  for (const m of html.matchAll(/<script\s+src="([^"]+)"/g)) {
    assert.ok(fs.existsSync(path.join(ROOT, m[1])), `missing script in index.html: ${m[1]}`);
  }
  for (const m of html.matchAll(/href="([^"]+\.(?:css|json|png))"/g)) {
    assert.ok(fs.existsSync(path.join(ROOT, m[1])), `missing href asset in index.html: ${m[1]}`);
  }
});

test('styles.css defines --font custom property', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.match(css, /--font:\s*[^;]+;/, 'styles.css must define --font in :root');
});

test('tools/build_masks.py does not hardcode /home/user output path', () => {
  const py = fs.readFileSync(path.join(ROOT, 'tools/build_masks.py'), 'utf8');
  assert.ok(!py.includes('/home/user/'), 'build_masks.py should use repo-relative output path');
});
