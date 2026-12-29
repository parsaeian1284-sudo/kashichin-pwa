import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const idx=read('index.html'), env=read('env.js'), css=read('studio.css');
test('v2.63 first screen real photo only, no plan drawing',()=>{
 assert.match(idx,/v2\.63/); assert.match(idx,/photo-first/);
 for(const s of ['co-plan','planW','planL','planArea','پلان فضا','۱ · پلان','surf-room','studio-plan-card'])
   assert.ok(!idx.includes(s),s);
 assert.doesNotMatch(idx,/class="[^"]*kc-picker/);
 for(const s of ['facing','floor','left','right'])
   assert.ok(idx.includes(`photo-surface`)&&idx.includes(`data-surface-pick="${s}"`),s);
 assert.ok(idx.includes('id="surfAiBtn"'));
 assert.match(env,/let pickerMode = false/);
 assert.match(env,/SA\.hitSurface\(scene\(\)/);
 assert.doesNotMatch(env,/syncPlan/);
 assert.match(css,/\.surf-picker\.photo-first/);
 assert.match(css,/#envCanvas\{opacity:1!important\}/);
 assert.equal(JSON.parse(read('package.json')).version,'2.63.0');
});
