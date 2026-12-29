import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const idx=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../studio.css',import.meta.url),'utf8');
const env=fs.readFileSync(new URL('../env.js',import.meta.url),'utf8');
test('v2.63 one chic day theme, no night toggle',()=>{
 assert.match(idx,/v2\.63/); assert.doesNotMatch(idx,/btnTheme/);
 assert.match(idx,/فقط یک تم روز شیک/); assert.match(idx,/theme-color" content="#f6f4ef"/);});
test('photo first, no plan, surfaces + AI',()=>{
 for(const s of ['photo-first','surfAiBtn','۱ عکس کاشی بده']) assert.ok(idx.includes(s),s);
 for(const s of ['co-plan','planW','planL','planArea','۱ · پلان','پلان فضا']) assert.ok(!idx.includes(s),s);
 for(const s of ['facing','floor','left','right']) assert.ok(idx.includes(`data-surface-pick="${s}"`));
 assert.doesNotMatch(env,/syncPlan/); assert.match(env,/let pickerMode = false/); assert.match(env,/aiEnhance\(\)/); assert.match(css,/photo-first/);});
test('branding preserved',()=>{
 assert.match(idx,/EMPARS/); assert.match(idx,/EMPARS \| گروه امپارس/);});
