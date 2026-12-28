/* Vercel Serverless Function — رندر فوتورئال با هوش مصنوعی تصویری (v2.24)
 *
 * چرا سرور: کلید API هرگز نباید در app.js یا index.html باشد؛ هر کسی
 * می‌تواند آن را از مرورگر بخواند و به هزینهٔ شما استفاده کند.
 *
 * جریان کار:
 *   ۱) مرورگر یک رندر سه‌بعدی کوچک + توضیح «کف این، دیوار چپ این…» می‌فرستد
 *   ۲) سرور با اولین تأمین‌کنندهٔ تنظیم‌شده تصویر می‌سازد
 *   ۳) عکس به‌صورت dataURL برمی‌گردد؛ جایی ذخیره نمی‌شود
 *
 * ترتیب انتخاب تأمین‌کننده (lib/providers.js):
 *   AI_PROVIDER اگر تنظیم شده باشد، وگرنه اولین کلید موجود از
 *   Gemini (سهمیهٔ رایگان) → OpenAI → DashScope/Qwen.
 *
 * حفاظت:
 *   - بدون کلید → ۲۰۰ با configured:false، سایت بی‌صدا آفلاین می‌ماند
 *   - سقف بسیار سخت روی اندازهٔ بدنه
 *   - محدودساز نرخ per-IP کوتاه‌مدت و روزانه — هر تصویر هزینه دارد
 *   - ورودی مرورگر هرگز خام به مدل نمی‌رود؛ فقط برچسب‌های پاک‌سازی‌شده
 *   - خطای تأمین‌کننده لاگ می‌شود، نه به مرورگر لو می‌رود
 */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');
const P = require('../lib/providers.js');

/* تصویر گران است: سقف‌ها عمداً سخت‌گیرانه‌اند */
const RL_SHORT = { limit: 3, windowMs: 60 * 1000 };          // ۳ تصویر در دقیقه
const RL_DAY = { limit: 40, windowMs: 24 * 60 * 60 * 1000 }; // ۴۰ تصویر در روز
const MAX_BODY_BYTES = 3.2 * 1024 * 1024;                     // ~۳ مگابایت
const MAX_LABEL = 90;

const rlShortState = new Map();
const rlDayState = new Map();
let rlLastPrune = 0;

function clientIp(req) {
  const h = (req && req.headers) || {};
  const xf = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  const first = String(Array.isArray(xf) ? xf[0] : xf).split(',')[0].trim();
  return first || (req && req.socket && req.socket.remoteAddress) || 'unknown';
}

/* سقف‌های مؤثر: اگر مدل رایگان است، سقف روزانه بالاتر می‌رود */
function limitsFor(provider) {
  if (provider === 'gemini') {
    return { short: { limit: 4, windowMs: 60 * 1000 }, day: { limit: 80, windowMs: 24 * 60 * 60 * 1000 } };
  }
  return { short: RL_SHORT, day: RL_DAY };
}

function rateLimitHit(req, res, provider) {
  const L = limitsFor(provider);
  const now = Date.now();
  if (now - rlLastPrune > 10 * 60 * 1000) {
    rlLastPrune = now;
    rlPrune(rlShortState, now, L.short.windowMs);
    rlPrune(rlDayState, now, L.day.windowMs);
  }
  const ip = clientIp(req);
  const a = rlCheck(rlShortState, ip, now, L.short);
  const b = rlCheck(rlDayState, ip, now, L.day);
  if (!a.allowed || !b.allowed) {
    const retryAfterSec = Math.max(a.retryAfterSec, b.retryAfterSec);
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({ ok: false, mode: 'rate-limited', retryAfterSec });
    return true;
  }
  return false;
}

/* فقط رشتهٔ کوتاه و امن از برچسب کاشی */
function cleanLabel(s) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);
}

/* آیا dataURL واقعاً یک JPEG/PNG است؟ (جلوی هر محتوای دیگری را می‌گیرد) */
function isImageDataUrl(s) {
  if (typeof s !== 'string' || s.length < 200 || s.length > 2.6 * 1024 * 1024) return false;
  const head = s.slice(0, 120);
  return /^data:image\/(jpeg|jpg|png);base64,[A-Za-z0-9+/=]/.test(head);
}

function splitDataUrl(s) {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(s || '');
  if (!m) return null;
  return { mime: m[1] === 'image/jpg' ? 'image/jpeg' : m[1], b64: m[2] };
}

function buildPrompt(body) {
  const tileNote = isImageDataUrl(body.tileImage)
    ? ' The SECOND reference image is the exact tile face the customer chose: reproduce that exact tile pattern, colour and veining on floor and walls, tiled naturally with grout; do not invent a different tile.'
    : (body.tileName ? ' Tile design: ' + cleanLabel(body.tileName) + '.' : '');
  const p = body.panels || {};
  const room = body.room || {};
  const floor = cleanLabel(p.floor);
  const left = cleanLabel(p.left);
  const right = cleanLabel(p.right);
  const back = cleanLabel(p.back);
  const grout = Number(body.groutMm) || 0;
  const gloss = Number(body.gloss) || 0;
  const w = Math.round((Number(room.W) || 3) * 100);
  const l = Math.round((Number(room.L) || 3.5) * 100);
  const h = Math.round((Number(room.H) || 2.7) * 100);

  const finish = gloss >= 0.75 ? 'polished, mirror-like reflections'
    : gloss >= 0.45 ? 'polished with soft reflections'
      : gloss >= 0.2 ? 'satin / honed finish'
        : 'matte, natural stone finish';

  return [
    'Photorealistic interior photograph of a small tiled room, ' + w + '×' + l + ' cm floor, ' + h + ' cm walls.',
    'Keep the exact geometry, perspective and surface boundaries of the reference render: same room, same camera angle.',
    'Replace every flat surface with realistic ceramic tiles following the reference layout and colours:',
    '  • FLOOR: ' + floor + ' — ' + finish + ', grout lines ' + grout + ' mm, visible bevel on tile edges.',
    '  • LEFT WALL: ' + left + '.',
    '  • RIGHT WALL: ' + right + '.',
    '  • FAR WALL: ' + back + '.',
    'Requirements: physically correct perspective and shadows, crisp grout joints of even width, subtle specular highlights,',
    'realistic natural light from a window on the left, soft contact shadows at the wall-floor junction,',
    'architectural photography, 35mm lens, sharp focus, no people, no text, no watermarks, no furniture.',
    'The result must look like a finished room photographed by a professional, not like a 3D preview.' + tileNote,
  ].join('\n');
}

