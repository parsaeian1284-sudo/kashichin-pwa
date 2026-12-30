/* EMPARS v2.66 — admin catalogue photo repair.
   Overrides live in IndexedDB on this device and, when Supabase server
   storage is configured, sync through api/catalog-photo (admin-only writes).
   Company account can read/use the repaired catalogue but never edit it. */
(function(){
'use strict';
var DB='empars-catalog-photos',STORE='overrides',originals={},overrides={},serverPersistent=false,serverMissing=[];
function $(id){return document.getElementById(id);}
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function fa(s){return String(s).replace(/\d/g,function(d){return '۰۱۲۳۴۵۶۷۸۹'[d];});}
function isAdmin(){try{return window.kcAuthState&&window.kcAuthState().role==='admin';}catch(e){return false;}}
function catalog(){return window.kcSetarehCatalog;}
function rememberOriginals(){var c=catalog();if(!c)return;c.ITEMS.forEach(function(i){if(!originals[i.id])originals[i.id]={img:i.img||'',faces:(i.faces||[]).slice()};});}
function applyOne(i){
  var o=overrides[i.id],orig=originals[i.id]||{img:'',faces:[]};
  if(o&&o.deleted){i.img='';i.faces=[];i.photoDeleted=true;}
  else if(o&&o.image_data){i.img=o.image_data;i.faces=[o.image_data];i.photoReplaced=true;i.photoDeleted=false;}
  else{i.img=orig.img||undefined;i.faces=orig.faces.slice();i.photoReplaced=false;i.photoDeleted=false;}
}
function applyAll(){rememberOriginals();var c=catalog();if(!c)return;c.ITEMS.forEach(applyOne);document.dispatchEvent(new CustomEvent('empars:catalog-photos'));}
function idb(){return new Promise(function(resolve,reject){var r=indexedDB.open(DB,1);r.onupgradeneeded=function(){r.result.createObjectStore(STORE,{keyPath:'design_id'});};r.onsuccess=function(){resolve(r.result);};r.onerror=function(){reject(r.error);};});}
function tx(mode,fn){return idb().then(function(db){return new Promise(function(resolve,reject){var t=db.transaction(STORE,mode),s=t.objectStore(STORE),out;try{out=fn(s);}catch(e){reject(e);return;}t.oncomplete=function(){resolve(out&&out.result);};t.onerror=function(){reject(t.error);};});});}
function loadLocal(){return tx('readonly',function(s){return s.getAll();}).then(function(rows){(rows||[]).forEach(function(r){if(r&&r.design_id)overrides[r.design_id]=r;});}).catch(function(){});}
function saveLocal(row){overrides[row.design_id]=row;applyAll();render();return tx('readwrite',function(s){s.put(row);}).catch(function(){});}
function deleteLocal(id){delete overrides[id];applyAll();render();return tx('readwrite',function(s){s.delete(id);}).catch(function(){});}
function status(msg){var el=$('kcCatalogPhotoStatus');if(el)el.textContent=msg;}
function syncStatus(){
  if(serverPersistent)status('ذخیرهٔ سرور فعال است؛ عکس اصلاح‌شده روی گوشی شرکت هم دیده می‌شود.');
  else status('فعلاً عکس اصلاح‌شده ماندگار روی همین گوشی ذخیره می‌شود. برای دیده‌شدن روی گوشی شرکت، ذخیرهٔ سرور Supabase باید تنظیم شود'+(serverMissing.length?' ('+serverMissing.join('، ')+')':'')+'.');
}
function loadServer(){
  return fetch('api/catalog-photo',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json();}).then(function(j){
    if(!j||!j.ok)return;serverPersistent=!!j.persistent;serverMissing=j.missingEnv||[];
    (j.overrides||[]).forEach(function(r){var local=overrides[r.design_id];if(!local||String(r.updated_at)>String(local.updated_at||'')){overrides[r.design_id]=r;tx('readwrite',function(s){s.put(r);}).catch(function(){});}});
    applyAll();render();syncStatus();
  }).catch(function(){syncStatus();});
}
function pushServer(row){
  return fetch('api/catalog-photo',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)})
    .then(function(r){return r.json().then(function(j){return {status:r.status,j:j};});})
    .then(function(out){if(out.j&&out.j.ok){serverPersistent=true;status('عکس ذخیره شد و روی سرور هم نشست ✅');}else{serverMissing=(out.j&&out.j.missingEnv)||serverMissing;syncStatus();}})
    .catch(function(){status('عکس روی همین گوشی ذخیره شد؛ سرور در دسترس نبود.');});
}
function removeServer(id){
  return fetch('api/catalog-photo',{method:'DELETE',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({design_id:id})})
    .then(function(r){return r.json();}).then(function(j){if(j&&j.ok)status('عکس اصلی برگشت و روی سرور هم ثبت شد ✅');else syncStatus();}).catch(function(){});
}
/* Preserve colour: no filter/normalize/contrast. Only centre-crop to the
   tile ratio and cap the long side at 1200px, JPEG quality .92. */
