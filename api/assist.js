/* Vercel Serverless Function — چت آنلاین MOBO (v2.38: Groq اول، چت Cloudflare پشتیبان)
 * متغیرهای Vercel (Production) که کاربر خودش می‌گذارد؛ مقدارها هرگز در چت/کد:
 *   AI_API_KEY    = کلید Groq (یا OpenAI)
 *   AI_BASE_URL   = https://api.groq.com/openai/v1
 *   AI_MODEL      = llama-3.3-70b-versatile
 * GROQ_API_KEY هم به‌جای AI_API_KEY پذیرفته می‌شود. اگر Groq نبود یا خطا
 * داد، چت Cloudflare Workers AI (@cf/zai-org/glm-4.7-flash با همان
 * CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN) پشتیبان است؛ نگهبان
 * سهمیه سقفش را ۳۰۰ نورون و ۱۵ پاسخ در روز نگه می‌دارد تا سهمیهٔ
 * طراحی Flux گرسنه نشود. بدون هیچ کلیدی MOBO آفلاین/محلی جواب می‌دهد.
 *
 * حفاظت v2.13: محدودساز نرخ per-IP (پنجرهٔ لغزان، حافظهٔ هر نمونهٔ سرورلس —
 * best-effort)، سقف اندازهٔ بدنه، و برگرداندن 429 با Retry-After تا این
 * endpoint به‌عنوان پروکسی رایگان مدل زبانی قابل سوءاستفاده نباشد.
 */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');
const AUTH = require('../lib/auth.js');
const CF = require('../lib/cf-ai.js');
const Q = require('../lib/cf-quota.js');
const quotaState = Q.createState();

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
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const apiKey = process.env.AI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY || '';
  const baseUrl0 = String(process.env.AI_BASE_URL ||
    (process.env.GROQ_API_KEY && !process.env.AI_API_KEY ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1')).replace(/\/+$/, '');
  const isGroq = /groq\.com/i.test(baseUrl0);
  const model0 = String(process.env.AI_MODEL || (isGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini'));
  const cfReady = CF.configured(process.env);
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: Boolean(apiKey) || cfReady,
      provider: apiKey ? (isGroq ? 'groq' : 'openai-compatible') : (cfReady ? 'cloudflare' : null),
      providerLabel: apiKey ? (isGroq ? 'Groq رایگان' : 'AI آنلاین') : (cfReady ? 'چت Cloudflare' : null),
      model: apiKey ? model0 : (cfReady ? CF.modelFor('chat', process.env) : null),
      cloudflareFallback: cfReady,
      missingEnv: apiKey ? [] : ['AI_API_KEY', 'AI_BASE_URL', 'AI_MODEL'],
      cloudflareMissingEnv: CF.missingEnvNames(process.env),
      quota: Q.snapshot(quotaState),
      groqVars: { AI_API_KEY: 'کلید Groq', AI_BASE_URL: 'https://api.groq.com/openai/v1', AI_MODEL: 'llama-3.3-70b-versatile' } });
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
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const query = String(body.query || '').slice(0, 600);
    const ctx = body.context || {};
    const candidates = Array.isArray(body.candidates) ? body.candidates.slice(0, 10) : [];
    const baseUrl = baseUrl0;
    const model = model0;

    const sys = [
      'تو MOBO، دستیار حرفه‌ای طراحی و چیدمان کاشی و سرامیک در استودیوی EMPARS هستی و به فارسی روان، کوتاه و کاربردی جواب می‌دهی.',
      'فقط بر اساس داده‌های واقعی فضا و کاشی‌های کاندید پاسخ بده و پیشنهاد غیرواقعی نساز.',
      'در ۲ تا ۴ جملهٔ شفاف توضیح بده چرا این ترکیب نور، پرت، بندکشی و چیدمان برای این فضا مناسب است.'
    ].join('\n');

    const userMsg = JSON.stringify({ query, space: ctx, candidates });
    const messages = [
      { role: 'system', content: sys },
      { role: 'user', content: userMsg },
    ];
    if (apiKey) { try {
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
        messages,
      }),
    });
    if (r.ok) {
      const data = await r.json().catch(() => null);
      const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
        ? String(data.choices[0].message.content).trim()
        : '';
      if (text) {
        res.status(200).json({ ok: true, mode: 'online', provider: isGroq ? 'groq' : 'openai-compatible', model, text });
        return;
      }
    } else {
      console.error('assist upstream failed', r.status);
    }
    } catch (e) { console.error('assist upstream error', e && e.message); } }
    /* پشتیبان Cloudflare — فقط وقتی Groq نیست یا جواب نداد، با سقف سخت */
    if (cfReady) {
      const est = Q.estimate.chat();
      const gate = Q.reserve(quotaState, 'chat', est);
      if (!gate.ok) {
        res.status(200).json({ ok: false, mode: 'quota', feature: 'chat',
          messageFa: 'سقف چت Cloudflare امروز پر شد تا سهمیهٔ طراحی بماند؛ دستیار آفلاین جواب می‌دهد.',
          quota: gate.quota });
        return;
      }
      const spec = CF.buildChat(process.env, messages);
      const r2 = await fetch(spec.url, { method: 'POST', headers: spec.headers,
        body: JSON.stringify(spec.body) }).catch(() => null);
      const text2 = r2 && r2.ok ? CF.parseChat(await r2.json().catch(() => null)) : '';
      if (text2) {
        res.status(200).json({ ok: true, mode: 'online', provider: 'cloudflare',
          model: spec.model, text: text2, neurons: est, quota: Q.snapshot(quotaState) });
        return;
      }
      Q.refund(quotaState, 'chat', est);
    }
    res.status(200).json({ ok: false, mode: 'offline' });
  } catch (e) {
    res.status(200).json({ ok: false, mode: 'offline' });
  }
};

/* برای تست‌ها: stateها و تنظیمات تا بدون اجرای handler قابل بررسی باشند */
module.exports._internals = {
  clientIp, quotaState,
  RL_SHORT,
  RL_DAY,
  MAX_BODY_BYTES,
  rlShortState,
  rlDayState,
};
