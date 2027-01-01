/* v2.77: بخش‌های خوب فایل‌های Drive — مقایسه/کارت، عکس از گوشی، ریزتعامل؛ موجودی حذف شد */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v2.77 extras wired, final-quality v2.67 preserved', () => {
  const idx = read('index.html'), env = read('env.js');
  for (const f of ['extras.css','phone-pics.js','effects.js','sales.js'])
    assert.match(idx, new RegExp(f.replace('.', '\\.')));
  assert.match(env, /wzQuality = 'standard'/);
  assert.match(idx, /id="appVer">v2\.77</);
  assert.equal(JSON.parse(read('package.json')).version, '2.77.0');
  assert.match(read('sw.js'), /empars-v2\.77/);
});

test('v2.77: warehouse stock removed entirely at parsa request', () => {
  const idx = read('index.html');
  for (const gone of ['stock.js','stock-file.js','kcMenuStock','stockBtn','stockBox','موجودی انبار'])
    assert.ok(!idx.includes(gone), gone);
  assert.doesNotMatch(read('app.js'), /kcStock/);
  assert.doesNotMatch(read('menu.js'), /kcMenuStock|stockBtn/);
  assert.doesNotMatch(read('sw.js'), /stock/);
  assert.doesNotMatch(read('package.json'), /stock/);
  assert.doesNotMatch(read('design.css') + read('extras.css'), /stock/);
  assert.doesNotMatch(read('catalog-admin.js'), /موجودی/);
  // compare + customer card (non-stock) preserved
  assert.match(read('sales.js'), /مقایسه/);
  assert.match(read('sales.js'), /کارت مشتری/);
});

test('rejected parts stay out: no hold-to-delete, no free-Gemini share (hub adopted v2.77 from parsa code)', () => {
  const idx = read('index.html');
  assert.match(idx, /hub\.js/); // v2.77: خانهٔ لوزی کد خود پارسا
  assert.doesNotMatch(read('effects.js'), /confirm\s*=\s*function|fx-holding/);
  assert.doesNotMatch(read('phone-pics.js'), /Gemini|freeAi/);
  assert.match(idx, /هلدینگ سامان/); // header brand not hidden
});
