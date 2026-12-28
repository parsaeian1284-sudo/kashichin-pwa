/* ===== هلدینگ سامان v2.25 — موتور رندر اتاق (خالص، بدون DOM) =====
 *
 * نسخهٔ ۲٫۲۳ فقط چهار دیوار و کف داشت و همهٔ سطح‌ها را با یک مثلث‌بندی
 * ثابت می‌کشید. نسخهٔ ۲٫۲۵ سه چیز بنیادی را عوض می‌کند:
 *
 *   ۱) هندسهٔ آزاد: هر جسم مجموعه‌ای از وجوه چهارضلعی است (چندضلعی).
 *      با همین می‌شود مبلمان، فرش، قرنیز و آینه ساخت — بدون فایل مدل.
 *   ۲) بافر عمق واقعی (z-buffer) با 1/z. قبلاً ترتیب کشیدن تصمیم می‌گرفت؛
 *      حالا هر پیکسل نزدیک‌ترین سطح را نگه می‌دارد، پس اجسام درست
 *      یکدیگر را می‌پوشانند و ترتیب ورودی مهم نیست.
 *   ۳) سایه‌های نرم (PCF) از یک صورت‌سایهٔ گوشه‌ای: مبلمان روی کف سایه
 *      می‌اندازند، و لکهٔ نور پنجره روی کف می‌افتد.
 *
 * قواعدی که تست‌ها قفل کرده‌اند:
 *   - توابع ریاضی خالص‌اند و در Node اجرا می‌شوند؛ canvas فقط در مرورگر.
 *   - renderRGBA یک {data,W,H} برمی‌گرداند، نه ImageData.
 *   - هیچ حالت جهانی بین رندرها نگه داشته نمی‌شود.
 *   - مثلث‌های پشت دوربین بریده می‌شوند (near-clip).
 *   - اگر دو سطح هم‌عمق باشند، نتیجه پایدار (deterministic) است.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRender3d = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const NEAR = 0.06;          // متر
  const DEG = Math.PI / 180;

  /* ---------- بردارها ---------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  /* clamp باید NaN را هم بگیرد: v<lo و v>hi برای NaN هر دو false‌اند و
   * تابع NaN را برمی‌گرداند؛ نتیجه‌اش این بود که هر پیکسلی که aoAt
   * رویش NaN می‌داد، سیاه (صفر) می‌شد. */
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo;
    return v > hi ? hi : v;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ---------- دوربین ---------- */
  function camBasis(yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const fwd = norm([sy * cp, sp, cy * cp]);
    /* راست = fwd × up(دنیا). بار اول cross(fwd, up) نوشته شده بود که
     * بردار «چپ» می‌دهد؛ نتیجه این بود که کل تصویر آینه می‌شد و
     * دیوار چپ در کادر راست می‌افتاد. */
    const right = norm(cross([0, 1, 0], fwd));
    const up = cross(fwd, right);
    return { fwd, right, up };
  }

  function toCamera(p, cam) {
    const d = sub(p, cam.pos);
    return [dot(d, cam.right), dot(d, cam.up), dot(d, cam.fwd)];
  }

  /* بریدن چندضلعی با صفحهٔ z = NEAR */
  function clipNear(poly) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ain = a.z >= NEAR, bin = b.z >= NEAR;
      if (ain) out.push(a);
      if (ain !== bin) {
        const t = (NEAR - a.z) / (b.z - a.z);
        out.push({
          x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: NEAR,
          u: lerp(a.u, b.u, t), v: lerp(a.v, b.v, t),
          wx: lerp(a.wx, b.wx, t), wy: lerp(a.wy, b.wy, t), wz: lerp(a.wz, b.wz, t),
        });
      }
    }
    return out;
  }

  /* ---------- اتاق ----------
   * dims: {W, L, H} به متر. کف y=0، دیوار پشتی z=L، چپ x=-W/2.
   */
  function roomFaces(dims) {
    const W = dims.W, L = dims.L, H = dims.H;
    const x0 = -W / 2, x1 = W / 2;
    return [
      { id: 'floor', n: [0, 1, 0], quad: [[x0, 0, 0], [x1, 0, 0], [x1, 0, L], [x0, 0, L]], uvOf: (p) => [p[0] - x0, p[2]] },
      { id: 'back', n: [0, 0, -1], quad: [[x0, 0, L], [x1, 0, L], [x1, H, L], [x0, H, L]], uvOf: (p) => [p[0] - x0, H - p[1]] },
      { id: 'left', n: [1, 0, 0], quad: [[x0, 0, 0], [x0, 0, L], [x0, H, L], [x0, H, 0]], uvOf: (p) => [p[2], H - p[1]] },
      { id: 'right', n: [-1, 0, 0], quad: [[x1, 0, 0], [x1, 0, L], [x1, H, L], [x1, H, 0]], uvOf: (p) => [p[2], H - p[1]] },
      { id: 'ceil', n: [0, -1, 0], quad: [[x0, H, 0], [x1, H, 0], [x1, H, L], [x0, H, L]], uvOf: (p) => [p[0] - x0, p[2]], flat: 0.94 },
    ];
  }

  function defaultCam(dims) {
    return {
      pos: [0, Math.min(1.55, dims.H * 0.58), Math.max(0.2, dims.L * 0.06)],
      yaw: 0, pitch: -6 * DEG, fov: 62 * DEG,
    };
  }

  /* ---------- بافت ---------- */
  function hash2(a, b) {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0);
  }

  function texSample(tex, u, v) {
    if (!tex || !tex.data) return [210, 205, 196, 255];
    const spanU = tex.spanU || 0.6, spanV = tex.spanV || 1.2;
    const iu = Math.floor(u / spanU), iv = Math.floor(v / spanV);
    let fu = u / spanU - iu, fv = v / spanV - iv;
    const h = hash2(iu, iv);
    /* هر تخته چرخش خودش را دارد: سنگ طبیعی یک‌دست نیست و تکرارِ خام
     * بافت، تصویر را شبیه کاغذ کادو می‌کند. */
    const rot = h & 3;
    if (rot === 1) { const t = fu; fu = 1 - fv; fv = t; }
    else if (rot === 2) { fu = 1 - fu; fv = 1 - fv; }
    else if (rot === 3) { const t = fu; fu = fv; fv = 1 - t; }
    const x = Math.min(tex.w - 1, Math.max(0, Math.floor(fu * tex.w)));
    const y = Math.min(tex.h - 1, Math.max(0, Math.floor(fv * tex.h)));
    const tint = 0.94 + ((h >>> 12) & 15) / 15 * 0.12;
    const i = (y * tex.w + x) * 4;
    return [tex.data[i] * tint, tex.data[i + 1] * tint, tex.data[i + 2] * tint, tex.data[i + 3]];
  }

  function tileLocal(tex, u, v) {
    const spanU = (tex && tex.spanU) || 0.6;
    const spanV = (tex && tex.spanV) || 1.2;
    const fu = u / spanU, fv = v / spanV;
    return { fu: fu - Math.floor(fu), fv: fv - Math.floor(fv) };
  }

  /* ---------- نور ---------- */
  function shade(opts) {
    const n = opts.n, L = opts.light, view = opts.view;
    const ndl = Math.max(0, dot(n, L));
    const ndc = Math.max(0, dot(n, view));
    const sky = 0.10 * Math.max(0, n[1]);
    const amb = 0.30;
    const h = norm([L[0] + view[0], L[1] + view[1], L[2] + view[2]]);
    const spec = Math.pow(Math.max(0, dot(n, h)), 42) * (opts.gloss || 0) * 0.42;
    const ao = opts.ao == null ? 1 : opts.ao;
    let k = (amb + 0.46 * ndl + 0.42 * ndc + sky) * ao;
    if (opts.shadow != null) k *= opts.shadow;
    return { k: k, spec: spec };
  }

  /* سایهٔ محیطی گوشه‌ها (مستقل از اجسام) */
  function aoAt(x, y, z, dims) {
    const W = dims.W, L = dims.L == null ? dims.H || 6 : dims.L;
    if (!(W > 0) || !(L > 0)) return 1;
    const dxl = (x + W / 2) / 0.55;
    const dxr = (W / 2 - x) / 0.55;
    const dzb = (L - z) / 0.5;
    const df = z / 0.35;
    const dy = y / 0.28;
    let ao = 1;
    ao -= 0.22 * Math.exp(-Math.min(dxl, dxr) * Math.min(dxl, dxr));
    ao -= 0.20 * Math.exp(-dzb * dzb);
    ao -= 0.16 * Math.exp(-dy * dy);
    if (y < 0.06) ao -= 0.12;
    if (z < 0.4) ao -= 0.10 * Math.exp(-df * df);
    return clamp(ao, 0.52, 1.06);
  }

  /* ---------- سایهٔ مبلمان (خیابان‌های سرعت‌خورده) ----------
   * یک صورت‌سایهٔ ۶۴×۶۴ از بالا ساخته می‌شود. هر جسم در آن یک
   * «مهر» می‌زند و بعد در طول رندر با نمونه‌گیری دوخطی و دو-سه تپ
   * نرم می‌شود. هزینه‌اش تقریباً صفر است و اثرش بزرگ: بدون این،
   * مبل روی کف «شناور» به نظر می‌رسد.
   */
  const SHADOW_N = 64;

  /* آیا این جسم سایهٔ قابل‌مشاهده روی کف دارد؟
   * اجسامی که کاملاً داخل/زیر آب‌اند (پلهٔ استخر) یا نزدیک دیوارند،
   * سایهٔ محو می‌دهند؛ اجسام روی عرشه سایهٔ روشن‌تر. */
  function shadowWeightFor(obj) {
    const b = obj.bounds;
    const s = obj.shadow == null ? 0.45 : obj.shadow;
    if (!b) return 0;
    // اجسام بسیار کوچک سایهٔ محسوس ندارند
    const area = Math.abs(b.x1 - b.x0) * Math.abs(b.z1 - b.z0);
    if (area < 0.02) return s * 0.4;
    return s;
  }

  function buildShadow(items, dims) {
    const N = SHADOW_N;
    const buf = new Float32Array(N * N).fill(1);
    /* نقشه از بالا: x به عرض، z به طول. ردیفِ ۰ باید دورترین نقطه
     * (z = L) باشد. فرمول قبلی 1 - z/L بود که برای z=9 عدد منفی
     * می‌داد و هر جسمی را بیرون از نقشه می‌انداخت. */
    const toCell = (x, z) => [
      (x + dims.W / 2) / dims.W * (N - 1),
      (1 - z / dims.L) * (N - 1),
    ];
    items.forEach(it => {
      const b = it.bounds;   // {x0,x1,z0,z1}
      if (!b) return;
      const a = toCell(b.x0, b.z1), c = toCell(b.x1, b.z0);
      const x0 = Math.max(0, Math.floor(Math.min(a[0], c[0])));
      const x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], c[1])));
      const y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], c[1])));
      /* نام فیلد: اجسام از `sceneObjects` با کلید `shadow` می‌آیند،
       * ولی اینجا قبلاً `shadowStrength` خوانده می‌شد — یعنی سایهٔ هیچ
       * جسمی هرگز حساب نمی‌شد و همه‌چیز «شناور» دیده می‌شد. */
      const s = it.shadowStrength != null ? it.shadowStrength
        : (it.shadow != null ? it.shadow : shadowWeightFor(it));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          // سایهٔ نرم در لبه‌ها: هستهٔ تیره‌تر وسط، محو در حاشیه
          const fx = (x - x0) / Math.max(1, x1 - x0);
          const fy = (y - y0) / Math.max(1, y1 - y0);
          const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
          const soft = clamp(edge * 3.2, 0, 1);
          const v = 1 - s * (0.45 + 0.55 * soft);
          const i = y * N + x;
          if (v < buf[i]) buf[i] = v;
        }
      }
    });
    return { buf, N };
  }

  function shadowAt(sh, x, z, dims, soft) {
    if (!sh) return 1;
    const N = sh.N;
    const fx = clamp((x + dims.W / 2) / dims.W, 0, 0.9999) * (N - 1);
    const fy = clamp(1 - z / dims.L, 0, 0.9999) * (N - 1);
    const r = soft == null ? 1 : soft;
    let sum = 0, wsum = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x2 = clamp(Math.round(fx + dx), 0, N - 1);
        const y2 = clamp(Math.round(fy + dy), 0, N - 1);
        const w = 1 / (1 + Math.abs(dx) + Math.abs(dy));
        sum += sh.buf[y2 * N + x2] * w;
        wsum += w;
      }
    }
    return sum / wsum;
  }

  /* ---------- اجسام ----------
   * هر جسم: { id, color, gloss, shadow, parts: [ {quad, normal?} ] }
   * این تابع یک جعبهٔ محور-تراز می‌سازد (بدون چرخش → ارزان و کافی).
   */
  function boxParts(x0, x1, y0, y1, z0, z1, skip) {
    const skipSet = skip || {};
    const P = (x, y, z) => [x, y, z];
    const faces = {
      top: { quad: [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], normal: [0, 1, 0] },
      bottom: { quad: [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], normal: [0, -1, 0] },
      front: { quad: [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], normal: [0, 0, -1] },
      back: { quad: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], normal: [0, 0, 1] },
      left: { quad: [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], normal: [-1, 0, 0] },
      /* نرمال رو به بیرون؛ ضلع راست باید [-1,0,0] باشد نه [1,0,0] —
       * وگرنه نور پرکننده آن را روشن نمی‌کند و مثل سقف می‌درخشد. */
      right: { quad: [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], normal: [-1, 0, 0] },
    };
    return Object.keys(faces).filter(k => !skipSet[k]).map(k => faces[k]);
  }

  /* ---------- استخر ----------
   * pool = { cx, cz, w, l, depth, waterY, bodyTex, deckTex, coping, steps }
   * ابعاد به متر، مرکز استخر (cx, cz).
   *
   * یک استخر سه چیز است که هر کدام «کاشی خودش» را می‌خواهند:
   *   ۱) دیواره‌های داخلی (زیر آب) — بدنهٔ استخر
   *   ۲) کف داخلی (عمق) — کف استخر
   *   ۳) محیط بالای استخر: لبهٔ سنگ/کاشی + کف محوطه
   * و آب که خودش سطح براق دارد.
   *
   * چرا هندسهٔ دستی و نه boolean: کف اتاق باید سوراخ شود. به‌جای
   * عملیات بولین (که در این موتور وجود ندارد)، کف را به چهار نوار
   * دور استخر می‌شکنیم. ارزان، دقیق و بدون باگ.
   */
  function poolFaces(pool, dims) {
    const cx = pool.cx || 0, cz = pool.cz || dims.L * 0.55;
    const w = pool.w || 3.0, l = pool.l || 4.0;
    const d = pool.depth || 1.4;
    const waterY = pool.waterY == null ? -0.22 : pool.waterY;
    const cop = pool.coping == null ? 0.32 : pool.coping;   // پهنای لبه
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const z0 = cz - l / 2, z1 = cz + l / 2;
    const P = (x, y, z) => [x, y, z];
    const out = [];

    /* --- کف محوطه: چهار نوار دور سوراخ استخر (y=0) --- */
    const W0 = -dims.W / 2, W1 = dims.W / 2, L0 = 0, L1 = dims.L;
    const deck = [
      { quad: [P(W0, 0, L0), P(W1, 0, L0), P(W1, 0, z0), P(W0, 0, z0)], uvOf: (p) => [p[0] - W0, p[2]] },
      { quad: [P(W0, 0, z1), P(W1, 0, z1), P(W1, 0, L1), P(W0, 0, L1)], uvOf: (p) => [p[0] - W0, p[2]] },
      { quad: [P(W0, 0, z0), P(x0, 0, z0), P(x0, 0, z1), P(W0, 0, z1)], uvOf: (p) => [p[0] - W0, p[2]] },
      { quad: [P(x1, 0, z0), P(W1, 0, z0), P(W1, 0, z1), P(x1, 0, z1)], uvOf: (p) => [p[0] - W0, p[2]] },
    ];
    deck.forEach(q => out.push(Object.assign({ id: 'deck', n: [0, 1, 0] }, q)));

    /* --- لبهٔ استخر (coping): چهار نوار باریک با کمی برجستگی --- */
    const cy0 = 0.015;
    const copFaces = [
      { quad: [P(x0 - cop, cy0, z0 - cop), P(x1 + cop, cy0, z0 - cop), P(x1 + cop, cy0, z0), P(x0 - cop, cy0, z0)], n: [0, 1, 0] },
      { quad: [P(x0 - cop, cy0, z1), P(x1 + cop, cy0, z1), P(x1 + cop, cy0, z1 + cop), P(x0 - cop, cy0, z1 + cop)], n: [0, 1, 0] },
      { quad: [P(x0 - cop, cy0, z0), P(x0, cy0, z0), P(x0, cy0, z1), P(x0 - cop, cy0, z1)], n: [0, 1, 0] },
      { quad: [P(x1, cy0, z0), P(x1 + cop, cy0, z0), P(x1 + cop, cy0, z1), P(x1, cy0, z1)], n: [0, 1, 0] },
    ];
    copFaces.forEach(q => out.push(Object.assign({ id: 'coping', uvOf: (p) => [p[0] - x0, p[2] - z0] }, q)));

    /* --- دیواره‌های داخلی: چهار وجه رو به داخل --- */
    const wallFaces = [
      { quad: [P(x0, -d, z0), P(x1, -d, z0), P(x1, 0, z0), P(x0, 0, z0)], n: [0, 0, 1] },
      { quad: [P(x0, -d, z1), P(x1, -d, z1), P(x1, 0, z1), P(x0, 0, z1)], n: [0, 0, -1] },
      { quad: [P(x0, -d, z0), P(x0, -d, z1), P(x0, 0, z1), P(x0, 0, z0)], n: [1, 0, 0] },
      { quad: [P(x1, -d, z0), P(x1, -d, z1), P(x1, 0, z1), P(x1, 0, z0)], n: [-1, 0, 0] },
    ];
    wallFaces.forEach(q => out.push(Object.assign({
      id: 'poolwall',
      uvOf: (p) => {
        // UV بر اساس محور افقیِ همان دیوار
        const vertical = -p[1];
        if (Math.abs(q.n[2]) > 0.5) return [p[0] - x0, vertical];
        return [p[2] - z0, vertical];
      },
    }, q)));

    /* --- کف داخلی استخر --- */
    out.push({
      id: 'poolfloor', n: [0, 1, 0],
      quad: [P(x0, -d, z0), P(x1, -d, z0), P(x1, -d, z1), P(x0, -d, z1)],
      uvOf: (p) => [p[0] - x0, p[2] - z0],
    });

    /* --- پله‌ها: سه پله در ضلع کوتاه --- */
    if (pool.steps !== false) {
      const n = 3;
      for (let i = 0; i < n; i++) {
        const sy = -(i + 1) * (d * 0.22);
        const sz0p = z0, sz1p = z0 + l * 0.16;
        const sx0 = x0, sx1 = x0 + w * (0.42 - i * 0.11);
        out.push({ id: 'steps', n: [0, 1, 0], quad: [P(sx0, sy, sz0p), P(sx1, sy, sz0p), P(sx1, sy, sz1p), P(sx0, sy, sz1p)], uvOf: (p) => [p[0] - x0, p[2] - z0] });
        out.push({ id: 'steps', n: [1, 0, 0], quad: [P(sx1, sy - d * 0.22, sz0p), P(sx1, sy - d * 0.22, sz1p), P(sx1, sy, sz1p), P(sx1, sy, sz0p)], uvOf: (p) => [p[2] - z0, -p[1]] });
      }
    }

    /* --- سطح آب: کمی شفاف، با براقیت بالا --- */
    const waterQuad = [P(x0, waterY, z0), P(x1, waterY, z0), P(x1, waterY, z1), P(x0, waterY, z1)];
    out.push({
      id: 'water', n: [0, 1, 0], quad: waterQuad,
      water: true, alpha: pool.waterAlpha == null ? 0.62 : pool.waterAlpha,
      color: pool.waterColor || [96, 178, 190], gloss: 0.9,
      uvOf: (p) => [p[0] - x0, p[2] - z0],
    });

    return { faces: out, rect: { x0, x1, z0, z1, d, waterY, coping: cop } };
  }

  /* ===== اجسام صحنه (v2.28) =====
   * همه از جعبه ساخته شده‌اند — بدون فایل مدل و بدون کتابخانه.
   * هدف: صحنه خالی نباشد. هر گروه تابع خودش را دارد تا بشود خاموش/روشن کرد.
   */

  /* استوانهٔ محور-تراز (بشکه، گلدان، ستون، لوله) */
  function cylinderParts(cx, cz, y0, y1, r, seg, skipTop) {
    const n = seg || 8;
    const out = [];
    const P = (a, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      out.push({
        quad: [P(a0, y0), P(a1, y0), P(a1, y1), P(a0, y1)],
        normal: [Math.cos(am), 0, Math.sin(am)],
      });
    }
    if (!skipTop) {
      // درپوش بالا به‌صورت چندضلعی
      const top = [];
      for (let i = 0; i < n; i++) top.push(P((i / n) * Math.PI * 2, y1));
      out.push({ quad: top, normal: [0, 1, 0] });
    }
    return out;
  }

  /* --- نردبان استیل استخر: دو ریل + پله --- */
  function ladderParts(pool, side) {
    const r = pool.rect || pool;
    const S = side === 'left' ? -1 : 1;
    const x = (S < 0 ? r.x0 : r.x1) + S * 0.18;
    const zc = (r.z0 + r.z1) / 2 + (r.z1 - r.z0) * 0.22;
    const yTop = 1.05, yBot = r.waterY - 0.75;
    const R_RAIL = 0.035;             // شعاع میله
    const span = 0.30;                // فاصلهٔ دو ریل
    const out = [];
    [-span / 2, span / 2].forEach(dz => {
      /* ریل به‌صورت جعبهٔ باریک (چهار وجه) — ضخامت واقعی دارد و از دور
       * هم دیده می‌شود، نه یک خط نازک. */
      boxParts(x - R_RAIL, x + R_RAIL, yBot, yTop, zc + dz - R_RAIL, zc + dz + R_RAIL).forEach(p => out.push(p));
      // بازوی افقی روی عرشه
      boxParts(x - S * 0.45, x + R_RAIL, yTop - 0.04, yTop, zc + dz - R_RAIL, zc + dz + R_RAIL).forEach(p => out.push(p));
    });
    // سه پلهٔ پهن
    for (let i = 0; i < 3; i++) {
      const y = yTop - 0.30 - i * 0.32;
      boxParts(x - S * 0.02, x + S * 0.30, y - 0.035, y, zc - span / 2, zc + span / 2).forEach(p => out.push(p));
    }
    return out;
  }

  /* --- مبلمان ساده ---
   * مبل: نشیمن + پشتی + دو دسته + چهار پایه
   * صندلی آفتاب: نشیمن + پشتی مورب (تقریبی با دو جعبه)
   * میز: صفحه + یک پایه
   */
  function sofaParts(cx, cz, w, dep, h, rot) {
    const parts = [];
    const push = (x0, x1, y0, y1, z0, z1, col) => {
      boxParts(x0, x1, y0, y1, z0, z1).forEach(p => parts.push(Object.assign({ color: col }, p)));
    };
    const base = 0.34, seatY = base + 0.10;
    push(cx - w / 2, cx + w / 2, 0, base, cz - dep / 2, cz + dep / 2, [92, 96, 104]);
    push(cx - w / 2, cx + w / 2, base, seatY, cz - dep / 2, cz + dep / 2, [126, 130, 138]);
    push(cx - w / 2, cx + w / 2, seatY, seatY + h * 0.55, cz + dep / 2 - 0.14, cz + dep / 2, [112, 116, 124]);
    push(cx - w / 2, cx - w / 2 + 0.12, base, seatY + 0.16, cz - dep / 2, cz + dep / 2, [104, 108, 116]);
    push(cx + w / 2 - 0.12, cx + w / 2, base, seatY + 0.16, cz - dep / 2, cz + dep / 2, [104, 108, 116]);
    return parts;
  }

  function tableParts(cx, cz, w, dep, h) {
    const parts = [];
    boxParts(cx - w / 2, cx + w / 2, h - 0.04, h, cz - dep / 2, cz + dep / 2).forEach(p => parts.push(Object.assign({ color: [118, 96, 76] }, p)));
    boxParts(cx - 0.06, cx + 0.06, 0, h - 0.04, cz - 0.06, cz + 0.06).forEach(p => parts.push(Object.assign({ color: [92, 74, 58] }, p)));
    return parts;
  }

  function chairParts(cx, cz, rot) {
    const parts = [];
    boxParts(cx - 0.24, cx + 0.24, 0.38, 0.44, cz - 0.24, cz + 0.24).forEach(p => parts.push(Object.assign({ color: [232, 228, 220] }, p)));
    // پشتی مورب: یک وجه کج کافی است
    parts.push({ quad: [[cx - 0.24, 0.44, cz + 0.22], [cx + 0.24, 0.44, cz + 0.22], [cx + 0.24, 0.86, cz + 0.34], [cx - 0.24, 0.86, cz + 0.34]], normal: [0, 0.6, -0.8], color: [236, 232, 224] });
    boxParts(cx - 0.20, cx + 0.20, 0, 0.38, cz - 0.20, cz + 0.20, { top: true }).forEach(p => parts.push(Object.assign({ color: [210, 206, 198] }, p)));
    return parts;
  }

  /* --- سرویس بهداشتی: روشویی با کابینت، آینه، توالت، شیر --- */
  function bathroomParts(anchorX, anchorZ, wallSide) {
    const parts = [];
    const S = wallSide === 'right' ? 1 : -1;
    const x0 = anchorX - S * 0.02;          // چسبیده به دیوار
    // کابینت زیر روشویی
    boxParts(x0 - S * 0.52, x0, 0.18, 0.82, anchorZ - 0.55, anchorZ + 0.55).forEach(p => parts.push(Object.assign({ color: [232, 226, 216] }, p)));
    // کاسهٔ روشویی: یک جعبهٔ کم‌عمق با لبه
    boxParts(x0 - S * 0.58, x0 - S * 0.06, 0.82, 0.90, anchorZ - 0.42, anchorZ + 0.42).forEach(p => parts.push(Object.assign({ color: [248, 246, 242] }, p)));
    // آینه
    parts.push({
      quad: [[x0 - S * 0.02, 1.05, anchorZ - 0.42], [x0 - S * 0.02, 1.05, anchorZ + 0.42], [x0 - S * 0.02, 1.72, anchorZ + 0.42], [x0 - S * 0.02, 1.72, anchorZ - 0.42]],
      normal: [S * -1, 0, 0], material: 'glass', color: [206, 216, 220], gloss: 0.9,
    });
    // شیر: لوله + دسته (فلز)
    cylinderParts(x0 - S * 0.30, anchorZ, 0.90, 0.96, 0.035, 8).forEach(p => parts.push(Object.assign({ material: 'metal', color: [188, 190, 192] }, p)));
    cylinderParts(x0 - S * 0.30, anchorZ, 0.96, 1.16, 0.022, 8).forEach(p => parts.push(Object.assign({ material: 'metal', color: [196, 198, 200] }, p)));
    // توالت
    const tz = anchorZ + 0.95;
    boxParts(x0 - S * 0.46, x0 - S * 0.02, 0, 0.40, tz - 0.26, tz + 0.26).forEach(p => parts.push(Object.assign({ color: [250, 249, 247] }, p)));
    boxParts(x0 - S * 0.16, x0 - S * 0.02, 0.40, 0.80, tz - 0.22, tz + 0.22).forEach(p => parts.push(Object.assign({ color: [250, 249, 247] }, p)));
    // حوله: یک پارچهٔ آویزان
    parts.push({ quad: [[x0 - S * 0.06, 0.55, anchorZ - 1.05], [x0 - S * 0.06, 0.55, anchorZ - 0.55], [x0 - S * 0.06, 1.25, anchorZ - 0.55], [x0 - S * 0.06, 1.25, anchorZ - 1.05]], normal: [S * -1, 0, 0], material: 'fabric', color: [226, 214, 202] });
    return parts;
  }

  /* --- آشپزخانه: کابینت زمینی، صفحهٔ کار، کابینت دیواری، هود، سینک --- */
  function kitchenParts(anchorX, anchorZ, wallSide, len) {
    const parts = [];
    const S = wallSide === 'right' ? 1 : -1;
    const x0 = anchorX - S * 0.02;
    const L = len || 3.0;
    const zA = anchorZ - L / 2, zB = anchorZ + L / 2;
    // کابینت زمینی
    boxParts(x0 - S * 0.60, x0, 0, 0.86, zA, zB).forEach(p => parts.push(Object.assign({ color: [214, 205, 192] }, p)));
    // صفحهٔ کار سنگی
    boxParts(x0 - S * 0.64, x0, 0.86, 0.90, zA, zB).forEach(p => parts.push(Object.assign({ color: [58, 56, 54] }, p)));
    // سینک: یک حفرهٔ تیره
    boxParts(x0 - S * 0.56, x0 - S * 0.10, 0.885, 0.895, zA + 0.35, zA + 0.95).forEach(p => parts.push(Object.assign({ color: [92, 96, 100], material: 'metal' }, p)));
    // شیر سینک
    cylinderParts(x0 - S * 0.34, zA + 0.65, 0.90, 1.20, 0.020, 8).forEach(p => parts.push(Object.assign({ material: 'metal', color: [198, 200, 202] }, p)));
    // کابینت دیواری
    boxParts(x0 - S * 0.36, x0, 1.45, 2.15, zA, zB - 0.5).forEach(p => parts.push(Object.assign({ color: [222, 214, 202] }, p)));
    // هود
    boxParts(x0 - S * 0.44, x0, 1.62, 1.80, zB - 0.62, zB - 0.02).forEach(p => parts.push(Object.assign({ material: 'metal', color: [176, 178, 180] }, p)));
    // اجاق زیر هود
    boxParts(x0 - S * 0.60, x0, 0.86, 0.90, zB - 0.62, zB - 0.02).forEach(p => parts.push(Object.assign({ color: [40, 40, 42] }, p)));
    return parts;
  }

  /* --- پذیرایی: مبل، میز، فرش، چراغ --- */
  function livingParts(cx, cz, dims) {
    const parts = [];
    // فرش: یک سطح نازک با رنگ متفاوت
    const fw = Math.min(dims.W * 0.62, 3.2), fd = Math.min(dims.L * 0.42, 3.4);
    parts.push({
      quad: [[cx - fw / 2, 0.012, cz - fd / 2], [cx + fw / 2, 0.012, cz - fd / 2], [cx + fw / 2, 0.012, cz + fd / 2], [cx - fw / 2, 0.012, cz + fd / 2]],
      normal: [0, 1, 0], material: 'fabric', color: [196, 184, 170],
    });
    // مبل رو به دیوار پشتی
    sofaParts(cx, cz + fd * 0.32, Math.min(fw * 0.72, 2.2), 0.86, 0.44).forEach(p => parts.push(p));
    // میز جلو مبل
    tableParts(cx, cz - fd * 0.06, 1.1, 0.6, 0.40).forEach(p => parts.push(p));
    // دو صندلی روبه‌رو
    chairParts(cx - 0.85, cz - fd * 0.34).forEach(p => parts.push(p));
    chairParts(cx + 0.85, cz - fd * 0.34).forEach(p => parts.push(p));
    // چراغ رومیزی کنار
    cylinderParts(cx - fw / 2 + 0.2, cz + fd * 0.4, 0.44, 0.52, 0.12, 8).forEach(p => parts.push(Object.assign({ color: [246, 240, 226] }, p)));
    return parts;
  }

  /* --- درخت: تنه + سه لایهٔ برگ (استوانه‌های پهن) --- */
  function treeParts(cx, cz, h, r) {
    const parts = [];
    cylinderParts(cx, cz, 0, h * 0.55, 0.055, 6).forEach(p => parts.push(Object.assign({ color: [104, 84, 62] }, p)));
    const layers = [
      { y: h * 0.42, r: r, hh: h * 0.26 },
      { y: h * 0.60, r: r * 0.82, hh: h * 0.24 },
      { y: h * 0.76, r: r * 0.58, hh: h * 0.22 },
    ];
    layers.forEach(l => {
      cylinderParts(cx, cz, l.y, l.y + l.hh, l.r, 9).forEach(p => parts.push(Object.assign({ material: 'plant', color: [76, 106, 66] }, p)));
    });
    return parts;
  }

  /* --- باغچه: جعبهٔ سنگی + خاک + بوته --- */
  function planterParts(cx, cz, w, d, h) {
    const parts = [];
    boxParts(cx - w / 2, cx + w / 2, 0, h, cz - d / 2, cz + d / 2, { top: true }).forEach(p => parts.push(Object.assign({ color: [206, 198, 186] }, p)));
    parts.push({
      quad: [[cx - w / 2 + 0.05, h, cz - d / 2 + 0.05], [cx + w / 2 - 0.05, h, cz - d / 2 + 0.05], [cx + w / 2 - 0.05, h, cz + d / 2 - 0.05], [cx - w / 2 + 0.05, h, cz + d / 2 - 0.05]],
      normal: [0, 1, 0], color: [86, 68, 52],
    });
    // سه بوته
    for (let i = 0; i < 3; i++) {
      const bx = cx - w * 0.28 + i * w * 0.28;
      cylinderParts(bx, cz, h, h + 0.20 + (i % 2) * 0.08, 0.16, 7).forEach(p => parts.push(Object.assign({ material: 'plant', color: [84, 116, 72] }, p)));
    }
    return parts;
  }

  /* --- ساخت گروه‌های اجسام بر اساس تنظیم کاربر --- */
  /* کادر افقی یک مجموعه وجه — برای صورت‌سایه و برای قاب‌بندی نما */
  function facesBounds(parts) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    (parts || []).forEach(p => (p.quad || []).forEach(v => {
      if (v[0] < x0) x0 = v[0];
      if (v[0] > x1) x1 = v[0];
      if (v[2] < z0) z0 = v[2];
      if (v[2] > z1) z1 = v[2];
    }));
    if (x0 > x1) return null;
    return { x0, x1, z0, z1 };
  }

  function sceneObjects(kind, dims, poolRect, opts) {
    const o = opts || {};
    const out = [];
    const W = dims.W, L = dims.L;
    const add = (name, parts, extra) => {
      if (!parts || !parts.length) return;
      const e = extra || {};
      out.push(Object.assign({
        name: name, parts: parts, shadow: 0.5,
        bounds: e.bounds || facesBounds(parts),
      }, e));
    };

    if (kind === 'pool') {
      const r = poolRect;
      if (o.ladder !== false && r) add('ladder', ladderParts({ rect: r }, 'right'), { material: 'metal', shadow: 0.2 });
      if (o.furniture !== false && r) {
        /* مبلمان باید هم بیرون از استخر و هم داخل کادر دوربین باشد.
         * دوربین نزدیک دیوار جلویی می‌ایستد، پس فقط تا z ≈ 1.2 متر
         * جلوتر از آن چیزی دیده می‌شود. قبلاً مبل گذاشته شده بود در
         * z منفی که عملاً بیرون از تصویر می‌افتاد. */
        const sideX = -W / 2 + 0.95;
        const sofaZ = Math.max(1.5, Math.min(r.z0 - 1.1, 2.6));
        add('sofa', sofaParts(sideX, sofaZ, 2.0, 0.8, 0.44), { shadow: 0.5 });
        add('table', tableParts(sideX + 0.1, sofaZ - 1.25, 1.0, 0.55, 0.36), { shadow: 0.35 });
        // یک صندلی روبه‌روی مبل، نه چسبیده به دیوار
        add('chair1', chairParts(Math.min(W / 2 - 0.8, sideX + 1.9), sofaZ - 0.2), { shadow: 0.3 });
        add('planter', planterParts(W / 2 - 0.85, Math.max(1.4, r.z0 - 1.0), 0.9, 0.7, 0.42), { shadow: 0.4 });
      }
    } else if (kind === 'bath') {
      /* اثاثیه روی دیوار کناری چیده می‌شود ولی نزدیک جلوی صحنه، تا در
       * کادر دوربین باشد. K = ضریب فشردگی به سمت مرکز. */
      add('bathroom', bathroomParts(-W / 2 + 0.05, Math.min(1.9, L * 0.42), 'left'), { shadow: 0.45 });
    } else if (kind === 'kitchen') {
      add('kitchen', kitchenParts(-W / 2 + 0.05, Math.min(2.1, L * 0.46), 'left', Math.min(L * 0.55, 3.0)), { shadow: 0.5 });
    } else if (kind === 'living') {
      add('living', livingParts(0, L * 0.55, dims), { shadow: 0.45 });
    } else if (kind === 'yard') {
      const n = o.treeCount == null ? 4 : o.treeCount;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + 0.6;
        const tx = Math.cos(ang) * (W * 0.32);
        const tz = L * 0.55 + Math.sin(ang) * (L * 0.30);
        add('tree' + i, treeParts(tx, tz, 2.4 + (i % 3) * 0.5, 0.75 + (i % 2) * 0.18), { shadow: 0.45 });
      }
      add('planter1', planterParts(-W * 0.30, L * 0.18, 1.6, 0.6, 0.4), { shadow: 0.35 });
      add('planter2', planterParts(W * 0.30, L * 0.18, 1.6, 0.6, 0.4), { shadow: 0.35 });
    } else if (kind === 'parking') {
      // خط‌کشی پارکینگ: دو نوار روشن روی کف
      const stripes = [];
      [-1.1, 1.1].forEach(x => {
        stripes.push({
          quad: [[x - 0.06, 0.012, L * 0.15], [x + 0.06, 0.012, L * 0.15], [x + 0.06, 0.012, L * 0.9], [x - 0.06, 0.012, L * 0.9]],
          normal: [0, 1, 0], color: [236, 234, 226],
        });
      });
      add('stripes', stripes, { shadow: 0.05 });
      /* یک ستون و یک گلدان، تا پارکینگ «خط روی زمین» نباشد */
      add('column', cylinderParts(-W * 0.40, L * 0.22, 0, 2.6, 0.18, 8), { shadow: 0.4 });
      add('planter', planterParts(W * 0.38, L * 0.2, 0.8, 0.6, 0.4), { shadow: 0.3 });
    }
    return out;
  }

  /* ===== نمای ساختمان (v2.28) =====
   * کاربر می‌خواهد: «یک نما برای ورودی ساختمان، فقط با در و پنجره، و
   * بشود دور در و پنجره‌ها نسبت به ابعاد کاشی قاب گرفت، و بقیهٔ نما را
   * هر ردیف یا یک‌جا یک طرح زد.»
   *
   * واحد نما: کاشیِ همان طرح. سه حالت قاب که همه به «تعداد کاشی» حساب
   * می‌شوند تا با ابعاد واقعی کاشی جور در بیاید:
   *   none  → بدون قاب، نما یک‌دست
   *   one   → قاب به پهنای یک کاشی دور هر بازشو
   *   two   → قاب به پهنای دو کاشی (دو ردیف کاشیِ عمودی)
   *
   * هیچ‌کدام از این‌ها «تقریبی» نیست: همه از ابعاد کاشی (cm) حساب
   * می‌شود، پس اگر کاشی ۳۰×۶۰ باشد و کاربر «دو کاشی» بخواهد، قاب
   * دقیقاً ۶۰ سانتی‌متر می‌شود.
   */
  function facadeOpenings(cfg, dims) {
    const W = dims.W, H = dims.H;
    const out = [];
    const door = cfg.door === false ? null : {
      kind: 'door',
      x0: (cfg.doorX == null ? 0 : cfg.doorX) - (cfg.doorW || 1.2) / 2,
      x1: (cfg.doorX == null ? 0 : cfg.doorX) + (cfg.doorW || 1.2) / 2,
      y0: 0,
      y1: cfg.doorH || 2.4,
    };
    if (door) out.push(door);

    /* پنجره‌ها: یا فهرست دستی، یا از «تعداد طبقه × تعداد در هر طبقه»
     * ساخته می‌شوند. حالت دوم همان چیزی است که کاربر می‌خواهد:
     * یک عدد را عوض کند و کل نما دوباره بچیند. */
    let wins = Array.isArray(cfg.windows) ? cfg.windows : null;
    if (!wins) {
      const floors = Math.max(1, Math.min(6, cfg.floors || 1));
      const per = Math.max(0, Math.min(5, cfg.perFloor == null ? 2 : cfg.perFloor));
      wins = [];
      if (per > 0) {
        const ww = cfg.winW || 1.5, wh = cfg.winH || 1.4;
        /* ستون‌ها باید به اندازهٔ کافی از هم دور باشند، وگرنه قاب
         * پنجره‌های مجاور به هم جوش می‌خورد و یک قاب بزرگ بی‌معنی
         * می‌سازد (دیده شد در نما با قاب «یک کاشی»). */
        const fwNeed = frameWidth(cfg, cfg.tileWcm || 60);
        const gapNeed = ww + 2 * fwNeed + 0.35;
        const usableMax = Math.min(W * 0.88, 14);
        const usable = per > 1 ? Math.min(usableMax, gapNeed * per) : 0;
        const step = per > 1 ? usable / per : 0;
        /* طبقهٔ همکف باید در را در خود جا بدهد، پس بلندتر است. اگر کل
         * ارتفاع به یک طبقهٔ همکفِ بلندتر از بقیه برسد، بقیه فشرده
         * می‌شوند — ولی هیچ‌وقت ردیف‌ها روی هم نمی‌افتند. */
        const doorH = cfg.door === false ? 0 : (cfg.doorH || 2.4);
        const need0 = doorH > 0 ? doorH + wh + 0.75 : wh + 1.2;
        const h0 = floors > 1 ? Math.min(H * 0.62, Math.max(H / floors, need0)) : H;
        const rest = floors > 1 ? (H - h0) / (floors - 1) : 0;
        const clampC = (y) => Math.max(wh / 2 + 0.25, Math.min(H - wh / 2 - 0.35, y));
        for (let f = 0; f < floors; f++) {
          /* f=۰ پایین‌ترین طبقه */
          const yc = f === 0 ? h0 / 2 : h0 + (f - 0.5) * rest;
          for (let i = 0; i < per; i++) {
            const x = per === 1 ? (cfg.doorX || 0)
              : -usable / 2 + step * (i + 0.5);
            /* پنجرهٔ همکف باید با در (+قاب در) تلاقی نکند؛ نه فقط
             * پنجرهٔ وسط — در حالت دو پنجره، ستون چپ و راست هم
             * می‌تواند به در برسد. */
            if (f === 0 && doorH > 0) {
              const doorHalf = (cfg.doorW || 1.2) / 2 + fwNeed + 0.12;
              if (Math.abs(x) < doorHalf + ww / 2) continue;
            }
            wins.push({ x: x, y: clampC(yc), w: ww, h: wh });
          }
        }
      }
    }
    wins.forEach(w => {
      out.push({
        kind: 'window',
        x0: w.x - (w.w || 1.4) / 2,
        x1: w.x + (w.w || 1.4) / 2,
        y0: w.y - (w.h || 1.3) / 2,
        y1: w.y + (w.h || 1.3) / 2,
      });
    });
    // محدود به کادر نما
    return out.map(o => ({
      kind: o.kind,
      x0: Math.max(-W / 2, o.x0), x1: Math.min(W / 2, o.x1),
      y0: Math.max(0, o.y0), y1: Math.min(H, o.y1),
    })).filter(o => o.x1 > o.x0 + 0.01 && o.y1 > o.y0 + 0.01);
  }

  /* پهنای قاب بر حسب متر، از ابعاد کاشی */
  function frameWidth(cfg, tileWcm) {
    const mode = cfg.frame || 'half';
    const tw = (tileWcm || 60) / 100;
    if (mode === 'none') return 0;
    if (mode === 'two') return tw * 2;
    if (mode === 'half') return tw * 0.5;
    return tw;
  }

  /* آیا نقطهٔ (x,y) داخل یک بازشو یا حلقهٔ قاب دورش است؟
   *
   * اینجا یک جزئیات مهم است: قاب باید فقط «حلقهٔ» دور بازشو باشد، نه
   * یک مستطیل بزرگ‌تر. اگر شرط را y±fw بنویسیم، برای دری که از کف
   * شروع می‌شود ناحیهٔ قاب تا y = doorH + fw بالا می‌رود و روی پنجرهٔ
   * طبقهٔ همکف می‌افتد — نتیجه این بود که قاب تقریباً کل نما را
   * می‌پوشاند و دیوار کاشی‌شده فقط چند نوار باریک می‌شد. */
  function inOpening(o, x, y, fw) {
    if (x < o.x0 - fw || x > o.x1 + fw) return false;
    /* لبهٔ پایین برای دری که روی کف است، پایین‌تر از کف نمی‌رود */
    if (y < Math.max(0, o.y0 - fw) || y > o.y1 + fw) return false;
    /* فاصلهٔ «مربعی» (چبیشف) تا بازشو: قاب گوشهٔ تیز می‌گیرد، نه
     * گوشهٔ گرد. فاصلهٔ اقلیدسی قاب را مثل هاله دور پنجره می‌پیچید. */
    const dx = Math.max(0, o.x0 - x, x - o.x1);
    const dy = Math.max(0, o.y0 - y, y - o.y1);
    return Math.max(dx, dy) <= fw;
  }
  function inHole(o, x, y) {
    return x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1;
  }

  /* نما: یک دیوار رو به دوربین در z = 0 با سوراخ‌های مجازی.
   * به‌جای سوراخ واقعی (که مثل استخر باید دیوار را تکه‌تکه کند)،
   * در/پنجره را با شیشه و چارچوب می‌کشیم و کاشیِ دیوار را داخل بازشو
   * نمی‌اندازیم. همان نتیجه، بدون هندسهٔ پیچیده. */
  /* رنگ قاب بر اساس حالت انتخابی */
  const FRAME_COLORS = {
    flush: [186, 179, 167],     // هم‌رنگ سنگ روشن
    raised: [168, 159, 146],    // سنگ روشن، برجسته
    light: [236, 229, 213],     // ترکِ نور: نوار روشن
    recess: [150, 143, 132],    // قاب فرورفته
    wood: [110, 79, 54],        // چوب گردویی
  };

  function facadeFaces(cfg, dims, tiles) {
    const W = dims.W, H = dims.H;
    const x0 = -W / 2, x1 = W / 2;
    const openings = facadeOpenings(cfg, dims);
    const tileW = (tiles && tiles.wall && tiles.wall.tileWcm) || cfg.tileWcm || 60;
    const fw = frameWidth(cfg, tileW);
    const faces = [];
    const style = cfg.frameStyle || 'raised';

    /* زمین جلوی نما. بدون آن نما روی هوا ایستاده و تصویر شبیه یک
     * کاغذ دیواری شناور است. کاشی زمین از خود کاربر می‌آید. */
    const groundDepth = cfg.groundDepth == null ? 14 : cfg.groundDepth;
    if (groundDepth > 0) {
      faces.push({
        id: 'ground', n: [0, 1, 0], zOrder: -1,
        quad: [[x0 - 6, -0.02, 0], [x1 + 6, -0.02, 0], [x1 + 6, -0.02, groundDepth], [x0 - 6, -0.02, groundDepth]],
        uvOf: (p) => [p[0], -p[2]],
        tex: (tiles && tiles.floor && tiles.floor.tex) || null,
        gloss: 0.12, grout: 0.004,
        groutColor: [150, 146, 138],
        color: [176, 172, 164],
      });
    }

    /* پلکان ورودی: سه پله رو به دوربین. بدون آن، در ورودی مثل یک
     * نقاشی روی دیوار است، نه یک ورودی واقعی. */
    const stepN = cfg.steps === false ? 0 : 3;
    for (let i = 0; i < stepN; i++) {
      const y1 = (i + 1) * 0.16, y0 = y1 - 0.16;
      const hw = Math.max(0.9, (cfg.doorW || 1.2) / 2 + 0.55) + i * 0.32;
      const z1 = 0.30 + i * 0.30, z0 = z1 - 0.30;
      /* وجه بالایی پله */
      faces.push({
        id: 'step' + i, n: [0, 1, 0], zOrder: 1.5 - i * 0.01,
        quad: [[-hw, y1, z0], [hw, y1, z0], [hw, y1, z1], [-hw, y1, z1]],
        color: [214, 208, 197], gloss: 0.12, grout: 0.02,
      });
      /* پیشانی پله */
      faces.push({
        id: 'stepriser' + i, n: [0, 0, 1],
        quad: [[-hw, y0, z0], [hw, y0, z0], [hw, y1, z0], [-hw, y1, z0]],
        color: [200, 194, 183], gloss: 0.1,
      });
    }

    /* دیوار نما: یک چهارگوش بزرگ. در رنگ‌آمیزی، داخل بازشوها و قاب‌ها
     * کاشی نمی‌گیرد (تابع facadePointRole بالا). */
    faces.push({
      id: 'facade',
      n: [0, 0, -1],
      quad: [[x0, 0, 0], [x1, 0, 0], [x1, H, 0], [x0, H, 0]],
      uvOf: (p) => [p[0] - x0, H - p[1]],
      tex: (tiles && tiles.wall && tiles.wall.tex) || null,
      /* رنگ پایه: بدون آن، دیوار بدون بافت (یا با tex تهی) سیاه می‌شود
       * چون baseColor از face.color می‌آید و null بود. */
      color: [228, 222, 210],
      gloss: 0.22, grout: 0.003,
      groutColor: (tiles && tiles.wall && tiles.wall.groutColor) || [196, 190, 182],
      frame: { width: fw, openings: openings, mode: cfg.frame || 'one' },
      frameStyle: style,
      frameColor: FRAME_COLORS[style] || FRAME_COLORS.raised,
      frameLeft: x0, frameBottom: 0, frameW: W, frameH: H,
      rowMode: cfg.rowMode || 'single',
    });

    openings.forEach(o => {
      /* شیشه: کمی عقب‌تر از دیوار تا قاب در جلویش دیده شود */
      /* شیشه عقب‌تر از دیوار است، وگرنه با آن همین صفحه می‌شود و
       * z-fighting راه‌راه تولید می‌کند. */
      const glassZ = style === 'recess' ? -0.16 : -0.07;
      faces.push({
        id: 'glass-' + o.kind,
        n: [0, 0, -1],
        quad: [[o.x0, o.y0, glassZ], [o.x1, o.y0, glassZ], [o.x1, o.y1, glassZ], [o.x0, o.y1, glassZ]],
        material: 'glass', alpha: o.kind === 'door' ? 0.22 : 0.28, glassBack: true,
        color: [238, 244, 248], gloss: 0.9, noShadow: true,
      });

      /* چارچوب فلزی: چهار نوار. ضخامت واقعی دارد (عمق ۴ سانتی) تا
       * در نگاه نزدیک «خط» نباشد. */
      const t = 0.04;
      const bar = (qa, qb) => {
        const dz = 0.04;
        const a = qa, b = qb;
        faces.push({ id: 'frame-' + o.kind, n: [0, 0, -1], quad: a, material: 'metal', color: [66, 68, 72], gloss: 0.55 });
        faces.push({ id: 'frame-side', n: [0, 0, -1], zOrder: 0, quad: b, material: 'metal', color: [48, 50, 54], gloss: 0.4 });
      };
      const zin = glassZ + 0.035;
      /* پایین و بالا */
      faces.push({ id: 'frame-' + o.kind, n: [0, 0, -1], quad: [[o.x0 - t, o.y0 - t, zin], [o.x1 + t, o.y0 - t, zin], [o.x1 + t, o.y0, zin], [o.x0 - t, o.y0, zin]], material: 'metal', color: [58, 60, 64], gloss: 0.55 });
      faces.push({ id: 'frame-' + o.kind, n: [0, 0, -1], quad: [[o.x0 - t, o.y1, zin], [o.x1 + t, o.y1, zin], [o.x1 + t, o.y1 + t, zin], [o.x0 - t, o.y1 + t, zin]], material: 'metal', color: [58, 60, 64], gloss: 0.55 });
      /* چپ و راست */
      faces.push({ id: 'frame-' + o.kind, n: [0, 0, -1], quad: [[o.x0 - t, o.y0, zin], [o.x0, o.y0, zin], [o.x0, o.y1, zin], [o.x0 - t, o.y1, zin]], material: 'metal', color: [58, 60, 64], gloss: 0.55 });
      faces.push({ id: 'frame-' + o.kind, n: [0, 0, -1], quad: [[o.x1, o.y0, zin], [o.x1 + t, o.y0, zin], [o.x1 + t, o.y1, zin], [o.x1, o.y1, zin]], material: 'metal', color: [58, 60, 64], gloss: 0.55 });

      /* پنجرهٔ دولنگه: یک تقسیم‌کنندهٔ عمودی در وسط */
      if (cfg.mullions !== false) {
        const mx = (o.x0 + o.x1) / 2;
        faces.push({ id: 'mullion', n: [0, 0, -1], quad: [[mx - 0.022, o.y0, zin + 0.012], [mx + 0.022, o.y0, zin + 0.012], [mx + 0.022, o.y1, zin + 0.012], [mx - 0.022, o.y1, zin + 0.012]], material: 'metal', color: [84, 86, 90], gloss: 0.5 });
        /* افقی هم برای پنجره‌های بلند */
        if (o.kind === 'window' && (o.y1 - o.y0) > 1.7) {
          const my = (o.y0 + o.y1) / 2;
          faces.push({ id: 'mullion', n: [0, 0, -1], quad: [[o.x0, my - 0.022, zin + 0.012], [o.x1, my - 0.022, zin + 0.012], [o.x1, my + 0.022, zin + 0.012], [o.x0, my + 0.022, zin + 0.012]], material: 'metal', color: [84, 86, 90], gloss: 0.5 });
        }
      }

      /* در: دستگیرهٔ فلزی + یک قاب چوبی تیره دور در */
      if (o.kind === 'door') {
        const hz = glassZ + 0.09;
        const hx = o.x1 - Math.min(0.22, (o.x1 - o.x0) * 0.18);
        faces.push({ id: 'handle', n: [0, 0, -1], quad: [[hx - 0.05, 1.02, hz], [hx + 0.05, 1.02, hz], [hx + 0.05, 1.10, hz], [hx - 0.05, 1.10, hz]], material: 'metal', color: [198, 176, 132], gloss: 0.8 });
      }
    });

    /* ستون گوشه: نما را «حجم» می‌کند، نه یک کاغذ دیواری. */
    if (cfg.corners !== false) {
      const cw = 0.22;
      [[-W / 2 - cw * 0.5, -1], [W / 2 + cw * 0.5, 1]].forEach(([cx, sgn]) => {
        const q = (zz) => [[cx - cw, 0, zz], [cx + cw, 0, zz], [cx + cw, H, zz], [cx - cw, H, zz]];
        faces.push({ id: 'pier', n: [0, 0, -1], quad: q(0.02), color: [208, 202, 191], gloss: 0.16, grout: 0.012 });
        faces.push({ id: 'pierside', n: [sgn, 0, 0], quad: sgn < 0
          ? [[cx - cw, 0, 0.02], [cx - cw, 0, 0.34], [cx - cw, H, 0.34], [cx - cw, H, 0.02]]
          : [[cx + cw, 0, 0.34], [cx + cw, 0, 0.02], [cx + cw, H, 0.02], [cx + cw, H, 0.34]],
          color: [190, 184, 173], gloss: 0.14 });
      });
    }

    /* قرنیز بالای نما: خط اُفقی که نما را تمام می‌کند */
    if (cfg.cornice !== false) {
      const ch = 0.30;
      faces.push({ id: 'cornice', n: [0, 0, -1], quad: [[x0 - 0.26, H - ch, 0.34], [x1 + 0.26, H - ch, 0.34], [x1 + 0.26, H, 0.34], [x0 - 0.26, H, 0.34]], color: [222, 216, 205], gloss: 0.2, grout: 0.02 });
      faces.push({ id: 'cornicetop', n: [0, 1, 0], quad: [[x0 - 0.26, H, 0.34], [x1 + 0.26, H, 0.34], [x1 + 0.26, H, -0.02], [x0 - 0.26, H, -0.02]], color: [236, 231, 221], gloss: 0.25 });
      faces.push({ id: 'corniceunder', n: [0, -1, 0], quad: [[x0 - 0.26, H - ch, -0.02], [x1 + 0.26, H - ch, -0.02], [x1 + 0.26, H - ch, 0.34], [x0 - 0.26, H - ch, 0.34]], color: [150, 145, 136], gloss: 0.1 });
    }

    return { faces, openings, frameWidth: fw, frameStyle: style };
  }

  /* دوربین نما: خودش عقب می‌ایستد تا کل نما در کادر باشد.
   * اگر ارتفاع در یا تعداد طبقه عوض شود، دوربین هم جابه‌جا می‌شود —
   * کاربر نباید دستی عقب برود تا نما کامل دیده شود. */
  function facadeCam(dims, cfg, aspect, fovDeg) {
    const W = dims.W, H = dims.H;
    const fov = (fovDeg || 46) * DEG;
    const aspectK = aspect || 1.5;
    /* نیم‌سطح عمودی که باید جا شود = H/2 + حاشیه */
    const needV = (H / 2) * 1.18;
    const needH = (W / 2) * 1.12 / aspectK;
    const half = Math.max(needV, needH);
    const dist = half / Math.tan(fov / 2);
    /* نما با ستون و قرنیز کمی پهن‌تر است */
    const z = -(dist + 1.2);
    const targetY = H * 0.46;
    /* کمی از پایین نگاه می‌کنیم تا پلکان ورودی دیده شود */
    const pitch = Math.atan2(targetY - 1.6, -z);
    return {
      pos: [0, 1.62, z], yaw: 0,
      pitch: pitch,
      fov: fov,
    };
  }

  /* آیا این نقطه از نما باید کاشی بگیرد؟
   * خروجی: { tile, kind:'wall'|'opening'|'frame', side, t, depth }
   *   side  → کدام لبهٔ قاب است (top/bottom/left/right)
   *   t     → ۰ روی لبهٔ داخلی، ۱ روی لبهٔ بیرونی قاب
   *   depth → ۰ تا ۱، برای حالت «قاب برجسته» (هرچه نزدیک‌تر به
   *           بازشو، برجسته‌تر) */
  function facadePointRole(x, y, frame, openings) {
    const fw = (frame && (frame.width != null ? frame.width : frame)) || 0;
    /* فراخوان‌ها دو شکل دارند: (frame) یا (frame, openings). اگر
     * فهرست بازشوها داده نشود از خود frame برداشته می‌شود — وگرنه
     * حلقه روی undefined می‌شکست و تصویر سیاه می‌شد. */
    const ops = openings || (frame && frame.openings) || [];
    if (!fw || !ops.length) return { tile: true, kind: 'wall' };
    for (const o of ops) {
      if (inHole(o, x, y)) return { tile: false, kind: 'opening' };
      if (fw > 0 && inOpening(o, x, y, fw)) {
        /* فاصله تا نزدیک‌ترین لبهٔ بازشو، روی محورهای x و y */
        const dx = Math.min(Math.abs(x - o.x0), Math.abs(x - o.x1));
        const dy = Math.min(Math.abs(y - o.y0), Math.abs(y - o.y1));
        const insideX = x > o.x0 && x < o.x1;
        const insideY = y > o.y0 && y < o.y1;
        let side = null, t = 1;
        if (insideX && !insideY) { side = y > o.y1 ? 'top' : 'bottom'; t = dy / fw; }
        else if (insideY && !insideX) { side = x > o.x1 ? 'right' : 'left'; t = dx / fw; }
        else {
          side = (dy < dx ? (y > o.y1 ? 'top' : 'bottom') : (x > o.x1 ? 'right' : 'left'));
          t = Math.min(dx, dy) / fw;
        }
        /* جهت نرم از نزدیک‌ترین نقطهٔ بازشو: روی گوشه‌ها هم پیوسته
         * است، برخلاف side که روی قطر می‌پرید و نوار مورّب می‌ساخت. */
        const cx = Math.max(o.x0, Math.min(o.x1, x));
        const cy = Math.max(o.y0, Math.min(o.y1, y));
        const ox = x - cx, oy = y - cy;
        const ol = Math.hypot(ox, oy) || 1;
        const depth = 1 - Math.min(1, t);   // نزدیک بازشو = برجسته‌تر
        return { tile: false, kind: 'frame', side: side, t: t, depth: depth, nx: ox / ol, ny: oy / ol };
      }
    }
    return { tile: true, kind: 'wall' };
  }

  /* ---------- رندر ----------
   * scene = { dims, cam, faces:[...], objects:[...], W, H, shadowSoft, exposure }
   */
  function renderRGBA(scene) {
    const W = Math.max(2, Math.floor(scene.W || 640));
    const H = Math.max(2, Math.floor(scene.H || 420));
    const data = new Uint8ClampedArray(W * H * 4);
    const depth = new Float32Array(W * H);
    const dims = scene.dims;
    const cam = Object.assign({}, scene.cam);
    cam.pos = cam.pos || [0, 1.55, 0];
    const basis = camBasis(cam.yaw || 0, cam.pitch || 0);
    const camFull = { pos: cam.pos, fwd: basis.fwd, right: basis.right, up: basis.up };
    const focal = 0.5 * H / Math.tan((cam.fov || 62 * DEG) / 2);
    const exposure = scene.exposure == null ? 1 : scene.exposure;

    /* آسمان: گرادیان گرم */
    for (let y = 0; y < H; y++) {
      const t = y / (H - 1);
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        data[i] = 233 - 58 * t; data[i + 1] = 231 - 56 * t; data[i + 2] = 227 - 54 * t; data[i + 3] = 255;
      }
    }

    const lightDir = norm([-0.45, 0.78, 0.42]);
    /* پنجره روی دیوار چپ: لکهٔ نور روی کف. بردار نور اصلی امتداد همین است. */
    /* پنجره فقط روی دیوار *چپ* است. اگر روی دیوار سمت راست هم
     * اعمال شود یک مستطیل سفید بی‌معنی می‌سازد. */
    const winOn = scene.window !== false;
    const winZ0 = dims.L * 0.28, winZ1 = dims.L * 0.86;
    const winY0 = dims.H * 0.30, winY1 = dims.H * 0.82;
    const winFace = 'left';

    const sh = scene.shadow || null;
    const shSoft = scene.shadowSoft == null ? 1 : scene.shadowSoft;
    const camWorld = cam.pos;

    /* صف وجوه: دیوار/کف + اجسام */
    /* ترتیب: اول دیوار/کف/اجسام، آخر آب. آب با آلفا ترکیب می‌شود و
     * باید روی پیکسل‌هایی بنشیند که قبلاً رنگ گرفته‌اند. */
    const solid = [], water = [];
    (scene.faces || []).forEach(f => (f.water ? water : solid).push({ face: f, obj: null }));
    (scene.objects || []).forEach(o => {
      (o.parts || []).forEach(p => solid.push({ face: p, obj: o }));
    });
    const faces = solid.concat(water);

    faces.forEach(entry => {
      const face = entry.face;
      const obj = entry.obj;
      const tex = face.tex || null;
      const gloss = (obj && obj.gloss != null ? obj.gloss : (face.gloss == null ? 0.2 : face.gloss));
      const groutPx = face.grout == null ? 0.002 : face.grout;
      const groutCol = face.groutColor || [188, 184, 176];
      const bevel = face.bevel == null ? 0.006 : face.bevel;
      const baseColor = (obj && obj.color) || face.color || [236, 233, 227];
      const quad = face.quad;
      const nIn = face.normal || face.n;

      /* مثلث‌بندی فن (۰-۱-۲، ۰-۲-۳ …) برای هر n-ضلعی */
      const poly = quad.map((p, k) => {
        const c = toCamera(p, camFull);
        let uv = [0, 0];
        if (face.uvOf) uv = face.uvOf(p);
        else if (face.uv) uv = face.uv[k] || [0, 0];
        else {
          /* UV خودکار از دو محور بزرگ‌تر (برای مبلمان) */
          const nx = Math.abs(nIn[0]), ny = Math.abs(nIn[1]), nz = Math.abs(nIn[2]);
          if (ny >= nx && ny >= nz) uv = [p[0], p[2]];
          else if (nx >= nz) uv = [p[2], p[1]];
          else uv = [p[0], p[1]];
        }
        return { x: c[0], y: c[1], z: c[2], u: uv[0], v: uv[1], wx: p[0], wy: p[1], wz: p[2] };
      });

      if (poly.every(v => v.z < NEAR)) return;
      const vis = poly.some(v => v.z < NEAR) ? clipNear(poly) : poly;
      if (vis.length < 3) return;

      const scr = vis.map(v => ({
        x: W / 2 + (v.x / v.z) * focal,
        y: H / 2 - (v.y / v.z) * focal,
        iz: 1 / v.z,
        uz: v.u * (1 / v.z), vz: v.v * (1 / v.z),
        wxz: v.wx * (1 / v.z), wyz: v.wy * (1 / v.z), wzz: v.wz * (1 / v.z),
      }));

      for (let f = 1; f + 1 < scr.length; f++) {
        raster(scr[0], scr[f], scr[f + 1]);
      }

      function raster(a, b, c) {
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
            /* تابع لبه = ۲×مساحت؛ پس وزنِ رأسِ سوم است، نه رأس مقابل. */
            const e0 = ((b.x - a.x) * (yc - a.y) - (b.y - a.y) * (xc - a.x)) * s; // λc
            const e1 = ((c.x - b.x) * (yc - b.y) - (c.y - b.y) * (xc - b.x)) * s; // λa
            const e2 = ((a.x - c.x) * (yc - c.y) - (a.y - c.y) * (xc - c.x)) * s; // λb
            if (e0 < 0 || e1 < 0 || e2 < 0) continue;
            const sum = e0 + e1 + e2;
            if (sum <= 0) continue;
            const l2 = e0 / sum, l0 = e1 / sum, l1 = e2 / sum;

            const iz = l0 * a.iz + l1 * b.iz + l2 * c.iz;
            if (iz <= 0) continue;
            const di = py * W + px;
            /* z-buffer با 1/z: بزرگ‌تر = نزدیک‌تر. تساوی → اولی می‌ماند
             * (پایدار، تا نتیجه بین اجراها یکی باشد). */
            if (iz <= depth[di]) continue;
            const zinv = 1 / iz;
            const wx = (l0 * a.wxz + l1 * b.wxz + l2 * c.wxz) * zinv;
            const wy = (l0 * a.wyz + l1 * b.wyz + l2 * c.wyz) * zinv;
            const wz = (l0 * a.wzz + l1 * b.wzz + l2 * c.wzz) * zinv;

            /* پنجره: اگر از دیوار چپ رد شود، آسمان دیده می‌شود نه آجر */
            if (winOn && face.id === winFace && wy > winY0 && wy < winY1 && wz > winZ0 && wz < winZ1) {
              const g = clamp((wy - winY0) / (winY1 - winY0), 0, 1);
              data[di * 4] = 240 + 10 * g; data[di * 4 + 1] = 243 + 8 * g; data[di * 4 + 2] = 236 + 14 * g; data[di * 4 + 3] = 255;
              depth[di] = iz;
              continue;
            }

            let u = (l0 * a.uz + l1 * b.uz + l2 * c.uz) * zinv;
            let v = (l0 * a.vz + l1 * b.vz + l2 * c.vz) * zinv;

            /* بندکشی */
            let inGrout = false;
            let dEdge = 1e9, duEdge = 1e9, dvEdge = 1e9, fu = 0.5, fv = 0.5;
            if (tex) {
              const tl = tileLocal(tex, u, v);
              const spanU = tex.spanU || 0.6, spanV = tex.spanV || 1.2;
              const texW = tex.w || 256, texH = tex.h || 256;
              const groutU = Math.max(0.9 / texW, (groutPx / 2) / spanU);
              const groutV = Math.max(0.9 / texH, (groutPx / 2) / spanV);
              fu = tl.fu; fv = tl.fv;
              inGrout = (fu < groutU || fu > 1 - groutU || fv < groutV || fv > 1 - groutV);
              duEdge = Math.min(fu, 1 - fu) * spanU;
              dvEdge = Math.min(fv, 1 - fv) * spanV;
              dEdge = Math.min(duEdge, dvEdge);
            }

            let rgb;
            if (inGrout) rgb = groutCol;
            else if (tex) rgb = texSample(tex, u, v);
            else rgb = face.color || baseColor;

            /* پخ لبه */
            let bevelK = 1;
            if (!inGrout && tex && bevel > 0 && dEdge < groutPx / 2 + bevel) {
              const t = (dEdge - groutPx / 2) / bevel;
              const up = duEdge < dvEdge ? (fu < 0.5 ? 1 : -1) : (fv < 0.5 ? 1 : -1);
              bevelK = 1 + 0.16 * (1 - t) * up;
            }

            /* سایه: محیطی + صورت‌سایهٔ مبلمان.
             * سایه فقط روی کف و دیوارها می‌افتد، نه روی خود مبلمان
             * (اجسام رنگ خودشان را دارند و سایه‌شان جدا حساب می‌شود). */
            const aoF = aoAt(wx, wy, wz, dims);
            let shadowK = 1;
            if (sh && !obj && wy < dims.H * 0.98) {
              const sx = wx + lightDir[0] * (wy / Math.max(0.2, lightDir[1])) * 0.35;
              const szz = wz - lightDir[2] * (wy / Math.max(0.2, lightDir[1])) * 0.35;
              shadowK = shadowAt(sh, sx, szz, dims, shSoft);
            }
            const viewDir = norm([camWorld[0] - wx, camWorld[1] - wy, camWorld[2] - wz]);
            const vn = nIn || [0, 1, 0];
            const shd = shade({
              n: vn, light: lightDir, view: viewDir, gloss: gloss, ao: aoF,
              shadow: obj ? 1 : shadowK,
            });

            /* جنس: فلز با بازتاب بالا و رنگ خودش، شیشه با آلفا، گیاه با
             * بافت سبز و سطح زبر. بدون این، لوله و نردبان استیل مثل
             * پلاستیک دیده می‌شوند. */
            let matK = 1, matSpec = shd.spec;
            const mat = (obj && obj.material) || face.material || null;
            if (mat === 'metal') {
              matK = 0.72 + 0.5 * Math.pow(Math.max(0, dot(nIn || [0, 1, 0], lightDir)), 0.6);
              matSpec = Math.min(0.55, shd.spec + 0.22);
            } else if (mat === 'glass') {
              matK = 1.16;
              matSpec = Math.min(0.6, shd.spec + 0.28);
            } else if (mat === 'plant') {
              matK = 0.82 + 0.22 * Math.max(0, (nIn || [0, 1, 0])[1]);
              matSpec = 0.04;
            } else if (mat === 'fabric') {
              matK = 0.94;
              matSpec = 0.01;
            }
            /* نما: داخل بازشوها کاشی نمی‌گیرد، قاب رنگ سنگ/فلز می‌گیرد،
             * و بیرون از خودِ نما (حاشیهٔ آسمان/زمین) هیچ‌چیز کشیده
             * نمی‌شود تا بلوک نما جدا از زمینه دیده شود.
             * اینجا گذاشته شد، نه بالاتر، چون به shd نیاز دارد. */
            if (face.frame) {
              if (wx < face.frameLeft || wx > face.frameLeft + face.frameW
                  || wy < face.frameBottom || wy > face.frameBottom + face.frameH) continue;
              const role = facadePointRole(wx, wy, face.frame, face.frame.openings);
              if (role.kind === 'opening') {
                /* داخل بازشو: کاشی نمی‌گیرد، ولی پیکسل را خالی هم
                 * نمی‌گذاریم. اگر خالی بماند، شیشه روی صفر ترکیب
                 * می‌شود و درز می‌افتد (باگ: در و پنجره‌ها سیاه
                 * می‌شدند). اینجا رنگ داخل ساختمان را می‌نویسیم. */
                const inK = 0.55 * exposure;
                const i4o = di * 4;
                data[i4o] = 62 * inK; data[i4o + 1] = 66 * inK; data[i4o + 2] = 72 * inK; data[i4o + 3] = 255;
                depth[di] = iz * 0.999;   // کمی عقب‌تر از شیشه
                continue;
              }
              if (role.kind === 'frame') {
                /* قاب چهار حالت دارد: تخت، برجسته، ترکِ نور، یا نوار سنگی.
                 * ضخامت (depth) فقط برای برجسته معنی دارد و بر اساس
                 * فاصلهٔ افقی/عمودی از لبهٔ بازشو حساب می‌شود. */
                const fcol = face.frameColor || [96, 94, 92];
                let fk = (face.flat != null ? face.flat : shd.k) * exposure;
                /* نور از بالا می‌آید. به‌جای «کدام لبه»، از نرمال نرمِ
                 * نقطه نسبت به بازشو استفاده می‌کنیم: ny مثبت (بالای
                 * بازشو) روشن، منفی (زیر آن) تیره. روی گوشه‌ها پیوسته
                 * است، پس نوار مورّب نمی‌سازد. */
                const ny = role.ny || 0, nx = role.nx || 0;
                const st = face.frameStyle;
                /* سبک‌ها باید معنای متفاوت بدهند، نه رنگ متفاوت:
                 *   flush  → تخت، فقط کمی روشن‌تر از دیوار
                 *   raised → حجم: لبهٔ رو به بالا روشن، رو به پایین تیره
                 *   recess → فرورفته: لبهٔ بالایی سایه می‌اندازد
                 *   light  → سنگ + یک خط نور باریک روی لبهٔ بیرونی
                 *   wood   → همان حجم، ولی با بافت چوب */
                if (st === 'flush') {
                  fk *= 1.06;
                } else if (st === 'recess') {
                  fk *= 1 - 0.30 * Math.max(0, ny) - 0.12 * Math.max(0, ny) * (1 - (role.t || 0));
                } else if (st === 'light') {
                  /* بدنهٔ قاب سنگی است؛ فقط نوار بیرونی می‌درخشد */
                  const tt0 = role.t || 0;
                  const glow = Math.min(1, Math.max(0, (tt0 - 0.62) / 0.38));
                  fk *= 1.02 + 0.42 * glow;
                } else {
                  /* raised / wood: نور از بالا */
                  fk *= 1 + 0.20 * ny - 0.07 * Math.max(0, -ny);
                }
                /* خط سایهٔ باریک روی لبهٔ بیرونی قاب: قاب را از دیوار
                 * جدا می‌کند و از «هالهٔ» روشن جلوگیری می‌کند. */
                const tt = role.t || 0;
                fk *= 1 - 0.16 * Math.min(1, Math.max(0, (tt - 0.86) / 0.14));
                const i4f = di * 4;
                /* لبهٔ داخلی قاب: یک نوار نازک نور، فقط ۲۲٪ بیرونی */
                const edge = Math.min(1, Math.max(0, 0.22 - tt) / 0.22);
                const lift = 1 + 0.14 * edge;
                data[i4f] = fcol[0] * fk * lift;
                data[i4f + 1] = fcol[1] * fk * lift;
                data[i4f + 2] = fcol[2] * fk * lift;
                data[i4f + 3] = 255;
                depth[di] = iz;
                continue;
              }
            }

            const base = (face.flat != null ? face.flat : shd.k) * bevelK * exposure * matK;
            let cr = rgb[0] * base, cg = rgb[1] * base, cb = rgb[2] * base;
            if (matSpec > 0.002) { cr += 255 * matSpec; cg += 252 * matSpec; cb += 245 * matSpec; }
            const i4 = di * 4;
            /* آب شفاف است: رنگ کفِ زیر آب از قبل آنجا نوشته شده، پس
             * آب را روی آن ترکیب می‌کنیم نه جایگزین. اگر آب اول کشیده
             * شده باشد (از دوربین دورتر)، زیرش پر نشده و همان رنگ آب
             * تنها می‌ماند — به همین دلیل آب همیشه آخر کشیده می‌شود. */
            if (mat === 'glass' || face.glass) {
              const ga = face.alpha == null ? 0.32 : face.alpha;
              /* شیشهٔ نمای ساختمان: نور از پشتش می‌آید (آسمان/داخل
               * روشن)، پس بیشتر «جایگزین» است تا ترکیب. شیشهٔ استخر
               * و بقیه همان ترکیب قبلی را دارند. */
              const base = face.glassBack === true ? 200 : 0;
              data[i4] = (base || data[i4]) * (1 - ga) + cr * ga;
              data[i4 + 1] = (base || data[i4 + 1]) * (1 - ga) + cg * ga;
              data[i4 + 2] = (base || data[i4 + 2]) * (1 - ga) + cb * ga;
              data[i4 + 3] = 255;
            } else if (face.water) {
              const a = face.alpha == null ? 0.62 : face.alpha;
              // موج ملایم: تغییر جزئی روشنایی آب با موقعیت
              const wv = 1 + 0.05 * Math.sin(wx * 6.2 + wz * 4.1) * Math.sin(wz * 3.3 - wx * 2.4);
              const wr = rgb[0] * base * wv, wg = rgb[1] * base * wv, wb = rgb[2] * base * wv;
              data[i4] = data[i4] * (1 - a) + wr * a;
              data[i4 + 1] = data[i4 + 1] * (1 - a) + wg * a;
              data[i4 + 2] = data[i4 + 2] * (1 - a) + wb * a;
              data[i4 + 3] = 255;
            } else {
              data[i4] = cr; data[i4 + 1] = cg; data[i4 + 2] = cb; data[i4 + 3] = 255;
            }
            depth[di] = iz;
          }
        }
      }
    });

    return { data, W, H };
  }

  /* ---------- بازتاب شبه‌آینه‌ای کف ---------- */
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

  /* ---------- صحنه از انتخاب کاربر ---------- */
  /* پریست کاشی از محیط‌های «فضاهای من».
   * pick.tiles = { floor, wall, poolWall, poolFloor, coping, deck } — هر کدام
   * یک آبجکت بافت آماده یا null.
   *
   * چرا این تابع لازم است: کاربر عکس و کاشی را برای محیط‌ها کدگذاری
   * می‌کند (استخر، حیاط، …). اینجا همان انتخاب‌ها بدون دخالت دستی به
   * صحنهٔ سه‌بعدی می‌رسند، پس رندر سه‌بعدی و اتاقِ عکسی یک محصول‌اند.
   */
  function applyTilePreset(pick, tiles) {
    if (!tiles) return pick;
    const out = Object.assign({}, pick);
    const map = {
      floor: 'floor',
      wall: 'wallL',
      poolWall: 'poolWall',
      poolFloor: 'poolFloor',
      coping: 'coping',
      deck: 'deck',
    };
    Object.keys(map).forEach(k => {
      const t = tiles[k];
      if (!t) return;
      if (k === 'wall') {
        out.wallL = t;
        out.wallR = t;
        out.back = t;
      } else {
        out[map[k]] = t;
      }
    });
    return out;
  }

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
        return {
          id: f.id, n: f.n, quad: f.quad, uvOf: f.uvOf,
          tex: null, color: [238, 236, 231], gloss: 0, grout: 0.004,
          groutColor: [230, 228, 223], flat: f.flat * 0.94,
        };
      }
      return {
        id: f.id, n: f.n, quad: f.quad, uvOf: f.uvOf,
        tex: m ? m.tex : null,
        gloss: m ? m.gloss : 0,
        grout: m ? m.grout : 0.002,
        groutColor: m ? m.groutColor : [188, 184, 176],
      };
    });
    /* اگر استخر خواسته شده، کف اتاق سوراخ می‌شود: کفِ اصلی برداشته
     * می‌شود و نوارهای دور استخر جایش می‌آید. */
    let allFaces = faces;
    if (pick.pool) {
      const pf = poolFaces(pick.pool, dims);
      allFaces = faces.filter(f => f.id !== 'floor').concat(pf.faces);
      /* کاشی: دیوارهٔ داخلی و کف استخر کاشی خودشان را دارند؛
       * کف محوطه و لبه هم جدا. اگر چیزی داده نشده، از کف اتاق بردار. */
      const floorSel = pick.floor ? pick.floor.tex : null;
      allFaces = allFaces.map(f => {
        if (f.id === 'poolwall' && pick.poolWall) return Object.assign({}, f, pick.poolWall);
        if (f.id === 'poolfloor' && pick.poolFloor) return Object.assign({}, f, pick.poolFloor);
        if (f.id === 'deck' && pick.deck) return Object.assign({}, f, pick.deck);
        if (f.id === 'coping' && pick.coping) return Object.assign({}, f, pick.coping);
        if (f.id === 'steps' && pick.poolSteps) return Object.assign({}, f, pick.poolSteps);
        if (f.id === 'deck' || f.id === 'coping' || f.id === 'steps') {
          return Object.assign({}, f, { tex: floorSel, gloss: 0.35, grout: 0.003 });
        }
        return f;
      });
      pick._poolRect = pf.rect;
    }
    /* نوع «نما»: دیوار پشتی برداشته می‌شود و نما رو به دوربین ساخته
     * می‌شود. دیوارهای کناری و سقف هم می‌روند تا نما از بیرون دیده شود. */
    let facadeInfo = null;
    if (pick.kind === 'facade') {
      const f = facadeFaces(pick.facade || {}, dims, { wall: pick.wallL || pick.floor });
      allFaces = f.faces;
      facadeInfo = { openings: f.openings, frameWidth: f.frameWidth };
    }
    return {
      dims, cam, faces: allFaces, objects: pick.objects || [],
      shadow: pick.shadow || null, poolRect: pick._poolRect || null,
      facade: facadeInfo, kind: pick.kind || 'room',
      W: size.W, H: size.H,
    };
  }

  return {
    NEAR, DEG,
    camBasis, toCamera, clipNear, roomFaces, defaultCam,
    texSample, tileLocal, shade, aoAt,
    buildShadow, shadowWeightFor, shadowAt, boxParts, poolFaces, sceneObjects, facesBounds, facadeFaces, facadeOpenings, frameWidth, facadePointRole, facadeCam,
    cylinderParts, ladderParts, sofaParts, tableParts, chairParts,
    bathroomParts, kitchenParts, livingParts, treeParts, planterParts,
    renderRGBA, glossReflect, grade, buildScene, applyTilePreset,
    norm, dot, cross, add, sub, mul, len, clamp, lerp, hash2,
  };
});
