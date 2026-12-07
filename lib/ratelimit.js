/* ===== هلدینگ سامان — lib/ratelimit.js =====
 * محدودساز نرخ درخواست با پنجرهٔ لغزان (sliding window) — خالص و قابل تست.
 * هم در node (module.exports) و هم در مرورگر (سراسری: kcRate) بار می‌شود.
 *
 * نکتهٔ صادقانه: state یک Map در حافظهٔ همان پروسه است؛ روی Vercel هر نمونهٔ
 * سرورلس state مستقل خودش را دارد. پس این محدودساز «best-effort» است و جلوی
 * سوءاستفاده‌ی معمول را می‌گیرد، نه حمله‌ی هماهنگ چند-نمونه‌ای را.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRate = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* state: Map<string, number[]> — زمان ثبت درخواست‌های هر کلید (IP).
   * نتیجه: { allowed, remaining, retryAfterSec }
   */
  function check(state, key, now, opts) {
    const o = opts || {};
    const limit = Math.max(1, Math.round(+o.limit || 10));
    const windowMs = Math.max(1000, Math.round(+o.windowMs || 60000));
    const t = +now > 0 ? +now : Date.now();
    const k = String(key == null ? 'unknown' : key);
    if (!state || typeof state.get !== 'function' || typeof state.set !== 'function') {
      // بدون state نمی‌توان شمرد؛ در را باز نگه می‌داریم (fail-open آگاهانه)
      return { allowed: true, remaining: limit, retryAfterSec: 0 };
    }
    const past = state.get(k);
    const arr = Array.isArray(past) ? past.filter(x => t - x < windowMs) : [];
    if (arr.length >= limit) {
      state.set(k, arr);
      const oldest = arr.length ? arr[0] : t;
      const retryAfterMs = Math.max(0, windowMs - (t - oldest));
      return { allowed: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
    }
    arr.push(t);
    state.set(k, arr);
    return { allowed: true, remaining: limit - arr.length, retryAfterSec: 0 };
  }

  /* پاک‌سازی رکوردهای کهنه فقط از آن‌ها که کاملاً منقضی شده‌اند؛
   * رکوردهای بازهٔ فعال هرگز حذف نمی‌شوند (کنترل منفی در تست‌ها). */
  function prune(state, now, windowMs) {
    if (!state || typeof state.forEach !== 'function' || typeof state.delete !== 'function') return 0;
    const t = +now > 0 ? +now : Date.now();
    const w = Math.max(1000, Math.round(+windowMs || 60000));
    let removed = 0;
    state.forEach((arr, k) => {
      if (!Array.isArray(arr) || !arr.length || arr.every(x => t - x >= w)) {
        state.delete(k);
        removed++;
      }
    });
    return removed;
  }

  return { check, prune };
});
