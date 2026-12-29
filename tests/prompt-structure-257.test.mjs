import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v2.63 prompt structure: upload room style surface variations results',()=>{
 const idx=read('index.html'),env=read('env.js'),css=read('studio.css');
 for(const id of ['homeTileBtn','homeBuildBtn','envStyle','envGallery','envShareBtn']) assert.ok(idx.includes(`id="${id}"`),id);
 assert.match(env,/openResultPreview/); assert.match(env,/data-fav/); assert.match(env,/kc-rm-range/);
 assert.match(env,/دانلود عکس/); assert.match(css,/kc-result-modal/);
 assert.equal(JSON.parse(read('package.json')).version,'2.64.0');
 assert.match(read('sw.js'),/empars-v2\.64-r1/);
 assert.doesNotMatch(idx,/kcDark','1'/);
});
