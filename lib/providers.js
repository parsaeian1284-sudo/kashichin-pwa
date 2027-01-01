/* ===== هلدینگ سامان — آداپتورهای مدل تصویری (v2.24) =====
 *
 * چرا این فایل جدا شد: هر تأمین‌کننده شکل درخواست و پاسخ خودش را دارد.
 * اگر همه در یک فایل تودرتو باشند، تست‌کردنشان بدون شبکه ممکن نیست.
 * اینجا همه‌چیز «خالص» است: ساخت بدنهٔ درخواست و خواندن پاسخ.
 * هیچ fetch‌ای اینجا نیست — شبکه در api/render.js می‌ماند.
 *
 * ترتیب انتخاب: AI_PROVIDER اگر تنظیم شده باشد، وگرنه اولین کلید موجود
 * به این ترتیب: Gemini (رایگان) → OpenAI → DashScope (چین).
 *
 * v2.35 — Gemini + Flux با هم (انتخاب کاربر):
 *   Gemini Nano Banana = بازطراحی اتاق با حفظ دقیق طرح کاشی؛
 *   Flux = نشاندن دقیق مبل/گلدون/دکور سر جایش؛
 *   OpenAI = پشتیبان وقتی یکی از آن دو نیست یا خطا می‌دهد.
 * v2.36 — Flux رایگان از Cloudflare Workers AI
 *   (@cf/black-forest-labs/flux-2-klein-4b) گام دکور پیش‌فرض است؛
 *   BFL پولی فقط پشتیبان است اگر کلیدش باشد.
 * زنجیره در chainFor ساخته می‌شود و api/render.js اجراش می‌کند.
 */

'use strict';

/* ---------- انتخاب تأمین‌کننده ---------- */
const PROVIDERS = ['gemini', 'cloudflare', 'flux', 'openai', 'dashscope'];
const CLOUDFLARE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';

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
  if (provider === 'cloudflare') {
    return (String(e.CLOUDFLARE_ACCOUNT_ID || '').trim() && String(e.CLOUDFLARE_API_TOKEN || '').trim())
      ? String(e.CLOUDFLARE_API_TOKEN).trim() : '';
  }
  if (provider === 'flux') return String(e.BFL_API_KEY || e.FLUX_API_KEY || '').trim();
  if (provider === 'openai') return String(e.AI_API_KEY || e.OPENAI_API_KEY || '').trim();
  if (provider === 'dashscope') return String(e.DASHSCOPE_API_KEY || '').trim();
  return '';
}

function defaultModel(provider, e) {
  const env = e || {};
  if (provider === 'gemini') return String(env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image');
  if (provider === 'cloudflare') return String(env.CLOUDFLARE_IMAGE_MODEL || CLOUDFLARE_MODEL);
  if (provider === 'flux') return String(env.BFL_IMAGE_MODEL || env.FLUX_IMAGE_MODEL || 'flux-2-pro');
  if (provider === 'openai') return String(env.AI_IMAGE_MODEL || 'gpt-image-1');
  if (provider === 'dashscope') return String(env.DASHSCOPE_IMAGE_MODEL || 'qwen-image-edit');
  return '';
}

/* v2.78 ترتیب مرجع‌ها در همه مسیرها: سطح دقیق، تک‌کاشی، هندسه */
function refList(opt) {
  if (Array.isArray(opt.refs) && opt.refs.length) return opt.refs.map(r => ({ b64: r.img.b64, mime: r.img.mime || 'image/jpeg', role: r.role }));
  return [{ b64: opt.b64, mime: opt.mime || 'image/jpeg', role: 'room' },
    ...(opt.tileB64 ? [{ b64: opt.tileB64, mime: opt.tileMime || 'image/jpeg', role: 'tile-face' }] : [])];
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
          ...refList(opt).map(r => ({ inline_data: { mime_type: r.mime, data: r.b64 } })),
        ],
      }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        temperature: 0.72,
        ...(opt.seed ? { seed: opt.seed } : {}),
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
            ...refList(opt).map(r => ({ image: `data:${r.mime};base64,${r.b64}` })),
            { text: opt.prompt },
          ],
        }],
      },
      parameters: { watermark: false, ...(opt.seed ? { seed: opt.seed } : {}), negative_prompt: 'people, text, watermark, distorted geometry' },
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

