/* v2.78 هویت «لعاب و بند»: توکن معنایی، کنتراست AA، هدف لمسی، بدون آیکن کنار متن */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('design.css'), idx = read('index.html');

function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const token = name => css.match(new RegExp(name + ':(#[0-9a-f]{6})'))[1];

test('design tokens wired and precached, version 2.78', () => {
  assert.match(idx, /design\.css/);
  assert.match(read('sw.js'), /design\.css/);
  assert.match(read('sw.js'), /empars-v2\.78/);
  assert.equal(JSON.parse(read('package.json')).version, '2.78.0');
  assert.match(idx, /id="appVer">v2\.78</);
});

test('text pairs meet WCAG AA 4.5:1', () => {
  const pairs = [
    ['--em-ink', '--em-porcelain'], ['--em-ink-2', '--em-porcelain'],
    ['--em-brass-ink', '--em-porcelain'], ['--em-glaze-deep', '--em-glaze-soft'],
    ['--em-ink', '--em-brass-soft'],
  ];
  for (const [fg, bg] of pairs)
    assert.ok(contrast(token(fg), token(bg)) >= 4.5, `${fg} on ${bg}`);
  assert.ok(contrast('#ffffff', token('--em-glaze')) >= 4.5, 'white on glaze CTA');
  assert.ok(contrast('#ffffff', token('--em-glaze-deep')) >= 4.5, 'white on deep glaze');
});

test('touch targets, spacing scale, reduced motion', () => {
  assert.match(css, /button\{min-height:44px\}/);
  assert.match(css, /\.tb\{min-height:48px/);
  assert.match(css, /--em-s4:16px/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /:focus-visible\{outline:3px/);
});

test('signature grout, no icon beside text, Holding Saman stays', () => {
  assert.match(css, /--em-grout:repeating-linear-gradient/);
  assert.match(css, /\.panel-title::before\{content:none!important\}/);
  assert.match(idx, /هلدینگ سامان/);
  assert.match(idx, /id="btnSettings"[^>]*>تنظیمات</); // text, not gear icon
  assert.match(css, /#5c1418/); // v2.78: گرمای زرشکی مرجع پارسا فقط هویت خانه است
});
