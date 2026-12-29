/* تست‌های v2.63: قفل ورود EMPARS + مدیر اصلی + گزارش فعالیت.
 * رمزها تصادفی و فقط در حافظهٔ تست‌اند؛ هیچ رمز واقعی در کد نیست. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { setupAuthEnv } from './auth-helper.mjs';

const require = createRequire(import.meta.url);
const AUTH = require('../lib/auth.js');
const ACT = require('../lib/activity.js');
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

function mockRes() {
  return { statusCode: 200, headers: {}, body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    setHeader(k, v) { this.headers[k] = v; } };
}
function fresh(mod) {
  delete require.cache[require.resolve(mod)];
  return require(mod);
}

test('v2.63 دو حساب جدا: empars برای EMPARS و ایمیل مدیر اصلی', () => {
  const { adminPassword, holdingPassword } = setupAuthEnv();
  const holding = AUTH.verifyCredentials('empars', holdingPassword, process.env);
  assert.equal(AUTH.verifyCredentials('holding', holdingPassword, process.env).displayName, 'EMPARS');
  assert.equal(holding.role, 'holding');
  assert.equal(holding.displayName, 'EMPARS');
  const admin = AUTH.verifyCredentials('Admin@Example.Test', adminPassword, process.env);
  assert.equal(admin.role, 'admin');
  /* رمز هر حساب روی حساب دیگر کار نمی‌کند و خطا عمومی است */
  assert.equal(AUTH.verifyCredentials('empars', adminPassword, process.env), null);
  assert.equal(AUTH.verifyCredentials('admin@example.test', holdingPassword, process.env), null);
  assert.equal(AUTH.verifyCredentials('nobody', holdingPassword, process.env), null);
});

test('v2.63 نشست امضاشده منقضی می‌شود و با عوض شدن رمز باطل است', () => {
  const { holdingPassword } = setupAuthEnv();
  const acc = AUTH.verifyCredentials('holding', holdingPassword, process.env);
  const now = Date.now();
  const { token, expiresAt } = AUTH.createSessionToken(acc, process.env, now);
  assert.equal(expiresAt - now, 12 * 60 * 60 * 1000);
  assert.equal(AUTH.verifySessionToken(token, process.env, now + 1000).role, 'holding');
  assert.equal(AUTH.verifySessionToken(token, process.env, expiresAt + 1), null);
  assert.equal(AUTH.verifySessionToken(token + 'x', process.env, now), null);
  const saved = process.env.KASHICHIN_HOLDING_PASSWORD;
  process.env.KASHICHIN_HOLDING_PASSWORD = saved + '-changed';
  assert.equal(AUTH.verifySessionToken(token, process.env, now), null);
  process.env.KASHICHIN_HOLDING_PASSWORD = saved;
});

