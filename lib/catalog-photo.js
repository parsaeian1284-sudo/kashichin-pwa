'use strict';
/* Persistent catalogue-photo overrides (v2.66).
   Server storage uses the already-documented Supabase env vars and table
   kashichin_catalog_photos(design_id text primary key, image_data text,
   deleted boolean, updated_at timestamptz). No service key reaches browser. */
const MAX_IMAGE_CHARS = 1800000; // ~1.35 MB binary, ample for q92 1200px tile
function cleanId(v){const id=String(v||'').trim();return /^[a-z0-9][a-z0-9-]{0,79}$/.test(id)?id:'';}
function validImage(v){
  const s=String(v||'');
  if(s.length<100||s.length>MAX_IMAGE_CHARS)return false;
  const m=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(s);
  if(!m)return false;
  try{const b=Buffer.from(m[2],'base64');return b.length>100&&b.length<=1400000;}catch(e){return false;}
}
function sanitize(input){
  const e=input||{},id=cleanId(e.design_id||e.id);
  if(!id)return null;
  const deleted=!!e.deleted;
  const image=deleted?'':String(e.image_data||e.image||'');
  if(!deleted&&!validImage(image))return null;
  return {design_id:id,image_data:image,deleted,updated_at:new Date(+e.updated_at||Date.now()).toISOString()};
}
function supabase(env){const e=env||process.env;const url=String(e.KASHICHIN_SUPABASE_URL||'').trim().replace(/\/+$/,'');const key=String(e.KASHICHIN_SUPABASE_SERVICE_ROLE_KEY||'').trim();return url&&key?{url,key}:null;}
function missingEnv(env){const e=env||process.env,out=[];if(!String(e.KASHICHIN_SUPABASE_URL||'').trim())out.push('KASHICHIN_SUPABASE_URL');if(!String(e.KASHICHIN_SUPABASE_SERVICE_ROLE_KEY||'').trim())out.push('KASHICHIN_SUPABASE_SERVICE_ROLE_KEY');return out;}
async function req(env,path,opts){
  const sb=supabase(env);if(!sb)return null;
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),8000);
  try{return await fetch(sb.url+'/rest/v1/kashichin_catalog_photos'+path,Object.assign({},opts,{signal:ctl.signal,headers:Object.assign({apikey:sb.key,Authorization:'Bearer '+sb.key,'Content-Type':'application/json'},(opts&&opts.headers)||{})}));}
  finally{clearTimeout(t);}
}
async function list(env){
  if(!supabase(env))return {persistent:false,missingEnv:missingEnv(env),overrides:[]};
  const r=await req(env,'?select=design_id,image_data,deleted,updated_at&order=updated_at.asc',{method:'GET'});
  if(!r||!r.ok)throw new Error('catalog storage unavailable');
  const rows=await r.json();
  return {persistent:true,missingEnv:[],overrides:(Array.isArray(rows)?rows:[]).map(sanitize).filter(Boolean)};
}
async function save(input,env){
  const row=sanitize(input);if(!row)return {ok:false,error:'invalid'};
  if(!supabase(env))return {ok:false,error:'storage-not-configured',missingEnv:missingEnv(env)};
  const r=await req(env,'?on_conflict=design_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row)});
  if(!r||!r.ok)throw new Error('catalog storage unavailable');
  return {ok:true,persistent:true,override:row};
}
async function remove(id,env){
  const clean=cleanId(id);if(!clean)return {ok:false,error:'invalid'};
  if(!supabase(env))return {ok:false,error:'storage-not-configured',missingEnv:missingEnv(env)};
  const r=await req(env,'?design_id=eq.'+encodeURIComponent(clean),{method:'DELETE',headers:{Prefer:'return=minimal'}});
  if(!r||!r.ok)throw new Error('catalog storage unavailable');
  return {ok:true,persistent:true};
}
module.exports={MAX_IMAGE_CHARS,cleanId,validImage,sanitize,supabase,missingEnv,list,save,remove};
