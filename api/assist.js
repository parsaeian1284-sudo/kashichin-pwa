/* Vercel Serverless Function — چت آنلاین MOBO (Gemini ← OpenRouter غیرحساس ← Groq/OpenAI ← Cloudflare با سقف)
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
const COMPANION = require('../lib/mobo-companion.js');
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

function cleanHistory(history) {
  return COMPANION.cleanHistory(history, 8);
}
async function fetchJson(url, opts, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms || 9000);
  try {
    const r = await fetch(url, Object.assign({}, opts, { signal: ctl.signal }));
    const j = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, json: j };
  } catch (e) { return { ok: false, status: 0, json: null }; }
  finally { clearTimeout(timer); }
}
async function geminiChat(env, system, history, userMsg) {
  const key = String(env.GEMINI_API_KEY || env.GOOGLE_API_KEY || '').trim();
  if (!key) return null;
  const models = [String(env.GEMINI_CHAT_MODEL || '').trim(), 'gemini-2.5-flash-lite', 'gemini-2.5-flash']
    .filter((m, i, a) => m && a.indexOf(m) === i);
  const contents = history.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));
  contents.push({ role: 'user', parts: [{ text: userMsg }] });
  for (const model of models) {
    const out = await fetchJson('https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents,
        generationConfig: { temperature: 0.55, maxOutputTokens: 360 } }),
    });
    const parts = out.json && out.json.candidates && out.json.candidates[0] &&
      out.json.candidates[0].content && out.json.candidates[0].content.parts;
    const text = Array.isArray(parts) ? parts.map(x => x.text || '').join('').trim() : '';
    if (out.ok && text) return { text, provider: 'gemini', model };
  }
  return null;
}
async function openRouterChat(env, system, userMsg, query) {
  const key = String(env.OPENROUTER_API_KEY || '').trim();
  /* مسیر رایگان فقط برای متن غیرحساس و بدون سابقهٔ گفت‌وگو. */
  if (!key || COMPANION.isSensitive(query)) return null;
  const model = String(env.OPENROUTER_CHAT_MODEL || 'nvidia/nemotron-3.5-super-vl:free')
    .replace(/[^a-zA-Z0-9@/_.:\-]/g, '');
  const out = await fetchJson('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, 'X-Title': 'EMPARS MOBO' },
    body: JSON.stringify({ model, temperature: 0.55, max_tokens: 360,
      messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }] }),
  });
  const c = out.json && out.json.choices && out.json.choices[0] && out.json.choices[0].message;
  const text = c && typeof c.content === 'string' ? c.content.trim() : '';
  return out.ok && text ? { text, provider: 'openrouter', model } : null;
}

module.exports = async function handler(req, res) {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const apiKey = process.env.AI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY || '';
  const baseUrl0 = String(process.env.AI_BASE_URL ||
    (process.env.GROQ_API_KEY && !process.env.AI_API_KEY ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1')).replace(/\/+$/, '');
  const isGroq = /groq\.com/i.test(baseUrl0);
  const model0 = String(process.env.AI_MODEL || (isGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini'));
  const cfReady = CF.configured(process.env);
  const geminiReady = Boolean(String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim());
  const openRouterReady = Boolean(String(process.env.OPENROUTER_API_KEY || '').trim());
  const onlineReady = geminiReady || openRouterReady || Boolean(apiKey) || cfReady;
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: onlineReady,
      provider: geminiReady ? 'gemini' : openRouterReady ? 'openrouter' :
        apiKey ? (isGroq ? 'groq' : 'openai-compatible') : (cfReady ? 'cloudflare' : null),
      providerLabel: geminiReady ? 'Gemini' : openRouterReady ? 'OpenRouter رایگان' :
        apiKey ? (isGroq ? 'Groq رایگان' : 'AI آنلاین') : (cfReady ? 'چت Cloudflare' : null),
      model: geminiReady ? String(process.env.GEMINI_CHAT_MODEL || 'gemini-2.5-flash-lite') :
        openRouterReady ? String(process.env.OPENROUTER_CHAT_MODEL || 'nvidia/nemotron-3.5-super-vl:free') :
        apiKey ? model0 : (cfReady ? CF.modelFor('chat', process.env) : null),
      cloudflareFallback: cfReady,
      missingEnv: onlineReady ? [] : ['GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'AI_API_KEY'],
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
    const history = cleanHistory(body.history);
    const baseUrl = baseUrl0;
    const model = model0;

    const sys = [
      'تو MOBO، همراه گرم و حرفه‌ای طراحی کاشی در استودیوی EMPARS هستی؛ مثل رفیق کنار پارسا، فارسی ساده و کوتاه حرف بزن و گاهی طبیعی «خشوک» بگو، نه در هر جمله.',
      'اگر حرفش درد دل یا سلام است، اول همراهانه جواب بده؛ اگر طراحی خواست، بر اساس دادهٔ واقعی فضا و کاشی‌های کاندید راهنمایی کن و طرح، قیمت یا موجودی نساز. در EMPARS موجودی انبار نیست.',
      'هیچ عکس یا کاری را خودکار شروع نکن و سهمیه خرج نکن؛ برای ساخت عکس بگو اول تعداد ۱/۲/۳ را خودش انتخاب کند. ثبت و تأیید نهایی با کاربر است.',
      'معمولاً ۲ تا ۴ جمله کافی است؛ سؤال روشن و کوتاه بپرس وقتی اطلاعات کم است.'
    ].join('\n');

    const userMsg = JSON.stringify({ query, space: ctx, candidates });
    const messages = [
      { role: 'system', content: sys },
      ...history,
      { role: 'user', content: userMsg },
    ];
    const gemini = await geminiChat(process.env, sys, history, userMsg);
    if (gemini) {
      res.status(200).json({ ok: true, mode: 'online', provider: gemini.provider, model: gemini.model, text: gemini.text });
      return;
    }
    const openRouter = await openRouterChat(process.env, sys, userMsg, query);
    if (openRouter) {
      res.status(200).json({ ok: true, mode: 'online', provider: openRouter.provider, model: openRouter.model, text: openRouter.text });
      return;
    }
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
  cleanHistory, geminiChat, openRouterChat,
};
