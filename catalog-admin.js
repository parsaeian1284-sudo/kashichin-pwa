/* EMPARS v2.71 — admin catalogue photos from parsa's phone + photo repair.
   Overrides live in IndexedDB on this device and, when Supabase server
   storage is configured, sync through api/catalog-photo (admin-only writes).
   Company account can read/use the repaired catalogue but never edit it. */
(function(){
'use strict';
var DB='empars-catalog-photos',STORE='overrides',DESIGNS='designs',originals={},overrides={},customDesigns={},serverPersistent=false,serverMissing=[],phoneMode='existing',pendingFaces=[];
function $(id){return document.getElementById(id);}
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function fa(s){return String(s).replace(/\d/g,function(d){return '۰۱۲۳۴۵۶۷۸۹'[d];});}
function isAdmin(){try{return window.kcAuthState&&window.kcAuthState().role==='admin';}catch(e){return false;}}
function catalog(){return window.kcSetarehCatalog;}
function rememberOriginals(){var c=catalog();if(!c)return;c.ITEMS.forEach(function(i){if(!originals[i.id])originals[i.id]={img:i.img||'',faces:(i.faces||[]).slice()};});}
function applyOne(i){
  var o=overrides[i.id],orig=originals[i.id]||{img:'',faces:[]};
  if(o&&o.deleted){i.img='';i.faces=[];i.photoDeleted=true;}
  else if(o&&o.image_data){i.img=o.image_data;i.faces=(o.faces&&o.faces.length?o.faces:[o.image_data]).slice();i.photoReplaced=true;i.photoDeleted=false;}
  else{i.img=orig.img||undefined;i.faces=orig.faces.slice();i.photoReplaced=false;i.photoDeleted=false;}
}
function applyAll(){rememberOriginals();var c=catalog();if(!c)return;c.ITEMS.forEach(applyOne);document.dispatchEvent(new CustomEvent('empars:catalog-photos'));}
function idb(){return new Promise(function(resolve,reject){var r=indexedDB.open(DB,2);r.onupgradeneeded=function(){var d=r.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'design_id'});if(!d.objectStoreNames.contains(DESIGNS))d.createObjectStore(DESIGNS,{keyPath:'id'});};r.onsuccess=function(){resolve(r.result);};r.onerror=function(){reject(r.error);};});}
function tx(mode,fn,store){return idb().then(function(db){return new Promise(function(resolve,reject){var t=db.transaction(store||STORE,mode),s=t.objectStore(store||STORE),out;try{out=fn(s);}catch(e){reject(e);return;}t.oncomplete=function(){resolve(out&&out.result);};t.onerror=function(){reject(t.error);};});});}
function loadLocal(){
  var a=tx('readonly',function(s){return s.getAll();}).then(function(rows){(rows||[]).forEach(function(r){if(r&&r.design_id)overrides[r.design_id]=r;});}).catch(function(){});
  var b=tx('readonly',function(s){return s.getAll();},DESIGNS).then(function(rows){
    (rows||[]).forEach(function(r){if(r&&r.id)customDesigns[r.id]=r;});
    var c=catalog();if(c&&window.kcPhoneCatalog)window.kcPhoneCatalog.mergeDesigns(c.ITEMS,Object.values(customDesigns));
  }).catch(function(){});
  return Promise.all([a,b]);
}
function saveDesign(d){customDesigns[d.id]=d;var c=catalog();if(c&&window.kcPhoneCatalog)window.kcPhoneCatalog.mergeDesigns(c.ITEMS,[d]);rememberOriginals();applyAll();render();syncTileDb(d);return tx('readwrite',function(s){s.put(d);},DESIGNS).catch(function(){});}
function deleteDesign(id){delete customDesigns[id];var c=catalog();if(c){var i=c.ITEMS.findIndex(function(x){return x.id===id;});if(i>=0)c.ITEMS.splice(i,1);}delete originals[id];applyAll();render();return tx('readwrite',function(s){s.delete(id);},DESIGNS).catch(function(){});}
/* طرح تازهٔ گوشی در «کاشی‌های من» هم دیده شود */
function syncTileDb(d){
  try{
    if(typeof db==='undefined'||!db||!Array.isArray(db.tiles))return;
    if(db.tiles.some(function(t){return t.id===d.id;}))return;
    db.tiles.unshift({id:d.id,name:d.name,brand:d.companyFa,w:d.w,h:d.h,perBox:1,boxM2:Math.round(d.w*d.h/100)/100,grout:2,groutColor:'#d8d2c4',img:d.img,customCatalog:true});
    if(typeof saveDb==='function')saveDb();
    if(typeof renderTiles==='function')renderTiles();
  }catch(e){}
}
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