async function fetchWithTimeout(url, opts, ms) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    return await fetch(url, Object.assign({}, opts, { signal: ctrl ? ctrl.signal : undefined }));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* multipart فقط برای مسیر OpenAI لازم است */
function openAIMultipart(spec, imgB64) {
  const form = new FormData();
  form.append('model', spec.multipart.model);
  form.append('prompt', spec.multipart.prompt);
  form.append('size', spec.multipart.size);
  form.append('quality', spec.multipart.quality);
  form.append('input_fidelity', spec.multipart.input_fidelity);
  const bin = Buffer.from(imgB64, 'base64');
  form.append('image', new Blob([bin], { type: spec.multipart.imageMime }), 'room.jpg');
  return form;
}

module.exports = async function handler(req, res) {
  const env = process.env;
  const provider = P.pickProvider(env);
  const model = provider ? P.defaultModel(provider, env) : '';

  if (req.method === 'GET') {
    res.status(200).json({
      ok: true,
      configured: Boolean(provider),
      provider: provider || null,
      providerLabel: provider ? P.label(provider) : null,
      model: provider ? model : null,
      free: provider === 'gemini',
    });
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

  // حتی بدون کلید هم محدود می‌کنیم تا این endpoint probe رایگان نشود
  if (rateLimitHit(req, res, provider)) return;

  if (!provider) {
    res.status(200).json({ ok: false, mode: 'offline' });
    return;
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch (e) {
    res.status(400).json({ ok: false, error: 'Bad JSON' });
    return;
  }

  if (!isImageDataUrl(body.image)) {
    res.status(400).json({ ok: false, error: 'Invalid image' });
    return;
  }
  const img = splitDataUrl(body.image);
  if (!img) {
    res.status(400).json({ ok: false, error: 'Invalid image' });
    return;
  }

  const tileImg = isImageDataUrl(body.tileImage) ? splitDataUrl(body.tileImage) : null;
  const spec = P.build(provider, {
    key: P.keyOf(provider, env),
    model,
    prompt: buildPrompt(body),
    mime: img.mime,
    b64: img.b64,
    tileB64: tileImg ? tileImg.b64 : '',
    tileMime: tileImg ? tileImg.mime : 'image/jpeg',
    baseUrl: provider === 'gemini' ? env.GEMINI_BASE_URL
      : provider === 'dashscope' ? env.DASHSCOPE_BASE_URL
        : env.AI_BASE_URL,
  });
  if (!spec) {
    res.status(200).json({ ok: false, mode: 'offline' });
    return;
  }

  try {
    let r;
    if (spec.multipart) {
      r = await fetchWithTimeout(spec.url, {
        method: 'POST',
        headers: spec.headers,
        body: openAIMultipart(spec, img.b64),
      }, P.timeoutFor(provider));
    } else {
      r = await fetchWithTimeout(spec.url, {
        method: 'POST',
        headers: spec.headers,
        body: JSON.stringify(spec.body),
      }, P.timeoutFor(provider));
    }

    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      console.error('render upstream failed', provider, r.status, txt.slice(0, 300));
      res.status(200).json({ ok: false, mode: 'upstream', provider, status: r.status });
      return;
    }

    const data = await r.json();
    const out = P.parse(provider, data);
    if (!out) {
      res.status(200).json({ ok: false, mode: 'empty', provider });
      return;
    }
    if (out.b64) {
      const mime = out.mime || 'image/png';
      res.status(200).json({ ok: true, mode: 'online', provider, image: `data:${mime};base64,${out.b64}` });
      return;
    }

    // اگر مدل URL برگرداند، خودمان دانلود و به dataURL تبدیل می‌کنیم
    // تا لینک موقتِ خارجی در صفحهٔ مشتری ظاهر نشود.
    const imgRes = await fetchWithTimeout(out.url, { method: 'GET' }, 30000);
    if (!imgRes.ok) {
      res.status(200).json({ ok: false, mode: 'empty', provider });
      return;
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length > 6 * 1024 * 1024) {
      res.status(200).json({ ok: false, mode: 'too-large', provider });
      return;
    }
    const ct = String((imgRes.headers && imgRes.headers.get && imgRes.headers.get('content-type')) || 'image/png');
    const mime = /^image\//.test(ct) ? ct.split(';')[0] : 'image/png';
    res.status(200).json({ ok: true, mode: 'online', provider, image: `data:${mime};base64,${buf.toString('base64')}` });
  } catch (e) {
    console.error('render handler error', provider, e && e.message);
    res.status(200).json({ ok: false, mode: 'offline', provider });
  }
};

/* برای تست‌ها */
module.exports._internals = {
  clientIp, cleanLabel, isImageDataUrl, splitDataUrl, buildPrompt,
  limitsFor, RL_SHORT, RL_DAY, MAX_BODY_BYTES, MAX_LABEL,
  rlShortState, rlDayState,
};
