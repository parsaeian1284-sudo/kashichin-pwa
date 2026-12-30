/* Vercel Serverless — دیکتهٔ پشتیبان MOBO با Whisper رایگان Cloudflare (v2.38)
 * وقتی SpeechRecognition مرورگر نیست یا خطا می‌دهد، گوشی تکه‌های حداکثر
 * ۲۵ ثانیه‌ای ضبط می‌کند و اینجا با @cf/openai/whisper-large-v3-turbo
 * فارسی رونویسی می‌شود. نگهبان سهمیه: سقف سخت ۳۰۰ نورون و ۱۲ تکه در روز
 * تا دیکته هرگز سهمیهٔ طراحی Flux را نخورد (lib/cf-quota.js).
 * کلیدها: CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (در Vercel). */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');
const AUTH = require('../lib/auth.js');
const CF = require('../lib/cf-ai.js');
const Q = require('../lib/cf-quota.js');

const RL_SHORT = { limit: 12, windowMs: 60 * 1000 };
const RL_DAY = { limit: 30, windowMs: 24 * 60 * 60 * 1000 };
const MAX_BODY_BYTES = 2.2 * 1024 * 1024;
const MAX_SECONDS = 30;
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
function splitAudio(s) {
  const m = /^data:audio\/[a-z0-9.+-]+(?:;[^;,=]+(?:=[^;,]+)?)*;base64,([A-Za-z0-9+/=]+)$/i.exec(String(s || ''));
  if (!m || m[1].length < 400 || m[1].length > 1.8 * 1024 * 1024) return null;
  return m[1];
}

module.exports = async function handler(req, res) {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const env = process.env;
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: CF.configured(env),
      model: CF.configured(env) ? CF.modelFor('whisper', env) : null,
      missingEnv: CF.missingEnvNames(env), quota: Q.snapshot(quotaState) });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Method not allowed' }); return; }
  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > MAX_BODY_BYTES) { res.status(413).json({ ok: false, error: 'Payload too large' }); return; }
  if (rateLimitHit(req, res)) return;
  if (!CF.configured(env)) {
    res.status(200).json({ ok: false, mode: 'offline', missingEnv: CF.missingEnvNames(env) });
    return;
  }
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); }
  catch (e) { res.status(400).json({ ok: false, error: 'Bad JSON' }); return; }
  const audio = splitAudio(body.audio);
  const seconds = Number(body.durationSec) || 0;
  if (!audio || seconds <= 0 || seconds > MAX_SECONDS) {
    res.status(400).json({ ok: false, error: 'Invalid audio' }); return;
  }
  const est = Q.estimate.whisper(seconds);
  const gate = Q.reserve(quotaState, 'whisper', est);
  if (!gate.ok) {
    res.status(200).json({ ok: false, mode: 'quota', feature: 'whisper',
      messageFa: 'سقف دیکتهٔ امروز پر شد تا سهمیهٔ طراحی بماند؛ با تایپ ادامه بده عزیزم.',
      quota: gate.quota });
    return;
  }
  try {
    const spec = CF.buildWhisper(env, audio);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 45000) : null;
    const r = await fetch(spec.url, { method: 'POST', headers: spec.headers,
      body: JSON.stringify(spec.body), signal: ctrl ? ctrl.signal : undefined })
      .finally(() => { if (timer) clearTimeout(timer); });
    if (!r.ok) {
      console.error('whisper upstream failed', r.status, (await r.text().catch(() => '')).slice(0, 200));
      Q.refund(quotaState, 'whisper', est);
      res.status(200).json({ ok: false, mode: 'upstream' });
      return;
    }
    const text = CF.parseWhisper(await r.json().catch(() => null));
    if (!text) {
      Q.refund(quotaState, 'whisper', est);
      res.status(200).json({ ok: false, mode: 'upstream' });
      return;
    }
    res.status(200).json({ ok: true, mode: 'online', provider: 'cloudflare-whisper',
      model: spec.model, text, neurons: est, quota: Q.snapshot(quotaState) });
  } catch (e) {
    console.error('transcribe handler error', e && e.message);
    Q.refund(quotaState, 'whisper', est);
    res.status(200).json({ ok: false, mode: 'offline' });
  }
};
module.exports._internals = { clientIp, splitAudio, quotaState, RL_SHORT, RL_DAY, MAX_BODY_BYTES, MAX_SECONDS };
