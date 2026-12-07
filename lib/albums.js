/* lib/albums.js — قواعد آلبوم شرکت‌ها (v2.14)
 * خالص و بدون وابستگی: هم در مرورگر (پنجرهٔ global) و هم در Node (تست/ابزار CLI).
 * هدف: سقف تعداد و حجم عکس، و تصمیم «چه چیزی باید فشرده شود».
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcAlbums = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  const DEFAULT_LIMITS = {
    album: { count: 150, sizeKB: 5120 },   // هر آلبوم: ۱۵۰ عکس / ۵MB
    brand: { count: 600, sizeKB: 30720 },  // هر شرکت (مجموع آلبوم‌ها): ۶۰۰ / ۳۰MB
    spaces: { count: 40, sizeKB: 8192 },   // عکس فضاها: ۴۰ / ۸MB
    imageMaxEdge: 1400,                    // بزرگ‌ترین ضلع هر عکس
    imageTargetKB: 260,                    // سقف حجم هر عکس تازه
  };

  /* وضعیت یک آلبوم نسبت به سقف */
  function albumStatus(images, limit) {
    const lim = Object.assign({}, DEFAULT_LIMITS.album, limit || {});
    const count = images.length;
    const sizeKB = images.reduce((n, i) => n + (Number(i.kb) || 0), 0);
    const overCount = count > lim.count;
    const overSize = sizeKB > lim.sizeKB;
    return {
      count, sizeKB, limit: lim,
      overCount, overSize, over: overCount || overSize,
      // درصد پرشدگی (برای نوار وضعیت)
      pctCount: lim.count ? Math.min(999, Math.round((count / lim.count) * 100)) : 0,
      pctSize: lim.sizeKB ? Math.min(999, Math.round((sizeKB / lim.sizeKB) * 100)) : 0,
      room: { count: Math.max(0, lim.count - count), sizeKB: Math.max(0, lim.sizeKB - sizeKB) },
    };
  }

  /* آیا این عکس را می‌توان به آلبوم اضافه کرد؟
   * قاعده: اگر تعداد پر شده → نه. اگر حجم عکس از «جای مانده» بیشتر است → نه (باید فشرده‌تر شود). */
  function canAddImage(images, newImageKB, limit) {
    const st = albumStatus(images, limit);
    if (st.count + 1 > st.limit.count) return { ok: false, reason: 'count', status: st };
    if ((Number(newImageKB) || 0) > st.room.sizeKB) return { ok: false, reason: 'size', status: st };
    return { ok: true, reason: null, status: st };
  }

  /* نمرهٔ کیفیت فشرده‌سازی: اگر عکس بزرگ‌تر از سقف است، پیشنهاد ابعاد و کیفیت */
  function compressionPlan(width, height, sizeKB, opts) {
    const o = Object.assign({}, DEFAULT_LIMITS, opts || {});
    const targetKB = o.imageTargetKB;
    const maxEdge = o.imageMaxEdge;
    const longest = Math.max(width, height) || 1;
    if (sizeKB <= targetKB && longest <= maxEdge) {
      return { needed: false, maxEdge, quality: 0.86 };
    }
    // هر بار که ضلع نصف می‌شود، حجم تقریباً یک‌چهارم می‌شود
    let edge = Math.min(longest, maxEdge);
    let quality = 0.86;
    let guess = sizeKB;
    let guard = 0;
    // هیچ‌وقت بزرگ‌تر از تصویر اصلی نمی‌کنیم (upscale ممنوع)
    const floorEdge = Math.min(320, longest);
    while (guess > targetKB && guard++ < 12) {
      if (quality > 0.62) quality -= 0.08;
      else { edge = Math.max(floorEdge, Math.round(edge * 0.8)); quality = 0.8; }
      const scale = Math.min(1, edge / longest);
      guess = sizeKB * scale * scale * (quality / 0.86);
    }
    edge = Math.min(edge, longest);
    return { needed: true, maxEdge: edge, quality: Math.max(0.5, +quality.toFixed(2)), estimatedKB: Math.round(guess) };
  }

  /* ساخت نام فایل امن و یکتا برای عکس تازه */
  function safeImageName(original, taken) {
    const set = taken instanceof Set ? taken : new Set(taken || []);
    const orig = String(original || 'image').replace(/\.[^.]+$/, '');
    const raw = orig.toLowerCase();
    const base = raw.replace(/[^a-z0-9\u0600-\u06FF-]+/g, '-')
      .replace(/-+/g, '-').replace(/^-|-$/g, '') || 'image';
    const plain = base + '.jpg';
    // نامِ پاک‌شده و آزاد → همان
    if (base === raw && !set.has(plain)) return plain;
    // نامِ پایه گرفته شده → شمارهٔ بعدی (به‌جای بازنویسی)
    let i = 2;
    while (set.has(base + '-' + i + '.jpg')) i++;
    if (!set.has(plain)) return plain;
    // اگر دو نام مختلف پس از پاک‌سازی هم‌شکل شدند، هشِ نام اصلی تفکیک می‌کند
    return base + '-' + shortHash(orig + '|' + base) + '.jpg';
  }

  /* هش کوتاه پایدار برای تفکیک نام‌های هم‌شکل پس از پاک‌سازی */
  function shortHash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return h.toString(36).slice(0, 5);
  }

  return { DEFAULT_LIMITS, albumStatus, canAddImage, compressionPlan, safeImageName, shortHash };
});
