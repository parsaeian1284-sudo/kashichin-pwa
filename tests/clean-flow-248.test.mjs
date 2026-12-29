/* v2.49: گزینه‌های اضافه جلوی چشم نیستند؛ فقط جریان مفید */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = read('index.html'), css = read('env.css');

test('v2.49 version', () => {
  assert.equal(JSON.parse(read('package.json')).version, '2.64.0');
  assert.match(html, /id="appVer">v2.64</);
});

test('useful flow visible, extras inside closed details', () => {
  const adv = html.indexOf('id="envAdvanced"');
  assert.ok(adv > 0);
  assert.doesNotMatch(html, /<details[^>]*id="envAdvanced"[^>]*\bopen\b/);
  for (const id of ['envCompanies','envEnvironments','envCatalog','envRoomBtn','envTileBtn','envBuildBtn','envShareBtn'])
    assert.ok(html.indexOf(`id="${id}"`) < adv, id + ' before advanced');
  for (const id of ['envEngine','envQuota','envAnalyzeBtn','envSearchBtn','envCompareBox','envCalcOut','envBgBtn','envDecor','envLayouts','envCompany'])
    assert.ok(html.indexOf(`id="${id}"`) > adv, id + ' inside advanced');
});

test('duplicate buttons removed', () => {
  for (const id of ['envStageBtn','envDesignBtn','envWaBtn','envAi"','envExport'])
    assert.ok(!html.includes(`id="${id}`), id + ' gone');
});

test('old tabbar never in sight in simple mode', () => {
  assert.match(css, /body\.kc-simple \.tabbar\{display:none!important\}/);
  assert.match(html, /id="btnMore"[^>]*>سطح‌ها و کاشی</);
});
