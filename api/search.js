/* Vercel Serverless — جست‌وجوی معنایی طرح با bge-m3 (v2.38)
 * پرس‌وجوی فارسی مشتری («روشن و لوکس برای حمام کوچک») و متن نامزدها با
 * @cf/baai/bge-m3 بردار می‌شوند و با کسینوس رتبه‌بندی برمی‌گردد.
 * نگهبان سهمیه: سقف ۱۰۰ نورون و ۴۰ جست‌وجو در روز؛ بدون کلید یا با پر
 * شدن سقف، مرورگر با رتبه‌بندی کلیدواژه‌ای آفلاین ادامه می‌دهد.
 * کلیدها: CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (در Vercel). */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');
const AUTH = require('../lib/auth.js');
const CF = require('../lib/cf-ai.js');
const Q = require('../lib/cf-quota.js');
const SEM = require('../lib/semantic.js');

const RL_SHORT = { limit: 10, windowMs: 60 * 1000 };
const RL_DAY = { limit: 80, windowMs: 24 * 60 * 60 * 1000 };
const MAX_BODY_BYTES = 64 * 1024;
const MAX_CANDIDATES = 48;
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
function cleanCandidates(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_CANDIDATES)
    .filter(c => c && c.id != null)
    .map(c => ({ id: String(c.id).slice(0, 80),
      text: String(c.text || '').replace(/[\u0000-\u001f<>]/g, ' ').slice(0, 200) }))
    .filter(c => c.text.trim());
}

module.exports = async function handler(req, res) {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const env = process.env;
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: CF.configured(env),
      model: CF.configured(env) ? CF.modelFor('embed', env) : null,
      missingEnv: CF.missingEnvNames(env), quota: Q.snapshot(quotaState) });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Method not allowed' }); return; }
  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > MAX_BODY_BYTES) { res.status(413).json({ ok: false, error: 'Payload too large' }); return; }
  if (rateLimitHit(req, res)) return;
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); }
  catch (e) { res.status(400).json({ ok: false, error: 'Bad JSON' }); return; }
  const query = String(body.query || '').slice(0, 200).trim();
  const candidates = cleanCandidates(body.candidates);
  if (!query || !candidates.length) {
    res.status(400).json({ ok: false, error: 'Invalid query' }); return;
  }
  if (!CF.configured(env)) {
    res.status(200).json({ ok: false, mode: 'offline', missingEnv: CF.missingEnvNames(env),
      results: SEM.offlineRank(query, candidates, 6) });
    return;
  }
  const chars = query.length + candidates.reduce((s, c) => s + c.text.length, 0);
  const est = Q.estimate.search(chars);
  const gate = Q.reserve(quotaState, 'search', est);
  if (!gate.ok) {
    res.status(200).json({ ok: false, mode: 'quota', feature: 'search',
      messageFa: 'سقف جست‌وجوی معنایی امروز پر شد؛ جست‌وجوی آفلاین ادامه می‌دهد.',
      results: SEM.offlineRank(query, candidates, 6), quota: gate.quota });
    return;
  }
  try {
    const spec = CF.buildEmbed(env, [query].concat(candidates.map(c => c.text)));
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 30000) : null;
    const r = await fetch(spec.url, { method: 'POST', headers: spec.headers,
      body: JSON.stringify(spec.body), signal: ctrl ? ctrl.signal : undefined })
      .finally(() => { if (timer) clearTimeout(timer); });
    if (!r.ok) {
      console.error('bge-m3 upstream failed', r.status, (await r.text().catch(() => '')).slice(0, 200));
      Q.refund(quotaState, 'search', est);
      res.status(200).json({ ok: false, mode: 'upstream',
        results: SEM.offlineRank(query, candidates, 6) });
      return;
    }
    const vectors = CF.parseEmbed(await r.json().catch(() => null));
    const results = vectors ? SEM.rankByVectors(candidates, vectors, 6) : [];
    if (!results.length) {
      Q.refund(quotaState, 'search', est);
      res.status(200).json({ ok: false, mode: 'upstream',
        results: SEM.offlineRank(query, candidates, 6) });
      return;
    }
    res.status(200).json({ ok: true, mode: 'online', provider: 'cloudflare-bge-m3',
      model: spec.model, results, neurons: est, quota: Q.snapshot(quotaState) });
  } catch (e) {
    console.error('search handler error', e && e.message);
    Q.refund(quotaState, 'search', est);
    res.status(200).json({ ok: false, mode: 'offline',
      results: SEM.offlineRank(query, candidates, 6) });
  }
};
module.exports._internals = { clientIp, cleanCandidates, quotaState, RL_SHORT, RL_DAY, MAX_CANDIDATES };
