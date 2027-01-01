import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { setupAuthEnv } from './auth-helper.mjs';

const require = createRequire(import.meta.url);
const AUTH = require('../lib/auth.js');
const C = require('../lib/mobo-companion.js');
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const mockRes = () => ({ statusCode: 200, headers: {}, body: null,
  status(c) { this.statusCode = c; return this; },
  json(b) { this.body = b; return this; },
  setHeader(k, v) { this.headers[k] = v; } });
const fresh = mod => { delete require.cache[require.resolve(mod)]; return require(mod); };

test('v2.77 admin session is 400 days, company stays 12 hours', () => {
  const { adminPassword, holdingPassword } = setupAuthEnv();
  process.env.KASHICHIN_SESSION_HOURS = '72';
  const now = Date.now();
  const admin = AUTH.verifyCredentials('admin@example.test', adminPassword, process.env);
  const holding = AUTH.verifyCredentials('empars', holdingPassword, process.env);
  const a = AUTH.createSessionToken(admin, process.env, now);
  const h = AUTH.createSessionToken(holding, process.env, now);
  assert.equal(a.expiresAt - now, 400 * 24 * 60 * 60 * 1000);
  assert.equal(h.expiresAt - now, 12 * 60 * 60 * 1000);
  const req = { headers: { host: 'x.test', 'x-forwarded-proto': 'https' } };
  assert.match(AUTH.sessionCookieHeader(req, a.token, process.env, a, now), /Max-Age=34560000/);
  assert.match(AUTH.sessionCookieHeader(req, h.token, process.env, h, now), /Max-Age=43200/);
  assert.match(AUTH.sessionCookieHeader(req, a.token, process.env, a, now), /HttpOnly.*Secure.*SameSite=Lax|HttpOnly; SameSite=Lax; Max-Age=34560000; Secure/);
  delete process.env.KASHICHIN_SESSION_HOURS;
});

test('v2.77 admin sliding refresh on session check and API, holding untouched', async () => {
  const { adminPassword, holdingPassword } = setupAuthEnv();
  const now = Date.now();
  const admin = AUTH.verifyCredentials('admin@example.test', adminPassword, process.env);
  const oldAdmin = AUTH.createSessionToken(admin, process.env, now - 399 * 24 * 60 * 60 * 1000);
  const handler = fresh('../api/auth.js');
  const st = mockRes();
  await handler({ method: 'GET', headers: { host: 'x.test', 'x-forwarded-proto': 'https',
    cookie: 'kc_session=' + encodeURIComponent(oldAdmin.token) } }, st);
  assert.equal(st.body.authenticated, true);
  assert.ok(st.body.expiresAt > now + 399 * 24 * 60 * 60 * 1000);
  assert.match(String(st.headers['Set-Cookie']), /Max-Age=34560000/);
  assert.match(String(st.headers['Set-Cookie']), /HttpOnly/);
  assert.match(String(st.headers['Set-Cookie']), /Secure/);
  assert.match(String(st.headers['Set-Cookie']), /SameSite=Lax/);

  const apiRes = mockRes();
  const req = { method: 'GET', headers: { host: 'x.test', 'x-forwarded-proto': 'https',
    cookie: 'kc_session=' + encodeURIComponent(oldAdmin.token) } };
  assert.equal(AUTH.requireAuth(req, apiRes, process.env), true);
  assert.ok(req.kcSession.expiresAt > now + 399 * 24 * 60 * 60 * 1000);
  assert.match(String(apiRes.headers['Set-Cookie']), /Max-Age=34560000/);

  const holding = AUTH.verifyCredentials('empars', holdingPassword, process.env);
  const h = AUTH.createSessionToken(holding, process.env, now - 60 * 60 * 1000);
  const hRes = mockRes();
  const refreshed = AUTH.refreshSession(
    { headers: { cookie: 'kc_session=' + encodeURIComponent(h.token) } }, hRes, process.env, now);
  assert.equal(refreshed.expiresAt, h.expiresAt);
  assert.equal(hRes.headers['Set-Cookie'], undefined);

  const expired = AUTH.createSessionToken(admin, process.env, now - 401 * 24 * 60 * 60 * 1000);
  assert.equal(AUTH.refreshSession(
    { headers: { cookie: 'kc_session=' + encodeURIComponent(expired.token) } }, mockRes(), process.env, now), null);
});