/* ---------- v2.71 افزودن عکس شرکت از گوشی مدیر اصلی ---------- */
function phoneStatus(msg){var el=$('kcPhoneStatus');if(el)el.textContent=msg||'';}
function phoneTarget(){
  if(phoneMode==='new'){
    var w=window.kcPhoneCatalog?window.kcPhoneCatalog.cleanDim(($('kcPhoneW')||{}).value):0;
    var h=window.kcPhoneCatalog?window.kcPhoneCatalog.cleanDim(($('kcPhoneH')||{}).value):0;
    return w&&h?{w:w,h:h}:null;
  }
  var c=catalog(),sel=$('kcPhoneDesign');
  return c&&sel?c.find(sel.value):null;
}
function fillPhoneDesigns(){
  var sel=$('kcPhoneDesign'),c=catalog();if(!sel||!c)return;
  var q=(($('kcPhoneSearch')||{}).value||'').trim(),cur=sel.value;
  var items=c.ITEMS.filter(function(i){return !q||(i.name+' '+i.companyFa+' '+i.size+' '+i.id).indexOf(q)>=0;});
  var sig=items.map(function(i){return i.id+(i.img?'1':'0');}).join(',');
  if(sel.dataset.sig===sig)return;sel.dataset.sig=sig;
  sel.innerHTML=items.map(function(i){
    return '<option value="'+esc(i.id)+'">'+esc(i.name)+' · '+esc(i.companyFa)+' · '+fa(i.size)+(i.img?'':' · عکس ندارد')+'</option>';
  }).join('')||'<option value="">طرحی پیدا نشد</option>';
  if(items.some(function(i){return i.id===cur;}))sel.value=cur;
}
function setPhoneMode(mode){
  phoneMode=mode==='new'?'new':'existing';
  var ex=$('kcPhoneExisting'),nw=$('kcPhoneNew');
  if(ex)ex.hidden=phoneMode!=='existing';
  if(nw)nw.hidden=phoneMode!=='new';
  var be=$('kcPhoneModeExisting'),bn=$('kcPhoneModeNew');
  if(be)be.classList.toggle('on',phoneMode==='existing');
  if(bn)bn.classList.toggle('on',phoneMode==='new');
  clearPending();
}
function clearPending(){
  pendingFaces=[];
  var pv=$('kcPhonePreview'),cf=$('kcPhoneConfirm');
  if(pv){pv.hidden=true;pv.innerHTML='';}
  if(cf)cf.hidden=true;
}
function showPending(){
  var pv=$('kcPhonePreview'),cf=$('kcPhoneConfirm');if(!pv||!cf)return;
  pv.innerHTML=pendingFaces.map(function(f){return '<img src="'+f+'" alt="پیش‌نمایش عکس کاشی">';}).join('');
  pv.hidden=!pendingFaces.length;cf.hidden=!pendingFaces.length;
  if(pendingFaces.length)phoneStatus(fa(pendingFaces.length)+' عکس آماده است؛ اگر تک‌کاشی و روبه‌روست ذخیره کن، وگرنه لغو کن و دوباره بگیر.');
}
function pickPhoneFiles(files){
  if(!isAdmin())return;
  var target=phoneTarget();
  if(!target){phoneStatus(phoneMode==='new'?'اول نام، شرکت و سایز درست را وارد کن.':'اول طرح را انتخاب کن.');return;}
  var list=Array.from(files||[]).filter(function(f){return /^image\//.test(f.type||'');}).slice(0,6);
  if(!list.length){phoneStatus('عکسی انتخاب نشد.');return;}
  phoneStatus('در حال آماده‌کردن عکس…');
  Promise.all(list.map(function(f){return processFile(f,target);})).then(function(faces){
    pendingFaces=faces;showPending();
  }).catch(function(){phoneStatus('عکس خوانده نشد؛ یک عکس دیگر بگیر یا انتخاب کن.');});
}
function savePending(){
  if(!isAdmin()||!pendingFaces.length)return;
  if(phoneMode==='new'){
    var d=window.kcPhoneCatalog&&window.kcPhoneCatalog.makeDesign({
      name:($('kcPhoneName')||{}).value,company:($('kcPhoneCompany')||{}).value,
      w:($('kcPhoneW')||{}).value,h:($('kcPhoneH')||{}).value,faces:pendingFaces});
    if(!d){phoneStatus('نام طرح، شرکت و سایز را کامل کن تا ذخیره شود.');return;}
    saveDesign(d).then(function(){
      phoneStatus('طرح «'+d.name+'» با عکسش روی همین گوشی ذخیره شد ✅ در کاتالوگ دیده می‌شود.');
      clearPending();var n=$('kcPhoneName');if(n)n.value='';
    });
    return;
  }
  var item=phoneTarget();if(!item){phoneStatus('اول طرح را انتخاب کن.');return;}
  var row={design_id:item.id,image_data:pendingFaces[0],faces:pendingFaces.slice(),deleted:false,updated_at:new Date().toISOString()};
  saveLocal(row).then(function(){
    phoneStatus('عکس «'+item.name+'» روی همین گوشی ذخیره شد ✅');
    clearPending();return pushServer(row);
  });
}
function initPhoneAdd(){
  var panel=$('kcPhoneAdd');if(!panel)return;
  panel.hidden=!(isAdmin()&&panel.dataset.open==='1');
  var be=$('kcPhoneModeExisting'),bn=$('kcPhoneModeNew');
  if(be)be.addEventListener('click',function(){setPhoneMode('existing');});
  if(bn)bn.addEventListener('click',function(){setPhoneMode('new');});
  var search=$('kcPhoneSearch');if(search)search.addEventListener('input',fillPhoneDesigns);
  var size=$('kcPhoneSize');
  if(size)size.addEventListener('change',function(){
    var parts=size.value.split('x');$('kcPhoneW').value=parts[0];$('kcPhoneH').value=parts[1];clearPending();
  });
  ['kcPhoneDesign','kcPhoneW','kcPhoneH'].forEach(function(id){
    var el=$(id);if(el)el.addEventListener('change',clearPending);
  });
  ['kcPhoneCamera','kcPhoneGallery'].forEach(function(id){
    var input=$(id);if(!input)return;
    input.addEventListener('change',function(){pickPhoneFiles(input.files);input.value='';});
  });
  var save=$('kcPhoneSave'),cancel=$('kcPhoneCancel');
  if(save)save.addEventListener('click',savePending);
  if(cancel)cancel.addEventListener('click',function(){clearPending();phoneStatus('لغو شد؛ چیزی ذخیره نشد.');});
  fillPhoneDesigns();
}

function render(){
  var box=$('kcCatalogPhotoList');if(!box)return;
  var wrap=$('kcCatalogPhotos');if(wrap)wrap.hidden=!isAdmin();
  var panel=$('kcPhoneAdd');if(panel)panel.hidden=!(isAdmin()&&panel.dataset.open==='1');
  if(isAdmin())fillPhoneDesigns();
  if(!isAdmin()){box.innerHTML='';return;}
  var c=catalog();if(!c)return;rememberOriginals();
  var q=(($('kcCatalogPhotoSearch')||{}).value||'').trim();
  var items=c.ITEMS.filter(function(i){return !q||(i.name+' '+i.companyFa+' '+i.size+' '+i.id).indexOf(q)>=0;});
  box.innerHTML=items.map(function(i){
    var o=overrides[i.id],state=i.source==='phone'?'از گوشی اضافه شده':o?(o.deleted?'عکس حذف شده':'عکس جایگزین شده'):(originals[i.id].img?'عکس اصلی':'بدون عکس');
    return '<div class="kc-cat-admin-row" data-design="'+esc(i.id)+'">'+
      (i.img?'<img src="'+i.img+'" alt="">':'<span class="kc-cat-admin-empty">بدون عکس</span>')+
      '<div class="kc-cat-admin-meta"><b>'+esc(i.name)+'</b><small>'+esc(i.companyFa)+' · '+fa(i.size)+' · '+state+'</small></div>'+
      '<label class="btn ghost kc-cat-admin-btn">جایگزین کن<input type="file" accept="image/*" hidden data-replace="'+esc(i.id)+'"></label>'+
      (i.img?'<button type="button" class="btn ghost kc-cat-admin-btn" data-delete-photo="'+esc(i.id)+'">حذف عکس</button>':'')+
      (o?'<button type="button" class="btn ghost kc-cat-admin-btn" data-restore-photo="'+esc(i.id)+'">برگردان</button>':'')+
      (i.source==='phone'?'<button type="button" class="btn ghost kc-cat-admin-btn" data-delete-design="'+esc(i.id)+'">حذف طرح</button>':'')+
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
  box.querySelectorAll('[data-delete-design]').forEach(function(btn){btn.addEventListener('click',function(){
    var item=c.find(btn.dataset.deleteDesign);if(!item||!confirm('طرح «'+item.name+'» که از گوشی اضافه شده حذف شود؟'))return;
    deleteDesign(item.id).then(function(){status('طرح '+item.name+' حذف شد.');});
  });});
  box.querySelectorAll('[data-restore-photo]').forEach(function(btn){btn.addEventListener('click',function(){
    var id=btn.dataset.restorePhoto;deleteLocal(id).then(function(){status('عکس اصلی برگشت.');removeServer(id);});
  });});
}
function init(){
  rememberOriginals();initPhoneAdd();
  var search=$('kcCatalogPhotoSearch');if(search)search.addEventListener('input',render);
  var settings=$('btnSettings');if(settings)settings.addEventListener('click',function(){setTimeout(render,60);});
  loadLocal().then(function(){applyAll();render();return loadServer();});
  setInterval(render,5000);
}
window.kcCatalogPhotos={render:render,applyAll:applyAll,_overrides:function(){return overrides;},_designs:function(){return customDesigns;}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
