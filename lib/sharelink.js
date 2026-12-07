/* lib/sharelink.js — لینک قابل‌اشتراک‌گذاری طرح (v2.18)
 *
 * هدف: فروشنده طرح انتخاب‌شده (کاشی + اتاق + چیدمان) را برای مشتری بفرستد
 * و مشتری همان صحنه را باز کند.
 *
 * چرا در URL و نه سرور: برنامه بک‌اند ندارد. کل طرح در hash می‌رود.
 *
 * چرا hash و نه query: hash به سرور فرستاده نمی‌شود، پس در لاگ‌های Vercel
 * نمی‌افتد و حریم خصوصی مشتری حفظ می‌شود.
 *
 * ⚠️ محدودیت مهم: عکس اتاقِ آپلودی در لینک جا نمی‌شود (چند صد کیلوبایت
 * base64). لینک فقط برای اتاق‌های آماده کار می‌کند. این را در UI صریح
 * به کاربر می‌گوییم، نه اینکه لینکِ ناقص بسازیم و سکوت کنیم.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcShareLink = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  const VERSION = 1;
  /* سقف امن: بعضی مرورگرها و اپ‌های پیام‌رسان لینک بلندتر از ۲۰۰۰
   * کاراکتر را می‌شکنند. طرح باید همیشه کوچک بماند. */
  const MAX_URL_LEN = 1900;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* طرح را به شیء کوچک تبدیل کن. فقط فیلدهای لازم — نه کل رکورد. */
  function pack(state) {
    const s = state || {};
    const o = { v: VERSION };
    if (s.roomId) o.r = String(s.roomId).slice(0, 64);
    if (s.floorId) o.f = String(s.floorId).slice(0, 64);
    if (s.wallId) o.w = String(s.wallId).slice(0, 64);
    if (isFinite(Number(s.grout))) o.g = clamp(Number(s.grout), 0, 20);
    if (s.offset != null && s.offset !== '') o.o = String(s.offset).slice(0, 8);
    if (typeof s.real === 'boolean') o.a = s.real ? 1 : 0;
    if (Number(s.split) > 0 && Number(s.split) < 1) o.p = Math.round(Number(s.split) * 100);
    if (s.tab) o.t = String(s.tab).slice(0, 16);
    return o;
  }

  /* پایدار و قابل فشرده‌سازی: کلیدها یکی‌حرفی، مقادیر کوتاه */
  function encode(state) {
    const o = pack(state);
    let json;
    try { json = JSON.stringify(o); } catch (e) { return ''; }
    // base64url — بدون +/= تا در URL و اپ‌های پیام‌رسان نشکند
    let b64;
    try { b64 = btoa(unescape(encodeURIComponent(json))); }
    catch (e) { return ''; }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decode(token) {
    if (!token || typeof token !== 'string') return null;
    const t = token.trim();
    if (!t) return null;
    let b64 = t.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    let json;
    try { json = decodeURIComponent(escape(atob(b64))); }
    catch (e) { return null; }
    let o;
    try { o = JSON.parse(json); } catch (e) { return null; }
    if (!o || typeof o !== 'object') return null;
    // نسخهٔ ناشناخته: رد کن، نه اینکه حدس بزنیم
    if (o.v !== VERSION) return null;
    const out = {};
    if (o.r) out.roomId = String(o.r);
    if (o.f) out.floorId = String(o.f);
    if (o.w) out.wallId = String(o.w);
    if (isFinite(Number(o.g))) out.grout = clamp(Number(o.g), 0, 20);
    if (o.o != null) out.offset = String(o.o);
    if (o.a != null) out.real = !!o.a;
    if (isFinite(Number(o.p))) out.split = clamp(Number(o.p) / 100, 0.05, 0.95);
    if (o.t) out.tab = String(o.t);
    return out;
  }

  /* آیا این لینک در پیام‌رسان‌ها قابل اعتماد است؟ */
  function isSafeLength(url) {
    return String(url || '').length <= MAX_URL_LEN;
  }

  /* ساخت لینک کامل از نشانی فعلی */
  function buildUrl(base, state) {
    const token = encode(state);
    if (!token) return '';
    const clean = String(base || '').split('#')[0].split('?')[0];
    return clean + '#d=' + token;
  }

  /* خواندن طرح از hash نشانی */
  function parseHash(hash) {
    const h = String(hash || '').replace(/^#/, '');
    if (!h) return null;
    // شکل‌های پشتیبانی‌شده: d=TOKEN  یا  #TOKEN
    const m = h.match(/(?:^|&)d=([A-Za-z0-9_-]+)/);
    if (m) return decode(m[1]);
    if (/^[A-Za-z0-9_-]{8,}$/.test(h)) return decode(h);
    return null;
  }

  return { VERSION, MAX_URL_LEN, pack, encode, decode, isSafeLength, buildUrl, parseHash };
});