test('v2.63 بدون env پیام تنظیم روشن است، نه قفل گیج‌کننده', async () => {
  const saved = { ...process.env };
  for (const k of Object.keys(process.env)) if (k.startsWith('KASHICHIN_')) delete process.env[k];
  try {
    assert.equal(AUTH.configured(process.env), false);
    assert.deepEqual(AUTH.missingEnv(process.env).sort(), [
      'KASHICHIN_ADMIN_EMAIL', 'KASHICHIN_ADMIN_PASSWORD',
      'KASHICHIN_HOLDING_PASSWORD', 'KASHICHIN_SESSION_SECRET'].sort());
    const handler = fresh('../api/auth.js');
    const res = mockRes();
    await handler({ method: 'GET', headers: {} }, res);
    assert.equal(res.body.configured, false);
    assert.ok(res.body.missingEnv.includes('KASHICHIN_HOLDING_PASSWORD'));
    /* endpoint هوش مصنوعی هم سهمیه مصرف نمی‌کند و اسم متغیرها را می‌گوید */
    const render = fresh('../api/render.js');
    const r2 = mockRes();
    await render({ method: 'POST', headers: {}, body: {} }, r2);
    assert.equal(r2.statusCode, 503);
    assert.equal(r2.body.mode, 'auth-not-configured');
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

test('v2.63 ورود/خروج از api/auth و کوکی HttpOnly', async () => {
  const { holdingPassword } = setupAuthEnv();
  const handler = fresh('../api/auth.js');
  const bad = mockRes();
  await handler({ method: 'POST', headers: { 'x-forwarded-for': '10.9.0.1', host: 'x.test' },
    body: { identifier: 'holding', password: 'wrong-' + holdingPassword } }, bad);
  assert.equal(bad.statusCode, 401);
  assert.equal(bad.body.messageFa, 'نام کاربری یا رمز درست نیست.');

  const ok = mockRes();
  await handler({ method: 'POST', headers: { 'x-forwarded-for': '10.9.0.2', host: 'x.test', 'x-forwarded-proto': 'https' },
    body: { identifier: 'empars', password: holdingPassword } }, ok);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.account.displayName, 'EMPARS');
  const cookie = String(ok.headers['Set-Cookie']);
  assert.match(cookie, /kc_session=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.ok(!cookie.includes(holdingPassword));

  const cookiePair = cookie.split(';')[0];
  const st = mockRes();
  await handler({ method: 'GET', headers: { cookie: cookiePair } }, st);
  assert.equal(st.body.authenticated, true);
  assert.equal(st.body.account.role, 'holding');

  const out = mockRes();
  await handler({ method: 'DELETE', headers: { cookie: cookiePair, host: 'x.test' } }, out);
  assert.match(String(out.headers['Set-Cookie']), /Max-Age=0/);
});

test('v2.63 تلاش ناموفق زیاد قفل موقت می‌شود', async () => {
  setupAuthEnv();
  const handler = fresh('../api/auth.js');
  let last;
  for (let i = 0; i < 6; i++) {
    last = mockRes();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': '10.9.9.9', host: 'x.test' },
      body: { identifier: 'holding', password: 'nope-' + i } }, last);
  }
  assert.equal(last.statusCode, 429);
  assert.ok(Number(last.headers['Retry-After']) > 0);
});

test('v2.63 همهٔ endpointهای AI بدون نشست بسته‌اند', async () => {
  setupAuthEnv();
  for (const mod of ['../api/render.js', '../api/assist.js', '../api/bgremove.js',
    '../api/mobo-tts.js', '../api/room-analyze.js', '../api/search.js', '../api/transcribe.js']) {
    const handler = fresh(mod);
    const res = mockRes();
    await handler({ method: 'POST', headers: { host: 'x.test' }, body: {} }, res);
    assert.equal(res.statusCode, 401, mod);
    assert.equal(res.body.mode, 'auth-required', mod);
  }
});

test('v2.63 گزارش فعالیت فقط مدیر اصلی؛ EMPARS فقط استفاده می‌کند', async () => {
  const { adminCookie, holdingCookie } = setupAuthEnv();
  await ACT.record({ type: 'design_generated', role: 'holding', account: 'EMPARS',
    company: 'ستاره', environment: 'کف پذیرایی، لابی و اتاق', size: '60×60', detail: 'آرتیام' }, process.env);
  const handler = fresh('../api/activity.js');

  const denied = mockRes();
  await handler({ method: 'GET', headers: { cookie: holdingCookie, host: 'x.test' } }, denied);
  assert.equal(denied.statusCode, 403);

  const ok = mockRes();
  await handler({ method: 'GET', headers: { cookie: adminCookie, host: 'x.test' } }, ok);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.persistent, false); /* بدون Supabase صادقانه موقت است */
  assert.ok(ok.body.missingEnv.includes('KASHICHIN_SUPABASE_URL'));
  const ev = ok.body.events.find(e => e.type === 'design_generated' && e.company === 'ستاره');
  assert.ok(ev && ev.size === '60×60' && ev.ts);

  /* مرورگر نمی‌تواند نقش/حساب جعل کند؛ سرور از نشست می‌گذارد */
  const post = mockRes();
  await handler({ method: 'POST', headers: { cookie: holdingCookie, host: 'x.test' },
    body: { type: 'design_saved', role: 'admin', account: 'جعلی', company: 'حافظ', size: '80×80' } }, post);
  assert.equal(post.statusCode, 200);
  const list = await ACT.list(5, process.env);
  const savedEv = list.events.find(e => e.type === 'design_saved' && e.company === 'حافظ');
  assert.equal(savedEv.role, 'holding');
  assert.equal(savedEv.account, 'EMPARS');
});

test('v2.63 صفحهٔ ورود و نقش‌ها در رابط؛ رمز در فرانت نیست', () => {
  const idx = read('index.html'), authJs = read('auth.js'), css = read('auth.css');
  assert.match(idx, /id="kcAuthGate"/);
  assert.match(idx, /empars/);
  assert.match(idx, /EMPARS/);
  assert.match(idx, /id="btnLock"/);
  assert.match(idx, /id="kcActivity"/);
  assert.match(idx, /v2\.63/);
  assert.match(css, /data-kc-role="holding".*#btnSettings/);
  assert.match(authJs, /api\/auth/);
  assert.match(authJs, /kcLogActivity/);
  for (const src of [idx, authJs, css]) {
    assert.ok(!/KASHICHIN_(ADMIN|HOLDING)_PASSWORD\s*=/.test(src));
  }
  const env = read('env.js');
  assert.match(env, /logActivity\('design_saved'/);
  assert.match(env, /logActivity\('design_shared'/);
  const render = read('api/render.js');
  assert.match(render, /design_generated/);
  assert.match(render, /AUTH\.requireAuth/);
});
