/* تست‌های v2.39: هویت «موزاییک نور»، خوانایی روز/شب، کاهش حرکت، حفظ سهمیه */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const css = read('styles.css');
const envCss = read('env.css');
const moboCss = read('mobo.css');
const html = read('index.html');
const sw = read('sw.js');
const pkg = JSON.parse(read('package.json'));
const v239 = css.slice(css.indexOf('v2.39'));

test('v2.39 version is consistent in package, shell and service worker', () => {
  assert.equal(pkg.version, '2.63.0');
  assert.match(html, /id="appVer">v2.63</);
  assert.match(sw, /empars-v2.63-r1/);
  assert.ok(!html.includes('v2.39</span>'), 'old version label must be gone');
});

test('v2.39 identity is tile-grout mosaic, not a diamond galaxy copy', () => {
  assert.match(v239, /موزاییکِ نور/);
  assert.match(v239, /repeating-linear-gradient\(0deg,transparent 0 55px/); // grout grid
  assert.match(v239, /\.panel-title::before/); // four-tile motif
  assert.ok(!/galaxy|diamond/i.test(v239), 'no galaxy/diamond motif in v2.39 layer');
});

test('v2.39 readability: faint opacity text is overridden with solid ink', () => {
  assert.match(v239, /\.hint,[^{]+\{[^}]*opacity:1;color:var\(--ink2\)/s);
  assert.match(envCss.slice(envCss.indexOf('v2.39')), /\.env-hint\{opacity:1/);
  // دکمهٔ gold واقعاً طلایی با متن تیره است، نه سبز کم‌کنتراست قبلی
  assert.match(v239, /\.btn\.gold\{background:linear-gradient\(150deg,#ffe9a8[^}]*color:#171204/);
  assert.match(v239, /::placeholder\{color:var\(--ink3\);opacity:1\}/);
});

test('v2.39 motion respects prefers-reduced-motion everywhere', () => {
  for (const [name, sheet] of [['styles', css], ['env', envCss], ['mobo', moboCss]]) {
    assert.match(sheet, /prefers-reduced-motion/, `${name}.css must honour reduced motion`);
  }
  assert.match(v239, /animation-duration:\.001s!important/);
});

test('v2.39 keeps v2.38 quota panel and tools in the shell', () => {
  assert.match(html, /id="envQuota"/);
  assert.match(html, /id="envFinalBtn"/);
  assert.match(html, /تنظیمات دقیق و ابزارها/);
  assert.match(envCss, /\.env-quota\{/);
});
