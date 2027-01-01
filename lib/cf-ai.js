/* lib/cf-ai.js — مدل‌های Cloudflare Workers AI هلدینگ سامان (v2.38، سمت سرور)
 * ساخت درخواست و خواندن پاسخ، خالص و تست‌پذیر؛ fetch در api/*.js می‌ماند.
 * همان دو متغیر موجود کافی است: CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN
 * (مقدارها را کاربر خودش در Vercel می‌گذارد؛ هرگز به مرورگر برنمی‌گردد).
 * مدل‌ها با env قابل عوض‌کردن‌اند، ولی پیش‌فرض‌ها ارزان و جاری‌اند:
 *   دیکته:  @cf/openai/whisper-large-v3-turbo   (CLOUDFLARE_WHISPER_MODEL)
 *   تحلیل:  @cf/moondream/moondream3.1-9B-A2B  (CLOUDFLARE_VISION_MODEL)
 *   جست‌وجو:@cf/baai/bge-m3                    (CLOUDFLARE_EMBED_MODEL)
 *   چت:     @cf/zai-org/glm-4.7-flash          (CLOUDFLARE_CHAT_MODEL)
 *   نهایی:  @cf/black-forest-labs/flux-2-dev (پشتیبان klein-9b در api/render) (CLOUDFLARE_FINAL_MODEL)
 * تحلیل اتاق اول با OpenRouter رایگان می‌رود تا نورون Cloudflare برای
 * طراحی بماند: nvidia/nemotron-3.5-super-vl:free با OPENROUTER_API_KEY
 * (اختیاری OPENROUTER_VISION_MODEL). هشدار: endpoint رایگان برای دادهٔ
 * محرمانه/شخصی نیست؛ عکس چهره، سند یا پلاک نفرستید. */
'use strict';

const MODELS = {
  whisper: '@cf/openai/whisper-large-v3-turbo',
  vision: '@cf/moondream/moondream3.1-9B-A2B',
  embed: '@cf/baai/bge-m3',
  chat: '@cf/zai-org/glm-4.7-flash',
  final: '@cf/black-forest-labs/flux-2-dev',
};
const ENV_FOR = { whisper: 'CLOUDFLARE_WHISPER_MODEL', vision: 'CLOUDFLARE_VISION_MODEL',
  embed: 'CLOUDFLARE_EMBED_MODEL', chat: 'CLOUDFLARE_CHAT_MODEL', final: 'CLOUDFLARE_FINAL_MODEL' };

