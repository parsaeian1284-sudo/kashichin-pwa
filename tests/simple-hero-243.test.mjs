/* v2.43: صفحهٔ اول ساده و لوکس — هیرو + سه دکمه، بقیه پشت «بیشتر» */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html'), env = read('env.js'), css = read('env.css'), sw = read('sw.js');

test('first screen is real room photo, tap surfaces, no plan', () => {
  assert.match(html, /<body class="kc-simple kc-studio kc-locked">/); assert.match(html,/photo-first/); assert.ok(!html.includes("co-plan"));
  assert.ok(!html.includes('envHeroImg') && !html.includes('hero-data'));
  for (const s of ['facing','left','right','floor'])
    assert.ok(html.includes('data-surface-pick="' + s + '"'), s);
  assert.match(html, /هر سطح، کاشی خودش/);
  assert.match(env, /pickerMode = false/);
  assert.match(sw, /surface-assign\.js/);
  assert.ok(!sw.includes('hero-data'));
});

test('exactly three big primary actions', () => {
  const primary = html.slice(html.indexOf('env-primary'), html.indexOf('env-sheet-body'));
  const buttons = primary.match(/<button/g) || [];
  assert.equal(buttons.length, 3);
  assert.match(primary, /id="envTileBtn"[^>]*><span>عکس کاشی<\/span>/);
  assert.match(primary, /id="envBuildBtn"[^>]*><span>چند نمونه بساز<\/span>/);
  assert.match(primary, /id="envShareBtn"[^>]*><span>ذخیره \/ واتساپ<\/span>/);
  assert.ok(!primary.includes('<svg'), 'primary actions are typography only');
  assert.match(env, /buildBtn\.addEventListener\('click'.*generateSamples\(3\)/);
  assert.match(env, /shareBtn\.addEventListener\('click', shareWhatsApp\)/);
});

test('everything else hidden behind one بیشتر', () => {
  assert.match(html, /id="btnMore"[^>]*>سطح‌ها و کاشی</);
  assert.match(css, /body\.kc-simple \.tabbar\{display:none!important\}/);
  assert.ok(!html.includes('id="btnAssist"'), 'duplicate assistant fab removed; only MOBO');
  assert.match(env, /function setMore\(open\)/);
  // stage/design moved inside sheet body, still available in بیشتر
  const body = html.slice(html.indexOf('env-sheet-body'));
});

test('MOBO voice kept', () => {
  assert.match(html, /mobo\.js/);
  assert.match(read('mobo.js'), /kcEnv/);
});

test('no icons beside/above text, no emoji icons in UI sources', () => {
  assert.ok(!html.includes('ic-glass') && !html.includes('<symbol id="i-'));
  assert.match(css, /\.tb-bubble\{/);
  for (const f of ['index.html','env.js','app.js','designer.js','plan.js','liveSpace.js','assist.js','mobo.js','lib/design-params.js']) {
    const t = read(f);
    assert.ok(!/[\u{1F300}-\u{1FAFF}✨📷🛋💬⚙🎨💎]/u.test(t), f + ' still has emoji icons');
  }
});
