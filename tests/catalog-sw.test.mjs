import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('tiles/brands.json + album.json are valid and every image exists', () => {
  const brands = JSON.parse(fs.readFileSync(path.join(ROOT, 'tiles/brands.json'), 'utf8'));
  assert.ok(Array.isArray(brands.brands) && brands.brands.length >= 5, 'brands.json should list >= 5 companies');
  assert.ok(Array.isArray(brands.order) && brands.order.length, 'brands.json must define order');

  // هر slug در order باید در brands باشد، و برعکس (بدون شرکت یتیم)
  const slugs = brands.brands.map(b => b.slug);
  for (const s of brands.order) assert.ok(slugs.includes(s), `order references unknown brand: ${s}`);
  for (const s of slugs) assert.ok(brands.order.includes(s), `brand not present in order: ${s}`);

  let totalTiles = 0;
  const seen = new Set();
  for (const b of brands.brands) {
    assert.match(b.slug, /^[a-z0-9][a-z0-9-]*$/, `bad slug: ${b.slug}`);
    assert.ok(b.name && typeof b.name === 'string', `brand ${b.slug} needs a display name`);
    assert.ok(Array.isArray(b.albums) && b.albums.length, `brand ${b.slug} needs an album`);
    for (const a of b.albums) {
      const adir = path.join(ROOT, 'tiles/img', b.slug, 'albums', a.id);
      assert.ok(fs.existsSync(adir), `album dir missing: ${b.slug}/${a.id}`);
      const aj = path.join(adir, 'album.json');
      assert.ok(fs.existsSync(aj), `album.json missing: ${b.slug}/${a.id}`);
      const cat = JSON.parse(fs.readFileSync(aj, 'utf8'));
      assert.equal(cat.brand, b.slug, `album.json brand mismatch in ${b.slug}/${a.id}`);
      assert.ok(Array.isArray(cat.tiles), `album.json tiles must be an array: ${b.slug}/${a.id}`);
      for (const t of cat.tiles) {
        assert.ok(t.id && typeof t.id === 'string', 'tile id required');
        assert.ok(!seen.has(t.id), `duplicate tile id across albums: ${t.id}`);
        seen.add(t.id);
        totalTiles++;
        assert.ok(typeof t.w === 'number' && t.w > 0, `invalid width: ${t.id}`);
        assert.ok(typeof t.h === 'number' && t.h > 0, `invalid height: ${t.id}`);
        assert.ok(typeof t.perBox === 'number' && t.perBox >= 1, `invalid perBox: ${t.id}`);
        assert.ok(typeof t.boxM2 === 'number' && t.boxM2 > 0, `invalid boxM2: ${t.id}`);
        if (t.img) assert.ok(fs.existsSync(path.join(adir, t.img)), `missing tile image: ${b.slug}/${a.id}/${t.img}`);
      }
    }
    // شمارش اعلام‌شده در brands.json باید با دیسک بخواند.
    // کاشی الگویی (بدون img) فایل ندارد و فقط در album.json شمرده می‌شود،
    // پس جمعِ دو منبع باید با count بخواند — عدد جعلی همچنان رد می‌شود.
    for (const a of b.albums) {
      const adir = path.join(ROOT, 'tiles/img', b.slug, 'albums', a.id);
      const files = fs.readdirSync(adir).filter(f => /\.(jpg|jpeg|png|webp|avif)$/i.test(f)).length;
      const aj = JSON.parse(fs.readFileSync(path.join(adir, 'album.json'), 'utf8'));
      const patternOnly = (aj.tiles || []).filter(t => !t.img).length;
      assert.equal(a.count, files + patternOnly,
        `brands.json count wrong for ${b.slug}/${a.id}: says ${a.count}, disk has ${files} files + ${patternOnly} pattern tiles`);
    }
  }
  /* v2.22: کاربر کاتالوگ را خالی کرد تا عکس خودش را بگذارد؛ قاعده عوض شد:
   * هر ۵ شرکت باید دست‌کم یک نمونه داشته باشند (ساختار نمرده) ولی دیگر
   * صدها کاشی‌ای که عکسشان اشتباه بود وجود ندارد. */
  assert.equal(brands.brands.length, 5, `expected 5 brands, found ${brands.brands.length}`);
  for (const b of brands.brands) {
    const n = b.albums.reduce((m, a) => m + (+a.count || 0), 0);
    assert.ok(n >= 1, `brand ${b.slug} has no tiles — the upload entry point needs one row to exist`);
  }
  assert.ok(totalTiles >= 5, `expected >= 5 tiles (one per brand), found ${totalTiles}`);
  assert.ok(!fs.existsSync(path.join(ROOT, 'tiles/catalog.json')), 'legacy tiles/catalog.json must be removed');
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
