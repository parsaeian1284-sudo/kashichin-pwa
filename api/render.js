/* Vercel Serverless Function — رندر فوتورئال با هوش مصنوعی تصویری
 *
 * چرا سرور: کلید API هرگز نباید در app.js یا index.html باشد؛ هر کسی
 * می‌تواند آن را از مرورگر بخواند و به هزینهٔ شما استفاده کند.
 *
 * جریان کار:
 *   ۱) مرورگر یک رندر سه‌بعدی کوچک + توضیح «کف این، دیوار چپ این…» می‌فرستد
 *   ۲) سرور همان را به مدل تصویری می‌دهد (image edit) تا فوتورئال شود
 *   ۳) عکس به‌صورت dataURL برمی‌گردد؛ جایی ذخیره نمی‌شود
 *
 * حفاظت (همان الگوی api/assist.js):
 *   - بدون کلید → ۲۰۰ با configured:false، سایت بی‌صدا به حالت آفلاین می‌رود
 *   - سقف بسیار سخت روی اندازهٔ بدنه (عکس + متن)
 *   - محدودساز نرخ per-IP کوتاه‌مدت و روزانه — چون هر تصویر برای شما هزینه دارد
 *   - ورودی مرورگر هرگز به‌صورت خام به مدل نمی‌رود؛ فقط برچسب‌های مجاز
 */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');

/* تصویر گران است: سقف‌ها عمداً سخت‌گیرانه‌اند */
const RL_SHORT = { limit: 3, windowMs: 60 * 1000 };         // ۳ تصویر در دقیقه
const RL_DAY = { limit: 40, windowMs: 24 * 60 * 60 * 1000 }; // ۴۰ تصویر در روز
const MAX_BODY_BYTES = 3.2 * 1024 * 1024;                    // ~۳ مگابایت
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

/* فقط رشتهٔ کوتاه و امن از برچسب کاشی */
function cleanLabel(s) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);
}

/* آیا dataURL واقعاً یک JPEG/PNG است؟ (جلوی هر محتوای دیگری را می‌گیرد) */
function isImageDataUrl(s) {
  return typeof s === 'string'
    && /^data:image\/(jpeg|jpg|png);base64,[A-Za-z0-9+/=\s]+$/.test(s.slice(0, 64) + s.slice(64, 200))
    && s.length > 200
    && s.length < 2.6 * 1024 * 1024;
}

function buildPrompt(body) {
  const p = body.panels || {};
  const room = body.room || {};
  const labels = {
    floor: cleanLabel(p.floor),
    left: cleanLabel(p.left),
    right: cleanLabel(p.right),
    back: cleanLabel(p.back),
  };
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
    '  • FLOOR: ' + labels.floor + ' — ' + finish + ', grout lines ' + grout + ' mm, visible bevel on tile edges.',
    '  • LEFT WALL: ' + labels.left + '.',
    '  • RIGHT WALL: ' + labels.right + '.',
    '  • FAR WALL: ' + labels.back + '.',
    'Requirements: physically correct perspective and shadows, crisp grout joints of even width, subtle specular highlights,',
    'realistic natural light from a window on the left, soft contact shadows at the wall-floor junction,',
    'architectural photography, 35mm lens, sharp focus, no people, no text, no watermarks, no furniture.',
    'The result must look like a finished room photographed by a professional, not like a 3D preview.',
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

module.exports = async function handler(req, res) {
  const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '';
  const imageModel = process.env.AI_IMAGE_MODEL || 'gpt-image-1';
  const baseUrl = String(process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');

  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: Boolean(apiKey), model: apiKey ? imageModel : null });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  // طول بدنه را Vercel می‌دهد؛ اما به آن تکیه نمی‌کنیم و خودمان هم می‌سنجیم
  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > MAX_BODY_BYTES) {
    res.status(413).json({ ok: false, error: 'Payload too large' });
    return;
  }

  // حتی بدون کلید هم محدود می‌کنیم تا این endpoint probe رایگان نشود
  if (rateLimitHit(req, res)) return;

  if (!apiKey) {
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

  try {
    const form = new FormData();
    form.append('model', imageModel);
    form.append('prompt', buildPrompt(body));
    form.append('size', '1024x1024');
    form.append('quality', 'medium');
    form.append('input_fidelity', 'high');        // هندسهٔ رندر حفظ شود
    // تبدیل dataURL به Blob برای آپلود multipart
    const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(body.image);
    if (!m) {
      res.status(400).json({ ok: false, error: 'Invalid image' });
      return;
    }
    const bin = Buffer.from(m[2], 'base64');
    form.append('image', new Blob([bin], { type: m[1] }), 'room.jpg');

    const r = await fetchWithTimeout(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}` },
      body: form,
    }, 60000);

    if (!r.ok) {
      // پیام سرور را لو نمی‌دهیم؛ فقط لاگ سمت ما
      const txt = await r.text().catch(() => '');
      console.error('render upstream failed', r.status, txt.slice(0, 300));
      res.status(200).json({ ok: false, mode: 'upstream', status: r.status });
      return;
    }

    const data = await r.json();
    const item = data && data.data && data.data[0];
    const b64 = item && (item.b64_json || null);
    const url = item && (item.url || null);
    if (!b64 && !url) {
      res.status(200).json({ ok: false, mode: 'empty' });
      return;
    }
    if (b64) {
      res.status(200).json({ ok: true, mode: 'online', image: `data:image/png;base64,${b64}` });
      return;
    }
    // اگر مدل URL برگرداند، خودمان دانلود و به dataURL تبدیل می‌کنیم
    // تا لینک موقتِ خارجی در صفحهٔ مشتری ظاهر نشود.
    const img = await fetchWithTimeout(url, { method: 'GET' }, 30000);
    if (!img.ok) {
      res.status(200).json({ ok: false, mode: 'empty' });
      return;
    }
    const buf = Buffer.from(await img.arrayBuffer());
    if (buf.length > 6 * 1024 * 1024) {
      res.status(200).json({ ok: false, mode: 'too-large' });
      return;
    }
    res.status(200).json({ ok: true, mode: 'online', image: `data:image/png;base64,${buf.toString('base64')}` });
  } catch (e) {
    console.error('render handler error', e && e.message);
    res.status(200).json({ ok: false, mode: 'offline' });
  }
};

/* برای تست‌ها */
module.exports._internals = {
  clientIp, cleanLabel, isImageDataUrl, buildPrompt,
  RL_SHORT, RL_DAY, MAX_BODY_BYTES, MAX_LABEL,
  rlShortState, rlDayState,
};
