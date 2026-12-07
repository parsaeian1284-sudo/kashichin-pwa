/* lib/objectmask.js — ماسک خودکار اشیاء روی کف/دیوار (v2.17)
 *
 * مشکل: کاربر چهار گوشهٔ کف را می‌کشد، ولی مبل/فرش/گلدان روی همان کف است.
 * اگر بی‌خیال باشیم، کاشی روی مبل می‌افتد و صحنه غلط می‌شود.
 * راه‌حل: کاربر با قلمِ پهن روی اشیاء می‌کشد؛ برنامه لبه‌های آن ناحیه را
 * پیدا می‌کند و ماسک نرم می‌سازد. این فایل ریاضیِ آن است — بدون canvas.
 *
 * خروجی ماسک: {w, h, d} که d بایت‌های RGBA است. سفید (۲۵۵) = رنگ نکن.
 * این همان قالبی است که lsWarp انتظار دارد، پس مستقیم قابل استفاده است.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcObjectMask = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* ماسک خالی: هیچ پیکسلی پوشانده نشده */
  function emptyMask(w, h) {
    const W = Math.max(1, Math.round(Number(w) || 1));
    const H = Math.max(1, Math.round(Number(h) || 1));
    return { w: W, h: H, d: new Uint8ClampedArray(W * H * 4) };
  }

  /* رستر کردن یک مسیر قلم (stroke) روی ماسک.
   * stroke = {x, y} به مختصات نسبی ۰..۱ (هم‌اندازهٔ عکس)، radius نسبی.
   * با نمونه‌برداری در امتدادی خط، دایره‌ها را پر می‌کنیم — ساده و
   * بدون وابستگی به API قلمِ canvas، تا در Node هم قابل تست باشد. */
  function stampStroke(mask, stroke) {
    if (!mask || !mask.d || !stroke) return mask;
    const pts = Array.isArray(stroke.pts) ? stroke.pts : [];
    if (!pts.length) return mask;
    const rPx = Math.max(1, (Number(stroke.radius) || 0.04) * Math.min(mask.w, mask.h));
    const write = (cx, cy, rad) => {
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(mask.w - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(mask.h - 1, Math.ceil(cy + rad));
      const r2 = rad * rad;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx, dy = y - cy;
          if (dx * dx + dy * dy > r2) continue;
          const i = (y * mask.w + x) * 4;
          mask.d[i] = 255; mask.d[i + 1] = 255; mask.d[i + 2] = 255; mask.d[i + 3] = 255;
        }
      }
    };
    // بین نقاط پیوسته، دایره‌های میانی بگذار تا قلم «تکه‌تکه» نشود
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const cx = (Number(p[0]) * mask.w), cy = (Number(p[1]) * mask.h);
      if (!isFinite(cx) || !isFinite(cy)) continue;
      if (i > 0) {
        const q = pts[i - 1];
        const px = Number(q[0]) * mask.w, py = Number(q[1]) * mask.h;
        const dist = Math.hypot(cx - px, cy - py);
        const steps = Math.min(400, Math.ceil(dist / Math.max(1, rPx * 0.5)));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          write(px + (cx - px) * t, py + (cy - py) * t, rPx);
        }
      }
      write(cx, cy, rPx);
    }
    return mask;
  }

  /* بزرگ‌کردن (dilate) ماسک با پنجرهٔ مربعی — جداپذیر.
   * چرا لازم است: قلمِ کاربر هرگز دقیقاً روی لبهٔ مبل نمی‌نشیند.
   * کمی گشادتر شدن، لبهٔ «بریده» را حذف می‌کند. */
  function dilate(mask, radius) {
    if (!mask || !mask.d) return mask;
    const r = Math.max(0, Math.round(Number(radius) || 0));
    if (!r) return mask;
    const W = mask.w, H = mask.h;
    const src = mask.d;
    const tmp = new Uint8ClampedArray(src.length);
    const out = new Uint8ClampedArray(src.length);
    // افقی
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let m = 0;
        const xa = Math.max(0, x - r), xb = Math.min(W - 1, x + r);
        for (let k = xa; k <= xb; k++) {
          const v = src[(y * W + k) * 4];
          if (v > m) m = v;
        }
        const i = (y * W + x) * 4;
        tmp[i] = m; tmp[i + 1] = m; tmp[i + 2] = m; tmp[i + 3] = 255;
      }
    }
    // عمودی
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let m = 0;
        const ya = Math.max(0, y - r), yb = Math.min(H - 1, y + r);
        for (let k = ya; k <= yb; k++) {
          const v = tmp[(k * W + x) * 4];
          if (v > m) m = v;
        }
        const i = (y * W + x) * 4;
        out[i] = m; out[i + 1] = m; out[i + 2] = m; out[i + 3] = 255;
      }
    }
    return { w: W, h: H, d: out };
  }

  /* نرم‌کردن ماسک (box blur جداپذیر) — لبهٔ تیز «برش کاغذی» دیده می‌شود.
   * در lsWarp مقدار ماسک به پوشش نرم تبدیل می‌شود، پس بلور همین‌جا لازم است. */
  function blur(mask, radius) {
    if (!mask || !mask.d) return mask;
    const r = Math.max(0, Math.round(Number(radius) || 0));
    if (!r) return mask;
    const W = mask.w, H = mask.h;
    const src = mask.d;
    const tmp = new Uint8ClampedArray(src.length);
    const out = new Uint8ClampedArray(src.length);
    const norm = 1 / (r * 2 + 1);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let s = 0, n = 0;
        for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k++) { s += src[(y * W + k) * 4]; n++; }
        const i = (y * W + x) * 4;
        tmp[i] = s / n; tmp[i + 1] = s / n; tmp[i + 2] = s / n; tmp[i + 3] = 255;
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let s = 0, n = 0;
        for (let k = Math.max(0, y - r); k <= Math.min(H - 1, y + r); k++) { s += tmp[(k * W + x) * 4]; n++; }
        const i = (y * W + x) * 4;
        out[i] = s / n; out[i + 1] = s / n; out[i + 2] = s / n; out[i + 3] = 255;
      }
    }
    return { w: W, h: H, d: out };
  }

  /* پوشش یک نقطه (۰..۱). برای تست و اشکال‌زدایی. */
  function coverageAt(mask, u, v) {
    if (!mask || !mask.d) return 0;
    const x = clamp(Math.floor(u * mask.w), 0, mask.w - 1);
    const y = clamp(Math.floor(v * mask.h), 0, mask.h - 1);
    return mask.d[(y * mask.w + x) * 4] / 255;
  }

  /* چند مسیر را با هم روی یک ماسک بریز و آمادهٔ استفاده کن.
   * strokes = [{pts:[[u,v],...], radius}]
   * خروجی نهایی همان قالبی است که lsWarp می‌خواهد. */
  function buildMask(w, h, strokes, opts) {
    const o = opts || {};
    let m = emptyMask(w, h);
    const list = Array.isArray(strokes) ? strokes : [];
    for (const s of list) stampStroke(m, s);
    const grow = isFinite(Number(o.grow)) ? Number(o.grow) : 2;
    const soft = isFinite(Number(o.soft)) ? Number(o.soft) : 3;
    if (grow) m = dilate(m, grow);
    if (soft) m = blur(m, soft);
    return m;
  }

  /* آیا ماسک چیزی پوشانده؟ (برای فعال‌کردن دکمهٔ «اعمال») */
  function maskCoverage(mask) {
    if (!mask || !mask.d) return 0;
    let n = 0;
    const total = mask.w * mask.h;
    for (let i = 0; i < mask.d.length; i += 4) if (mask.d[i] > 8) n++;
    return total ? n / total : 0;
  }

  /* معکوس‌کردن مسیر: اگر کاربر خواست ناحیه‌ای را از ماسک بیرون بیاورد
   * (مثلاً اشتباه کشید). فعلاً فقط برای آینده نگه داشته می‌شود. */
  function invertMask(mask) {
    if (!mask || !mask.d) return mask;
    const d = new Uint8ClampedArray(mask.d.length);
    for (let i = 0; i < mask.d.length; i += 4) {
      const v = 255 - mask.d[i];
      d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
    }
    return { w: mask.w, h: mask.h, d };
  }

  const MAX_STROKES = 40;

  return {
    clamp, emptyMask, stampStroke, dilate, blur,
    coverageAt, buildMask, maskCoverage, invertMask, MAX_STROKES,
  };
});