test('v2.77 password change invalidates admin and manual lock is durable offline', () => {
  const { adminPassword } = setupAuthEnv();
  const admin = AUTH.verifyCredentials('admin@example.test', adminPassword, process.env);
  const { token } = AUTH.createSessionToken(admin, process.env);
  const saved = process.env.KASHICHIN_ADMIN_PASSWORD;
  process.env.KASHICHIN_ADMIN_PASSWORD = saved + '-changed';
  assert.equal(AUTH.verifySessionToken(token, process.env), null);
  process.env.KASHICHIN_ADMIN_PASSWORD = saved;
  const authJs = read('auth.js');
  assert.match(authJs, /kcAuthManualLock/);
  assert.match(authJs, /setManualLock\(true\)/);
  assert.match(authJs, /if \(manuallyLocked\(\)\) \{ lock/);
  assert.match(authJs, /setManualLock\(false\); location\.reload/);
});

test('v2.77 MOBO companion works offline with catalogue and navigation', () => {
  const catalog = [
    { name: 'آرتیام ۰۰۱', companyFa: 'ستاره', size: '60×120', finish: 'مات' },
    { name: 'لانسی ۰۰۵', companyFa: 'ستاره', size: '40×40', finish: 'مات' },
  ];
  assert.match(C.localReply('سلام موپو', { online: false }).text, /خشوک/);
  assert.match(C.localReply('خسته‌ام', { online: false }).text, /اینجام خشوک/);
  assert.deepEqual(C.localReply('برو کاشی‌ها', { online: false }).action, { type: 'tab', tab: 'tiles' });
  assert.match(C.localReply('آرتیام چه سایزیه؟', { online: false, catalog }).text, /۶۰×۱۲۰/);
  assert.deepEqual(C.localReply('کاشی 60 در 120 داری؟', { online: false, catalog }).action,
    { type: 'catalog-size', size: '60×120' });
  assert.match(C.localReply('موجودی انبار چقدره؟', { online: false }).text, /موجودی انبار نداریم/);
  assert.match(C.localReply('یه سؤال نامعلوم', { online: false }).text, /آفلاین دقیق نمی‌دونم/);
  assert.equal(C.localReply('یه سؤال نامعلوم', { online: true }), null);
  assert.equal(C.isSensitive('شماره‌ام 09123456789 است'), true);
  assert.equal(C.isSensitive('برای حمام چه کاشی خوبه؟'), false);
  assert.equal(C.cleanHistory(Array.from({ length: 30 }, (_, i) =>
    ({ role: i % 2 ? 'assistant' : 'user', text: 'پیام ' + i }))).length, 24);
});

test('v2.77 MOBO panel keeps local history and never auto-generates from chat', () => {
  const mobo = read('mobo.js'), css = read('mobo.css'), sw = read('sw.js'), idx = read('index.html');
  assert.match(mobo, /kcMoboChatV1/);
  assert.match(mobo, /id="moboInput"/);
  assert.match(mobo, /companionReply/);
  assert.match(mobo, /api\/assist/);
  assert.match(css, /#moboHistory/);
  assert.match(sw, /mobo-companion\.js/);
  assert.match(idx, /lib\/mobo-companion\.js/);
  const companion = read('lib/mobo-companion.js');
  assert.doesNotMatch(companion, /generateSamples|aiEnhance|fetch\(/);
});

test('v2.77 assist prefers Gemini, then non-sensitive OpenRouter, Cloudflare last', async () => {
  setupAuthEnv();
  const saved = { ...process.env };
  const calls = [];
  const realFetch = global.fetch;
  try {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    delete process.env.AI_API_KEY; delete process.env.GROQ_API_KEY; delete process.env.OPENAI_API_KEY;
    global.fetch = async url => {
      calls.push(String(url));
      return { ok: true, status: 200, json: async () => ({
        candidates: [{ content: { parts: [{ text: 'سلام خشوک، اینجام کنارت.' }] } }] }) };
    };
    let handler = fresh('../api/assist.js');
    const admin = AUTH.verifyCredentials('admin@example.test', process.env.KASHICHIN_ADMIN_PASSWORD, process.env);
    const cookie = 'kc_session=' + encodeURIComponent(AUTH.createSessionToken(admin, process.env).token);
    let res = mockRes();
    await handler({ method: 'POST', headers: { cookie, host: 'x.test', 'x-forwarded-for': '10.7.0.1' },
      body: { query: 'سلام موپو', history: [{ role: 'user', text: 'قبلاً گفتم حمام' }], context: {}, candidates: [] } }, res);
    assert.equal(res.body.provider, 'gemini');
    assert.match(calls[0], /generativelanguage\.googleapis\.com/);
    assert.ok(!JSON.stringify(res.body).includes('test-gemini-key'));

    delete process.env.GEMINI_API_KEY;
    calls.length = 0;
    global.fetch = async url => {
      calls.push(String(url));
      return { ok: true, status: 200, json: async () => ({
        choices: [{ message: { content: 'برای حمام مات بهتره خشوک.' } }] }) };
    };
    handler = fresh('../api/assist.js');
    res = mockRes();
    await handler({ method: 'POST', headers: { cookie, host: 'x.test', 'x-forwarded-for': '10.7.0.2' },
      body: { query: 'برای حمام چه کاشی خوبه؟', history: [], context: {}, candidates: [] } }, res);
    assert.equal(res.body.provider, 'openrouter');
    assert.match(calls[0], /openrouter\.ai/);

    calls.length = 0;
    handler = fresh('../api/assist.js');
    res = mockRes();
    await handler({ method: 'POST', headers: { cookie, host: 'x.test', 'x-forwarded-for': '10.7.0.3' },
      body: { query: 'شماره‌ام 09123456789 است', history: [], context: {}, candidates: [] } }, res);
    assert.equal(calls.length, 0, 'sensitive text must not go to OpenRouter');
    assert.equal(res.body.mode, 'offline');
  } finally {
    global.fetch = realFetch;
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});
