/* v2.44: بدون آیکون کنار/بالای متن — قرص شیشه‌ای شناور، حباب لغزان، تایپوگرافی بزرگ */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html'), css = read('env.css'), app = read('app.js'), env = read('env.js');

test('tabbar is text-only floating glass pill with sliding bubble', () => {
  const navStart = html.indexOf('<nav class="tabbar"');
  const nav = html.slice(navStart, html.indexOf('</nav>', navStart));
  assert.ok(!nav.includes('<svg'), 'no tab icons');
  assert.match(nav, /class="tb-bubble"/);
  for (const label of ['عکس واقعی','کاشی‌ها','پیش‌نمایش','فضاها']) // v2.78: استودیو/اتاق فکر در منوی سه‌خط
    assert.ok(nav.includes('<span>' + label + '</span>'), label);
  assert.match(css, /\.tabbar\{[^}]*backdrop-filter:blur\(24px\)/);
  assert.match(css, /\.tb-bubble\{[^}]*transition:transform \.5s cubic-bezier/);
  assert.match(css, /\.tabbar \.tb\{[^}]*flex-direction:row/);
});

test('bubble slides on switch and follows finger drag', () => {
  assert.match(app, /function moveTabBubble\(\)/);
  assert.match(app, /function initTabBubble\(\)/);
  assert.match(app, /pointermove/);
  assert.match(app, /switchTab\(best\.dataset\.tab\)/);
  assert.match(env, /requestAnimationFrame\(moveTabBubble\)/);
});

test('no icon+text buttons anywhere; only icon-only controls keep svg', () => {
  assert.ok(!html.includes('class="ic"') && !html.includes('ic-glass'));
  assert.ok(!env.includes('#i-gear'));
  const buttons = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) || [];
  for (const b of buttons) {
    if (!b.includes('<svg')) continue;
    const text = b.replace(/<[^>]+>/g, '').trim();
    assert.equal(text, '', 'icon button must have no text: ' + b.slice(0, 80));
  }
});

test('primary actions are large typography', () => {
  assert.match(css, /body\.kc-simple \.env-primary \.btn\{min-height:88px/);
  assert.match(css, /body\.kc-simple \.env-primary \.btn span\{font-size:17px;font-weight:900/);
});
