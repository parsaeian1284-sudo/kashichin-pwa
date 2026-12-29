/* ===== EMPARS — lib/auth.js (v2.63، فقط سمت سرور) =====
 * قفل ورود EMPARS برای گوشی شرکت: دو حساب جدا، هر دو با رمزهایی که
 * مالک (پارسا) خودش فقط در Environment Variables ورسل می‌گذارد؛ هیچ
 * رمزی در کد، فرانت‌اند یا چت نیست و هرگز به مرورگر برنمی‌گردد.
 *
 *   حساب EMPARS (برای گوشی شرکت؛ رمز را پارسا به آقای خالقی می‌دهد):
 *     نام کاربری اصلی: empars؛ holding هم برای سازگاری پذیرفته می‌شود
 *     (با KASHICHIN_HOLDING_USERNAME قابل تغییر؛ نام متغیرها برای نشکستن تنظیم قبلی مانده‌اند)
 *     KASHICHIN_HOLDING_PASSWORD
 *   حساب مدیر اصلی پارسا (جدا):
 *     KASHICHIN_ADMIN_EMAIL
 *     KASHICHIN_ADMIN_PASSWORD
 *   KASHICHIN_SESSION_SECRET   رشتهٔ بلند و تصادفی برای امضای نشست
 *   KASHICHIN_SESSION_HOURS    اختیاری؛ عمر نشست (پیش‌فرض ۱۲، سقف ۷۲)
 *
 * نشست: کوکی HttpOnly + Secure + SameSite=Lax با امضای HMAC-SHA256 و
 * انقضا؛ مقایسهٔ رمز و امضا timing-safe است. عوض شدن رمز/ایمیل/نام
 * کاربری یا راز نشست، نشست‌های قبلی را باطل می‌کند.
 */
'use strict';
const crypto = require('crypto');

const COOKIE_NAME = 'kc_session';
const DEFAULT_HOLDING_USERNAME = 'empars';
const HOLDING_USERNAME_ALIASES = ['empars', 'holding'];
const ENV = {
  adminEmail: 'KASHICHIN_ADMIN_EMAIL',
  adminPassword: 'KASHICHIN_ADMIN_PASSWORD',
  holdingUsername: 'KASHICHIN_HOLDING_USERNAME',
  holdingPassword: 'KASHICHIN_HOLDING_PASSWORD',
  sessionSecret: 'KASHICHIN_SESSION_SECRET',
  sessionHours: 'KASHICHIN_SESSION_HOURS',
};

function clean(v) { return String(v == null ? '' : v).trim(); }
function normId(v) { return clean(v).toLowerCase(); }

function accounts(env) {
  const e = env || process.env;
  const list = [];
  const adminEmail = normId(e[ENV.adminEmail]);
  const adminPassword = String(e[ENV.adminPassword] || '');
  if (adminEmail && adminPassword) {
    list.push({ id: adminEmail, role: 'admin', displayName: 'پارسا — مدیر اصلی', password: adminPassword });
  }
  const holdingUsername = normId(e[ENV.holdingUsername]) || DEFAULT_HOLDING_USERNAME;
  const holdingPassword = String(e[ENV.holdingPassword] || '');
  if (holdingPassword) {
    const customUsername = !!normId(e[ENV.holdingUsername]);
    list.push({ id: holdingUsername, ids: customUsername ? [holdingUsername] : HOLDING_USERNAME_ALIASES, role: 'holding', displayName: 'EMPARS', password: holdingPassword });
  }
  return list;
}

/* چه چیزی هنوز در ورسل تنظیم نشده — فقط اسم متغیرها، هرگز مقدارها. */
function missingEnv(env) {
  const e = env || process.env;
  const missing = [];
  if (!clean(e[ENV.sessionSecret]) || clean(e[ENV.sessionSecret]).length < 24) missing.push(ENV.sessionSecret);
  if (!normId(e[ENV.adminEmail])) missing.push(ENV.adminEmail);
  if (!String(e[ENV.adminPassword] || '')) missing.push(ENV.adminPassword);
  if (!String(e[ENV.holdingPassword] || '')) missing.push(ENV.holdingPassword);
  return missing;
}

/* آمادهٔ ورود یعنی: راز نشست + دست‌کم یک حساب کامل. اگر فقط یک حساب
 * تنظیم شده باشد برنامه قفلِ بی‌دلیل نمی‌شود و صفحهٔ ورود می‌گوید حساب
 * دیگر هنوز تنظیم نشده است. */
function configured(env) {
  const e = env || process.env;
  return clean(e[ENV.sessionSecret]).length >= 24 && accounts(e).length > 0;
}

function sessionHours(env) {
  const e = env || process.env;
  const h = Number(e[ENV.sessionHours]);
  if (!Number.isFinite(h) || h <= 0) return 12;
  return Math.min(72, Math.max(1, Math.round(h)));
}

function sha256(s) { return crypto.createHash('sha256').update(String(s), 'utf8').digest(); }
function timingEqual(a, b) {
  const ha = sha256(a), hb = sha256(b);
  return crypto.timingSafeEqual(ha, hb);
}

/* بررسی نام کاربری/ایمیل + رمز. خطا همیشه عمومی است تا معلوم نشود کدام
 * بخش اشتباه بوده. هر دو حساب همیشه بررسی می‌شوند (زمان ثابت‌تر). */
