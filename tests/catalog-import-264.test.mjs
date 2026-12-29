import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
const CAT = require('../lib/setareh-catalog.js');
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('v2.64 real company catalog imported by company/size/faces', () => {
  const s60=CAT.bySize('60×60','setareh');
  assert.deepEqual(s60.map(i=>i.name),['آوش ۰۰۱','آیراد ۰۰۲','آنیکا ۰۰۲','دوحه ۰۰۱','کاران ۰۰۱','گلاره ۰۰۱','ماهین ۰۰۲','نولان ۰۰۵','هالین ۰۰۱','هانا ۰۰۱','هژین ۰۰۵','آرسا','مهدیس','گلاره','کاپریس ۰۰۱','کاپریس ۰۰۲']);
  assert.equal(s60.filter(i=>i.img).length,2); // فقط عکس تک‌کاشی بدون نوشته/گروه/صحنه
  assert.ok(CAT.bySize('60×120','setareh').length >= 11);
  assert.equal(CAT.bySize('80×80','amin').length, 3);
  assert.equal(CAT.bySize('60×120','amin').length, 1);
  assert.deepEqual(CAT.bySize('30×30','amin').map(i=>i.name),['کلکته','ریوا']);
  assert.equal(CAT.ITEMS.filter(i=>i.img).length,26);
  assert.equal(CAT.bySize('40×40','setareh').filter(i=>i.img).length,6);
  assert.equal(CAT.ITEMS.reduce((a,i)=>a+(i.faces?i.faces.length:0),0),52);
  for (const i of CAT.ITEMS.filter(i=>i.source==='drive:parsa-catalog')) {
    assert.ok(i.company && i.companyFa && i.faces.length>=1);
    for (const f of i.faces) assert.ok(f.startsWith('data:image/jpeg;base64,') || fs.existsSync(new URL('../'+f, import.meta.url)), f.slice(0,60));
  }
  assert.deepEqual(CAT.companies().map(c=>c.id), ['setareh','amin']);
});
test('v2.64 wiring: company filter, wizard company catalog, exact size kept', () => {
  const env=read('env.js'), html=read('index.html');
  assert.match(html,/کاتالوگ شرکت‌ها/); assert.match(html,/envCatalogCompanies/);
  assert.match(env,/data-company/); assert.match(env,/CAT\.bySize\(state\.catalogSize, state\.catalogCompany\)/);
  assert.match(env,/i\.company === state\.companyId/);
  assert.match(env,/state\.tileW = item\.w; state\.tileH = item\.h/);
  assert.equal(JSON.parse(read('package.json')).version,'2.64.0');
});
