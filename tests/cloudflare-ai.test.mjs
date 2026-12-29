/* تست‌های v2.38: نگهبان سهمیهٔ Cloudflare + Whisper/Moondream/bge-m3/چت/klein-9b */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setupAuthEnv } from './auth-helper.mjs';
const AUTH_COOKIE = setupAuthEnv().adminCookie; /* v2.63 endpointها نشست می‌خواهند */
const require = createRequire(import.meta.url);
const Q = require('../lib/cf-quota.js');
const CF = require('../lib/cf-ai.js');
const SEM = require('../lib/semantic.js');

function mockRes() {
  return { statusCode: 200, headers: { cookie: AUTH_COOKIE, cookie: AUTH_COOKIE }, body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    setHeader(k, v) { this.headers[k] = v; } };
}
function fresh(mod) {
  delete require.cache[require.resolve(mod)];
  return require(mod);
}
const CF_ENV = { CLOUDFLARE_ACCOUNT_ID: 'acct', CLOUDFLARE_API_TOKEN: 'tok-test' };
function withEnv(vars, fn) {
  const saved = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'AI_API_KEY', 'GROQ_API_KEY', 'OPENAI_API_KEY',
    'AI_BASE_URL', 'AI_MODEL', 'AI_PROVIDER', 'BFL_API_KEY', 'FLUX_API_KEY',
    'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'OPENROUTER_API_KEY', 'OPENROUTER_VISION_MODEL']) delete process.env[k];
  Object.assign(process.env, vars);
  return Promise.resolve().then(fn).finally(() => {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  });
}

test('v2.38 quota guard: non-design caps sum to 1100, design reserve 8900', () => {
  const nonDesign = Q.CAPS.whisper + Q.CAPS.chat + Q.CAPS.search + Q.CAPS.moondream;
  assert.equal(nonDesign, 1100);
  assert.equal(Q.DESIGN_RESERVE, 8900);
  assert.equal(Q.CAPS.design, 8900);
  assert.equal(Q.COUNT_CAPS.final, 2);
  /* حتی اگر همهٔ غیرطراحی‌ها تا سقف مصرف شوند، طراحی هنوز ۸۹۰۰ دارد */
  const st = Q.createState();
  for (const f of ['whisper', 'chat', 'search', 'moondream']) {
    let guard = 0;
    while (Q.reserve(st, f, Q.estimate[f] ? Q.estimate[f](30) : 10).ok && guard++ < 100) {}
  }
  const snap = Q.snapshot(st);
  assert.ok(snap.usedToday <= 1100, JSON.stringify(snap));
  assert.ok(snap.remainingToday >= 8900);
  assert.ok(Q.reserve(st, 'design', Q.estimate.design()).ok);
});

test('v2.38 quota guard: whisper/chat/search/moondream hard caps + refund + UTC rollover', () => {
  const t0 = Date.UTC(2026, 11, 28, 23, 0); const st = Q.createState(t0);
  for (let i = 0; i < 12; i++) assert.ok(Q.reserve(st, 'whisper', Q.estimate.whisper(30), t0).ok);
  assert.equal(Q.reserve(st, 'whisper', 8, t0).ok, false, '13th whisper chunk blocked');
  for (let i = 0; i < 15; i++) assert.ok(Q.reserve(st, 'chat', Q.estimate.chat(), t0).ok);
  assert.equal(Q.reserve(st, 'chat', 20, t0).ok, false);
  for (let i = 0; i < 4; i++) assert.ok(Q.reserve(st, 'moondream', Q.estimate.moondream(), t0).ok);
  assert.equal(Q.reserve(st, 'moondream', 100, t0).ok, false);
  Q.refund(st, 'moondream', 100, t0);
  assert.ok(Q.reserve(st, 'moondream', 100, t0).ok, 'refund frees one analysis');
  const next = Q.snapshot(st, Date.UTC(2026, 11, 29, 0, 1));
  assert.equal(next.usedToday, 0, 'resets at 00:00 UTC');
  assert.match(Q.counterTextFa(Q.addUsage(null, 'design', 130)), /۸٬۹۰۰|8900|رزرو/);
});

