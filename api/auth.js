/* Vercel Serverless — قفل ورود EMPARS (v2.63)
 * GET    وضعیت: تنظیم شده؟ وارد شده؟ (فقط اسم متغیرهای کم، هرگز مقدار)
 * POST   ورود با { identifier, password } — شناسه برای حساب هلدینگ
 *        «holding» و برای مدیر اصلی ایمیل پارساست. رمزها فقط در
 *        Environment Variables ورسل‌اند و پارسا خودش آن‌ها را می‌گذارد.
 * DELETE خروج/قفل: کوکی نشست پاک می‌شود.
 * تلاش ناموفق per-IP+شناسه محدود است (۵ بار در ۱۵ دقیقه؛ حافظهٔ نمونهٔ
 * سرورلس، best-effort مثل بقیهٔ محدودسازهای برنامه). */
'use strict';
const AUTH = require('../lib/auth.js');
const ACT = require('../lib/activity.js');
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');

const MAX_BODY_BYTES = 4 * 1024;
const FAIL_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };
const failState = new Map();
let lastPrune = 0;

function statusBody(req, res) {
  const configured = AUTH.configured(process.env);
  const session = configured ? AUTH.refreshSession(req, res, process.env) : null;
  return {
    ok: true,
    configured,
    authenticated: Boolean(session),
    account: session ? { role: session.role, displayName: session.displayName } : null,
    expiresAt: session ? session.expiresAt : null,
    sessionHours: AUTH.sessionHours(process.env, session),
    missingEnv: AUTH.missingEnv(process.env),
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    res.status(200).json(statusBody(req, res));
    return;
  }
  if (!AUTH.originOk(req)) {
    res.status(403).json({ ok: false, mode: 'bad-origin' });
    return;
  }
  if (req.method === 'DELETE') {
    const s0 = AUTH.sessionFromRequest(req, process.env);
    if (s0) await ACT.record({ type: 'logout', role: s0.role, account: s0.displayName }, process.env);
    res.setHeader('Set-Cookie', AUTH.clearCookieHeader(req));
    res.status(200).json({ ok: true, authenticated: false });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > MAX_BODY_BYTES) {
    res.status(413).json({ ok: false, error: 'Payload too large' });
    return;
  }
  if (!AUTH.configured(process.env)) {
    res.status(503).json({ ok: false, mode: 'auth-not-configured',
      messageFa: 'قفل ورود هنوز تنظیم نشده است؛ متغیرهای ورود را در Vercel بگذارید.',
      missingEnv: AUTH.missingEnv(process.env) });
    return;
  }
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); }
  catch (e) { res.status(400).json({ ok: false, error: 'Bad JSON' }); return; }
  if (body && body.action === 'logout') {
    const s0 = AUTH.sessionFromRequest(req, process.env);
    if (s0) await ACT.record({ type: 'logout', role: s0.role, account: s0.displayName }, process.env);
    res.setHeader('Set-Cookie', AUTH.clearCookieHeader(req));
    res.status(200).json({ ok: true, authenticated: false });
    return;
  }

  const identifier = String(body.identifier || '').trim().toLowerCase().slice(0, 160);
  const now = Date.now();
  if (now - lastPrune > 10 * 60 * 1000) {
    lastPrune = now;
    rlPrune(failState, now, FAIL_LIMIT.windowMs);
  }
  const rlKey = AUTH.clientIp(req) + '|' + identifier;
  /* فقط تلاش‌های ناموفق شمرده می‌شوند؛ ورود درست سابقه را پاک می‌کند. */
  const past = (failState.get(rlKey) || []).filter(t => now - t < FAIL_LIMIT.windowMs);
  if (past.length >= FAIL_LIMIT.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((past[0] + FAIL_LIMIT.windowMs - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({ ok: false, mode: 'too-many-attempts', retryAfterSec,
      messageFa: 'تلاش‌های ناموفق زیاد شد؛ کمی صبر کن و دوباره وارد شو.' });
    return;
  }

  const account = AUTH.verifyCredentials(identifier, body.password, process.env);
  if (!account) {
    rlCheck(failState, rlKey, now, FAIL_LIMIT);
    await ACT.record({ type: 'login_failed', role: '', account: identifier }, process.env);
    res.status(401).json({ ok: false, mode: 'bad-credentials',
      messageFa: 'نام کاربری یا رمز درست نیست.' });
    return;
  }
  failState.delete(rlKey);
  await ACT.record({ type: 'login', role: account.role, account: account.displayName }, process.env);
  const session = AUTH.createSessionToken(account, process.env, now);
  res.setHeader('Set-Cookie', AUTH.sessionCookieHeader(req, session.token, process.env, session, now));
  res.status(200).json({ ok: true, authenticated: true,
    account: { role: account.role, displayName: account.displayName },
    expiresAt: session.expiresAt, sessionHours: AUTH.sessionHours(process.env, account) });
};
