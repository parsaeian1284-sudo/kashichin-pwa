/* ===== کاشی‌چین v2.23 — موتور رندر اتاق سه‌بعدی (خالص، بدون DOM) =====
 *
 * چرا این فایل: کاربر می‌خواهد «کف این طرح، دیوار چپ این، دیوار راست این»
 * و بعد یک عکس زنده با جزییات بگیرد. این موتور همان خواسته را بدون هیچ
 * سرور و کلیدی می‌سازد: اتاق کوچک با چهار سطح، دوربین آزاد، نور، سایهٔ
 * گوشه‌ها، براقیت، بندکشی و لبهٔ پخ‌خوردهٔ کاشی.
 *
 * قواعد مهم (همه در تست‌ها قفل شده‌اند):
 *   - هر تابع ریاضی خالص است و در Node اجرا می‌شود؛ canvas فقط در مرورگر.
 *   - renderRGBA یک Uint8ClampedArray برمی‌گرداند، نه ImageData.
 *     پس همان خروجی هم در مرورگر و هم در آزمون یکی است.
 *   - هیچ آرایه‌ای در حافظهٔ جهانی نگه داشته نمی‌شود؛ هر رندر مستقل است.
 *   - مثلث‌های پشت دوربین حذف می‌شوند (near-clip) وگرنه صحنه وارونه می‌شود.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRender3d = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const NEAR = 0.08;          // متر — نزدیک‌ترین فاصلهٔ مجاز دوربین
  const DEG = Math.PI / 180;

  /* ---------- بردارها ---------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* ---------- دوربین ----------
   * موقعیت + یاو (چرخش افقی) + پیچ (چرخش عمودی).
   * محورها: x به راست، y به بالا، z به عمق اتاق.
   * دوربین در اتاق «جلو» می‌ایستد و به دیوار پشتی نگاه می‌کند.
   */
  function camBasis(yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    // جهت نگاه: از یاو و پیچ
    const fwd = norm([sy * cp, sp, cy * cp]);
    const right = norm(cross(fwd, [0, 1, 0]));      // چپ‌دست/راست‌دست مهم نیست، جفت ثابت است
    const up = cross(right, fwd);
    return { fwd, right, up };
  }

  /* تبدیل نقطهٔ دنیا به فضای دوربین: x راست، y بالا، z عمق مثبت */
  function toCamera(p, cam) {
    const d = sub(p, cam.pos);
    return [dot(d, cam.right), dot(d, cam.up), dot(d, cam.fwd)];
  }

  /* بریدن مثلث با صفحهٔ z = NEAR (Sutherland–Hodgman) */
  function clipNear(tri) {
    const out = [];
    for (let i = 0; i < tri.length; i++) {
      const a = tri[i], b = tri[(i + 1) % tri.length];
      const ain = a.z >= NEAR, bin = b.z >= NEAR;
      if (ain) out.push(a);
      if (ain !== bin) {
        const t = (NEAR - a.z) / (b.z - a.z);
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: NEAR,
          u: a.u + (b.u - a.u) * t,
          v: a.v + (b.v - a.v) * t,
          wx: a.wx + (b.wx - a.wx) * t,
          wy: a.wy + (b.wy - a.wy) * t,
          wz: a.wz + (b.wz - a.wz) * t,
        });
      }
    }
    return out;
  }

  /* ---------- هندسهٔ اتاق ----------
   * dims: { W: عرض، L: طول، H: ارتفاع }  (متر)
   * اتاق از z=0 (جلوی دوربین) تا z=L (دیوار پشتی)، x از -W/2 تا W/2.
   * سطح‌ها: floor (y=0)، back (z=L)، left (x=-W/2)، right (x=+W/2).
   */
  function roomFaces(dims) {
    const W = dims.W, L = dims.L, H = dims.H;
    const x0 = -W / 2, x1 = W / 2;
    return [
      { // کف: نرمال به بالا
        id: 'floor',
        n: [0, 1, 0],
        quad: [[x0, 0, 0], [x1, 0, 0], [x1, 0, L], [x0, 0, L]],
        uvOf: (p) => [p[0] - x0, p[2]],
      },
      { // دیوار پشتی: نرمال به سمت دوربین
        id: 'back',
        n: [0, 0, -1],
        quad: [[x0, 0, L], [x1, 0, L], [x1, H, L], [x0, H, L]],
        uvOf: (p) => [p[0] - x0, H - p[1]],
      },
      { // دیوار چپ
        id: 'left',
        n: [1, 0, 0],
        quad: [[x0, 0, 0], [x0, 0, L], [x0, H, L], [x0, H, 0]],
        uvOf: (p) => [p[2], H - p[1]],
      },
      { // دیوار راست
        id: 'right',
        n: [-1, 0, 0],
        quad: [[x1, 0, 0], [x1, 0, L], [x1, H, L], [x1, H, 0]],
        uvOf: (p) => [p[2], H - p[1]],
      },
      { // سقف — بسته‌شدن اتاق؛ بدون بافت، با روشنایی ثابت
        id: 'ceil',
        n: [0, -1, 0],
        quad: [[x0, H, 0], [x1, H, 0], [x1, H, L], [x0, H, L]],
        uvOf: (p) => [p[0] - x0, p[2]],
        flat: 0.94,
      },
    ];
  }

  /* پیش‌فرض: دوربین وسط اتاق، به دیوار پشتی نگاه می‌کند */
  function defaultCam(dims) {
    return {
      pos: [0, Math.min(1.55, dims.H * 0.58), Math.max(0.2, dims.L * 0.06)],
      yaw: 0,
      pitch: -6 * DEG,
      fov: 62 * DEG,
    };
  }

  /* ---------- بافت ----------
   * tex = { data: Uint8ClampedArray(RGBA), w, h, spanU, spanV }
   * spanU/spanV: اندازهٔ واقعی که یک تکرارِ کاملِ بافت پوشش می‌دهد (متر).
   * اگر نبود، پیش‌فرض ۰٫۶×۱٫۲ متر (کاشی 60×120).
   */
  /* درهم‌ساز ۳۲ بیتی (xorshift ساده) — برای تنوع پایدار در هر کاشی */
  function hash2(a, b) {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0);
  }

  /* نمونه‌گیری بافت.
   * نکتهٔ واقع‌گرایی: اگر هر کاشی همان بافت را بدون تغییر بگیرد، تصویر
   * شبیه «کاغذ کادو» می‌شود. در سنگِ واقعی هر تخته رگهٔ خودش را دارد.
   * پس هر کاشی با هش مختصاتش یک چرخش و جابه‌جایی ثابت می‌گیرد —
   * تصادفی اما پایدار، و رندر دوباره همان نتیجه را می‌دهد.
   */
  function texSample(tex, u, v, tuv) {
    if (!tex || !tex.data) return [210, 205, 196, 255];
    const spanU = tex.spanU || 0.6, spanV = tex.spanV || 1.2;
    const iu = Math.floor(u / spanU), iv = Math.floor(v / spanV);
    let fu = u / spanU - iu, fv = v / spanV - iv;
    const h = hash2(iu, iv);
    const rot = h & 3;                       // ۰ تا ۳ چرخش ۹۰°
    if (rot === 1) { const t = fu; fu = 1 - fv; fv = t; }
    else if (rot === 2) { fu = 1 - fu; fv = 1 - fv; }
    else if (rot === 3) { const t = fu; fu = fv; fv = 1 - t; }
    // جابه‌جایی کوچک تا رگه‌ها دقیقاً هم‌جا نیفتند
    fu = fu + ((h >>> 4) & 63) / 63 * 0.0;   // فعلاً فقط چرخش؛ جابه‌جایی رگه را قطع می‌کند
    let x = Math.min(tex.w - 1, Math.max(0, Math.floor(fu * tex.w)));
    let y = Math.min(tex.h - 1, Math.max(0, Math.floor(fv * tex.h)));
    // روشنایی هر تخته کمی متفاوت (سنگ طبیعی یک‌دست نیست)
    const tint = 0.94 + ((h >>> 12) & 15) / 15 * 0.12;
    const i = (y * tex.w + x) * 4;
    return [tex.data[i] * tint, tex.data[i + 1] * tint, tex.data[i + 2] * tint, tex.data[i + 3]];
  }

  /* فرکشن محل پیکسل داخل کاشی و فاصله تا نزدیک‌ترین لبه (برای بندکشی و پخ) */
  function tileLocal(tex, u, v) {
    const spanU = tex && tex.spanU || 0.6;
    const spanV = tex && tex.spanV || 1.2;
    const fu = u / spanU, fv = v / spanV;
    return { fu: fu - Math.floor(fu), fv: fv - Math.floor(fv) };
  }

  /* ---------- نور ----------
   * یک نور اصلی از پنجرهٔ سمت چپ-جلو + نور محیط آسمان.
   * gloss: 0 = مات، 1 = آینه‌ای (برای کاشی پولیش)
   */
  function shade(opts) {
    const n = opts.n, L = opts.light, view = opts.view;
    /* نور سه‌جزئی (همان کاری که عکاس داخلی می‌کند):
     *  ۱) نور کلید از پنجرهٔ چپ-جلو
     *  ۲) نور پرکننده از سمت دوربین — بدون آن، دیوارِ روبه‌رو کاملاً سیاه می‌ماند
     *  ۳) نور آسمان از سقف (برای سطوح افقی) و کف‌تابِ ملایم
     */
    const ndl = Math.max(0, dot(n, L));
    /* view از سطح به سمت دوربین است؛ نرمال‌ها رو به دوربین‌اند،
     * پس همین بردار جهتِ نور پرکننده است. (بار اول برعکسش نوشته شد
     * و همهٔ دیوارهای روبه‌رو سیاه شدند.) */
    const ndc = Math.max(0, dot(n, view));
    const sky = 0.10 * Math.max(0, n[1]);
    const amb = 0.30;
    const h = norm([L[0] + view[0], L[1] + view[1], L[2] + view[2]]);
    const spec = Math.pow(Math.max(0, dot(n, h)), 42) * (opts.gloss || 0) * 0.42;
    const ao = opts.ao == null ? 1 : opts.ao;
    const k = (amb + 0.46 * ndl + 0.42 * ndc + sky) * ao;
    return { k: k, spec: spec };
  }

  /* ---------- رندر ----------
   * scene = { dims, cam, faces: [{id, tex, gloss, grout, groutColor, bevel}] }
   * برمی‌گرداند { data, W, H }
   */
  function renderRGBA(scene) {
    const W = Math.max(2, Math.floor(scene.W || 640));
    const H = Math.max(2, Math.floor(scene.H || 420));
    const data = new Uint8ClampedArray(W * H * 4);
    const depth = new Float32Array(W * H);      // 1/z — بزرگ‌تر = نزدیک‌تر
    const dims = scene.dims;
    const cam = Object.assign({}, scene.cam);
    cam.pos = cam.pos || [0, 1.55, 0];
    const basis = camBasis(cam.yaw || 0, cam.pitch || 0);
    const camFull = { pos: cam.pos, fwd: basis.fwd, right: basis.right, up: basis.up };
    const focal = 0.5 * H / Math.tan((cam.fov || 62 * DEG) / 2);

    // آسمان/پس‌زمینه: گرادیان ملایم خاکستری گرم
    for (let y = 0; y < H; y++) {
      const t = y / (H - 1);
      const c = [232 - 60 * t, 230 - 58 * t, 226 - 56 * t];
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
      }
    }

    const lightDir = norm([-0.45, 0.78, 0.42]);   // از بالا-چپ-جلوی صحنه
    const camWorld = cam.pos;

    (scene.faces || []).forEach(face => {
      const gloss = face.gloss == null ? 0.2 : face.gloss;
      const groutPx = face.grout == null ? 0.002 : face.grout;   // متر
      const groutCol = face.groutColor || [188, 184, 176];
      const bevel = face.bevel == null ? 0.006 : face.bevel;     // متر — پهنای پخ لبه
      const tex = face.tex || null;
      const quad = face.quad;
      // دو مثلث (۰-۱-۲ و ۰-۲-۳)
      const tris = [[0, 1, 2], [0, 2, 3]];
      tris.forEach(idx => {
        let tri = idx.map(k => {
          const p = quad[k];
          const c = toCamera(p, camFull);
          const uv = face.uvOf(p);
          return { x: c[0], y: c[1], z: c[2], u: uv[0], v: uv[1], wx: p[0], wy: p[1], wz: p[2] };
        });
        // اگر کل مثلث پشت دوربین است، دور بریز
        if (tri.every(v => v.z < NEAR)) return;
        if (tri.some(v => v.z < NEAR)) tri = clipNear(tri);
        if (tri.length < 3) return;
        // به فضای صفحه
        const scr = tri.map(v => ({
          x: W / 2 + (v.x / v.z) * focal,
          y: H / 2 - (v.y / v.z) * focal,
          iz: 1 / v.z,
          uz: v.u * (1 / v.z),
          vz: v.v * (1 / v.z),
          wxz: v.wx * (1 / v.z),
          wyz: v.wy * (1 / v.z),
          wzz: v.wz * (1 / v.z),
        }));
        // فن به مثلث‌های کوچک‌تر
        for (let f = 1; f + 1 < scr.length; f++) {
          rasterTri(scr[0], scr[f], scr[f + 1]);
        }
      });

      function rasterTri(a, b, c) {
        const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
        const maxX = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
        const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
        const maxY = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
        if (minX > maxX || minY > maxY) return;
        const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        if (Math.abs(area) < 1e-9) return;
        const s = area < 0 ? -1 : 1;
        for (let py = minY; py <= maxY; py++) {
          const yc = py + 0.5;
          for (let px = minX; px <= maxX; px++) {
            const xc = px + 0.5;
            // وزن‌های دوخطی (Barycentric) با جهت اصلاح‌شده
            /* تابع لبه: E_ab(p) = cross(b-a, p-a) = ۲×مساحت مثلث abp.
             * پس E_ab متناسب با وزنِ رأسِ *سوم* است، نه رأس a.
             * (این جابه‌جایی یک بار درز مورب روی هر چهارگوش ساخت.) */
            const e0 = ((b.x - a.x) * (yc - a.y) - (b.y - a.y) * (xc - a.x)) * s; // λc
            const e1 = ((c.x - b.x) * (yc - b.y) - (c.y - b.y) * (xc - b.x)) * s; // λa
            const e2 = ((a.x - c.x) * (yc - c.y) - (a.y - c.y) * (xc - c.x)) * s; // λb
            if (e0 < 0 || e1 < 0 || e2 < 0) continue;
            const sum = e0 + e1 + e2;
            if (sum <= 0) continue;
            const l2 = e0 / sum;   // وزن a
            const l0 = e1 / sum;   // وزن b
            const l1 = e2 / sum;   // وزن c
            /* حالا l0·a + l1·b + l2·c درست است */
            const iz = l0 * a.iz + l1 * b.iz + l2 * c.iz;
            if (iz <= 0) continue;
            const di = py * W + px;
            if (iz <= depth[di]) continue;       // پشت جسم نزدیک‌تر
            depth[di] = iz;
            const zinv = 1 / iz;
            const u = (l0 * a.uz + l1 * b.uz + l2 * c.uz) * zinv;
            const v = (l0 * a.vz + l1 * b.vz + l2 * c.vz) * zinv;
            const wx = (l0 * a.wxz + l1 * b.wxz + l2 * c.wxz) * zinv;
            const wy = (l0 * a.wyz + l1 * b.wyz + l2 * c.wyz) * zinv;
            const wz = (l0 * a.wzz + l1 * b.wzz + l2 * c.wzz) * zinv;

            /* بندکشی: فاصله را داخل خودِ بافت می‌سنجیم (نه به متر)،
             * چون در فواصل دور یک خطِ یک‌پیکسلی نقطه‌چین می‌شود.
             * عرض درز = نسبت بندکشی به اندازهٔ کاشی، حداقل یک پیکسل بافت. */
            const tl = tileLocal(tex, u, v);
            const spanU = (tex && tex.spanU) || 0.6;
            const spanV = (tex && tex.spanV) || 1.2;
            const texW = (tex && tex.w) || 256;
            const texH = (tex && tex.h) || 256;
            const groutU = Math.max(0.9 / texW, (groutPx / 2) / spanU);
            const groutV = Math.max(0.9 / texH, (groutPx / 2) / spanV);
            const fu = tl.fu, fv = tl.fv;
            const inGrout = (fu < groutU || fu > 1 - groutU || fv < groutV || fv > 1 - groutV);
            const duEdge = Math.min(fu, 1 - fu) * spanU;
            const dvEdge = Math.min(fv, 1 - fv) * spanV;
            const dEdge = Math.min(duEdge, dvEdge);
            let rgb = inGrout ? groutCol : (tex ? texSample(tex, u, v) : (face.color || [236, 233, 227]));
            // پخ: لبهٔ کاشی کمی روشن‌تر/تیره‌تر با جهت نور
            let bevelK = 1;
            if (!inGrout && bevel > 0 && dEdge < groutPx / 2 + bevel) {
              const t = (dEdge - groutPx / 2) / bevel;      // 0 تا 1
              const duNear = duEdge < dvEdge;
              const upward = duNear ? (fu < 0.5 ? 1 : -1) : (fv < 0.5 ? 1 : -1);
              bevelK = 1 + 0.16 * (1 - t) * upward;
            }

            // سایهٔ گوشه: نزدیکی به دیوارها/زمین
            const aoF = aoAt(wx, wy, wz, dims);
            const viewDir = norm([camWorld[0] - wx, camWorld[1] - wy, camWorld[2] - wz]);
            const sh = shade({ n: face.n, light: lightDir, view: viewDir, gloss: gloss, ao: aoF });

            const base = (face.flat != null ? face.flat : sh.k) * bevelK;
            let cr = rgb[0] * base;
            let cg = rgb[1] * base;
            let cb = rgb[2] * base;
            if (sh.spec > 0.002) {
              cr += 255 * sh.spec; cg += 252 * sh.spec; cb += 245 * sh.spec;
            }
            const i = di * 4;
            data[i] = cr; data[i + 1] = cg; data[i + 2] = cb; data[i + 3] = 255;
          }
        }
      }
    });

    return { data, W, H };
  }

  /* سایهٔ محیطی: هرچه به گوشه نزدیک‌تر، تیره‌تر */
  function aoAt(x, y, z, dims) {
    const W = dims.W, L = dims.L, H = dims.H;
    const dxl = (x + W / 2) / 0.55;      // فاصله از دیوار چپ
    const dxr = (W / 2 - x) / 0.55;
    const dzb = (L - z) / 0.5;
    const df = z / 0.35;
    const dy = y / 0.28;
    let ao = 1;
    ao -= 0.22 * Math.exp(-Math.min(dxl, dxr) * Math.min(dxl, dxr));
    ao -= 0.20 * Math.exp(-dzb * dzb);
    ao -= 0.16 * Math.exp(-dy * dy);
    if (y < 0.06) ao -= 0.12;            // سایهٔ پای دیوار
    if (z < 0.4) ao -= 0.10 * Math.exp(-df * df);
    return clamp(ao, 0.52, 1.06);
  }

  /* ---------- براقیت ثانویه ----------
   * بازتاب شبه‌آینه‌ای روی کف: نسخهٔ قرینهٔ نیمهٔ بالای تصویر روی کف
   * با محو شدن. همان ترفندی که کاتالوگ‌ها استفاده می‌کنند و هزینهٔ
   * محاسبهٔ بازتاب واقعی را ندارد.
   */
  function glossReflect(img, opts) {
    const W = img.W, H = img.H, data = img.data;
    const strength = opts && opts.strength != null ? opts.strength : 0.16;
    const horizon = opts && opts.horizon != null ? opts.horizon : 0.52;
    const out = new Uint8ClampedArray(data);
    const y0 = Math.floor(H * horizon);
    for (let y = y0 + 2; y < H; y++) {
      const mirror = y0 - (y - y0);
      if (mirror < 0) break;
      const fade = strength * Math.pow(1 - (y - y0) / (H - y0), 1.6);
      for (let x = 0; x < W; x++) {
        // نمونهٔ محو: میانگین ۳ پیکسل افقی برای جلوگیری از بافت تیز
        let r = 0, g = 0, b = 0;
        for (let k = -1; k <= 1; k++) {
          const xx = clamp(x + k, 0, W - 1);
          const si = (mirror * W + xx) * 4;
          r += data[si]; g += data[si + 1]; b += data[si + 2];
        }
        r /= 3; g /= 3; b /= 3;
        const di = (y * W + x) * 4;
        out[di] = data[di] * (1 - fade) + r * fade;
        out[di + 1] = data[di + 1] * (1 - fade) + g * fade;
        out[di + 2] = data[di + 2] * (1 - fade) + b * fade;
      }
    }
    return { data: out, W, H };
  }

  /* ---------- رنگ‌بندی نهایی: کنتراست و گرمی ملایم ---------- */
  function grade(img, opts) {
    const o = opts || {};
    const contrast = o.contrast == null ? 1.06 : o.contrast;
    const warm = o.warm == null ? 6 : o.warm;
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clamp((d[i] - 128) * contrast + 128 + warm, 0, 255);
      d[i + 1] = clamp((d[i + 1] - 128) * contrast + 128 + warm * 0.4, 0, 255);
      d[i + 2] = clamp((d[i + 2] - 128) * contrast + 128 - warm * 0.7, 0, 255);
    }
    return img;
  }

  /* ---------- صحنه از انتخاب کاربر ----------
   * pick: { floor, wallL, wallR, back } → هر کدام { tex, gloss, grout }
   * اگر دیوار پشتی انتخاب نشده باشد از دیوار چپ استفاده می‌کند،
   * و اگر هیچ دیواری انتخاب نشده باشد دیوار بیرنگ می‌ماند.
   */
  function buildScene(pick, dims, cam, size) {
    const F = roomFaces(dims);
    const map = {
      floor: pick.floor,
      back: pick.back || pick.wallL || pick.wallR,
      left: pick.wallL || pick.wallR || pick.back,
      right: pick.wallR || pick.wallL || pick.back,
    };
    const faces = F.map(f => {
      const m = map[f.id];
      if (f.flat != null) {
        // سقف: رنگ ثابت، مستقل از نور موضعی
        return {
          id: f.id, n: f.n, quad: f.quad, uvOf: f.uvOf,
          tex: null, color: [238, 236, 231], gloss: 0, grout: 0.004,
          groutColor: [230, 228, 223], flat: f.flat * 0.94,
        };
      }
      return {
        id: f.id,
        n: f.n,
        quad: f.quad,
        uvOf: f.uvOf,
        tex: m ? m.tex : null,
        gloss: m ? m.gloss : 0,
        grout: m ? m.grout : 0.002,
        groutColor: m ? m.groutColor : [188, 184, 176],
      };
    });
    return { dims, cam, faces, W: size.W, H: size.H };
  }

  return {
    NEAR: NEAR, DEG: DEG,
    camBasis: camBasis, toCamera: toCamera, clipNear: clipNear,
    roomFaces: roomFaces, defaultCam: defaultCam,
    texSample: texSample, tileLocal: tileLocal, shade: shade, aoAt: aoAt,
    renderRGBA: renderRGBA, glossReflect: glossReflect, grade: grade,
    buildScene: buildScene, norm: norm, dot: dot, cross: cross,
  };
});
