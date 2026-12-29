import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);
const B=require('../lib/mobo-brain.js'); const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v2.63 MOBO understands tile/env/specs and proposes 3 reasoned designs',()=>{
 const a=B.analyze({tile:{name:'آرتیام ۰۰۵',w:60,h:120,finish:'براق'},envId:'bath-wall'});
 assert.match(a.understoodFa,/دیوار سرویس/); assert.equal(a.proposals.length,3);
 assert.ok(a.proposals.every(p=>p.reasonFa&&p.design.density==='light'&&/بدون فرش/.test(p.qualityFa)));
 assert.notEqual(a.proposals[0].layout,a.proposals[1].layout);
});
test('suitability warnings: glossy wet floor, large pool, small facade',()=>{
 assert.ok(B.analyze({tile:{w:60,h:60,finish:'براق'},envId:'bath-floor'}).warnings.some(x=>/لیز/.test(x)));
 assert.ok(B.analyze({tile:{w:120,h:120,finish:'مات'},envId:'pool-inside'}).warnings.length);
 assert.ok(B.analyze({tile:{w:30,h:30,finish:'مات'},envId:'facade'}).warnings.some(x=>/نما/.test(x)));
});
test('quality fragment strict, no rug, true scale',()=>{
 const q=B.qualityFragment({tile:{w:60,h:120},envId:'facade'});
 assert.match(q,/NO rug/); assert.match(q,/60x120/); assert.match(q,/mostly uncovered/);
});
test('wiring: brain panel, samples use proposals, render quality, version',()=>{
 assert.match(read('index.html'),/id="moboBrain"/); assert.match(read('index.html'),/lib\/mobo-brain\.js/);
 assert.match(read('env.js'),/proposeDesigns/); assert.match(read('env.js'),/brain\.proposals/);
 assert.match(read('mobo.js'),/proposeDesigns/); assert.match(read('api/render.js'),/qualityFragment/);
 assert.equal(JSON.parse(read('package.json')).version,'2.64.0');
 assert.match(read('sw.js'),/empars-v2\.64-r1/);
});
