import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createRequire } from 'node:module'; const require=createRequire(import.meta.url);
const SV=require('../lib/scene-variants.js'); const P=require('../lib/providers.js');
const R=require('../api/render.js'); const CF=require('../lib/cf-ai.js');
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('v2.78 AI is front door; 3D only secondary',()=>{
 const idx=read('index.html'),env=read('env.js'),hub=read('hub.js'),css=read('design.css');
 assert.match(hub,/عکس کاشی بده، عکس واقعی بگیر/); assert.match(idx,/عکس کاشی بده،<br>عکس واقعی بگیر/);
 assert.match(idx,/id="homeGalleryBtn"/); assert.match(idx,/id="homeCameraBtn"/); assert.match(idx,/id="homeCatalogBtn"/);
 assert.match(idx,/>عکس واقعی<\/span>/); assert.match(idx,/چرخیدن در فضا/);
 assert.match(css,/body:not\(\.kc-3d-open\) #roomViewerCanvas/);
 assert.match(env,/openAiFlow/); assert.doesNotMatch(idx+env,/موجودی انبار/);
});
test('v2.78 four-step flow dimensions size layout count quality views',()=>{
 const env=read('env.js');
 for(const s of ['عکس کاشی','کجا؟','سایز و چیدمان','ساخت عکس واقعی','ابعاد این سطح','محیط‌های متفاوت','چند نمای یک فضا','چند عکس بسازم؟','کیفیت عکس؟'])
  assert.ok(env.includes(s),s);
 assert.match(env,/wzViewMode = 'varied'/); assert.match(env,/surfaceDims/);
 assert.match(env,/selectedSurfaces/); assert.match(env,/viewMode/);
});
test('v2.78 no silent offline, no auto-save, progress cancel retry',()=>{
 const env=read('env.js');
 assert.match(env,/چیدمان آفلاین را جای عکس AI نگذاشتم/);
 assert.match(env,/چیدمان آفلاین — AI نیست/);
 assert.match(env,/AbortController/); assert.match(env,/دوباره با محیط متفاوت/);
 assert.match(env,/محیط را عوض کن/); assert.doesNotMatch(env,/addToGallery\(sampleList/);
});
test('v2.78 immersive multi-view prompt and exact geometry guide',()=>{
 const body={environmentId:'bath-wall',sceneMode:'multi-view',view:'left',variantIndex:2,seed:99,
  surfaceDims:{surface:'facing',w:3,h:4},tileSpec:{name:'x',w:60,h:120},groutMm:2,layout:'brick',
  panels:{floor:'tile',left:'tile',right:'plain',back:'tile'},room:{W:3,L:4,H:2.7}};
 const prompt=R._internals.buildPrompt(body);
 assert.match(prompt,/EXACT TILE GRID.*main surface 3×4 metres/);
 assert.match(prompt,/exactly 5 columns across \(4 full \+ 1 cut tile about 59\.2 cm\) and 4 rows \(3 full \+ 1 cut tile about 39\.4 cm\)/);
 assert.match(prompt,/GEOMETRY GUIDE \(Roomsmith principle\)/);
 assert.match(prompt,/IMMERSIVE 3D ENVIRONMENT PHOTO/);
 assert.match(prompt,/MULTI-VIEW SAME ROOM/); assert.match(prompt,/only the camera moves/);
 assert.match(SV.promptFragment('bath-wall',2,99,'multi-view','front'),/SAME room architecture/);
});
test('v2.78 exact model routing with already-keyed routes only',()=>{
 const cf={CLOUDFLARE_ACCOUNT_ID:'a',CLOUDFLARE_API_TOKEN:'t'};
 assert.deepEqual(P.chainFor({...cf,GEMINI_API_KEY:'g'},'auto',true),[{provider:'cloudflare',role:'room'}]);
 assert.equal(P.defaultModel('cloudflare',{}),'@cf/black-forest-labs/flux-2-klein-4b');
 assert.equal(CF.modelFor('final',{}),'@cf/black-forest-labs/flux-2-dev');
 assert.equal(P.buildCloudflare({key:'t',accountId:'a',prompt:'p',model:CF.modelFor('final',{})}).multipart.steps,25);
 const api=read('api/render.js');
 assert.match(api,/bfl-flux-2-pro:room/); assert.match(api,/cloudflare-flux-2-dev:room/);
 assert.match(api,/cloudflare-klein-9b:room/); assert.match(api,/بدون ثبت‌نام\/پرداخت تازه/);
});
test('v2.78 QA: toast not over title, wizard not under nav, bubble recalcs',()=>{
 const css=read('design.css'),env=read('env.js'),hub=read('hub.js');
 assert.match(css,/\.toast\{top:auto!important;bottom:calc\(84px/);
 assert.match(css,/body\.kc-wizard-open \.env-actions/);
 assert.match(css,/body\.kc-studio \.kc-wizard\{top:calc\(72px/);
 assert.match(env,/kc-wizard-open'\); renderWizard\(\);\s*\n\s*if \(typeof moveTabBubble/);
 assert.match(hub,/kc-hub-open'\);\s*\n\s*if \(typeof moveTabBubble/);
});