function configured(env) {
  const e = env || {};
  return Boolean(String(e.CLOUDFLARE_ACCOUNT_ID || '').trim() &&
    String(e.CLOUDFLARE_API_TOKEN || '').trim());
}
function missingEnvNames(env) {
  const e = env || {}, out = [];
  if (!String(e.CLOUDFLARE_ACCOUNT_ID || '').trim()) out.push('CLOUDFLARE_ACCOUNT_ID');
  if (!String(e.CLOUDFLARE_API_TOKEN || '').trim()) out.push('CLOUDFLARE_API_TOKEN');
  return out;
}
function modelFor(kind, env) {
  const raw = String((env || {})[ENV_FOR[kind]] || MODELS[kind] || '');
  return raw.replace(/[^a-zA-Z0-9@/_.\-]/g, '');
}
function runSpec(kind, env, body) {
  const account = String((env || {}).CLOUDFLARE_ACCOUNT_ID || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    url: 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/run/' + modelFor(kind, env),
    headers: { 'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + String((env || {}).CLOUDFLARE_API_TOKEN || '').trim() },
    body,
    model: modelFor(kind, env),
  };
}
function resultOf(json) {
  if (!json || json.success === false) return null;
  return json.result != null ? json.result : json;
}

/* Whisper: بدنه {audio: base64, language:'fa'} → {text} */
function buildWhisper(env, audioB64) {
  return runSpec('whisper', env, { audio: String(audioB64 || ''), language: 'fa', task: 'transcribe' });
}
function parseWhisper(json) {
  const r = resultOf(json);
  const text = r && (r.text || r.transcription);
  return text ? String(text).trim() : '';
}

/* Moondream: task=query با عکس data URI؛ reasoning خاموش تا نورون هدر نرود */
const ROOM_QUESTION = [
  'You are a tile design consultant looking at a customer room photo.',
  'Answer in Persian, in at most 5 short bullet lines:',
  '1) نوع فضا و نور آن 2) سبک و رنگ‌های غالب 3) وضعیت کف فعلی',
  '4) پیشنهاد کاشی: روشن/تیره، سایز، براق/مات و چیدمان 5) یک نکتهٔ دکور.',
  'Be concrete and brief; do not invent measurements.',
].join('\n');
function buildMoondream(env, imageDataUrl) {
  return runSpec('vision', env, { task: 'query', image: String(imageDataUrl || ''),
    question: ROOM_QUESTION, reasoning: false, temperature: 0.2, max_tokens: 260 });
}
function parseMoondream(json) {
  const r = resultOf(json);
  const text = r && (r.answer || r.caption || r.response || r.text);
  return text ? String(text).trim() : '';
}
/* از متن تحلیل، پیشنهاد قابل اعمال درمی‌آید (فقط حدس کلیدواژه‌ای) */
function roomHints(text) {
  const t = String(text || '').toLowerCase();
  const room = /حمام|سرویس|bathroom|toilet/.test(t) ? 'bath'
    : /آشپزخانه|kitchen/.test(t) ? 'kitchen'
    : /استخر|pool/.test(t) ? 'pool'
    : /پذیرایی|نشیمن|سالن|living/.test(t) ? 'living' : null;
  const light = /کم‌نور|کم نور|تاریک|dark|dim/.test(t) ? 'dark'
    : /پرنور|روشن|bright/.test(t) ? 'bright' : null;
  const style = /مدرن|مینیمال|modern|minimal/.test(t) ? 'modern'
    : /کلاسیک|classic/.test(t) ? 'classic'
    : /لوکس|luxury|hotel|هتل/.test(t) ? 'luxury' : null;
  return { room, light, style };
}

/* bge-m3: بدنه {text:[...]} → {data:[[..],..]} */
function buildEmbed(env, texts) {
  return runSpec('embed', env, { text: (texts || []).map(t => String(t || '').slice(0, 300)) });
}
function parseEmbed(json) {
  const r = resultOf(json);
  const data = r && (r.data || r.embeddings);
  return Array.isArray(data) && data.every(v => Array.isArray(v)) ? data : null;
}

/* چت پشتیبان: messages → response یا choices[0].message.content */
function buildChat(env, messages) {
  return runSpec('chat', env, { messages, temperature: 0.4, max_tokens: 220 });
}
function parseChat(json) {
  const r = resultOf(json);
  if (!r) return '';
  if (r.response) return String(r.response).trim();
  const c = r.choices && r.choices[0] && r.choices[0].message;
  return c && c.content ? String(c.content).trim() : '';
}

/* ---------- OpenRouter رایگان: تحلیل اتاق، قبل از Moondream ----------
 * OpenAI-compatible: POST https://openrouter.ai/api/v1/chat/completions
 * مدل رایگان پیش‌فرض nvidia/nemotron-3.5-super-vl:free (متن+عکس)؛
 * سقف رایگان تقریبی ۲۰ درخواست/دقیقه و ۵۰/روز زیر ۱۰ دلار اعتبار.
 * صفر نورون Cloudflare مصرف می‌کند؛ Moondream فقط پشتیبان است. */
const OPENROUTER_VISION_MODEL = 'nvidia/nemotron-3.5-super-vl:free';
const OPENROUTER_WARNING_FA = '⚠️ تحلیل رایگان OpenRouter برای عکس محرمانه یا شخصی نیست؛ عکس چهره، سند، پلاک یا اطلاعات خصوصی نفرستید.';
function openRouterConfigured(env) {
  return Boolean(String((env || {}).OPENROUTER_API_KEY || '').trim());
}
function openRouterModel(env) {
  const raw = String((env || {}).OPENROUTER_VISION_MODEL || OPENROUTER_VISION_MODEL);
  return raw.replace(/[^a-zA-Z0-9@/_.\-:]/g, '');
}
function buildOpenRouterVision(env, imageDataUrl) {
  return {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    headers: { 'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + String((env || {}).OPENROUTER_API_KEY || '').trim(),
      'X-Title': 'Holding Saman' },
    body: {
      model: openRouterModel(env),
      temperature: 0.2,
      max_tokens: 320,
      messages: [{ role: 'user', content: [
        { type: 'text', text: ROOM_QUESTION },
        { type: 'image_url', image_url: { url: String(imageDataUrl || '') } },
      ] }],
    },
    model: openRouterModel(env),
  };
}
function parseOpenRouterVision(json) {
  const c = json && json.choices && json.choices[0] && json.choices[0].message;
  if (!c) return '';
  if (typeof c.content === 'string') return c.content.trim();
  if (Array.isArray(c.content)) {
    return c.content.map(x => (x && x.text) || '').join('').trim();
  }
  return '';
}

module.exports = { MODELS, ENV_FOR, configured, missingEnvNames, modelFor, runSpec, resultOf,
  OPENROUTER_VISION_MODEL, OPENROUTER_WARNING_FA, openRouterConfigured, openRouterModel,
  buildOpenRouterVision, parseOpenRouterVision,
  buildWhisper, parseWhisper, buildMoondream, parseMoondream, roomHints, ROOM_QUESTION,
  buildEmbed, parseEmbed, buildChat, parseChat };
