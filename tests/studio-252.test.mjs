import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const idx=read('index.html'), css=read('studio.css'), render=read('api/render.js'), prov=read('lib/providers.js');
test('v2.63 new atelier look, one chic day theme',()=>{
 assert.match(idx,/kc-studio/); assert.match(idx,/studio\.css/); assert.match(idx,/v2.77/);
 assert.doesNotMatch(idx,/btnTheme/); assert.match(idx,/فقط یک تم روز شیک/);
 assert.match(css,/--st-bg:#f6f4ef/); assert.match(css,/photo-first/); assert.match(css,/photo-ai/);});
test('photo-first workflow + real AI models named',()=>{
 for(const s of ['photo-first','عکس واقعی بساز','surfAiBtn']) assert.ok(idx.includes(s),s);
 for(const s of ['۱ · پلان','planW','planArea','co-plan']) assert.ok(!idx.includes(s),s);
 assert.match(prov,/gemini-2\.5-flash-image/); assert.match(prov,/flux-2-klein-4b/);
 assert.match(prov,/Nano Banana/);});
test('strict surface control in AI prompt, no rug, tile hero',()=>{
 assert.match(render,/SURFACE CONTROL \(strict\)/); assert.match(render,/Never swap/);
 assert.match(render,/genuinely different environment/); assert.match(render,/PRESERVE the customer room/); assert.match(render,/NO rug, NO carpet, NO mat/);
 for(const s of ['FLOOR:','LEFT WALL:','RIGHT WALL:','FAR WALL:']) assert.ok(render.includes(s),s);});
test('branding preserved',()=>{
 assert.match(idx,/EMPARS/); assert.match(idx,/EMPARS \| گروه امپارس/);});
