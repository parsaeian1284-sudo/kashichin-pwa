/* lib/roomupload.js — قواعد «اتاق خودتان» (v2.16)
 *
 * خالص و بدون DOM: در Node تست می‌شود، در مرورگر روی canvas اجرا می‌شود.
 *
 * کاربر عکس اتاقش را می‌آورد و چهار گوشهٔ کف (یا دیوار) را می‌کشد.
 * این فایل فقط تصمیم‌های عددی را می‌گیرد:
 *   - چهارگوش معتبر است یا نه (خودمتقاطع نباشد، مساحت کافی داشته باشد)
 *   - از چهار نقطهٔ آزاد، یک چهارگوشِ مرتب ساعتگرد بسازد
 *   - اندازهٔ منطقی فضا را از پرسپکتیو حدس بزند
 *   - عکس را به اندازهٔ معقول کوچک کند
 *
 * چرا اعتبارسنجی لازم است: اگر گوشه‌ها ضربدری باشند، lsSolveH معادلهٔ
 * وارونه می‌دهد و کاشی بیرون از اتاق می‌افتد. بهتر است همان‌جا جلویش را بگیریم.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRoomUpload = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* بردار دو نقطه */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function cross(o, a, b) {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  }

  /* مساحت چهارضلعی با فرمول بندکفشی (shoelace) — قدر مطلق */
  function polygonArea(pts) {
    if (!Array.isArray(pts) || pts.length < 3) return 0;
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      s += (Number(a[0]) || 0) * (Number(b[1]) || 0) - (Number(b[0]) || 0) * (Number(a[1]) || 0);
    }
    return Math.abs(s) / 2;
  }

  /* آیا چهارضلعی محدب و بدون تقاطع است؟
   * برای یک چهارگوشِ درست، هر چهار ضرب خارجی هم‌علامت‌اند.
   * اگر یکی برعکس بود → ضربدری است و وارپ خراب می‌شود. */
  function isConvexQuad(pts) {
    if (!Array.isArray(pts) || pts.length !== 4) return false;
    for (const p of pts) {
      if (!p || !isFinite(Number(p[0])) || !isFinite(Number(p[1]))) return false;
    }
    let sign = 0, nonzero = 0;
    for (let i = 0; i < 4; i++) {
      const c = cross(pts[i], pts[(i + 1) % 4], pts[(i + 2) % 4]);
      if (Math.abs(c) < 1e-12) continue;          // سه نقطه روی یک خط
      nonzero++;
      if (sign === 0) sign = c > 0 ? 1 : -1;
      else if ((c > 0 ? 1 : -1) !== sign) return false;
    }
    /* هیچ انحنایی نیست (هر چهار نقطه روی یک خط) → شکلی وجود ندارد.
     * بدون این شرط، چهار نقطهٔ هم‌خط «محدب» شمرده می‌شوند و پهنای صفر
     * به وارپ می‌رود و تقسیم بر صفر می‌دهد. */
    if (!nonzero) return false;
    // مساحت هم باید واقعاً وجود داشته باشد، نه یک خط نازک
    if (polygonArea(pts) < 1e-9) return false;
    return true;
  }

  /* مرتب‌کردن چهار نقطه به ترتیب ساعتگرد از بالا-چپ.
   * کاربر گوشه‌ها را به هر ترتیبی کلیک می‌کند؛ وارپ به ترتیب نیاز دارد.
   * روش: چرخش حول مرکز و شروع از نقطه‌ای که «بالا-چپ‌ترین» است. */
  function orderQuad(pts) {
    if (!Array.isArray(pts) || pts.length !== 4) return null;
    for (const p of pts) {
      if (!p || !isFinite(Number(p[0])) || !isFinite(Number(p[1]))) return null;
    }
    const cx = pts.reduce((s, p) => s + p[0], 0) / 4;
    const cy = pts.reduce((s, p) => s + p[1], 0) / 4;
    // در دستگاه مختصات صفحه (y به پایین)، atan2(x-cx, cy-y) ترتیب ساعتگرد می‌دهد
    const withAngle = pts.map(p => ({
      p: [p[0], p[1]],
      a: Math.atan2(p[0] - cx, cy - p[1]),
    }));
    // صفحهٔ مرورگر y به پایین است؛ برای ساعتگردِ دیداری باید صعودی مرتب شود،
    // نه نزولی (نزولی پادساعتگرد می‌دهد و وارپ آینه می‌شود).
    withAngle.sort((u, v) => u.a - v.a);
    const out = withAngle.map(o => o.p);
    // چرخش تا بالا-چپ‌ترین نقطه اول بیاید (کوچک‌ترین x+y)
    let best = 0, bestV = Infinity;
    out.forEach((p, i) => { const v = p[0] + p[1]; if (v < bestV) { bestV = v; best = i; } });
    return out.slice(best).concat(out.slice(0, best));
  }

  /* اعتبار یک انتخابِ کاربر.
   * minAreaPct = دست‌کم چند درصد از تصویر باید پوشیده شود (پیش‌فرض ۲٪).
   * خروجی: {ok, reason, quad} — reason برای پیام فارسی به کاربر. */
  function validateQuad(pts, minAreaPct) {
    const minPct = isFinite(Number(minAreaPct)) ? Number(minAreaPct) : 2;
    if (!Array.isArray(pts) || pts.length !== 4) {
      return { ok: false, reason: 'چهار گوشه لازم است', quad: null };
    }
    for (const p of pts) {
      if (!p || !isFinite(Number(p[0])) || !isFinite(Number(p[1]))) {
        return { ok: false, reason: 'مختصات گوشه نامعتبر است', quad: null };
      }
    }
    const ordered = orderQuad(pts);
    if (!ordered) return { ok: false, reason: 'ترتیب گوشه‌ها نامعتبر است', quad: null };
    if (!isConvexQuad(ordered)) {
      return { ok: false, reason: 'گوشه‌ها ضربدری‌اند — دوباره و به ترتیب دور ناحیه بکشید', quad: null };
    }
    // مساحت نسبت به کادر ۰..۱
    const areaPct = polygonArea(ordered) * 100;
    if (areaPct < minPct) {
      return { ok: false, reason: 'ناحیه خیلی کوچک است — بزرگ‌تر بکشید', quad: null };
    }
    return { ok: true, reason: '', quad: ordered, areaPct };
  }

  /* فشرده‌سازی ابعاد عکس اتاق: بزرگ‌ترین ضلع ≤ maxEdge.
   * چرا لازم است: عکس ۱۲ مگاپیکسلی گوشی، ۴۰۰۰ پیکسل عرض دارد؛
   * نگه‌داشتنش در localStorage حافظه را می‌بلعد و رندر را کند می‌کند. */
  function fitRoomSize(w, h, maxEdge) {
    const W = Math.max(1, Math.floor(Number(w) || 0));
    const H = Math.max(1, Math.floor(Number(h) || 0));
    const max = clamp(Number(maxEdge) || 1600, 320, 4096);
    const longest = Math.max(W, H);
    if (longest <= max) return { w: W, h: H, scale: 1 };
    const s = max / longest;
    return { w: Math.max(1, Math.round(W * s)), h: Math.max(1, Math.round(H * s)), scale: s };
  }

  /* حدس اندازهٔ واقعی فضا از پرسپکتیو.
   * ماژول کاملاً دقیق نمی‌تواند باشد (عمق واقعی را نمی‌دانیم)، پس از
   * نسبت اضلاع همان چهارگوش در تصویر و یک فرض استاندارد شروع می‌کنیم:
   * عرض اتاق ~۳.۵ متر، و عمق از کشیدگی چهارگوش.
   * خروجی سانتی‌متر، در بازهٔ معقول تا محاسبهٔ کارتن بی‌معنی نشود. */
  function guessRoomDims(quad, baseWidthCm) {
    if (!Array.isArray(quad) || quad.length !== 4) return null;
    const baseW = clamp(Number(baseWidthCm) || 350, 150, 900);
    // لبهٔ بالا (TL→TR) و پایین (BL→BR) در تصویر
    const top = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]);
    const bottom = Math.hypot(quad[2][0] - quad[3][0], quad[2][1] - quad[3][1]);
    const left = Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1]);
    const right = Math.hypot(quad[2][0] - quad[1][0], quad[2][1] - quad[1][1]);
    const nearEdge = Math.max(top, bottom);        // لبهٔ نزدیک‌تر به دوربین
    const sideEdge = Math.max(left, right);
    if (!(nearEdge > 1e-6)) return null;
    // کشیدگی: هرچه لبهٔ کناری نسبت به لبهٔ روبه‌رو بلندتر، عمق بیشتر
    const ratio = sideEdge / nearEdge;
    const depth = clamp(baseW * clamp(ratio, 0.4, 2.6), 120, 1200);
    return { W: Math.round(baseW), L: Math.round(depth), wallH: 260 };
  }

  /* نام امن برای ذخیره در کلید localStorage */
  function safeKey(name) {
    return String(name == null ? '' : name)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'room';
  }

  /* سقف تعداد اتاق‌های ذخیره‌شده — localStorage محدود است و
   * پر شدنش باعث می‌شود ذخیرهٔ کاشی‌ها هم شکست بخورد. */
  const MAX_ROOMS = 6;
  const MAX_ROOM_KB = 900;    // سقف حجم هر عکس اتاق پس از فشرده‌سازی

  /* ---------- v2.17: چند تکه برای یک سطح ----------
   * یک اتاق می‌تواند دو تکهٔ کف داشته باشد (مثلاً دو ناحیه جدا که ستون
   * وسطشان است). هر تکه چهارگوش مستقل خودش را دارد.
   * شکل ذخیره: floor: [quad, quad]  — همان قالبی که lsQuads می‌شناسد. */

  /* آیا این آرایه «چند چهارگوش» است (نه یک چهارگوش)؟ */
  function isQuadList(q) {
    if (!Array.isArray(q) || !q.length) return false;
    const first = q[0];
    if (!Array.isArray(first) || !first.length) return false;
    /* چهارگوش= آرایه‌ای از نقطه‌ها؛ نقطه = [x,y] (عدد).
     * پس اگر اولین عنصرِ چهارگوش (یعنی first[0]) آرایه باشد، ما با
     * «فهرست چهارگوش» روبروییم، وگرنه با خودِ یک چهارگوش. */
    return Array.isArray(first[0]);
  }

  /* همیشه به شکل فهرست برگردان — کد بالا‌دست با یک شکل کار کند. */
  function unionQuads(q) {
    if (!q) return [];
    return isQuadList(q) ? q.slice() : [q];
  }

  /* افزودن یک تکه. اگر اولین تکه است، همان چهارگوش تنها برمی‌گردد تا
   * فایل‌های ذخیره‌شدهٔ قدیمی ساختارشان عوض نشود (سازگاری عقب‌رو). */
  function addPiece(existing, quad) {
    const list = unionQuads(existing);
    list.push(quad);
    return list.length === 1 ? list[0] : list;
  }

  /* حذف تکهٔ i */
  function removePiece(existing, i) {
    const list = unionQuads(existing);
    if (i < 0 || i >= list.length) return existing;
    list.splice(i, 1);
    if (!list.length) return null;
    return list.length === 1 ? list[0] : list;
  }

  /* آیا این چهارگوش جدید با تکه‌های موجود همپوشانی دارد؟
   * همپوشانی بد نیست (کاشی دوبار روی هم می‌افتد و ضخیم‌تر دیده می‌شود)،
   * ولی به کاربر هشدار می‌دهیم. تست: تقریب با مرکز و مساحت. */
  function quadsOverlap(a, b) {
    if (!a || !b || a.length !== 4 || b.length !== 4) return false;
    const cx = q => q.reduce((s, p) => s + p[0], 0) / 4;
    const cy = q => q.reduce((s, p) => s + p[1], 0) / 4;
    const dist = Math.hypot(cx(a) - cx(b), cy(a) - cy(b));
    // اگر مرکزها نزدیک‌تر از نصف ریشهٔ مساعت باشند، احتمال همپوشانی بالاست
    const ra = Math.sqrt(polygonArea(a) / Math.PI);
    const rb = Math.sqrt(polygonArea(b) / Math.PI);
    return dist < (ra + rb) * 0.75;
  }

  /* همهٔ تکه‌ها معتبر باشند */
  function validateAll(quads, minAreaPct) {
    const list = unionQuads(quads);
    if (!list.length) return { ok: false, reason: 'هیچ ناحیه‌ای کشیده نشده', quads: [] };
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const r = validateQuad(list[i], minAreaPct);
      if (!r.ok) {
        return { ok: false, reason: 'تکهٔ ' + (i + 1) + ': ' + r.reason, quads: [] };
      }
      out.push(r.quad);
    }
    return { ok: true, reason: '', quads: out };
  }

  return {
    clamp, polygonArea, isConvexQuad, orderQuad, validateQuad,
    isQuadList, unionQuads, addPiece, removePiece, quadsOverlap, validateAll,
    fitRoomSize, guessRoomDims, safeKey, MAX_ROOMS, MAX_ROOM_KB,
  };
});
