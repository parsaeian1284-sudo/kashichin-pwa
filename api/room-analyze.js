/* Vercel Serverless — تحلیل عکس اتاق مشتری (v2.38)
 * اول OpenRouter رایگان (nvidia/nemotron-3.5-super-vl:free با
 * OPENROUTER_API_KEY؛ سقف رایگان تقریبی ۲۰/دقیقه و ۵۰/روز) تا هیچ
 * نورون Cloudflare مصرف نشود و سهمیهٔ طراحی هلدینگ سامان بماند؛ اگر نشد،
 * Moondream روی Cloudflare Workers AI پشتیبان است با سقف سخت ۴ تحلیل
 * و ۴۰۰ نورون در روز (lib/cf-quota.js).
 * ⚠️ endpoint رایگان OpenRouter برای دادهٔ محرمانه/شخصی نیست؛ عکس
 * چهره، سند یا پلاک نباید فرستاده شود (در رابط هم هشدار داده می‌شود).
 * کلیدها را کاربر خودش در Vercel می‌گذارد؛ مقدارها هرگز به مرورگر نمی‌رود. */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');
const AUTH = require('../lib/auth.js');
const CF = require('../lib/cf-ai.js');
const Q = require('../lib/cf-quota.js');

const RL_SHORT = { limit: 3, windowMs: 60 * 1000 };
const RL_DAY = { limit: 12, windowMs: 24 * 60 * 60 * 1000 };
const MAX_BODY_BYTES = 3.2 * 1024 * 1024;
const rlShortState = new Map(), rlDayState = new Map();
let rlLastPrune = 0;
const quotaState = Q.createState();

function clientIp(req) {
  const h = (req && req.headers) || {};
  const xf = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  return String(Array.isArray(xf) ? xf[0] : xf).split(',')[0].trim() ||
    (req && req.socket && req.socket.remoteAddress) || 'unknown';
}
function rateLimitHit(req, res) {
  const now = Date.now();
  if (now - rlLastPrune > 10 * 60 * 1000) {
    rlLastPrune = now;
    rlPrune(rlShortState, now, RL_SHORT.windowMs);
    rlPrune(rlDayState, now, RL_DAY.windowMs);
  }
  const ip = clientIp(req);
  const a = rlCheck(rlShortState, ip, now, RL_SHORT);
  const b = rlCheck(rlDayState, ip, now, RL_DAY);
  if (!a.allowed || !b.allowed) {
    const retryAfterSec = Math.max(a.retryAfterSec, b.retryAfterSec);
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({ ok: false, mode: 'rate-limited', retryAfterSec });
    return true;
  }
  return false;
}
function isImageDataUrl(s) {
  return typeof s === 'string' && s.length > 200 && s.length < 2.6 * 1024 * 1024 &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]/.test(s.slice(0, 120));
}

module.exports = async function handler(req, res) {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const env = process.env;
  if (req.method === 'GET') {
    const orReady = CF.openRouterConfigured(env);
    res.status(200).json({ ok: true, configured: orReady || CF.configured(env),
      provider: orReady ? 'openrouter-vision' : (CF.configured(env) ? 'cloudflare-moondream' : null),
      model: orReady ? CF.openRouterModel(env)
        : (CF.configured(env) ? CF.modelFor('vision', env) : null),
      openRouterConfigured: orReady,
      moondreamFallback: CF.configured(env),
      warningFa: CF.OPENROUTER_WARNING_FA,
      missingEnv: (orReady ? [] : ['OPENROUTER_API_KEY']).concat(CF.missingEnvNames(env)),
      quota: Q.snapshot(quotaState) });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Method not allowed' }); return; }
  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > MAX_BODY_BYTES) { res.status(413).json({ ok: false, error: 'Payload too large' }); return; }
  if (rateLimitHit(req, res)) return;
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); }
  catch (e) { res.status(400).json({ ok: false, error: 'Bad JSON' }); return; }
  if (!isImageDataUrl(body.image)) {
    res.status(400).json({ ok: false, error: 'Invalid image' }); return;
  }
  /* ۱) OpenRouter رایگان اول — صفر نورون Cloudflare */
  if (CF.openRouterConfigured(env)) {
    try {
      const spec = CF.buildOpenRouterVision(env, body.image);
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 60000) : null;
      const r = await fetch(spec.url, { method: 'POST', headers: spec.headers,
        body: JSON.stringify(spec.body), signal: ctrl ? ctrl.signal : undefined })
        .finally(() => { if (timer) clearTimeout(timer); });
      const text = r.ok ? CF.parseOpenRouterVision(await r.json().catch(() => null)) : '';
      if (text) {
        res.status(200).json({ ok: true, mode: 'online', provider: 'openrouter-vision',
          model: spec.model, analysis: text.slice(0, 1600), hints: CF.roomHints(text),
          neurons: 0, warningFa: CF.OPENROUTER_WARNING_FA, quota: Q.snapshot(quotaState) });
        return;
      }
      console.error('openrouter vision failed', r.status);
    } catch (e) {
      console.error('openrouter vision error', e && e.message);
    }
    /* نشد؛ Moondream پشتیبان با نگهبان سهمیه */
  }
  if (!CF.configured(env)) {
    res.status(200).json({ ok: false, mode: 'offline',
      missingEnv: (CF.openRouterConfigured(env) ? [] : ['OPENROUTER_API_KEY'])
        .concat(CF.missingEnvNames(env)),
      warningFa: CF.OPENROUTER_WARNING_FA });
    return;
  }
  const est = Q.estimate.moondream();
  const gate = Q.reserve(quotaState, 'moondream', est);
  if (!gate.ok) {
    res.status(200).json({ ok: false, mode: 'quota', feature: 'moondream',
      messageFa: 'سقف تحلیل اتاق امروز پر شد تا سهمیهٔ طراحی بماند؛ فردا دوباره امتحان کن.',
      quota: gate.quota });
    return;
  }
  try {
    const spec = CF.buildMoondream(env, body.image);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 60000) : null;
    const r = await fetch(spec.url, { method: 'POST', headers: spec.headers,
      body: JSON.stringify(spec.body), signal: ctrl ? ctrl.signal : undefined })
      .finally(() => { if (timer) clearTimeout(timer); });
    if (!r.ok) {
      console.error('moondream upstream failed', r.status, (await r.text().catch(() => '')).slice(0, 200));
      Q.refund(quotaState, 'moondream', est);
      res.status(200).json({ ok: false, mode: 'upstream' });
      return;
    }
    const text = CF.parseMoondream(await r.json().catch(() => null));
    if (!text) {
      Q.refund(quotaState, 'moondream', est);
      res.status(200).json({ ok: false, mode: 'upstream' });
      return;
    }
    res.status(200).json({ ok: true, mode: 'online', provider: 'cloudflare-moondream',
      model: spec.model, analysis: text.slice(0, 1600), hints: CF.roomHints(text),
      neurons: est, quota: Q.snapshot(quotaState) });
  } catch (e) {
    console.error('room-analyze handler error', e && e.message);
    Q.refund(quotaState, 'moondream', est);
    res.status(200).json({ ok: false, mode: 'offline' });
  }
};
module.exports._internals = { clientIp, isImageDataUrl, quotaState, RL_SHORT, RL_DAY, MAX_BODY_BYTES };
