/* ===== کاشی‌چین — آداپتورهای مدل تصویری (v2.24) =====
 *
 * چرا این فایل جدا شد: هر تأمین‌کننده شکل درخواست و پاسخ خودش را دارد.
 * اگر همه در یک فایل تودرتو باشند، تست‌کردنشان بدون شبکه ممکن نیست.
 * اینجا همه‌چیز «خالص» است: ساخت بدنهٔ درخواست و خواندن پاسخ.
 * هیچ fetch‌ای اینجا نیست — شبکه در api/render.js می‌ماند.
 *
 * ترتیب انتخاب: AI_PROVIDER اگر تنظیم شده باشد، وگرنه اولین کلید موجود
 * به این ترتیب: Gemini (رایگان) → OpenAI → DashScope (چین).
 */

'use strict';

/* ---------- انتخاب تأمین‌کننده ---------- */
const PROVIDERS = ['gemini', 'openai', 'dashscope'];

function pickProvider(env) {
  const e = env || {};
  const forced = String(e.AI_PROVIDER || '').trim().toLowerCase();
  if (forced) {
    if (forced === 'openai' || forced === 'ai') {
      return keyOf('openai', e.AI_API_KEY || e.OPENAI_API_KEY) ? 'openai' : null;
    }
    if (PROVIDERS.indexOf(forced) >= 0) return keyOf(forced, e) ? forced : null;
    return null;
  }
  for (const p of PROVIDERS) {
    if (keyOf(p, e)) return p;
  }
  return null;
}

function keyOf(provider, e) {
  if (!e) return '';
  if (provider === 'gemini') return String(e.GEMINI_API_KEY || e.GOOGLE_API_KEY || '').trim();
  if (provider === 'openai') return String(e.AI_API_KEY || e.OPENAI_API_KEY || '').trim();
  if (provider === 'dashscope') return String(e.DASHSCOPE_API_KEY || '').trim();
  return '';
}

function defaultModel(provider, e) {
  const env = e || {};
  if (provider === 'gemini') return String(env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image');
  if (provider === 'openai') return String(env.AI_IMAGE_MODEL || 'gpt-image-1');
  if (provider === 'dashscope') return String(env.DASHSCOPE_IMAGE_MODEL || 'qwen-image-edit');
  return '';
}

/* ---------- Gemini (Google AI Studio) ----------
 * POST {base}/models/{model}:generateContent
 * بدنه: contents → parts → [متن، تصویر inline]
 * پاسخ: candidates[0].content.parts[].inlineData.data (base64)
 */
function buildGemini(opt) {
  const base = String(opt.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const model = opt.model || 'gemini-2.5-flash-image';
  return {
    url: `${base}/models/${encodeURIComponent(model)}:generateContent`,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': opt.key,
    },
    body: {
      contents: [{
        role: 'user',
        parts: [
          { text: opt.prompt },
          { inline_data: { mime_type: opt.mime || 'image/jpeg', data: opt.b64 } },
          ...(opt.tileB64 ? [{ inline_data: { mime_type: opt.tileMime || 'image/jpeg', data: opt.tileB64 } }] : []),
        ],
      }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        temperature: 0.4,
      },
    },
  };
}

function parseGemini(json) {
  const cands = json && json.candidates;
  if (!Array.isArray(cands) || !cands.length) return null;
  const parts = (cands[0].content && cands[0].content.parts) || [];
  for (const p of parts) {
    const d = p && (p.inlineData || p.inline_data);
    if (d && d.data) {
      const mime = d.mimeType || d.mime_type || 'image/png';
      return { b64: d.data, mime };
    }
  }
  return null;
}

/* ---------- OpenAI ----------
 * multipart به {base}/images/edits با فیلد image و prompt.
 */
function buildOpenAI(opt) {
  const base = String(opt.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  return {
    url: `${base}/images/edits`,
    headers: { 'Authorization': `Bearer ${opt.key}` },
    multipart: {
      model: opt.model || 'gpt-image-1',
      prompt: opt.prompt,
      size: '1024x1024',
      quality: opt.quality || 'medium',
      input_fidelity: 'high',
      imageMime: opt.mime || 'image/jpeg',
    },
  };
}

function parseOpenAI(json) {
  const item = json && json.data && json.data[0];
  if (!item) return null;
  if (item.b64_json) return { b64: item.b64_json, mime: 'image/png' };
  if (item.url) return { url: item.url };
  return null;
}

/* ---------- DashScope (Aliyun / Qwen) ----------
 * POST {base}/services/aigc/multimodal-generation/generation
 * بدنه: input.messages → content → [{image},{text}]
 * پاسخ: output.choices[0].message.content[].image  (URL موقت)
 */
function buildDashscope(opt) {
  const base = String(opt.baseUrl || 'https://dashscope-intl.aliyuncs.com/api/v1').replace(/\/+$/, '');
  return {
    url: `${base}/services/aigc/multimodal-generation/generation`,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${opt.key}`,
    },
    body: {
      model: opt.model || 'qwen-image-edit',
      input: {
        messages: [{
          role: 'user',
          content: [
            { image: `data:${opt.mime || 'image/jpeg'};base64,${opt.b64}` },
            ...(opt.tileB64 ? [{ image: `data:${opt.tileMime || 'image/jpeg'};base64,${opt.tileB64}` }] : []),
            { text: opt.prompt },
          ],
        }],
      },
      parameters: { watermark: false, negative_prompt: 'people, text, watermark, distorted geometry' },
    },
  };
}

function parseDashscope(json) {
  const out = json && json.output;
  if (!out) return null;
  const ch = out.choices && out.choices[0];
  const content = ch && ch.message && ch.message.content;
  if (Array.isArray(content)) {
    for (const c of content) {
      if (c && c.image) return { url: c.image };
    }
  }
  // بعضی نسخه‌ها تصویر را مستقیم می‌دهند
  if (out.image) return { url: out.image };
  return null;
}

/* ---------- یک واسط برای همه ---------- */
function build(provider, opt) {
  if (provider === 'gemini') return buildGemini(opt);
  if (provider === 'openai') return buildOpenAI(opt);
  if (provider === 'dashscope') return buildDashscope(opt);
  return null;
}

function parse(provider, json) {
  if (provider === 'gemini') return parseGemini(json);
  if (provider === 'openai') return parseOpenAI(json);
  if (provider === 'dashscope') return parseDashscope(json);
  return null;
}

/* نام فارسی برای نمایش به کاربر */
function label(provider) {
  if (provider === 'gemini') return 'Google Gemini';
  if (provider === 'openai') return 'OpenAI';
  if (provider === 'dashscope') return 'Qwen (علی‌بابا)';
  return '';
}

/* زمان انتظار: تصویرسازی کند است، ولی نامحدود هم نمی‌شود */
function timeoutFor(provider) {
  if (provider === 'gemini') return 60000;
  if (provider === 'openai') return 75000;
  return 90000;   // DashScope صف دارد
}

module.exports = {
  PROVIDERS, pickProvider, keyOf, defaultModel, label, timeoutFor,
  build, parse,
  buildGemini, parseGemini, buildOpenAI, parseOpenAI, buildDashscope, parseDashscope,
};