test('v2.38 quota guard: final klein-9b max 2/day inside design budget', () => {
  const st = Q.createState();
  assert.ok(Q.reserve(st, 'final', Q.estimate.final()).ok);
  assert.ok(Q.reserve(st, 'final', Q.estimate.final()).ok);
  assert.equal(Q.reserve(st, 'final', Q.estimate.final()).ok, false);
  const snap = Q.snapshot(st);
  assert.equal(snap.features.final.used, 2900);
  assert.equal(snap.features.design.used, 2900, 'final counts inside design, not twice');
  assert.equal(snap.usedToday, 2900);
});

test('v2.38 cf-ai builders/parsers: whisper, moondream, bge-m3, chat', () => {
  const w = CF.buildWhisper(CF_ENV, 'QUJD');
  assert.match(w.url, /@cf\/openai\/whisper-large-v3-turbo$/);
  assert.equal(w.body.language, 'fa');
  assert.equal(CF.parseWhisper({ success: true, result: { text: ' حمام سه در چهار ' } }), 'حمام سه در چهار');
  const m = CF.buildMoondream(CF_ENV, 'data:image/jpeg;base64,AAAA');
  assert.match(m.url, /moondream3\.1-9B-A2B$/);
  assert.equal(m.body.reasoning, false);
  assert.equal(CF.parseMoondream({ success: true, result: { answer: 'حمام کم‌نور مدرن' } }), 'حمام کم‌نور مدرن');
  assert.deepEqual(CF.roomHints('حمام کم‌نور و مدرن'), { room: 'bath', light: 'dark', style: 'modern' });
  const e = CF.buildEmbed(CF_ENV, ['روشن لوکس', 'آرتیام']);
  assert.match(e.url, /@cf\/baai\/bge-m3$/);
  assert.deepEqual(CF.parseEmbed({ success: true, result: { data: [[1, 0], [0, 1]] } }), [[1, 0], [0, 1]]);
  assert.equal(CF.parseChat({ success: true, result: { response: 'سلام' } }), 'سلام');
  assert.equal(CF.parseChat({ success: true, result: { choices: [{ message: { content: 'درود' } }] } }), 'درود');
  assert.equal(CF.modelFor('final', {}), '@cf/black-forest-labs/flux-2-klein-9b');
  assert.deepEqual(CF.missingEnvNames({}), ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']);
});

test('v2.38 semantic: cosine rank + offline Persian fallback', () => {
  const cands = [{ id: 'a', text: 'آرتیام روشن سفید لوکس 60×120 ترانس' },
    { id: 'b', text: 'مشکی تیره مات' }, { id: 'c', text: 'طوسی مدرن بتن' }];
  const ranked = SEM.rankByVectors(cands, [[1, 0], [0.9, 0.1], [0, 1], [0.5, 0.5]], 2);
  assert.equal(ranked[0].id, 'a');
  const off = SEM.offlineRank('روشن و لوکس برای حمام', cands, 2);
  assert.equal(off[0].id, 'a');
  assert.match(SEM.candidateText({ name: 'تست', size: '60×120', w: 60, h: 120, finish: 'ترانس', base: '#f5f0e6' }),
    /روشن/);
});

test('v2.38 transcribe endpoint: whisper text + quota, no key leak', async () => {
  await withEnv(CF_ENV, async () => {
    const realFetch = global.fetch;
    global.fetch = async (url, opts) => {
      assert.match(String(url), /whisper-large-v3-turbo/);
      assert.equal(JSON.parse(opts.body).language, 'fa');
      return { ok: true, status: 200, json: async () => ({ success: true, result: { text: 'حمام سه در چهار' } }) };
    };
    try {
      const handler = fresh('../api/transcribe.js');
      const res = mockRes();
      await handler({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.81' },
        body: { audio: 'data:audio/webm;base64,' + 'A'.repeat(800), durationSec: 8 } }, res);
      assert.equal(res.body.ok, true, JSON.stringify(res.body));
      assert.equal(res.body.text, 'حمام سه در چهار');
      assert.ok(res.body.neurons > 0 && res.body.quota.features.whisper.used > 0);
      assert.ok(!JSON.stringify(res.body).includes('tok-test'));
      const bad = mockRes();
      await handler({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.82' },
        body: { audio: 'data:audio/webm;base64,' + 'A'.repeat(800), durationSec: 90 } }, bad);
      assert.equal(bad.statusCode, 400, 'over-long clip rejected before quota');
    } finally { global.fetch = realFetch; }
  });
});

test('v2.38 room-analyze + search endpoints with mock Cloudflare', async () => {
  await withEnv(CF_ENV, async () => {
    const sharp = require('sharp');
    const jpg = await sharp({ create: { width: 64, height: 64, channels: 3,
      background: { r: 210, g: 200, b: 180 } } }).jpeg().toBuffer();
    const img = 'data:image/jpeg;base64,' + jpg.toString('base64');
    const realFetch = global.fetch;
    global.fetch = async (url) => String(url).includes('moondream')
      ? { ok: true, status: 200, json: async () => ({ success: true,
          result: { answer: 'حمام کم‌نور مدرن؛ کاشی روشن براق پیشنهاد می‌شود.' } }) }
      : { ok: true, status: 200, json: async () => ({ success: true,
          result: { data: [[1, 0], [0.95, 0.05], [0, 1]] } }) };
    try {
      const analyze = fresh('../api/room-analyze.js');
      const res = mockRes();
      await analyze({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.83' },
        body: { image: img } }, res);
      assert.equal(res.body.ok, true, JSON.stringify(res.body));
      assert.equal(res.body.hints.room, 'bath');
      assert.equal(res.body.neurons, 100);

      const search = fresh('../api/search.js');
      const res2 = mockRes();
      await search({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.84' },
        body: { query: 'روشن لوکس', candidates: [
          { id: 'a', text: 'آرتیام روشن لوکس' }, { id: 'b', text: 'مشکی تیره' }] } }, res2);
      assert.equal(res2.body.ok, true, JSON.stringify(res2.body));
      assert.equal(res2.body.results[0].id, 'a');
    } finally { global.fetch = realFetch; }
  });
});

test('v2.38 search offline fallback without Cloudflare keys', async () => {
  await withEnv({}, async () => {
    const search = fresh('../api/search.js');
    const res = mockRes();
    await search({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.85' },
      body: { query: 'طوسی مدرن', candidates: [
        { id: 'a', text: 'سفید کلاسیک' }, { id: 'b', text: 'طوسی بتن مدرن' }] } }, res);
    assert.equal(res.body.mode, 'offline');
    assert.equal(res.body.results[0].id, 'b');
  });
});

test('v2.38 assist: Cloudflare chat fallback when Groq missing/fails', async () => {
  await withEnv(CF_ENV, async () => {
    const realFetch = global.fetch;
    global.fetch = async (url) => {
      assert.match(String(url), /glm-4\.7-flash/);
      return { ok: true, status: 200,
        json: async () => ({ success: true, result: { response: 'کاشی روشن برای حمام کم‌نور بهتر است.' } }) };
    };
    try {
      const handler = fresh('../api/assist.js');
      const get = mockRes();
      await handler({ method: 'GET', headers: { cookie: AUTH_COOKIE, cookie: AUTH_COOKIE } }, get);
      assert.equal(get.body.configured, true);
      assert.equal(get.body.provider, 'cloudflare');
      const res = mockRes();
      await handler({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.86' },
        body: { query: 'حمام کم‌نور', context: {}, candidates: [] } }, res);
      assert.equal(res.body.ok, true, JSON.stringify(res.body));
      assert.equal(res.body.provider, 'cloudflare');
      assert.equal(res.body.neurons, 20);
    } finally { global.fetch = realFetch; }
  });
});

test('v2.38 render final quality: klein-9b once, third blocked by quota', async () => {
  await withEnv(CF_ENV, async () => {
    const sharp = require('sharp');
    const jpg = await sharp({ create: { width: 64, height: 64, channels: 3,
      background: { r: 200, g: 190, b: 170 } } }).jpeg().toBuffer();
    const img = 'data:image/jpeg;base64,' + jpg.toString('base64');
    const realFetch = global.fetch;
    const urls = [];
    global.fetch = async (url) => {
      urls.push(String(url));
      return { ok: true, status: 200, headers: { cookie: AUTH_COOKIE, get: () => 'application/json' },
        json: async () => ({ success: true, result: { image: jpg.toString('base64') } }) };
    };
    try {
      const handler = fresh('../api/render.js');
      const body = { image: img, tileImage: img, tileName: 'آرتیام', quality: 'final',
        surface: 'floor', decorItems: [{ type: 'plant', x: .2, y: .8 }],
        design: { engine: 'flux' }, panels: { floor: 'tile' }, room: { W: 3.5, L: 4, H: 2.7 } };
      for (let i = 0; i < 2; i++) {
        const res = mockRes();
        await handler({ method: 'POST',
          headers: { cookie: AUTH_COOKIE, 'content-length': '100', 'x-forwarded-for': '10.0.0.9' + i }, body }, res);
        assert.equal(res.body.ok, true, JSON.stringify(res.body).slice(0, 200));
        assert.equal(res.body.neurons, 1450);
      }
      const third = mockRes();
      await handler({ method: 'POST',
        headers: { cookie: AUTH_COOKIE, 'content-length': '100', 'x-forwarded-for': '10.0.0.93' }, body }, third);
      assert.equal(third.body.ok, false);
      assert.equal(third.body.mode, 'quota');
      assert.equal(urls.length, 2, 'third final never reaches Cloudflare');
      assert.ok(urls.every(u => u.includes('flux-2-klein-9b')));
    } finally { global.fetch = realFetch; }
  });
});

test('v2.38 openrouter vision: builder/parse + preferred before Moondream, zero neurons', async () => {
  const spec = CF.buildOpenRouterVision({ OPENROUTER_API_KEY: 'or-test' }, 'data:image/jpeg;base64,AAAA');
  assert.equal(spec.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(spec.body.model, 'nvidia/nemotron-3.5-super-vl:free');
  assert.equal(spec.body.messages[0].content[1].type, 'image_url');
  assert.equal(CF.parseOpenRouterVision({ choices: [{ message: { content: 'پذیرایی پرنور' } }] }), 'پذیرایی پرنور');
  assert.match(CF.OPENROUTER_WARNING_FA, /محرمانه/);
  await withEnv({ ...CF_ENV, OPENROUTER_API_KEY: 'or-test' }, async () => {
    const sharp = require('sharp');
    const jpg = await sharp({ create: { width: 64, height: 64, channels: 3,
      background: { r: 210, g: 200, b: 180 } } }).jpeg().toBuffer();
    const img = 'data:image/jpeg;base64,' + jpg.toString('base64');
    const realFetch = global.fetch;
    const urls = [];
    global.fetch = async (url) => {
      urls.push(String(url));
      return { ok: true, status: 200, json: async () => (
        { choices: [{ message: { content: 'پذیرایی پرنور مدرن؛ کاشی روشن پیشنهاد می‌شود.' } }] }) };
    };
    try {
      const handler = fresh('../api/room-analyze.js');
      const get = mockRes();
      await handler({ method: 'GET', headers: { cookie: AUTH_COOKIE, cookie: AUTH_COOKIE } }, get);
      assert.equal(get.body.provider, 'openrouter-vision');
      assert.match(get.body.warningFa, /شخصی/);
      const res = mockRes();
      await handler({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.87' },
        body: { image: img } }, res);
      assert.equal(res.body.ok, true, JSON.stringify(res.body));
      assert.equal(res.body.provider, 'openrouter-vision');
      assert.equal(res.body.neurons, 0, 'preserves Kashichin neurons');
      assert.equal(urls.length, 1);
      assert.match(urls[0], /openrouter\.ai/);
      assert.ok(!JSON.stringify(res.body).includes('or-test'));
    } finally { global.fetch = realFetch; }
  });
});

test('v2.38 openrouter failure falls back to Moondream with quota', async () => {
  await withEnv({ ...CF_ENV, OPENROUTER_API_KEY: 'or-test' }, async () => {
    const sharp = require('sharp');
    const jpg = await sharp({ create: { width: 64, height: 64, channels: 3,
      background: { r: 210, g: 200, b: 180 } } }).jpeg().toBuffer();
    const img = 'data:image/jpeg;base64,' + jpg.toString('base64');
    const realFetch = global.fetch;
    global.fetch = async (url) => String(url).includes('openrouter')
      ? { ok: false, status: 429, json: async () => ({}) }
      : { ok: true, status: 200, json: async () => ({ success: true,
          result: { answer: 'آشپزخانه پرنور کلاسیک' } }) };
    try {
      const handler = fresh('../api/room-analyze.js');
      const res = mockRes();
      await handler({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'x-forwarded-for': '10.0.0.88' },
        body: { image: img } }, res);
      assert.equal(res.body.ok, true, JSON.stringify(res.body));
      assert.equal(res.body.provider, 'cloudflare-moondream');
      assert.equal(res.body.neurons, 100);
      assert.equal(res.body.hints.room, 'kitchen');
    } finally { global.fetch = realFetch; }
  });
});
