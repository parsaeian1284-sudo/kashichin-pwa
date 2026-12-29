/* Vercel Serverless — گزارش فعالیت EMPARS (v2.63)
 * GET  فقط مدیر اصلی (پارسا): آخرین رویدادهای داخل برنامه.
 * POST هر حساب واردشده: فقط «طرح ذخیره شد/اشتراک شد» از مرورگر؛ نقش و
 *      حساب و زمان را سرور از نشست می‌گذارد، نه مرورگر. ورود و ساخت
 *      طرح را خود سرور در api/auth.js و api/render.js ثبت می‌کند. */
'use strict';
const AUTH = require('../lib/auth.js');
const ACT = require('../lib/activity.js');
const { check: rlCheck } = require('../lib/ratelimit.js');

const rlState = new Map();
const CLIENT_TYPES = ['design_saved', 'design_shared'];

module.exports = async function handler(req, res) {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const session = req.kcSession;
  if (req.method === 'GET') {
    if (session.role !== 'admin') {
      res.status(403).json({ ok: false, mode: 'admin-only',
        messageFa: 'گزارش فعالیت فقط برای مدیر اصلی است.' });
      return;
    }
    const out = await ACT.list(100, process.env);
    res.status(200).json(Object.assign({ ok: true }, out));
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  const gate = rlCheck(rlState, AUTH.clientIp(req) + '|' + session.role, Date.now(),
    { limit: 30, windowMs: 60 * 1000 });
  if (!gate.allowed) {
    res.setHeader('Retry-After', String(gate.retryAfterSec));
    res.status(429).json({ ok: false, mode: 'rate-limited', retryAfterSec: gate.retryAfterSec });
    return;
  }
  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > 4 * 1024) { res.status(413).json({ ok: false, error: 'Payload too large' }); return; }
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); }
  catch (e) { res.status(400).json({ ok: false, error: 'Bad JSON' }); return; }
  if (!CLIENT_TYPES.includes(body.type)) {
    res.status(400).json({ ok: false, error: 'Invalid event type' });
    return;
  }
  const out = await ACT.record({
    type: body.type, role: session.role, account: session.displayName,
    company: body.company, environment: body.environment, size: body.size, detail: body.detail,
  }, process.env);
  res.status(200).json({ ok: out.ok, stored: out.stored });
};
