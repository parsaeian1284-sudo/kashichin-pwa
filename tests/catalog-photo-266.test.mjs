import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createRequire} from 'node:module';const require=createRequire(import.meta.url);
const CP=require('../lib/catalog-photo.js');const CAT=require('../lib/setareh-catalog.js');
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const tiny='data:image/jpeg;base64,'+Buffer.alloc(500,7).toString('base64');
test('v2.66 catalogue audit: no exact duplicate face across designs',()=>{
 const seen=new Map();let faces=0;
 for(const i of CAT.ITEMS)for(const f of i.faces||[]){faces++;assert.ok(!seen.has(f),`${i.id} duplicates ${seen.get(f)}`);seen.set(f,i.id);}
 assert.equal(faces,52);assert.equal(seen.size,52);
});
test('v2.66 override validation rejects junk and oversize',()=>{
 assert.equal(CP.cleanId('../etc'),'');assert.equal(CP.validImage('data:text/html;base64,AAAA'),false);
 assert.equal(CP.validImage(tiny),true);assert.equal(CP.sanitize({design_id:'x',image_data:'no'}),null);
 assert.deepEqual(CP.sanitize({design_id:'setareh-60x120-005',deleted:true}).deleted,true);
});
test('v2.66 admin-only writes, company read-only, persistent storage honest',()=>{
 const api=read('api/catalog-photo.js'),client=read('catalog-admin.js'),auth=read('auth.js'),html=read('index.html');
 assert.match(api,/session\.role!=='admin'/);assert.match(api,/admin-only/);
 assert.match(html,/id="kcCatalogPhotos" hidden/);assert.match(html,/فقط مدیر اصلی/);
 assert.match(auth,/catPhotos\.hidden = state\.role !== 'admin'/);
 assert.match(client,/indexedDB\.open/);assert.match(client,/data-replace/);assert.match(client,/data-delete-photo/);assert.match(client,/data-restore-photo/);
 assert.match(client,/toDataURL\('image\/jpeg',\.92\)/);assert.doesNotMatch(client,/\.filter\s*=|globalCompositeOperation/);
 assert.match(read('docs/CATALOG-PHOTOS-266-fa.md'),/kashichin_catalog_photos/);
});
test('v2.66 no fake alike texture and reference not recompressed',()=>{
 const env=read('env.js'),studio=read('studio.css');
 assert.match(env,/عکس ندارد/);assert.match(env,/مرجع اصلی دوباره فشرده نمی‌شود/);
 assert.match(env,/state\.tileData = item\.img/);assert.doesNotMatch(studio,/#envCanvas\{filter:brightness/);
 assert.equal(JSON.parse(read('package.json')).version,'2.66.0');
});
