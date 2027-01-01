/* تست‌های v2.37: ابزار طراحی، fallback رندر، Groq، حذف پس‌زمینه */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setupAuthEnv } from './auth-helper.mjs';
const AUTH_COOKIE = setupAuthEnv().adminCookie; /* v2.63 endpointها نشست می‌خواهند */
const require = createRequire(import.meta.url);
const DT = require('../lib/design-tools.js');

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

test('v2.37 floor suggestion finds horizon edge and quad is sane', () => {
  const rows = [];
  for (let y = 0.05; y < 1; y += 0.05) rows.push({ y, edge: Math.abs(y - 0.6) < 0.03 ? 0.5 : 0.02 });
  const s = DT.suggestFloorQuad(rows);
  assert.ok(Math.abs(s.horizon - 0.6) < 0.06);
  assert.equal(s.quad.length, 4);
  assert.equal(s.quad[2][1], 1);
  assert.equal(DT.suggestFloorQuad([]).quad.length, 4);
  const moved = DT.moveCorner(s.quad, 0, 2, -1);
  assert.deepEqual(moved[0], [1, 0.05]);
});

test('v2.37 carton calc: area, waste, tiles, cartons', () => {
  const c = DT.cartonCalc({ roomWcm: 350, roomLcm: 400, surface: 'floor',
    tileWcm: 60, tileHcm: 120, wastePct: 10 });
  assert.equal(c.areaM2, 14);
  assert.equal(c.withWasteM2, 15.4);
  assert.equal(c.tilesPerCarton, 2);
  assert.equal(c.m2PerCarton, 1.44);
  assert.equal(c.cartons, 11);
  assert.ok(c.coveredM2 >= c.withWasteM2);
  const w = DT.cartonCalc({ roomWcm: 300, roomLcm: 300, wallHcm: 270, surface: 'both',
    tileWcm: 40, tileHcm: 40, wastePct: 0, m2PerCarton: 1.6 });
  assert.equal(w.areaM2, 41.4);
  assert.equal(w.cartons, 26);
  assert.match(DT.calcTextFa(c, 'آرتیام'), /کارتن/);
});

test('v2.37 compare pair + whatsapp text/url', () => {
  const g = [{ img: 'a', label: 'A' }, { img: 'b', label: 'B' }, { img: 'c', label: 'C' }];
  const p = DT.comparePair(g, 0, 0);
  assert.notEqual(p.ai, p.bi);
  assert.equal(DT.comparePair([g[0]], 0, 1), null);
  const t = DT.whatsappText({ company: 'EMPARS', tileName: 'آرتیام ۶۰×۱۲۰', calcText: '۱۱ کارتن' });
  assert.match(t, /EMPARS/);
  assert.match(DT.whatsappUrl(t), /^https:\/\/wa\.me\/\?text=/);
});