function verifyCredentials(identifier, password, env) {
  const id = normId(identifier);
  const pass = String(password == null ? '' : password);
  if (!id || !pass || id.length > 160 || pass.length > 256) return null;
  let found = null;
  for (const acc of accounts(env)) {
    const idOk = (acc.ids || [acc.id]).map(x => timingEqual(id, x)).some(Boolean);
    const passOk = timingEqual(pass, acc.password);
    if (idOk && passOk) found = acc;
  }
  if (!found) return null;
  return { id: found.id, role: found.role, displayName: found.displayName };
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s) {
  return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/* اثر انگشت حساب: با عوض شدن رمز/شناسه، نشست‌های قبلی باطل می‌شوند. */
function accountFingerprint(acc) {
  return b64url(sha256(acc.role + '\n' + acc.id + '\n' + acc.password)).slice(0, 22);
}

function createSessionToken(account, env, now) {
  const e = env || process.env;
  const t = +now > 0 ? +now : Date.now();
  const exp = t + sessionHours(e) * 60 * 60 * 1000;
  const full = accounts(e).find(a => a.role === account.role && a.id === account.id);
  const payload = {
    v: 1, role: account.role, name: account.displayName,
    fp: full ? accountFingerprint(full) : '',
    iat: t, exp, nonce: b64url(crypto.randomBytes(12)),
  };
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac('sha256', clean(e[ENV.sessionSecret])).update(body).digest());
  return { token: body + '.' + sig, expiresAt: exp, payload };
}

function parseCookies(req) {
  const header = String(((req && req.headers) || {}).cookie || '');
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function verifySessionToken(token, env, now) {
  const e = env || process.env;
  if (!configured(e)) return null;
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = b64url(crypto.createHmac('sha256', clean(e[ENV.sessionSecret])).update(parts[0]).digest());
  if (!timingEqual(parts[1], expected)) return null;
  let payload;
  try { payload = JSON.parse(fromB64url(parts[0]).toString('utf8')); } catch (err) { return null; }
  const t = +now > 0 ? +now : Date.now();
  if (!payload || payload.v !== 1 || !(+payload.exp > t) || +payload.iat > t + 5 * 60 * 1000) return null;
  const acc = accounts(e).find(a => a.role === payload.role && accountFingerprint(a) === payload.fp);
  if (!acc) return null;
  return { id: acc.id, role: acc.role, displayName: acc.displayName, expiresAt: +payload.exp };
}

function sessionFromRequest(req, env, now) {
  return verifySessionToken(parseCookies(req)[COOKIE_NAME], env, now);
}

function isHttps(req) {
  const h = (req && req.headers) || {};
  const proto = String(h['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto) return proto === 'https';
  const host = String(h.host || '');
  return !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
}

function sessionCookieHeader(req, token, env) {
  const maxAge = sessionHours(env) * 60 * 60;
  const bits = [COOKIE_NAME + '=' + encodeURIComponent(token), 'Path=/', 'HttpOnly',
    'SameSite=Lax', 'Max-Age=' + maxAge];
  if (isHttps(req)) bits.push('Secure');
  return bits.join('; ');
}

function clearCookieHeader(req) {
  const bits = [COOKIE_NAME + '=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps(req)) bits.push('Secure');
  return bits.join('; ');
}

/* جلوگیری از CSRF: اگر Origin هست باید با Host یکی باشد. */
function originOk(req) {
  const h = (req && req.headers) || {};
  const origin = String(h.origin || '');
  if (!origin) return true;
  try { return new URL(origin).host === String(h.host || ''); } catch (e) { return false; }
}

function clientIp(req) {
  const h = (req && req.headers) || {};
  const xf = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  return String(Array.isArray(xf) ? xf[0] : xf).split(',')[0].trim() ||
    (req && req.socket && req.socket.remoteAddress) || 'unknown';
}

/* نگهبان همهٔ endpointهای هوش مصنوعی: بدون نشست معتبر هیچ سهمیه‌ای
 * مصرف نمی‌شود. اگر ورود هنوز در ورسل تنظیم نشده، پاسخ روشن 503 با
 * اسم متغیرهای لازم است (نه قفل گیج‌کننده). */
function requireAuth(req, res, env) {
  const e = env || process.env;
  res.setHeader('Cache-Control', 'no-store');
  if (!configured(e)) {
    res.status(503).json({ ok: false, mode: 'auth-not-configured',
      messageFa: 'قفل ورود هنوز تنظیم نشده است؛ متغیرهای ورود را در Vercel بگذارید.',
      missingEnv: missingEnv(e) });
    return false;
  }
  if (req.method !== 'GET' && !originOk(req)) {
    res.status(403).json({ ok: false, mode: 'bad-origin' });
    return false;
  }
  const session = sessionFromRequest(req, e);
  if (!session) {
    res.status(401).json({ ok: false, mode: 'auth-required',
      messageFa: 'برای ادامه وارد شوید.' });
    return false;
  }
  req.kcSession = session;
  return true;
}

module.exports = {
  COOKIE_NAME, DEFAULT_HOLDING_USERNAME, ENV,
  accounts, missingEnv, configured, sessionHours,
  verifyCredentials, createSessionToken, verifySessionToken,
  parseCookies, sessionFromRequest, sessionCookieHeader, clearCookieHeader,
  originOk, clientIp, requireAuth,
};
