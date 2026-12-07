/* Vercel Serverless Function — لایهٔ اختیاری آنلاین دستیار
 * اگر در Vercel متغیر محیطی AI_API_KEY یا OPENAI_API_KEY تنظیم شده باشد،
 * پاسخ طبیعی فارسی می‌سازد؛ در غیر این صورت بدون خطا به حالت آفلاین برمی‌گردد.
 *
 * حفاظت v2.13: محدودساز نرخ per-IP (پنجرهٔ لغزان، حافظهٔ هر نمونهٔ سرورلس —
 * best-effort)، سقف اندازهٔ بدنه، و برگرداندن 429 با Retry-After تا این
 * endpoint به‌عنوان پروکسی رایگان مدل زبانی قابل سوءاستفاده نباشد.
 */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');

const RL_SHORT = { limit: 10, windowMs: 60 * 1000 };        // ۱۰ درخواست در دقیقه
const RL_DAY = { limit: 150, windowMs: 24 * 60 * 60 * 1000 }; // ۱۵۰ درخواست در روز
const MAX_BODY_BYTES = 16 * 1024;
const rlShortState = new Map();
const rlDayState = new Map();
let rlLastPrune = 0;

function clientIp(req) {
  const h = (req && req.headers) || {};
  const xf = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  const first = String(Array.isArray(xf) ? xf[0] : xf).split(',')[0].trim();
  return first || (req && req.socket && req.socket.remoteAddress) || 'unknown';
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

module.exports = async function handler(req, res) {
  const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '';
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: Boolean(apiKey) });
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
  // حتی وقتی کلیدی تنظیم نشده هم محدود می‌کنیم تا endpoint نشود probe رایگان
  if (rateLimitHit(req, res)) return;
  if (!apiKey) {
    res.status(200).json({ ok: false, mode: 'offline' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const query = String(body.query || '').slice(0, 600);
    const ctx = body.context || {};
    const candidates = Array.isArray(body.candidates) ? body.candidates.slice(0, 10) : [];
    const baseUrl = String(process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = String(process.env.AI_MODEL || 'gpt-4o-mini');

    const sys = [
      'تو دستیار حرفه‌ای طراحی و چیدمان کاشی و سرامیک هستی و به فارسی روان، کوتاه و کاربردی جواب می‌دهی.',
      'فقط بر اساس داده‌های واقعی فضا و کاشی‌های کاندید پاسخ بده و پیشنهاد غیرواقعی نساز.',
      'در ۲ تا ۴ جملهٔ شفاف توضیح بده چرا این ترکیب نور، پرت، بندکشی و چیدمان برای این فضا مناسب است.'
    ].join('\n');

    const userMsg = JSON.stringify({ query, space: ctx, candidates });
    const r = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 320,
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: userMsg },
        ],
      }),
    });
    if (!r.ok) {
      res.status(200).json({ ok: false, mode: 'offline' });
      return;
    }
    const data = await r.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
      ? String(data.choices[0].message.content).trim()
      : '';
    if (!text) {
      res.status(200).json({ ok: false, mode: 'offline' });
      return;
    }
    res.status(200).json({ ok: true, mode: 'online', text });
  } catch (e) {
    res.status(200).json({ ok: false, mode: 'offline' });
  }
};

/* برای تست‌ها: stateها و تنظیمات تا بدون اجرای handler قابل بررسی باشند */
module.exports._internals = {
  clientIp,
  RL_SHORT,
  RL_DAY,
  MAX_BODY_BYTES,
  rlShortState,
  rlDayState,
};
