import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v2.63 beautiful simple home: tile, environment, build',()=>{
 const idx=read('index.html'),css=read('studio.css'),env=read('env.js');
 assert.match(idx,/عکس کاشی بده/); assert.match(idx,/id="homeGalleryBtn"/); assert.match(idx,/id="homeBuildBtn"/);
 for(const e of ['bath-wall','living-floor','kitchen','facade','pool-inside','traditional'])
   assert.ok(idx.includes(`data-home-env="${e}"`),e);
 assert.match(idx,/بدون فرش · دکور خیلی کم · کاشی واضح و با مقیاس درست/);
 assert.match(css,/\.kc-home\{/); assert.match(css,/body:not\(\.kc-result\) \.photo-surface/);
 assert.match(css,/body:not\(\.kc-result\) \.env-sheet/);
 assert.match(env,/homeBuildBtn/); assert.match(env,/syncHomeEnv/);
 assert.doesNotMatch(env,/proposeDesigns\(\) \{[^}]*setMore\(true\)/s);
 assert.equal(JSON.parse(read('package.json')).version,'2.77.0');
 assert.match(read('sw.js'),/empars-v2.77/);
});
