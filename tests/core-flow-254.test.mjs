import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const P=require('../lib/mobo-parse.js');
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('say environment, get several samples',()=>{
 const p=P.parse('دیوار سرویس، چند نمونه بساز',[]);
 assert.equal(p.environmentId,'bath-wall'); assert.equal(p.samplesAsk,true); assert.equal(p.samples,undefined);
 assert.equal(P.parse('کف حمام نمونه بده',[]).environmentId,'bath-floor');
 assert.equal(P.parse('داخل استخر چند چیدمان',[]).environmentId,'pool-inside');
 assert.equal(P.parse('آشپزخانه چند طرح',[]).environmentId,'kitchen');
 assert.equal(P.parse('کف پذیرایی',[]).environmentId,'living-floor');
});
test('core flow wired: upload tile, environment, AI samples strip',()=>{
 const idx=read('index.html'),env=read('env.js'),mobo=read('mobo.js'),css=read('studio.css');
 assert.match(idx,/۱ عکس کاشی بده/); assert.match(idx,/عکس با هوش مصنوعی بساز/);
 assert.match(idx,/id="sampleStrip"/); assert.match(idx,/id="envTileBtn"/);
 assert.match(env,/SAMPLE_VARIANTS/); assert.match(env,/askSampleCount\(\)/); assert.doesNotMatch(env,/generateSamples\(3\)/);
 for(const s of ['straight','brick','herringbone']) assert.ok(env.includes(s),s);
 assert.match(env,/offlineSamples/); assert.match(mobo,/p\.environmentId/); assert.match(mobo,/generateSamples/);
 assert.match(css,/\.sample-strip/);
 assert.equal(JSON.parse(read('package.json')).version,'2.75.0');
});
test('building facade samples carry size and specs',()=>{
 const p=P.parse('نمای ساختمان سایز شصت در صد و بیست چند نمونه بساز',[]);
 assert.equal(p.environmentId,'facade'); assert.equal(p.catalogSize,'60×120'); assert.equal(p.samplesAsk,true);
 const env=read('env.js'),render=read('api/render.js'),mobo=read('mobo.js');
 assert.match(env,/function tileSpec\(\)/); assert.match(env,/tileSpecFa/); assert.match(env,/setTileSize/);
 assert.match(render,/TILE SPECIFICATIONS \(exact\)/); assert.match(render,/BUILDING FACADE SAMPLE/);
 assert.match(render,/true tile scale/); assert.match(mobo,/setTileSize/);
});
