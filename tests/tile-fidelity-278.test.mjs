import test from 'node:test'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module'; const require=createRequire(import.meta.url);
const R=require('../api/render.js'); const P=require('../lib/providers.js');
const sharp=require('sharp');

const body={environmentId:'living-floor',surfaceDims:{surface:'floor',w:4,h:3},
 tileSpec:{name:'Andorra',w:80,h:80},groutMm:2,layout:'straight',groutColor:'#d8d2c4',
 panels:{floor:'Andorra',left:'plain',right:'plain',back:'plain'},room:{W:4,L:3,H:2.7}};

test('v2.78 exact grid: grout mm not cm, full plus cut counted',()=>{
 const g=R._internals.tileGrid(body);
 assert.equal(g.groutCm,0.2);
 assert.deepEqual([g.cols.total,g.cols.full,g.rows.total,g.rows.full],[5,4,4,3]);
 assert.match(R._internals.gridWords(g),/5 columns across \(4 full \+ 1 cut/);
 assert.match(R._internals.gridWords(g),/4 rows \(3 full \+ 1 cut/);
});

test('v2.78 prompt starts with fidelity lock and exact count',async()=>{
 const tile=await sharp({create:{width:80,height:80,channels:3,background:'#7a4a2b'}}).jpeg().toBuffer();
 const prompt=R._internals.buildPrompt({...body,tileImage:'data:image/jpeg;base64,'+tile.toString('base64')});
 assert.ok(prompt.startsWith('TILE FIDELITY LOCK'));
 assert.match(prompt,/FIRST reference image is a deterministic tiled surface/);
 assert.match(prompt,/Do NOT recolour, lighten, whiten, blue-shift, gold-shift, marble-ize/);
 assert.match(prompt,/exactly 5 columns across/);
 assert.doesNotMatch(prompt,/SECOND reference image is the exact tile face.*floor and walls/);
});

test('v2.78 tiled surface reference built from actual tile at exact scale, order surface/tile/geometry',async()=>{
 const tileBuf=await sharp({create:{width:160,height:160,channels:3,background:'#7a4a2b'}}).jpeg({quality:95}).toBuffer();
 const tileImg={mime:'image/jpeg',b64:tileBuf.toString('base64')};
 const room={mime:'image/jpeg',b64:tileImg.b64};
 const refs=await R._internals.referenceImages('room',{...body},room,tileImg);
 assert.deepEqual(refs.map(r=>r.role),['tiled-surface','tile-face','geometry']);
 assert.ok(refs[0].img.width<=511&&refs[0].img.height<=511);
 assert.equal(refs[0].img.grid.cols.total,5); assert.equal(refs[0].img.grid.rows.total,4);
 const form=await R._internals.cloudflareMultipart({multipart:{prompt:'p',width:1024,height:1024}},refs);
 assert.deepEqual([...form.keys()].filter(k=>k.startsWith('input_image')),
  ['input_image_0','input_image_1','input_image_2']);
 assert.equal(form.get('input_image_0').name,'tiled-surface-exact.jpg');
 assert.equal(form.get('input_image_1').name,'tile-face-exact.jpg');
});

test('v2.78 provider payloads keep reference order; no silent model-family switch',()=>{
 const refs=[{role:'tiled-surface',name:'s.jpg',img:{b64:'SURFACE',mime:'image/jpeg'}},
  {role:'tile-face',name:'t.jpg',img:{b64:'TILE',mime:'image/jpeg'}},
  {role:'geometry',name:'g.jpg',img:{b64:'GEO',mime:'image/jpeg'}}];
 const gem=P.buildGemini({key:'k',prompt:'p',b64:'GEO',tileB64:'TILE',refs});
 assert.deepEqual(gem.body.contents[0].parts.slice(1).map(x=>x.inline_data.data),['SURFACE','TILE','GEO']);
 const flux=P.buildFlux({key:'k',prompt:'p',b64:'GEO',tileB64:'TILE',refs});
 assert.deepEqual([flux.body.input_image,flux.body.input_image_2,flux.body.input_image_3],['SURFACE','TILE','GEO']);
 const env={GEMINI_API_KEY:'g',OPENAI_API_KEY:'o',CLOUDFLARE_ACCOUNT_ID:'a',CLOUDFLARE_API_TOKEN:'t'};
 assert.equal(P.fallbackFor(env,['cloudflare'],{tileFidelity:true}),null);
 assert.equal(P.fallbackFor({...env,BFL_API_KEY:'b'},['cloudflare'],{tileFidelity:true}),'flux');
});
