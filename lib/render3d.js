/* ===== کاشی‌چین v2.25 — موتور رندر اتاق (خالص، بدون DOM) =====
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
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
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
    const W = dims.W, L = dims.L;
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

  function buildShadow(items, dims) {
    const N = SHADOW_N;
    const buf = new Float32Array(N * N).fill(1);
    const toCell = (x, z) => [
      (x + dims.W / 2) / dims.W * (N - 1),
      1 - z / dims.L * (N - 1),
    ];
    items.forEach(it => {
      const b = it.bounds;   // {x0,x1,z0,z1}
      if (!b) return;
      const a = toCell(b.x0, b.z1), c = toCell(b.x1, b.z0);
      const x0 = Math.max(0, Math.floor(Math.min(a[0], c[0])));
      const x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], c[1])));
      const y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], c[1])));
      const s = it.shadowStrength == null ? 0.55 : it.shadowStrength;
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

            const base = (face.flat != null ? face.flat : shd.k) * bevelK * exposure;
            let cr = rgb[0] * base, cg = rgb[1] * base, cb = rgb[2] * base;
            if (shd.spec > 0.002) { cr += 255 * shd.spec; cg += 252 * shd.spec; cb += 245 * shd.spec; }
            const i4 = di * 4;
            /* آب شفاف است: رنگ کفِ زیر آب از قبل آنجا نوشته شده، پس
             * آب را روی آن ترکیب می‌کنیم نه جایگزین. اگر آب اول کشیده
             * شده باشد (از دوربین دورتر)، زیرش پر نشده و همان رنگ آب
             * تنها می‌ماند — به همین دلیل آب همیشه آخر کشیده می‌شود. */
            if (face.water) {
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
    return {
      dims, cam, faces: allFaces, objects: pick.objects || [],
      shadow: pick.shadow || null, poolRect: pick._poolRect || null,
      W: size.W, H: size.H,
    };
  }

  return {
    NEAR, DEG,
    camBasis, toCamera, clipNear, roomFaces, defaultCam,
    texSample, tileLocal, shade, aoAt,
    buildShadow, shadowAt, boxParts, poolFaces,
    renderRGBA, glossReflect, grade, buildScene, applyTilePreset,
    norm, dot, cross, add, sub, mul, len, clamp, lerp, hash2,
  };
});