function processFile(file,item){
  return createImageBitmap(file).then(function(bmp){
    var ratio=item.w/item.h,sw=bmp.width,sh=bmp.height,sx=0,sy=0;
    if(sw/sh>ratio){sw=Math.round(sh*ratio);sx=Math.round((bmp.width-sw)/2);}else{sh=Math.round(sw/ratio);sy=Math.round((bmp.height-sh)/2);}
    var scale=Math.min(1,1200/Math.max(sw,sh)),w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
    var c=document.createElement('canvas');c.width=w;c.height=h;
    var x=c.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';
    x.drawImage(bmp,sx,sy,sw,sh,0,0,w,h);if(bmp.close)bmp.close();
    return c.toDataURL('image/jpeg',.92);
  });
}
function render(){
  var box=$('kcCatalogPhotoList');if(!box)return;
  var wrap=$('kcCatalogPhotos');if(wrap)wrap.hidden=!isAdmin();
  if(!isAdmin()){box.innerHTML='';return;}
  var c=catalog();if(!c)return;rememberOriginals();
  var q=(($('kcCatalogPhotoSearch')||{}).value||'').trim();
  var items=c.ITEMS.filter(function(i){return !q||(i.name+' '+i.companyFa+' '+i.size+' '+i.id).indexOf(q)>=0;});
  box.innerHTML=items.map(function(i){
    var o=overrides[i.id],state=o?(o.deleted?'عکس حذف شده':'عکس جایگزین شده'):(originals[i.id].img?'عکس اصلی':'بدون عکس');
    return '<div class="kc-cat-admin-row" data-design="'+esc(i.id)+'">'+
      (i.img?'<img src="'+i.img+'" alt="">':'<span class="kc-cat-admin-empty">بدون عکس</span>')+
      '<div class="kc-cat-admin-meta"><b>'+esc(i.name)+'</b><small>'+esc(i.companyFa)+' · '+fa(i.size)+' · '+state+'</small></div>'+
      '<label class="btn ghost kc-cat-admin-btn">جایگزین کن<input type="file" accept="image/*" hidden data-replace="'+esc(i.id)+'"></label>'+
      (i.img?'<button type="button" class="btn ghost kc-cat-admin-btn" data-delete-photo="'+esc(i.id)+'">حذف عکس</button>':'')+
      (o?'<button type="button" class="btn ghost kc-cat-admin-btn" data-restore-photo="'+esc(i.id)+'">برگردان</button>':'')+
      '</div>';
  }).join('')||'<p class="hint">طرحی پیدا نشد.</p>';
  box.querySelectorAll('[data-replace]').forEach(function(input){input.addEventListener('change',function(){
    var item=c.find(input.dataset.replace),file=input.files&&input.files[0];input.value='';
    if(!item||!file)return;status('در حال آماده‌کردن عکس '+item.name+'…');
    processFile(file,item).then(function(data){
      var row={design_id:item.id,image_data:data,deleted:false,updated_at:new Date().toISOString()};
      return saveLocal(row).then(function(){status('عکس '+item.name+' روی همین گوشی ذخیره شد ✅');return pushServer(row);});
    }).catch(function(){status('عکس خوانده نشد؛ یک عکس دیگر انتخاب کن.');});
  });});
  box.querySelectorAll('[data-delete-photo]').forEach(function(btn){btn.addEventListener('click',function(){
    var item=c.find(btn.dataset.deletePhoto);if(!item||!confirm('عکس «'+item.name+'» حذف شود؟ خود طرح می‌ماند و بعداً می‌توانی عکس تازه بگذاری یا برگردانی.'))return;
    var row={design_id:item.id,image_data:'',deleted:true,updated_at:new Date().toISOString()};
    saveLocal(row).then(function(){status('عکس '+item.name+' حذف شد.');pushServer(row);});
  });});
  box.querySelectorAll('[data-restore-photo]').forEach(function(btn){btn.addEventListener('click',function(){
    var id=btn.dataset.restorePhoto;deleteLocal(id).then(function(){status('عکس اصلی برگشت.');removeServer(id);});
  });});
}
function init(){
  rememberOriginals();
  var search=$('kcCatalogPhotoSearch');if(search)search.addEventListener('input',render);
  var settings=$('btnSettings');if(settings)settings.addEventListener('click',function(){setTimeout(render,60);});
  loadLocal().then(function(){applyAll();render();return loadServer();});
  setInterval(render,5000);
}
window.kcCatalogPhotos={render:render,applyAll:applyAll,_overrides:function(){return overrides;}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
