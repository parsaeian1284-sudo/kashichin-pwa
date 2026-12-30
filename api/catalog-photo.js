'use strict';
/* GET: any signed-in account reads overrides. POST/DELETE: admin only. */
const AUTH=require('../lib/auth.js');
const CP=require('../lib/catalog-photo.js');
const CAT=require('../lib/setareh-catalog.js');
const {check:rlCheck}=require('../lib/ratelimit.js');
const rlState=new Map();
module.exports=async function handler(req,res){
  if(!AUTH.requireAuth(req,res,process.env))return;
  const session=req.kcSession;
  try{
    if(req.method==='GET'){const out=await CP.list(process.env);res.status(200).json(Object.assign({ok:true},out));return;}
    if(session.role!=='admin'){res.status(403).json({ok:false,mode:'admin-only',messageFa:'عوض کردن عکس کاتالوگ فقط برای مدیر اصلی است.'});return;}
    if(req.method!=='POST'&&req.method!=='DELETE'){res.status(405).json({ok:false,error:'Method not allowed'});return;}
    const gate=rlCheck(rlState,AUTH.clientIp(req)+'|catalog-photo',Date.now(),{limit:30,windowMs:60000});
    if(!gate.allowed){res.setHeader('Retry-After',String(gate.retryAfterSec));res.status(429).json({ok:false,mode:'rate-limited'});return;}
    const cl=+((req.headers||{})['content-length']||0);
    if(cl>CP.MAX_IMAGE_CHARS+10000){res.status(413).json({ok:false,error:'Payload too large'});return;}
    let body;try{body=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});}catch(e){res.status(400).json({ok:false,error:'Bad JSON'});return;}
    const id=CP.cleanId(body.design_id||body.id);
    if(!id||!CAT.find(id)){res.status(400).json({ok:false,error:'Unknown design'});return;}
    const out=req.method==='DELETE'?await CP.remove(id,process.env):await CP.save(body,process.env);
    if(!out.ok){res.status(out.error==='storage-not-configured'?503:400).json(Object.assign({ok:false,mode:out.error},out));return;}
    res.status(200).json(out);
  }catch(e){res.status(502).json({ok:false,mode:'storage-unavailable',messageFa:'ذخیرهٔ سرور در دسترس نیست؛ عکس روی همین گوشی نگه داشته شد.'});}
};