test('v2.37 render: Gemini 429 -> Cloudflare room+decor in one step', async () => {
  const sharp = require('sharp');
  const jpg = await sharp({ create: { width: 64, height: 64, channels: 3,
    background: { r: 200, g: 190, b: 170 } } }).jpeg().toBuffer();
  const img = 'data:image/jpeg;base64,' + jpg.toString('base64');
  const saved = { ...process.env };
  process.env.GEMINI_API_KEY = 'test-gemini';
  process.env.CLOUDFLARE_ACCOUNT_ID = 'acct';
  process.env.CLOUDFLARE_API_TOKEN = 'test-cf';
  delete process.env.AI_PROVIDER; delete process.env.BFL_API_KEY;
  delete process.env.AI_API_KEY; delete process.env.OPENAI_API_KEY;
  const calls = [];
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('generativelanguage')) {
      return { ok: false, status: 429, text: async () => 'quota exceeded',
        headers: { cookie: AUTH_COOKIE, get: () => 'application/json' } };
    }
    return { ok: true, status: 200,
      headers: { cookie: AUTH_COOKIE, get: () => 'application/json' },
      json: async () => ({ success: true, result: { image: jpg.toString('base64') } }) };
  };
  try {
    const handler = fresh('../api/render.js');
    const res = mockRes();
    await handler({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'content-length': '100', 'x-forwarded-for': '10.0.0.37' },
      body: { image: img, tileImage: img, tileName: 'آرتیام', surface: 'floor',
        decorItems: [{ type: 'plant', x: .2, y: .8 }], design: { engine: 'auto' },
        panels: { floor: 'tile' }, room: { W: 3.5, L: 4, H: 2.7 } } }, res);
    assert.equal(res.body.ok, true, JSON.stringify(res.body));
    assert.deepEqual(res.body.used, ['cloudflare:room+decor']);
    assert.equal(calls.filter(u => u.includes('cloudflare')).length, 1,
      'decor step must not repeat after room+decor fallback');
  } finally {
    global.fetch = realFetch;
    for (const k of ['GEMINI_API_KEY', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'])
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
});

test('v2.37 assist: Groq env documented, no key leaks in GET', async () => {
  const saved = { ...process.env };
  delete process.env.AI_API_KEY; delete process.env.OPENAI_API_KEY;
  delete process.env.GROQ_API_KEY; delete process.env.AI_BASE_URL; delete process.env.AI_MODEL;
  delete process.env.GEMINI_API_KEY; delete process.env.GOOGLE_API_KEY; delete process.env.OPENROUTER_API_KEY;
  try {
    let handler = fresh('../api/assist.js');
    let res = mockRes();
    await handler({ method: 'GET', headers: { cookie: AUTH_COOKIE, cookie: AUTH_COOKIE } }, res);
    assert.equal(res.body.configured, false);
    assert.deepEqual(res.body.missingEnv, ['GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'AI_API_KEY']);
    assert.equal(res.body.groqVars.AI_BASE_URL, 'https://api.groq.com/openai/v1');
    process.env.AI_API_KEY = 'gsk-test-secret';
    process.env.AI_BASE_URL = 'https://api.groq.com/openai/v1';
    handler = fresh('../api/assist.js');
    res = mockRes();
    await handler({ method: 'GET', headers: { cookie: AUTH_COOKIE, cookie: AUTH_COOKIE } }, res);
    assert.equal(res.body.configured, true);
    assert.equal(res.body.provider, 'groq');
    assert.equal(res.body.model, 'llama-3.3-70b-versatile');
    assert.ok(!JSON.stringify(res.body).includes('gsk-test-secret'));
  } finally {
    for (const k of ['AI_API_KEY', 'OPENAI_API_KEY', 'GROQ_API_KEY', 'AI_BASE_URL', 'AI_MODEL', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENROUTER_API_KEY'])
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
});

test('v2.37 bgremove: env-gated Poof hook', async () => {
  const saved = process.env.POOF_API_KEY;
  delete process.env.POOF_API_KEY;
  try {
    const handler = fresh('../api/bgremove.js');
    let res = mockRes();
    await handler({ method: 'GET', headers: { cookie: AUTH_COOKIE, cookie: AUTH_COOKIE } }, res);
    assert.equal(res.body.configured, false);
    assert.deepEqual(res.body.missingEnv, ['POOF_API_KEY']);
    res = mockRes();
    await handler({ method: 'POST', headers: { cookie: AUTH_COOKIE, 'content-length': '10', 'x-forwarded-for': '10.0.0.38' },
      body: { image: 'data:image/jpeg;base64,' + 'A'.repeat(400) } }, res);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.mode, 'offline');
    const I = handler._internals;
    assert.equal(I.splitDataUrl('data:image/svg+xml;base64,AAAA'), null);
    assert.ok(I.splitDataUrl('data:image/png;base64,' + 'A'.repeat(400)));
  } finally {
    if (saved === undefined) delete process.env.POOF_API_KEY; else process.env.POOF_API_KEY = saved;
  }
});
