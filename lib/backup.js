/* ===== هلدینگ سامان — lib/backup.js =====
 * منطق خالصِ پشتیبان‌گیری/بازیابی و نظارت بر حافظه — بدون DOM.
 * هم در مرورگر (سراسری: kcStore) و هم در node (module.exports) بار می‌شود؛
 * تست‌های tests/backup.test.mjs همین فایل را مستقیم تست می‌کنند.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcStore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const APP_MARK = 'kashichin';
  const BACKUP_KIND = 'kashichin-backup';
  const BACKUP_VERSION = 1;
  const QUOTA = 5 * 1024 * 1024; // سقف تقریبی localStorage در اکثر موبایل‌ها

  /* برآورد حجم localStorage: هر کاراکتر UTF-16 ≈ ۲ بایت */
  function estimateBytes(entries) {
    const pairs = Array.isArray(entries) ? entries : Object.entries(entries || {});
    let n = 0;
    for (const kv of pairs) {
      if (!kv || kv.length < 2) continue;
      n += (String(kv[0]).length + String(kv[1]).length) * 2;
    }
    return n;
  }

  /* سطح فشار حافظه: ok زیر ۷۵٪ — warn تا ۹۲٪ — crit از ۹۲٪ به بعد */
  function storageLevel(usedBytes, quota) {
    const q = +quota > 0 ? +quota : QUOTA;
    const used = Math.max(0, +usedBytes || 0);
    const r = used / q;
    if (r >= 0.92) return 'crit';
    if (r >= 0.75) return 'warn';
    return 'ok';
  }

  /* ساخت فایل پشتیبان از جفت‌های کلید/مقدار (فقط رشته‌ها وارد می‌شوند) */
  function buildBackup(dataMap, now) {
    const data = {};
    const src = Array.isArray(dataMap)
      ? Object.fromEntries(dataMap.filter(kv => kv && kv.length >= 2))
      : (dataMap || {});
    for (const k of Object.keys(src)) {
      if (typeof src[k] === 'string') data[k] = src[k];
    }
    return {
      app: APP_MARK,
      kind: BACKUP_KIND,
      v: BACKUP_VERSION,
      exportedAt: Math.round(+now || Date.now()),
      data,
    };
  }

  /* تحلیل فایل پشتیبان — در هر خطا فقط {ok:false} برمی‌گرداند؛
   * هرگز دادهٔ ناقص یا آلوده را برنمی‌گرداند (کنترل منفی در تست‌ها). */
  function parseBackup(text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'empty' };
    let d;
    try { d = JSON.parse(text); } catch (e) { return { ok: false, error: 'json' }; }
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, error: 'shape' };
    if (d.kind !== BACKUP_KIND) return { ok: false, error: 'marker' };
    if (typeof d.v !== 'number' || !isFinite(d.v) || d.v < 1 || d.v > BACKUP_VERSION) return { ok: false, error: 'version' };
    if (!d.data || typeof d.data !== 'object' || Array.isArray(d.data)) return { ok: false, error: 'data' };
    const data = {};
    for (const k of Object.keys(d.data)) {
      if (typeof d.data[k] === 'string') data[k] = d.data[k];
    }
    return { ok: true, v: d.v, exportedAt: +d.exportedAt || 0, data };
  }

  /* هندسهٔ کوچک‌سازی عکس — هرگز بزرگ‌نمایی نمی‌کند (کنترل منفی در تست‌ها) */
  function clampImage(w, h, maxEdge) {
    const W = Math.max(1, Math.round(+w || 0));
    const H = Math.max(1, Math.round(+h || 0));
    const M = Math.max(64, Math.round(+maxEdge || 720));
    const k = Math.min(1, M / Math.max(W, H));
    return {
      w: Math.max(2, Math.round(W * k)),
      h: Math.max(2, Math.round(H * k)),
      scale: k,
    };
  }

  return {
    APP_MARK, BACKUP_KIND, BACKUP_VERSION, QUOTA,
    estimateBytes, storageLevel, buildBackup, parseBackup, clampImage,
  };
});
