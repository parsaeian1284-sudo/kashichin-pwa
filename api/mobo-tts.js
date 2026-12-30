/* api/mobo-tts.js — صدای فارسی MOBO هلدینگ سامان (سروری)
 * زنجیره: Gemini (GEMINI_API_KEY) ← OpenAI (OPENAI_API_KEY) ← خطای روشن تا
 * کلاینت به صدای آفلاین داخل اپ برگردد. کلیدها را مالک در Vercel می‌گذارد؛
 * هیچ کلیدی در کد نیست. متن سقف ۲۴۰ نویسه و نرخ محدود به IP دارد. */
'use strict';
const rate = require('../lib/ratelimit.js');
const AUTH = require('../lib/auth.js');
const state = new Map();
const MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'];

function pcmToWav(pcm, sampleRate) {
  const rateHz = Number(sampleRate) > 0 ? Math.round(Number(sampleRate)) : 24000;
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii'); h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8, 'ascii'); h.write('fmt ', 12, 'ascii');
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rateHz, 24); h.writeUInt32LE(rateHz * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36, 'ascii'); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
async function fetchT(url, opts, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, Object.assign({}, opts, { signal: ctl.signal })); }
  finally { clearTimeout(t); }
}
async function geminiTts(key, text) {
  for (const model of MODELS) {
    try {
      const r = await fetchT('https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(model) + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'این متن فارسی را آرام، طبیعی، واضح و با مکث کوتاه بخوان: ' + text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
              languageCode: 'fa-IR',
            },
          },
        }),
      }, 18000);
      if (!r.ok) continue;
      const data = await r.json().catch(() => null);
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const inline = parts.find(p => p && (p.inlineData || p.inline_data));
      const d = inline && (inline.inlineData || inline.inline_data);
      if (!d || !d.data) continue;
      const raw = Buffer.from(String(d.data).replace(/\s+/g, ''), 'base64');
      if (!raw.length || raw.length > 2 * 1024 * 1024) continue;
      const mime = String(d.mimeType || d.mime_type || '').toLowerCase();
      if (raw.subarray(0, 4).toString('ascii') === 'RIFF') return { buffer: raw, type: 'audio/wav' };
      if (mime.includes('l16') || mime.includes('pcm')) {
        const m = mime.match(/rate\s*=\s*(\d+)/);
        return { buffer: pcmToWav(raw, m ? Number(m[1]) : 24000), type: 'audio/wav' };
      }
      if (mime.startsWith('audio/')) return { buffer: raw, type: mime };
    } catch (e) {}
  }
  return null;
}
async function openaiTts(key, text) {
  try {
    const r = await fetchT('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: 'coral', input: text, response_format: 'mp3' }),
    }, 18000);
    if (!r.ok) return null;
    const buffer = Buffer.from(await r.arrayBuffer());
    return buffer.length ? { buffer, type: 'audio/mpeg' } : null;
  } catch (e) { return null; }
}

module.exports = async (req, res) => {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  if (req.method !== 'POST') { res.status(405).json({ code: 'method_not_allowed' }); return; }
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const gate = rate.check(state, ip, Date.now(), { limit: 30, windowMs: 60000 });
  if (!gate.allowed) {
    res.setHeader('Retry-After', String(gate.retryAfterSec));
    res.status(429).json({ code: 'rate_limited' }); return;
  }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const text = String((body && body.text) || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!text) { res.status(400).json({ code: 'empty_text' }); return; }
  const geminiKey = process.env.GEMINI_API_KEY || '';
  const openaiKey = process.env.OPENAI_API_KEY || process.env.AI_API_KEY || '';
  if (!geminiKey && !openaiKey) { res.status(503).json({ code: 'tts_not_configured' }); return; }
  const out = (geminiKey && await geminiTts(geminiKey, text)) ||
    (openaiKey && await openaiTts(openaiKey, text));
  if (!out) { res.status(502).json({ code: 'tts_unavailable' }); return; }
  res.setHeader('Content-Type', out.type);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(out.buffer);
};
module.exports._test = { pcmToWav, MODELS };
