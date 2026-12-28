/* ===== هلدینگ سامان v2.22 — deflate خام برای ZIP (اختیاری) =====
 * چرا: ZIP با روش «store» (بدون فشرده‌سازی) در همه‌جا باز می‌شود،
 * ولی iOS Safari از قدیم روی فایل‌های store حساس بوده. با deflate
 * (روش ۸) سازگاری بیشتر می‌شود. اگر CompressionStream نبود،
 * همان store استفاده می‌شود — هر دو مسیر معتبرند.
 *
 * این فایل فقط یک آداپتور است: خروجی deflate خام (بدون هدر zlib).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.kcDeflate = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function supported() {
    return typeof CompressionStream === 'function' && typeof Response === 'function';
  }

  /* bytes (Uint8Array) → Promise<Uint8Array|null>  (null = انجام نشد) */
  function raw(bytes) {
    if (!supported()) return Promise.resolve(null);
    try {
      const cs = new CompressionStream('deflate-raw');
      const stream = new Blob([bytes]).stream().pipeThrough(cs);
      return new Response(stream).arrayBuffer()
        .then(function (buf) { return new Uint8Array(buf); })
        .catch(function () { return null; });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  /* چند فایل را هم‌زمان فشرده می‌کند؛ خطا در یکی بقیه را خراب نمی‌کند */
  function rawAll(list) {
    return Promise.all(list.map(function (b) { return raw(b).catch(function () { return null; }); }));
  }

  return { supported: supported, raw: raw, rawAll: rawAll };
});
