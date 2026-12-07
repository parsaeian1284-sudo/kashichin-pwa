/* lib/relief.js — موتور برجستگی و واقع‌گرایی کاشی (v2.15)
 *
 * خالص و بدون وابستگی: هم در مرورگر (kcRelief) و هم در Node (تست).
 * همهٔ توابع فقط «عدد و رنگ» برمی‌گردانند؛ کشیدن روی canvas کار لایهٔ بالاست.
 *
 * چرا: کاشی تخت شبیه کاغذ دیواری می‌شود. چشم انسان عمق را از سه نشانه می‌خواند:
 *   ۱) بندکشی فرورفته — لبهٔ تاریک در سمت نور، لبهٔ روشن در سمت مقابل
 *   ۲) پخِ رویهٔ کاشی — یک قاب روشن باریک داخل هر کاشی
 *   ۳) نوسان ظریف رنگ هر کاشی — هیچ دو کاشی سرامیکی دقیقاً یک رنگ نیستند
 * بدون این سه، حتی عکس واقعی هم «چسبانده‌شده» به نظر می‌رسد.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRelief = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  /* ---------- رنگ ---------- */

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* #rgb / #rrggbb → {r,g,b} (۰..۲۵۵). ورودی نامعتبر → خاکستری میانی */
  function hexToRgb(hex) {
    let h = String(hex == null ? '' : hex).trim().replace(/^#/, '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r: 128, g: 128, b: 128 };
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  function rgbToHex(r, g, b) {
    const p = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + p(r) + p(g) + p(b);
  }

  /* روشن/تیره کردن یک رنگ با ضریب. ۱ = بدون تغییر.
   * برای بندکشی و پخ استفاده می‌شود؛ کانال‌ها جدا ضرب می‌شوند تا رنگ حفظ شود. */
  function shade(hex, factor) {
    const f = Number(factor);
    if (!isFinite(f)) return rgbToHex(hexToRgb(hex).r, hexToRgb(hex).g, hexToRgb(hex).b);
    const c = hexToRgb(hex);
    return rgbToHex(c.r * f, c.g * f, c.b * f);
  }

  /* آمیختن دو رنگ؛ t=0 → a، t=1 → b */
  function mix(a, b, t) {
    const k = clamp(Number(t) || 0, 0, 1);
    const A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A.r + (B.r - A.r) * k, A.g + (B.g - A.g) * k, A.b + (B.b - A.b) * k);
  }

  /* روشنایی ادراکی ۰..۱ (ضرایب استاندارد) */
  function luminance(hex) {
    const c = hexToRgb(hex);
    return (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722) / 255;
  }

  /* ---------- تصادفیِ پایدار ---------- */

  /* هش رشته → عدد ۳۲ بیتی (djb2). برای بذرِ یکنواخت بین اجراها. */
  function hashStr(str) {
    let h = 5381;
    const s = String(str == null ? '' : str);
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h >>> 0;
  }

  /* مولد شبه‌تصادفی mulberry32 — خروجی ۰..۱.
   * عمداً «قابل تکرار» است: با بذر یکسان هر بار همان کاشی همان رنگ را دارد،
   * وگرنه با هر تغییر پنجره همهٔ کاشی‌ها بی‌دلیل رنگ عوض می‌کنند. */
  function rng(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- نشانه‌های عمق ---------- */

  /* ضریب روشنایی یک کاشی. amount=۰ → همه یکسان (کنترل منفی)، amount=۰.۰۶ → ±۶٪
   * سقف دارد تا «لکه‌لکه» نشود: تفاوت بیش از ۱۲٪ شبیه کاشی معیوب است. */
  function toneFactor(rand, amount) {
    const a = clamp(Number(amount) || 0, 0, 0.12);
    if (!a) return 1;
    const u = typeof rand === 'function' ? rand() : Number(rand) || 0;
    return 1 + (clamp(u, 0, 1) * 2 - 1) * a;
  }

  /* نوارهای بندکشی فرورفته.
   * یک بندکشی واقعی تخت نیست: سایه در سمتی که نور نمی‌تابد، و یک خط روشن
   * روی لبهٔ مقابل. width = عرض بند به پیکسل.
   * خروجی: [{inset, size, alpha, light}] — light=true یعنی روشن، وگرنه سایه.
   * inset/size نسبت به ضلع کاشی‌اند تا در هر رزولوشنی درست بمانند. */
  function recessBands(widthPx, lightFrom) {
    const w = Math.max(0, Number(widthPx) || 0);
    if (!w) return [];
    // نور از بالا-چپ (پیش‌فرض) → سایهٔ بالا و چپ، روشنایی پایین و راست
    const flip = String(lightFrom || 'tl') === 'br';
    const t = clamp(w, 0.5, 4);                  // ضخامت نوار حددار
    const out = [];
    const near = flip ? 'br' : 'tl';
    out.push({ side: near === 'tl' ? 'top' : 'bottom', size: t, alpha: 0.26, light: false });
    out.push({ side: near === 'tl' ? 'left' : 'right', size: t, alpha: 0.20, light: false });
    out.push({ side: near === 'tl' ? 'bottom' : 'top', size: t * 0.7, alpha: 0.16, light: true });
    out.push({ side: near === 'tl' ? 'right' : 'left', size: t * 0.7, alpha: 0.12, light: true });
    return out;
  }

  /* رنگ‌های پخِ رویه: قاب روشن باریک که کاشی را «برجسته» می‌کند.
   * base = رنگ خود کاشی (یا بندکشی اگر کاشی تصویر دارد). */
  function bevelColors(base) {
    return {
      outer: shade(base, 0.86),   // لبهٔ بیرونی رویه، کمی تیره‌تر
      inner: shade(base, 1.10),   // خط روشن داخلی — چشم این را «ارتفاع» می‌خواند
      face: base,
    };
  }

  /* ---------- نقشهٔ ارتفاع (تکنیک مخزن مرجع، پیاده‌سازی مستقل) ---------- */

  /* ارتفاع یک نقطه از کاشی را به نرمال سه‌بعدی تبدیل می‌کند.
   * hL/hR/hU/hD = ارتفاع همسایه‌ها. strength = شدت برجستگی.
   * خروجی {x,y,z} نرمال‌شده؛ z همیشه مثبت (به سمت بیننده).
   * نکتهٔ مهم: روی سطح تخت، خروجی دقیقاً (0,0,1) است — نه «تقریباً». */
  function normalFromHeights(hL, hR, hU, hD, strength) {
    const s = Number(strength);
    const k = isFinite(s) && s > 0 ? Math.min(s, 8) : 1;
    const dx = ((Number(hL) || 0) - (Number(hR) || 0)) * k;
    const dy = ((Number(hU) || 0) - (Number(hD) || 0)) * k;
    const len = Math.sqrt(dx * dx + dy * dy + 1);
    return { x: dx / len, y: dy / len, z: 1 / len };
  }

  /* آیا این پیکسل بندکشی است؟ ارتفاع زیر آستانه. */
  function isGrout(height, threshold) {
    const th = isFinite(Number(threshold)) ? Number(threshold) : 0.35;
    return (Number(height) || 0) < th;
  }

  /* ضریب سایه‌زنی از نرمال: نور از بالا-چپ می‌تابد.
   * سطح تخت → ۱ (بدون تغییر). گودیِ رو به تاریکی → کمتر از ۱. */
  function lightFromNormal(n, strength) {
    if (!n || typeof n.z !== 'number') return 1;
    const s = isFinite(Number(strength)) ? Number(strength) : 0.5;
    const lx = -0.45, ly = -0.55, lz = 0.70;   // بردار نور (نرمال‌شده‌ی تقریبی)
    const dot = n.x * lx + n.y * ly + n.z * lz;
    return clamp(1 + (dot - 0.70) * s, 0.35, 1.45);
  }

  /* ---------- تنظیمات پیش‌فرض ---------- */

  const DEFAULT_RELIEF = {
    toneAmount: 0.045,   // نوسان رنگ هر کاشی ±۴.۵٪
    bevelPx: 1.2,        // ضخامت پخ رویه
    recessAlpha: 0.55,   // شدت سایهٔ بندکشی
    lightFrom: 'tl',     // جهت نور
  };

  /* آیا این کاشی باید تنوع رنگ بگیرد؟ سنگ/چوب بله، تک‌رنگ صاف نه.
   * برای کاشی لاکی (mono) نوسان رنگ «چرک» دیده می‌شود. */
  function shouldVaryTone(pattern) {
    const p = String(pattern || '').toLowerCase();
    if (!p) return true;
    return !/mono|solid|solid-color|flat/.test(p);
  }

  return {
    hexToRgb, rgbToHex, shade, mix, luminance,
    hashStr, rng, toneFactor,
    recessBands, bevelColors,
    normalFromHeights, isGrout, lightFromNormal,
    DEFAULT_RELIEF, shouldVaryTone,
  };
});
