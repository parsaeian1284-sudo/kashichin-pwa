/* v2.77 خانهٔ لوزی زرشکی از کد خود پارسا؛ هلدینگ دیده می‌شود، موجودی برنمی‌گردد */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const idx = read('index.html'), hub = read('hub.js'), css = read('hub.css'), design = read('design.css');

test('hub wired, precached, version 2.77', () => {
  assert.match(idx, /hub\.css/);
  assert.match(idx, /hub\.js/);
  assert.match(idx, /id="btnHome"[^>]*>خانه</);
  assert.match(read('sw.js'), /hub\.css/);
  assert.match(read('sw.js'), /hub\.js/);
  assert.match(read('sw.js'), /empars-v2\.77/);
  assert.equal(JSON.parse(read('package.json')).version, '2.77.0');
  assert.match(idx, /id="appVer">v2\.77</);
});

test('burgundy diamond home from parsa code, Holding stays visible', () => {
  assert.match(hub, /کاشی، پیش از نصب/);
  for (const label of ['عکس کاشی بده، عکس واقعی بگیر', 'کاشی‌ها', 'فضاها', 'استودیو', 'پیش‌نمایش'])
    assert.ok(hub.includes(label), label);
  assert.match(css, /#5a1722/);
  assert.match(css, /#f2a52e/);
  assert.match(css, /rotate\(45deg\)/);
  assert.match(css, /body\.kc-locked #hub\{display:none\}/);
  assert.doesNotMatch(css, /brand-txt\{display:none\}/); // زیپ هلدینگ را پنهان می‌کرد؛ رد شد
  assert.match(idx, /هلدینگ سامان/);
  assert.match(design, /--em-glaze:#5a1722/);
});

test('no stock returns; secondary stays in three-line menu; bottom nav text-only', () => {
  for (const src of [idx, hub, css]) {
    assert.ok(!src.includes('موجودی انبار'));
    assert.ok(!/stock/i.test(src));
  }
  assert.match(idx, /id="btnMenu"[^>]*aria-label="منوی سه‌خط"/);
  const nav = idx.slice(idx.indexOf('<nav class="tabbar"'), idx.indexOf('</nav>', idx.indexOf('<nav class="tabbar"')));
  assert.doesNotMatch(nav, /<svg|<img/);
  assert.match(css, /body\.kc-hub-open \.tabbar\{display:none/);
});

test('viewed tile photos cached at runtime, not precached at install', () => {
  const sw = read('sw.js');
  assert.match(sw, /empars-photos/);
  assert.match(sw, /k !== 'empars-photos'/);
});
