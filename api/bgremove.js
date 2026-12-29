/* Vercel Serverless — حذف پس‌زمینهٔ عکس کاشی/دکور با Poof (v2.37، اختیاری)
 * فقط وقتی POOF_API_KEY در Vercel باشد روشن است (۱۰۰ اعتبار رایگان در ماه،
 * بدون کارت — poof.bg). کلید هرگز به مرورگر برنمی‌گردد؛ بدون کلید
 * configured:false و برنامه آفلاین/بدون این قابلیت ادامه می‌دهد.
 * POST https://api.poof.bg/v1/remove  multipart file + هدر x-api-key
 * پاسخ: PNG شفاف باینری → اینجا dataURL می‌شود. */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');
const AUTH = require('../lib/auth.js');

const RL_SHORT = { limit: 4, windowMs: 60 * 1000 };
const RL_DAY = { limit: 40, windowMs: 24 * 60 * 60 * 1000 };
const MAX_BODY_BYTES = 3.2 * 1024 * 1024;
const rlShortState = new Map(), rlDayState = new Map();
let rlLastPrune = 0;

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
function splitDataUrl(s) {
  const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(String(s || ''));
  if (!m || m[2].length < 200 || m[2].length > 2.6 * 1024 * 1024) return null;
  return { mime: m[1] === 'image/jpg' ? 'image/jpeg' : m[1], b64: m[2] };
}

module.exports = async function handler(req, res) {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const key = String(process.env.POOF_API_KEY || '').trim();
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: Boolean(key),
      missingEnv: key ? [] : ['POOF_API_KEY'],
      freeFa: 'Poof: ماهی ۱۰۰ حذف پس‌زمینهٔ رایگان، بدون کارت.' });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Method not allowed' }); return; }
  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > MAX_BODY_BYTES) { res.status(413).json({ ok: false, error: 'Payload too large' }); return; }
  if (rateLimitHit(req, res)) return;
  if (!key) { res.status(200).json({ ok: false, mode: 'offline', missingEnv: ['POOF_API_KEY'] }); return; }
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); }
  catch (e) { res.status(400).json({ ok: false, error: 'Bad JSON' }); return; }
  const img = splitDataUrl(body.image);
  if (!img) { res.status(400).json({ ok: false, error: 'Invalid image' }); return; }
  try {
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(img.b64, 'base64')], { type: img.mime }), 'tile.jpg');
    const base = String(process.env.POOF_BASE_URL || 'https://api.poof.bg').replace(/\/+$/, '');
    const r = await fetch(base + '/v1/remove', {
      method: 'POST', headers: { 'x-api-key': key }, body: form,
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      console.error('poof upstream failed', r.status, txt.slice(0, 200));
      res.status(200).json({ ok: false, mode: 'upstream' });
      return;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > 6 * 1024 * 1024) {
      res.status(200).json({ ok: false, mode: 'upstream' }); return;
    }
    res.status(200).json({ ok: true, mode: 'online',
      image: 'data:image/png;base64,' + buf.toString('base64') });
  } catch (e) {
    console.error('bgremove handler error', e && e.message);
    res.status(200).json({ ok: false, mode: 'offline' });
  }
};
module.exports._internals = { clientIp, splitDataUrl, RL_SHORT, RL_DAY, MAX_BODY_BYTES };
