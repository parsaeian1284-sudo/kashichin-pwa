/* تست آداپتورهای تأمین‌کنندهٔ تصویر (v2.24)
 * هیچ شبکه‌ای اینجا نیست: بدنهٔ درخواست و شکل پاسخ هر سه سرویس
 * با نمونهٔ واقعیِ مستنداتشان سنجیده می‌شود.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../lib/providers.js');

const OPT = {
  key: 'test-key', model: '', prompt: 'FLOOR: marble 60x120', mime: 'image/jpeg', b64: 'AAAA',
};

test('providers: picks Gemini first because it has a free tier', () => {
  assert.equal(P.pickProvider({ GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' }), 'gemini');
  assert.equal(P.pickProvider({ OPENAI_API_KEY: 'o' }), 'openai');
  assert.equal(P.pickProvider({ DASHSCOPE_API_KEY: 'd' }), 'dashscope');
  assert.equal(P.pickProvider({}), null);
});

test('providers: AI_API_KEY still means OpenAI (backwards compatible)', () => {
  assert.equal(P.pickProvider({ AI_API_KEY: 'sk-x' }), 'openai');
});

test('providers: AI_PROVIDER forces a choice and never falls back silently', () => {
  assert.equal(P.pickProvider({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' }), 'gemini');
  assert.equal(P.pickProvider({ AI_PROVIDER: 'dashscope', DASHSCOPE_API_KEY: 'd', OPENAI_API_KEY: 'o' }), 'dashscope');
  // انتخاب صریح ولی بدون کلید → هیچ‌چیز، نه سقوط بی‌صدا به سرویس دیگر
  assert.equal(P.pickProvider({ AI_PROVIDER: 'gemini', OPENAI_API_KEY: 'o' }), null);
  assert.equal(P.pickProvider({ AI_PROVIDER: 'nonsense', OPENAI_API_KEY: 'o' }), null);
});

test('providers: Gemini request has the documented shape', () => {
  const s = P.buildGemini(OPT);
  assert.ok(s.url.includes('/models/gemini-2.5-flash-image:generateContent'), s.url);
  assert.equal(s.headers['x-goog-api-key'], 'test-key');
  assert.ok(!('Authorization' in s.headers), 'Gemini uses a header, not a bearer token');
  const parts = s.body.contents[0].parts;
  assert.equal(parts[0].text, OPT.prompt);
  assert.equal(parts[1].inline_data.mime_type, 'image/jpeg');
  assert.equal(parts[1].inline_data.data, 'AAAA');
  assert.deepEqual(s.body.generationConfig.responseModalities, ['IMAGE']);
});

test('providers: Gemini response is parsed from inlineData or inline_data', () => {
  const a = P.parseGemini({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'ZZZ' } }] } }] });
  assert.deepEqual(a, { b64: 'ZZZ', mime: 'image/png' });
  const b = P.parseGemini({ candidates: [{ content: { parts: [{ inline_data: { data: 'YYY' } }] } }] });
  assert.equal(b.b64, 'YYY');
  assert.equal(P.parseGemini({ candidates: [] }), null);
  assert.equal(P.parseGemini({}), null);
});

test('providers: Gemini safety block (no candidates) returns null, not a crash', () => {
  const blocked = { promptFeedback: { blockReason: 'SAFETY' } };
  assert.equal(P.parseGemini(blocked), null);
});

test('providers: OpenAI request keeps the multipart fields the API needs', () => {
  const s = P.buildOpenAI(OPT);
  assert.ok(s.url.endsWith('/images/edits'));
  assert.equal(s.headers.Authorization, 'Bearer test-key');
  assert.equal(s.multipart.model, 'gpt-image-1');
  assert.equal(s.multipart.size, '1024x1024');
  assert.equal(s.multipart.input_fidelity, 'high');
});

test('providers: OpenAI b64 and URL responses are both handled', () => {
  assert.deepEqual(P.parseOpenAI({ data: [{ b64_json: 'AAA' }] }), { b64: 'AAA', mime: 'image/png' });
  assert.deepEqual(P.parseOpenAI({ data: [{ url: 'https://x/y.png' }] }), { url: 'https://x/y.png' });
  assert.equal(P.parseOpenAI({ data: [] }), null);
});

test('providers: DashScope request nests content as image + text', () => {
  const s = P.buildDashscope(OPT);
  assert.ok(s.url.includes('/multimodal-generation/generation'), s.url);
  const content = s.body.input.messages[0].content;
  assert.ok(content[0].image.startsWith('data:image/jpeg;base64,'));
  assert.equal(content[1].text, OPT.prompt);
  assert.equal(s.body.parameters.watermark, false);
});

test('providers: DashScope URL response is parsed from choices or output', () => {
  const a = P.parseDashscope({ output: { choices: [{ message: { content: [{ image: 'https://d/a.png' }] } }] } });
  assert.deepEqual(a, { url: 'https://d/a.png' });
  const b = P.parseDashscope({ output: { image: 'https://d/b.png' } });
  assert.deepEqual(b, { url: 'https://d/b.png' });
  assert.equal(P.parseDashscope({}), null);
});

test('providers: every provider has a model, a label and a sane timeout', () => {
  for (const p of P.PROVIDERS) {
    assert.ok(P.defaultModel(p, {}).length > 2, p + ' has no default model');
    assert.ok(P.label(p).length > 2, p + ' has no label');
    const t = P.timeoutFor(p);
    assert.ok(t >= 30000 && t <= 120000, p + ' timeout out of range: ' + t);
  }
});

test('providers: env can override model and base URL (for proxies and other regions)', () => {
  assert.equal(P.defaultModel('gemini', { GEMINI_IMAGE_MODEL: 'gemini-3-pro-image' }), 'gemini-3-pro-image');
  const s = P.buildGemini(Object.assign({}, OPT, { baseUrl: 'https://proxy.local/v1beta' }));
  assert.ok(s.url.startsWith('https://proxy.local/v1beta/models/'), s.url);
  const d = P.buildDashscope(Object.assign({}, OPT, { baseUrl: 'https://dashscope.aliyuncs.com/api/v1' }));
  assert.ok(d.url.startsWith('https://dashscope.aliyuncs.com/api/v1'), d.url);
});

test('providers: free provider gets a higher daily ceiling than paid ones', () => {
  const require2 = createRequire(import.meta.url);
  const h = require2('../api/render.js');
  const free = h._internals.limitsFor('gemini');
  const paid = h._internals.limitsFor('openai');
  assert.ok(free.day.limit > paid.day.limit, 'Gemini free tier should allow more images');
  assert.ok(free.short.limit >= paid.short.limit);
});

test('providers: an unknown provider yields no request at all', () => {
  assert.equal(P.build('nope', OPT), null);
  assert.equal(P.parse('nope', {}), null);
});
