import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
const CE = require('../lib/company-env.js');
const B = require('../lib/mobo-brain.js');
const P = require('../lib/mobo-parse.js');
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v2.63 MOBO knows every company info for the designer', () => {
  for (const id of ['setareh', 'amin', 'hafez', 'goharfam', 'nano']) {
    const info = CE.designerInfo(id);
    assert.ok(info && info.name && info.note && info.infoFa && info.useEn, id);
  }
  assert.match(CE.designerInfo('goharfam').infoFa, /استخری/);
  assert.match(CE.designerInfo('nano').useEn, /decorative/);
  assert.match(CE.designerInfo('hafez').infoFa, /بزرگ‌تر/);
  assert.equal(CE.designerInfo('setareh').catalog, true);
  assert.equal(CE.designerInfo('amin').catalog, false); // عکس کاتالوگ در راه، جعلی نیست
  assert.equal(CE.designerInfo('all'), null);
  assert.equal(CE.designerInfo('bogus'), null);
});

test('v2.63 brain understanding, proposals and quality carry company info', () => {
  const co = CE.designerInfo('goharfam');
  const a = B.analyze({ tile: { name: 'موزاییک آبی', w: 30, h: 30, finish: 'مات' },
    envId: 'pool-inside', company: co });
  assert.match(a.understoodFa, /شرکت گهرفام/);
  assert.ok(a.proposals.every(p => /company tile info from MOBO/.test(p.promptHintEn)
    && /swimming-pool/.test(p.promptHintEn)));
  const q = B.qualityFragment({ tile: { w: 30, h: 30 }, envId: 'pool-inside', company: co });
  assert.match(q, /Company tile info from MOBO for the designer/);
  // تناسب شرکت و محیط هم سنجیده می‌شود
  const bad = B.analyze({ tile: { w: 30, h: 30, finish: 'مات' }, envId: 'facade', company: co });
  assert.ok(bad.warnings.some(x => /گهرفام/.test(x)));
});

test('v2.63 MOBO hears «کاشی فلان شرکت»', () => {
  assert.equal(P.parse('موبو کاشی گهرفام رو داخل استخر بزن', []).companyId, 'goharfam');
  assert.equal(P.parse('کاشی ستاره دیوار سرویس چند نمونه بساز', []).companyId, 'setareh');
  assert.equal(P.parse('شرکت امین کف پذیرایی', []).companyId, 'amin');
  assert.equal(P.parse('کاشی حافظ نمای ساختمان', []).companyId, 'hafez');
  assert.equal(P.parse('نانو سرامیک دیوار اتاق', []).companyId, 'nano');
  assert.match(P.summarize({ companyName: 'گهرفام', tileName: 'موزاییک' }), /شرکت گهرفام/);
});

test('v2.63 wiring: wizard asks company, spec and server brief carry it', () => {
  const env = read('env.js'), mobo = read('mobo.js'), api = read('api/render.js');
  assert.match(env, /کاشی کدام شرکت است؟/);
  assert.match(env, /data-wz-company/);
  assert.match(env, /MOBO می‌داند:/);
  assert.match(env, /companyUseEn/);
  assert.match(env, /company: companyInfo\(\)/);
  assert.match(env, /setCompany\(id\)/);
  assert.match(mobo, /p\.companyId && env\.setCompany/);
  // سرور اطلاعات شرکت را از فهرست سفید خودش می‌گیرد، نه متن مرورگر
  assert.match(api, /CE\.designerInfo\(body\.companyId \|\| ts\.companyId\)/);
  assert.match(api, /DESIGNER BRIEF FROM MOBO/);
  assert.equal(JSON.parse(read('package.json')).version, '2.63.0');
  assert.match(read('sw.js'), /empars-v2\.63-r1/);
  assert.match(read('index.html'), /id="appVer">v2\.63</);
});