/* ---------- Flux (Black Forest Labs) ----------
 * POST {base}/v1/{model} با هدر x-key؛ بدنه: prompt + input_image (base64)
 * و input_image_2 برای عکس دقیق کاشی. پاسخ اول فقط id و polling_url است؛
 * نتیجه با GET همان polling_url می‌آید: {status:'Ready', result:{sample:URL}}
 * (لینک نمونه فقط ~۱۰ دقیقه زنده است؛ سرور همان‌جا دانلودش می‌کند).
 */
function buildFlux(opt) {
  const base = String(opt.baseUrl || 'https://api.bfl.ai').replace(/\/+$/, '');
  const model = String(opt.model || 'flux-2-pro').replace(/[^a-z0-9.\-]/gi, '');
  const refs = refList(opt);
  const body = {
    prompt: opt.prompt,
    input_image: refs[0].b64,
    output_format: 'jpeg',
    safety_tolerance: 2,
    ...(opt.seed ? { seed: opt.seed } : {}),
  };
  if (refs[1]) body.input_image_2 = refs[1].b64;
  if (refs[2]) body.input_image_3 = refs[2].b64;
  return {
    url: `${base}/v1/${model}`,
    headers: { 'Content-Type': 'application/json', 'x-key': opt.key },
    body,
    asyncJob: true, /* api/render.js باید polling کند */
  };
}
/* پاسخ ثبت کار: {id, polling_url} — فقط هاست خود BFL پذیرفته می‌شود */
function parseFluxSubmit(json) {
  const id = json && json.id;
  const url = json && json.polling_url;
  if (!id && !url) return null;
  if (url && !/^https:\/\/api(\.[a-z]{2})?\.bfl\.ai\//.test(String(url))) return null;
  return { id: id || '', pollingUrl: url || '' };
}
/* پاسخ polling: Ready → result.sample؛ خطا → {error:true}؛ وگرنه null یعنی «هنوز» */
function parseFluxPoll(json) {
  const st = String((json && json.status) || '');
  if (st === 'Ready') {
    const sample = json.result && json.result.sample;
    return sample ? { url: sample } : { error: true };
  }
  if (/error|failed|moderated/i.test(st)) return { error: true };
  return null;
}

/* ---------- Flux رایگان: Cloudflare Workers AI ----------
 * POST https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/{model}
 * multipart: prompt + input_image_0..3 (باینری) + width/height؛
 * هر عکس ورودی باید کوچک‌تر از 512×512 باشد (api/render.js سمت سرور
 * با sharp کوچکش می‌کند). پاسخ JSON: {success, result:{image: base64}}.
 * سهمیهٔ رایگان: ۱۰٬۰۰۰ نورون در روز ≈ ۹۱ ویرایش 1024×1024. */
function buildCloudflare(opt) {
  const account = String(opt.accountId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const model = String(opt.model || CLOUDFLARE_MODEL).replace(/[^a-zA-Z0-9@/_\-]/g, '');
  return {
    url: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`,
    headers: { 'Authorization': `Bearer ${opt.key}` },
    multipart: {
      kind: 'cloudflare',
      prompt: opt.prompt,
      width: 1024,
      height: 1024,
      ...(model.includes('flux-2-dev') ? { steps: 25 } : {}),
      ...(opt.seed ? { seed: opt.seed } : {}),
    },
  };
}
function parseCloudflare(json) {
  if (!json || json.success === false) return null;
  const img = (json.result && json.result.image) || json.image;
  if (img && typeof img === 'string' && img.length > 100) {
    return { b64: img.replace(/^data:image\/[a-z+]+;base64,/, ''), mime: 'image/png' };
  }
  return null;
}

/* ---------- زنجیرهٔ v2.35: Gemini + Flux با هم ----------
 * engine خواستهٔ کاربر است (auto/gemini/flux/openai)؛ خروجی گام‌های اجراست:
 *   [{provider, role:'room'|'decor'}]
 * auto: Gemini اتاق را بازطراحی می‌کند، بعد Flux دکور را دقیق می‌نشاند؛
 * هرکدام که کلید ندارد رد می‌شود و OpenAI پشتیبانِ گام اتاق است.
 * AI_PROVIDER صریح در env همه‌چیز را به همان یک تأمین‌کننده قفل می‌کند. */
function chainFor(env, engine, hasDecor) {
  const e = env || {};
  const forced = String(e.AI_PROVIDER || '').trim().toLowerCase();
  if (forced) {
    const p = pickProvider(e);
    return p ? [{ provider: p, role: 'room' }] : [];
  }
  const want = ['gemini', 'flux', 'openai'].includes(engine) ? engine : 'auto';
  const has = p => Boolean(keyOf(p, e));
  /* Flux رایگان Cloudflare اول، BFL پولی پشتیبان */
  const fluxProvider = has('cloudflare') ? 'cloudflare' : (has('flux') ? 'flux' : null);
  if (want === 'flux') {
    return fluxProvider ? [{ provider: fluxProvider, role: hasDecor ? 'decor' : 'room' }] : [];
  }
  if (want !== 'auto') {
    return has(want) ? [{ provider: want, role: 'room' }] : [];
  }
  /* v2.77 مسیر دقیق: معمولی = Cloudflare FLUX.2 klein-4b رایگان؛
   * Gemini/BFL/OpenAI فقط پشتیبانِ کلیدِ ازقبل‌موجودند، نه شرط استفاده. */
  if (has('cloudflare')) return [{ provider: 'cloudflare', role: 'room' }];
  if (has('gemini')) return [{ provider: 'gemini', role: 'room' }];
  if (has('flux')) return [{ provider: 'flux', role: 'room' }];
  if (has('openai')) return [{ provider: 'openai', role: 'room' }];
  if (has('dashscope')) return [{ provider: 'dashscope', role: 'room' }];
  return [];
}
/* پشتیبان گام اتاق وقتی گام اول خطا داد (بدون تکرار همان تأمین‌کننده) */
function fallbackFor(env, tried, opts) {
  /* v2.78: با عکس کاشی، بی‌صدا به خانوادهٔ مدل دیگر نمی‌رویم؛
   * فقط Flux هم‌خانواده پشتیبان است تا وفاداری طرح عوض نشود. */
  const order = opts && opts.tileFidelity ? ['flux', 'cloudflare'] : ['gemini', 'flux', 'openai', 'cloudflare', 'dashscope'];
  for (const p of order) {
    if (!tried.includes(p) && keyOf(p, env || {})) return p;
  }
  return null;
}
/* نام متغیرهایی که کاربر خودش باید در Vercel بگذارد (بدون مقدار) */
function missingEnvNames(env) {
  const e = env || {};
  const out = [];
  if (!keyOf('gemini', e)) out.push('GEMINI_API_KEY');
  if (!keyOf('cloudflare', e) && !keyOf('flux', e)) {
    if (!String(e.CLOUDFLARE_ACCOUNT_ID || '').trim()) out.push('CLOUDFLARE_ACCOUNT_ID');
    if (!String(e.CLOUDFLARE_API_TOKEN || '').trim()) out.push('CLOUDFLARE_API_TOKEN');
  }
  return out;
}

/* ---------- یک واسط برای همه ---------- */
function build(provider, opt) {
  if (provider === 'gemini') return buildGemini(opt);
  if (provider === 'cloudflare') return buildCloudflare(opt);
  if (provider === 'flux') return buildFlux(opt);
  if (provider === 'openai') return buildOpenAI(opt);
  if (provider === 'dashscope') return buildDashscope(opt);
  return null;
}

function parse(provider, json) {
  if (provider === 'gemini') return parseGemini(json);
  if (provider === 'cloudflare') return parseCloudflare(json);
  if (provider === 'flux') return parseFluxPoll(json);
  if (provider === 'openai') return parseOpenAI(json);
  if (provider === 'dashscope') return parseDashscope(json);
  return null;
}

/* نام فارسی برای نمایش به کاربر */
function label(provider) {
  if (provider === 'gemini') return 'Nano Banana · Gemini';
  if (provider === 'cloudflare') return 'Flux · Cloudflare';
  if (provider === 'flux') return 'Flux (Black Forest Labs)';
  if (provider === 'openai') return 'OpenAI';
  if (provider === 'dashscope') return 'Qwen (علی‌بابا)';
  return '';
}

/* زمان انتظار: تصویرسازی کند است، ولی نامحدود هم نمی‌شود */
function timeoutFor(provider) {
  if (provider === 'gemini') return 60000;
  if (provider === 'cloudflare') return 90000;
  if (provider === 'flux') return 120000; // ثبت + polling
  if (provider === 'openai') return 75000;
  return 90000;   // DashScope صف دارد
}

module.exports = {
  PROVIDERS, pickProvider, keyOf, defaultModel, label, timeoutFor,
  build, parse, chainFor, fallbackFor, missingEnvNames,
  buildGemini, parseGemini, buildFlux, parseFluxSubmit, parseFluxPoll,
  buildCloudflare, parseCloudflare, CLOUDFLARE_MODEL,
  buildOpenAI, parseOpenAI, buildDashscope, parseDashscope,
};
