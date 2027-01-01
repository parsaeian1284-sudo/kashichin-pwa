/* v2.78 برگشت صفحات + پرسش خروج در خانه؛ دکمهٔ گوشی و «برگشت» یک مسیر */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Nav = require('../lib/nav-core.js');
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('back returns to previous logical page, not always home', () => {
  const s = Nav.create();
  Nav.navigate(s, 'tab:tiles');
  Nav.navigate(s, 'tab:spaces');
  Nav.navigate(s, 'overlay:spaceLb');
  let r = Nav.back(s);
  assert.equal(r.action, 'apply'); assert.equal(r.popped, 'overlay:spaceLb');
  assert.equal(r.page, 'spaces');
  r = Nav.back(s);
  assert.equal(r.popped, 'tab:spaces'); assert.equal(r.page, 'tiles');
  r = Nav.back(s);
  assert.equal(r.popped, 'tab:tiles'); assert.equal(r.page, null);
  assert.deepEqual(s.stack, ['root']);
});

test('no duplicate consecutive layers; home resets history', () => {
  const s = Nav.create();
  assert.equal(Nav.navigate(s, 'tab:env'), true);
  assert.equal(Nav.navigate(s, 'tab:env'), false);
  Nav.navigate(s, 'overlay:kcMenu');
  Nav.navigate(s, 'overlay:kcMenu');
  assert.deepEqual(s.stack, ['root', 'tab:env', 'overlay:kcMenu']);
  Nav.resetHome(s);
  assert.deepEqual(s.stack, ['root']);
  assert.equal(Nav.canBack(s), false);
});

test('wizard steps back one by one, close clears all steps', () => {
  const s = Nav.create();
  Nav.navigate(s, 'tab:env');
  Nav.syncWizard(s, 0); Nav.syncWizard(s, 1); Nav.syncWizard(s, 2);
  assert.deepEqual(s.stack, ['root', 'tab:env', 'wizard:0', 'wizard:1', 'wizard:2']);
  let r = Nav.back(s);
  assert.equal(r.popped, 'wizard:2');
  Nav.syncWizard(s, 1); // دکمهٔ برگشت خود ویزارد هم همان قدم را نشان می‌دهد
  assert.equal(Nav.top(s), 'wizard:1');
  Nav.syncWizard(s, 0);
  assert.deepEqual(s.stack, ['root', 'tab:env', 'wizard:0']);
  r = Nav.back(s);
  assert.equal(r.popped, 'wizard:0'); assert.equal(r.page, 'env');
  Nav.syncWizard(s, 5); // پرش مستقیم به قدم ساخت، قدم‌های میانی هم هستند
  assert.equal(Nav.top(s), 'wizard:5');
  Nav.syncWizard(s, null);
  assert.deepEqual(s.stack, ['root', 'tab:env']);
});

test('overlay closed by user leaves stack without eating a back press', () => {
  const s = Nav.create();
  Nav.navigate(s, 'tab:tiles');
  Nav.navigate(s, 'overlay:albumPanel');
  Nav.navigate(s, 'overlay:tileModal');
  Nav.removeEntry(s, 'overlay:tileModal'); // خودش بست
  const r = Nav.back(s);
  assert.equal(r.popped, 'overlay:albumPanel');
  assert.equal(r.page, 'tiles');
});

test('exit asked only at root; stay keeps app usable repeatedly', () => {
  const s = Nav.create();
  Nav.navigate(s, 'tab:env');
  assert.equal(Nav.back(s).action, 'apply');
  for (let i = 0; i < 3; i++) {
    const ask = Nav.popstate(s); // دکمهٔ گوشی در خانه
    assert.equal(ask.action, 'ask-exit');
    assert.equal(s.exitOpen, true);
    const stay = Nav.popstate(s); // برگشت دوباره یعنی ماندن
    assert.equal(stay.action, 'stay');
    assert.equal(s.exitOpen, false);
    assert.deepEqual(s.stack, ['root']);
  }
  Nav.navigate(s, 'tab:tiles'); // بعد از ماندن، ناوبری هنوز کار می‌کند
  assert.equal(Nav.back(s).popped, 'tab:tiles');
  assert.equal(Nav.back(s).action, 'ask-exit');
  assert.equal(Nav.stay(s), true);
});

test('confirmed exit: next history back is real exit, no trap', () => {
  const s = Nav.create();
  assert.equal(Nav.back(s).action, 'ask-exit');
  assert.equal(Nav.confirmExit(s).action, 'exit');
  assert.equal(s.exitOpen, false);
  assert.equal(Nav.popstate(s).action, 'history-back');
  assert.equal(Nav.popstate(s).action, 'history-back');
});

test('visible text back everywhere appropriate, exit dialog Persian', () => {
  const html = read('index.html'), env = read('env.js'), sales = read('sales.js');
  assert.match(html, /id="btnBack"[^>]*>برگشت</);
  assert.match(html, /id="kcMenuClose">برگشت</);
  assert.match(html, /id="kcPhoneBack"[^>]*>برگشت</);
  assert.match(html, /id="albumBack"[^>]*>برگشت</);
  for (const id of ['ruClose', 'spzClose', 'r3dClose', 'lsClose', 'spClose', 'tmClose', 'abClose', 'pickClose'])
    assert.match(html, new RegExp('id="' + id + '"[^>]*>برگشت<'), id);
  assert.doesNotMatch(html, /aria-label="بستن">\s*<svg/); // بستن تصویری تنها نماند
  assert.match(env, /id="wzBack">برگشت</);
  assert.match(env, /kc-rm-close kc-back-text">برگشت</);
  assert.match(sales, /data-x="close">برگشت</);
  assert.match(html, /از EMPARS خارج می‌شوی؟/);
  assert.match(html, /id="kcExitStay"[^>]*>ماندن</);
  assert.match(html, /id="kcExitGo"[^>]*>خروج</);
  assert.match(html, /هلدینگ سامان/);
  assert.ok(!html.includes('موجودی انبار'));
});

test('hardware back wired with sentinel, honest exit attempt, precached v2.78', () => {
  const nav = read('navigation.js'), html = read('index.html'), sw = read('sw.js');
  assert.match(nav, /addEventListener\('popstate'/);
  assert.match(nav, /pushState\(\{ kcNavSentinel: true \}/);
  assert.match(nav, /window\.close\(\)/);
  assert.match(nav, /history\.back\(\)/);
  assert.match(nav, /دکمهٔ برگشت گوشی را یک بار دیگر بزن/);
  assert.match(nav, /overlay:kcMenu/);
  assert.match(nav, /overlay:kcResultModal/);
  assert.match(nav, /syncWizard/);
  assert.match(html, /lib\/nav-core\.js/);
  assert.match(html, /navigation\.js/);
  assert.match(html, /id="appVer">v2\.78</);
  assert.match(sw, /empars-v2\.78/);
  assert.match(sw, /lib\/nav-core\.js/);
  assert.match(sw, /navigation\.js/);
  assert.equal(JSON.parse(read('package.json')).version, '2.78.0');
});
