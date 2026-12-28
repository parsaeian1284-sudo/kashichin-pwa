/* ===== هلدینگ سامان v2.11 — فضای زنده: تعویض کاشی روی عکس واقعی =====
 * برای هر فضا ناحیهٔ کف و دیوار به‌صورت چهارگوشه (مختصات ۰..۱ نسبت به عکس)
 * تعریف شده. کاشی انتخابی با هموگرافی پرسپکتیوی درست داخل آن ناحیه کشیده می‌شود،
 * پس پرسپکتیو، بندکشی و آجورگی دقیقاً مثل کف/دیوار واقعی درمی‌آید.
 */
'use strict';

/* --- برچسب‌گذاری فضاها ---
 * quad = [TL, TR, BR, BL] به ترتیب ساعتگرد، مختصات ۰..۱
 * dims: کف = عرض×عمق سانتی‌متر، دیوار = عرض×ارتفاع
 */
const LIVE_SPACES = [
  /* ---- قاعدهٔ سخت که با رندر واقعی سنجیده شده (tools/check_spaces.py) ----
   * چهارگوش کف باید «کاملاً زیر پای همهٔ مبلمان» بیفتد و لبهٔ دورش
   * روی درزِ واقعی کف/دیوار باشد. چرا: هموگرافی هر چهارگوش را به کاشی
   * تبدیل می‌کند؛ اگر بخشی از چهارگوش روی مبل/میز بیفتد، آن مبل رنگ
   * می‌شود و چیدمان عکس خراب به‌نظر می‌رسد. ماسک هم لبهٔ شیء را دقیق
   * نمی‌گیرد (سایه و بازتاب روی کف مانده). پس فضاهایی انتخاب شده‌اند
   * که کفِ خالی‌شان از پای مبلمان تا لبهٔ پایین عکس ادامه دارد.
   * دیوار فقط برای فضاهایی فعال است که ماسک دقیق روی قاب/قفسه/آینه دارند.
   */
  {
    id: 'ls-living-rattan', img: 'tiles/img/ali/spaces/g15.jpg', title: 'پذیرایی با مبل حصیری', room: 'living',
    dims: { W: 420, L: 480, wallH: 270 },
    floor: [[0.000, 0.635], [1.000, 0.585], [1.000, 1.000], [0.000, 1.000]],
    maskF: null,
    wall: null, maskW: null,
  },
  {
    id: 'ls-entry-beige', img: 'tiles/img/ali/spaces/g23.jpg', title: 'ورودی با نیمکت سنگی', room: 'living',
    dims: { W: 340, L: 380, wallH: 260 },
    floor: [[0.000, 0.455], [1.000, 0.405], [1.000, 1.000], [0.000, 1.000]],
    maskF: null,
    wall: null, maskW: null,
  },
  {
    id: 'ls-dining-glossy', img: 'tiles/img/ali/spaces/g20.jpg', title: 'ناهارخوری براق', room: 'living',
    dims: { W: 450, L: 520, wallH: 275 },
    floor: [[0.000, 0.548], [1.000, 0.518], [1.000, 1.000], [0.000, 1.000]],
    maskF: null,
    wall: null, maskW: null,
  },
  {
    id: 'ls-living-rustic', img: 'tiles/img/ali/spaces/g04.jpg', title: 'نشیمن با دیوار بتنی', room: 'living',
    dims: { W: 320, L: 340, wallH: 250 },
    floor: [[0.000, 0.468], [1.000, 0.452], [1.000, 1.000], [0.000, 1.000]],
    maskF: null,
    wall: null, maskW: null,
  },
  {
    id: 'ls-living-grey', img: 'tiles/img/ali/spaces/g01.jpg', title: 'پذیرایی خاکستری', room: 'living',
    dims: { W: 400, L: 440, wallH: 260 },
    floor: [[0.000, 0.625], [1.000, 0.595], [1.000, 1.000], [0.000, 1.000]],
    maskF: null,
    wall: null, maskW: null,
  },
  {
    id: 'ls-living-sunny', img: 'tiles/img/ali/spaces/g25.jpg', title: 'پذیرایی روشن با شومینه', room: 'living',
    dims: { W: 440, L: 500, wallH: 270 },
    floor: [[0.000, 0.575], [1.000, 0.545], [1.000, 1.000], [0.000, 1.000]],
    maskF: null,
    wall: null, maskW: null,
  },
  {
    id: 'ls-hall-statue', img: 'tiles/img/ali/spaces/g08.jpg', title: 'سالن با مجسمهٔ سنگی', room: 'living',
    dims: { W: 380, L: 420, wallH: 280 },
    floor: [[0.000, 0.545], [1.000, 0.545], [1.000, 1.000], [0.000, 1.000]],
    maskF: null,
    wall: null, maskW: null,
  },
  {
    id: 'ls-bath-dark', img: 'tiles/img/ali/spaces/g19.jpg', title: 'حمام سنگ تیره', room: 'bath',
    dims: { W: 300, L: 300, wallH: 260 },
    floor: [[[0.000, 0.795], [0.780, 0.775], [0.790, 1.000], [0.000, 1.000]], [[0.780, 0.775], [1.000, 0.865], [1.000, 1.000], [0.790, 1.000]]],
    maskF: null,
    wall: [[[0.000, 0.000], [0.765, 0.000], [0.790, 0.775], [0.000, 0.795]], [[0.765, 0.000], [1.000, 0.000], [1.000, 0.865], [0.790, 0.775]]],
    maskW: 'tiles/img/ali/spaces/ls-bath-dark-w.png',
  },
  /* v2.32: صحنه‌های واقعی بیشتر برای صفحهٔ اول — کفِ خالی زیر پای مبلمان */
  { id:'ls-living-bright', img:'tiles/img/ali/spaces/g07.jpg', title:'پذیرایی روشن با پنجره', room:'living', dims:{W:460,L:520,wallH:280}, floor:[[0,.60],[1,.58],[1,1],[0,1]], maskF:null, wall:null, maskW:null },
  { id:'ls-living-mustard', img:'tiles/img/ali/spaces/g12.jpg', title:'نشیمن با مبل خردلی', room:'living', dims:{W:420,L:480,wallH:270}, floor:[[0,.52],[1,.50],[1,1],[0,1]], maskF:null, wall:null, maskW:null },
  { id:'ls-living-marble', img:'tiles/img/ali/spaces/g14.jpg', title:'سالن مرمر روشن', room:'living', dims:{W:440,L:500,wallH:270}, floor:[[0,.56],[1,.54],[1,1],[0,1]], maskF:null, wall:null, maskW:null },
  { id:'ls-living-window', img:'tiles/img/ali/spaces/g18.jpg', title:'پذیرایی با نور پنجره', room:'living', dims:{W:400,L:520,wallH:280}, floor:[[0,.58],[1,.56],[1,1],[0,1]], maskF:null, wall:null, maskW:null },
  { id:'ls-living-cream', img:'tiles/img/ali/spaces/g21.jpg', title:'پذیرایی کرم', room:'living', dims:{W:440,L:500,wallH:270}, floor:[[0,.60],[1,.58],[1,1],[0,1]], maskF:null, wall:null, maskW:null },
  { id:'ls-bath-garden', img:'tiles/img/ali/spaces/g26.jpg', title:'حمام با دیوار سبز', room:'bath', dims:{W:280,L:340,wallH:280}, floor:[[0,.80],[1,.80],[1,1],[0,1]], maskF:null, wall:null, maskW:null },
  { id:'ls-bath-oval', img:'tiles/img/ali/spaces/g22.jpg', title:'حمام وان بیضی', room:'bath', dims:{W:300,L:360,wallH:270}, floor:[[0,.82],[1,.82],[1,1],[0,1]], maskF:null, wall:null, maskW:null },
];


/* ---------- v2.16: اتاق خودِ کاربر ----------
 * عکس کاربر و چهارگوش کف/دیوارش در localStorage می‌ماند. عمداً جدا از
 * LIVE_SPACES نگه داشته می‌شود تا فضاهای آماده و کاربر قاطی نشوند و
 * با هر بار رندر، فهرست ثابت دست‌نخورده بماند. */
const ROOM_KEY = 'kc-rooms-v1';
let USER_ROOMS = [];
function roomsLoad() {
  try {
    const raw = localStorage.getItem(ROOM_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    USER_ROOMS = Array.isArray(arr) ? arr.filter(r => r && r.img && r.floor) : [];
  } catch (e) { USER_ROOMS = []; }
  return USER_ROOMS;
}
function roomsSave() {
  try { localStorage.setItem(ROOM_KEY, JSON.stringify(USER_ROOMS)); return true; }
  catch (e) { return false; }   // سهمیهٔ localStorage پر شده
}
/* فهرست کامل: آماده‌ها اول، اتاق‌های خود کاربر ته صف */
function lsAllSpaces() {
  /* عمداً شیء کاربر را کپی نمی‌کنیم: lsRoomMask نتیجه را روی خودِ شیء
   * cache می‌کند و با کپی، ماسک در هر رندر از نو ساخته می‌شود. */
  const base = LIVE_SPACES.concat(USER_ROOMS.filter(r => r && r.img && (r.floor || r.wall)));
  /* v2.26: عکس‌هایی که کاربر در «فضاهای من» برای شش محیط کدگذاری کرده
   * هم اینجا می‌آیند. اگر همان شناسه قبلاً هست (از مسیر قدیمی)، دوباره
   * اضافه نمی‌شود تا فهرست تکراری نشود. */
  try {
    if (window.kcSpacesUi && typeof window.kcSpacesUi.liveSpaces === 'function') {
      const extra = window.kcSpacesUi.liveSpaces();
      const seen = new Set(base.map(r => r && r.id));
      extra.forEach(r => {
        if (r && r.img && !seen.has(r.id)) { base.push(r); seen.add(r.id); }
      });
    }
  } catch (e) { /* فهرست فضاهای من در دسترس نبود — مثل قبل کار می‌کنیم */ }
  return base;
}
function lsSpaceAt(idx) {
  const all = lsAllSpaces();
  return all[idx] || null;
}
/* ساخت ماسک از مسیرهای ذخیره‌شده. نتیجه کامل در همان شیء اتاق cache می‌شود
 * تا در هر رندر دوباره ساخته نشود (ساخت ماسک چند هزار عمل پیکسلی است). */
function lsRoomMask(sp) {
  if (!sp || !sp.userStrokes || !sp.userStrokes.length) return null;
  if (sp._maskCache) return sp._maskCache;
  const u = (typeof kcObjectMask !== 'undefined') ? kcObjectMask : null;
  if (!u) return null;
  const W = 220, H = 220;   // مربع کافی است؛ ماسک با مختصات نسبی کار می‌کند
  const radius = (Number(sp.userBrush) || 6) / 100;
  const strokes = sp.userStrokes.map(pts => ({ pts, radius }));
  sp._maskCache = u.buildMask(W, H, strokes, { grow: 2, soft: 3 });
  return sp._maskCache;
}

function lsRemoveRoom(idx) {
  const sp = lsSpaceAt(idx);
  if (!sp || !sp.user) return false;
  USER_ROOMS = USER_ROOMS.filter(r => (r.id || '') !== sp.id);
  roomsSave(); lsMount(); lsRenderSoon();
  return true;
}

/* یک یا چند چهارگوش */
function lsQuads(q) {
  if (!q) return [];
  return (Array.isArray(q[0]) && Array.isArray(q[0][0])) ? q : [q];
}

/* --- ماسک حذف (پیکسل‌های سفید = رنگ نکن) به‌صورت raster --- */
const _maskCache = new Map();
function lsMaskGet(path) {
  if (!path) return null;
  if (_maskCache.has(path)) {
    const c = _maskCache.get(path);
    return c === 'loading' ? 'loading' : c;
  }
  _maskCache.set(path, 'loading');
  const im = new Image();
  im.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      _maskCache.set(path, { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data });
    } catch (e) { _maskCache.set(path, null); }
    if (LS.open) lsRender();
  };
  im.onerror = () => { _maskCache.set(path, null); };
  im.src = path;
  return 'loading';
}

/* نمونه‌برداری عکس برای سایه‌زنی پیکسل‌به‌پیکسل.
 * عمداً blur می‌شود (۱/۶) تا فقط نورِ سطح‌بزرگ (سایه، انعکاس پنجره،
 * گرادیان لوستر) روی کاشی بنشیند؛ الگوی خودِ سنگ/کاشی قدیم «ابر» نسازد. */
function lsPhotoSample(img, div, posK) {
  const iw = img.naturalWidth || 300, ih = img.naturalHeight || 300;
  const small = document.createElement('canvas');
  small.width = Math.max(8, Math.round(iw / div)); small.height = Math.max(8, Math.round(ih / div));
  const sg = small.getContext('2d');
  sg.drawImage(img, 0, 0, small.width, small.height);
  const c = document.createElement('canvas');
  c.width = iw; c.height = ih;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, iw, ih);
  return { w: iw, h: ih, d: g.getImageData(0, 0, iw, ih).data, posK: posK };
}

/* رندر با throttle (برای اسلایدر بندکشی) */
let _lsRaf = 0;
function lsRenderSoon() {
  if (_lsRaf) return;
  _lsRaf = requestAnimationFrame(() => { _lsRaf = 0; lsRender(); });
}

const LS = { open: false, idx: 0, floorId: null, wallId: null, grout: 2, off: 50, ready: false, real: true, compare: false, split: 0.5 };

/* --- v2.10 رندر واقع‌گرایانه: نقشهٔ براقیت (پنجره/نور) از خود عکس --- */
const _specCache = new Map();
function lsSpecFromData(ps) {
  const c = document.createElement('canvas');
  c.width = ps.w; c.height = ps.h;
  const g = c.getContext('2d');
  const im = g.createImageData(ps.w, ps.h);
  for (let i = 0; i < ps.d.length; i += 4) {
    const l = (ps.d[i] * 0.2126 + ps.d[i + 1] * 0.7152 + ps.d[i + 2] * 0.0722) / 255;
    const v = l > 0.70 ? 255 : 0;
    im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = v; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const c2 = document.createElement('canvas');
  c2.width = ps.w; c2.height = ps.h;
  const g2 = c2.getContext('2d');
  try { g2.filter = 'blur(6px)'; } catch (e) {}
  g2.drawImage(c, 0, 0);
  try { return g2.getImageData(0, 0, ps.w, ps.h).data; } catch (e) { return null; }
}
function lsSpecGet(key, ps) {
  if (!ps) return null;
  if (_specCache.has(key)) return _specCache.get(key);
  const d = lsSpecFromData(ps);
  _specCache.set(key, d);
  return d;
}

/* --- هموگرافی از ۴ نقطه (DLT + حذف گاوسی) --- */
function lsSolveH(dst, src) {
  // می‌خواهیم H such that dst ~ H·src  (src: مستطیل واحد، dst: چهارگوش)
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [X, Y] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X]);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]);
  }
  // حذف گاوسی با محورها
  const n = 8;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < A.length; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    if (Math.abs(A[piv][col]) < 1e-12) continue;
    const t = A[col]; A[col] = A[piv]; A[piv] = t;
    for (let r = 0; r < A.length; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      if (!f) continue;
      for (let c = col; c <= n; c++) A[r][c] -= f * A[col][c];
    }
  }
  const h = [];
  for (let i = 0; i < n; i++) {
    const p = A.findIndex((row, idx) => idx >= i && Math.abs(row[i]) > 1e-12);
    h[i] = p >= 0 ? A[p][n] / A[p][i] : 0;
  }
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}
function lsApply(H, x, y) {
  const d = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
}

/* --- الگوی کاشی در فضای اتاق (سانتی‌متر) روی canvas آف‌اسکرین --- */
/* --- v2.15: نشانه‌های عمق روی هر کاشی (نوسان رنگ + پخ + سایهٔ بندکشی) ---
 * منطق عددی در lib/relief.js است؛ این‌جا فقط روی canvas اجرا می‌شود.
 * چرا مهم است: کاشیِ تخت شبیه کاغذ دیواری می‌شود. چشم عمق را از اختلاف
 * ظریف رنگ بین کاشی‌ها و لبهٔ پخ می‌خواند، نه از خودِ تصویر. */
function lsReliefTile(g, x, y, w, h, tile, i, j) {
  const R = (typeof kcRelief !== 'undefined') ? kcRelief : null;
  if (!R || !(w > 2 && h > 2)) return;
  const r = R.rng(R.hashStr((tile.id || 't') + ':' + i + ':' + j));
  // ۱) نوسان رنگ هر کاشی
  if (R.shouldVaryTone(tile.pattern)) {
    const f = R.toneFactor(r, R.DEFAULT_RELIEF.toneAmount);
    if (Math.abs(f - 1) > 0.002) {
      g.fillStyle = f > 1 ? '#ffffff' : '#000000';
      g.globalAlpha = Math.min(0.05, Math.abs(f - 1));
      g.fillRect(x, y, w, h);
      g.globalAlpha = 1;
    }
  }
  // ۲) پخ رویه: قاب روشن باریک داخل کاشی → حس برجستگی
  const bw = Math.max(0.7, Math.min(2.2, Math.min(w, h) * 0.018));
  if (bw < Math.min(w, h) * 0.4) {
    g.strokeStyle = '#ffffff'; g.globalAlpha = 0.10; g.lineWidth = bw;
    g.strokeRect(x + bw / 2, y + bw / 2, w - bw, h - bw);
    g.strokeStyle = '#000000'; g.globalAlpha = 0.13;
    g.strokeRect(x + bw * 1.5, y + bw * 1.5, w - bw * 3, h - bw * 3);
    g.globalAlpha = 1;
  }
}
function lsPattern(tile, wCm, hCm, groutMm, offPct, img, outW) {
  const scale = outW / wCm;
  const cv = document.createElement('canvas');
  cv.width = Math.max(8, Math.round(wCm * scale));
  cv.height = Math.max(8, Math.round(hCm * scale));
  const g = cv.getContext('2d');
  g.fillStyle = tile.groutColor || '#d8d2c4';
  g.fillRect(0, 0, cv.width, cv.height);
  const tw = tile.w * scale, th = tile.h * scale, gr = groutMm / 10 * scale;
  const px = tw + gr, py = th + gr;
  if (px <= 0 || py <= 0) return { cv, scale };
  const offStr = String(offPct);
  const isBook = offStr === 'book';
  const iw = (img && (img.naturalWidth || img.width)) || 0;
  const ih = (img && (img.naturalHeight || img.height)) || 0;
  const drawCell = (x, y, cw, ch, rot, fx, fy) => {
    if (iw && ih && img.complete !== false) {
      if (rot || fx < 0 || fy < 0) {
        g.save();
        g.translate(x + cw / 2, y + ch / 2);
        if (rot) g.rotate(Math.PI / 2);
        if (fx < 0 || fy < 0) g.scale(fx || 1, fy || 1);
        const dw = rot ? ch : cw, dh = rot ? cw : ch;
        g.drawImage(img, 0, 0, iw, ih, -dw / 2, -dh / 2, dw, dh);
        g.restore();
      } else {
        g.drawImage(img, 0, 0, iw, ih, x, y, cw, ch);
      }
    } else {
      g.fillStyle = tile.base || '#cfc8ba';
      g.fillRect(x, y, cw, ch);
    }
    /* v2.15: نشانه‌های عمق روی همین کاشی */
    lsReliefTile(g, x, y, cw, ch, tile, x | 0, y | 0);
  };
  if (offStr === 'herr' && typeof forEachHerringbone === 'function') {
    forEachHerringbone({ x: 0, y: 0, w: wCm, h: hCm }, tile, groutMm / 10, 0, 0, 9000, cell => {
      drawCell(cell.x * scale, cell.y * scale, cell.w * scale, cell.h * scale, cell.rot, 1, 1);
    });
    return { cv, scale };
  }
  const shiftFn = typeof rowShiftFor === 'function'
    ? (r, p) => rowShiftFor(r, p, offStr)
    : (r, p) => (offStr === '369' ? [0, 1 / 3, 2 / 3][((r % 3) + 3) % 3] * p : ((((r % 2) + 2) % 2 === 1) ? ((parseFloat(offStr) || 0) / 100) * p : 0));
  let n = 0;
  for (let r = -1; r * py < cv.height + py && n < 9000; r++) {
    const y = r * py;
    const sh = isBook ? 0 : shiftFn(r, px);
    const fy = isBook && (((r % 2) + 2) % 2 === 1) ? -1 : 1;
    for (let c = -1; c * px + sh < cv.width + px && n < 9000; c++) {
      const x = c * px + sh;
      const fx = isBook && (((c % 2) + 2) % 2 === 1) ? -1 : 1;
      n++;
      drawCell(x, y, tw, th, false, fx, fy);
    }
  }
  return { cv, scale };
}

/* --- warp پرسپکتیوی یک ناحیه --- */
function lsPoly(ctx, q) {
  ctx.beginPath();
  q.forEach(([u, v], i) => { i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); });
  ctx.closePath();
}
function lsWarp(ctx, photoRect, quad, pat, patCv, mask, lum, photoS, specD) {
  // quad در مختصات ۰..۱ عکس → مختصات بوم
  const q = quad.map(([u, v]) => [photoRect.x + u * photoRect.w, photoRect.y + v * photoRect.h]);
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(ctx.canvas.width, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(ctx.canvas.height, Math.ceil(Math.max(...ys)));
  if (x1 <= x0 || y1 <= y0) return;
  const H = lsSolveH(q, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const Hi = lsSolveH([[0, 0], [1, 0], [1, 1], [0, 1]], q); // معکوس: بوم → واحد
  const pw = patCv.width, ph = patCv.height;
  const pdat = patCv.getContext('2d').getImageData(0, 0, pw, ph).data;
  const W = x1 - x0, Hh = y1 - y0;
  const out = ctx.createImageData(W, Hh);
  const od = out.data;
  const inQuad = (px, py) => {
    let s = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      const cr = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
      if (i === 0) s = cr; else if ((cr > 0) !== (s > 0)) return false;
    }
    return true;
  };
  // ماسک پیکسلی مبلمان/اشیاء: سفید = رنگ نکن؛ لبه‌های blur شده → پوشش نرم
  const mw = mask ? mask.w : 0, mh = mask ? mask.h : 0, md = mask ? mask.d : null;
  const cover = (px, py) => {
    if (!inQuad(px, py)) return 0;
    if (md) {
      const u = (px - photoRect.x) / photoRect.w, v = (py - photoRect.y) / photoRect.h;
      const mx = Math.min(mw - 1, Math.max(0, (u * mw) | 0));
      const my = Math.min(mh - 1, Math.max(0, (v * mh) | 0));
      const mv = md[(my * mw + mx) * 4];
      if (mv >= 250) return 0;
      return 1 - mv / 255;
    }
    return 1;
  };
  // سایه‌زنی با روشناییِ عکس، اما حولِ میانگینِ خودِ ناحیه:
  // آلبومِ تیرهٔ کف/دیوار قدیم کاشی نو را تیره نمی‌کند؛ فقط سایه‌ها،
  // گرادیان نور و انعکاس‌ها (به‌صورت روشنایی) روی کاشی می‌نشینند.
  const a1 = lum < 0.34 ? 0.20 : 0.42;
  let lumSum = 0, lumCnt = 0, cR = 0, cG = 0, cB = 0;
  for (let yy = y0; yy < y1; yy += 6) {
    for (let xx = x0; xx < x1; xx += 6) {
      if (cover(xx + 3, yy + 3) <= 0) continue;
      if (photoS) {
        const u = (xx + 3 - photoRect.x) / photoRect.w, v = (yy + 3 - photoRect.y) / photoRect.h;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const qx = Math.min(photoS.w - 1, (u * photoS.w) | 0);
        const qy = Math.min(photoS.h - 1, (v * photoS.h) | 0);
        const qp = (qy * photoS.w + qx) * 4;
        lumSum += photoS.d[qp] * 0.2126 + photoS.d[qp + 1] * 0.7152 + photoS.d[qp + 2] * 0.0722;
        cR += photoS.d[qp]; cG += photoS.d[qp + 1]; cB += photoS.d[qp + 2];
        lumCnt++;
      }
    }
  }
  const avgL = lumCnt ? lumSum / lumCnt / 255 : 0.55;
  /* v2.10: توازن سفیدی نورِ اتاق — نسبت میانگین کانال‌ها به روشنایی‌شان (حددار) */
  let wbR = 1, wbG = 1, wbB = 1;
  if (LS.real && lumCnt) {
    const mL = (cR + cG + cB) / 3 / lumCnt;
    const k = c => { const v = (c / lumCnt) / (mL || 1); return v < 0.88 ? 0.88 : v > 1.12 ? 1.12 : v; };
    wbR = k(cR); wbG = k(cG); wbB = k(cB);
  }
  const pwid = photoS ? photoS.w : 0, phid = photoS ? photoS.h : 0, pdd = photoS ? photoS.d : null;
  for (let y = 0; y < Hh; y++) {
    const cy = y0 + y;
    for (let x = 0; x < W; x++) {
      const cx = x0 + x;
      const o = (y * W + x) * 4;
      const cv0 = cover(cx + 0.5, cy + 0.5);
      if (cv0 <= 0) { od[o + 3] = 0; continue; }
      const [u, v] = lsApply(Hi, cx, cy);
      if (u < 0 || u > 1 || v < 0 || v > 1) { od[o + 3] = 0; continue; }
      const sx = Math.min(pw - 1, Math.max(0, (u * pw) | 0));
      const sy = Math.min(ph - 1, Math.max(0, (v * ph) | 0));
      const sp4 = (sy * pw + sx) * 4;
      let r = pdat[sp4], g = pdat[sp4 + 1], b = pdat[sp4 + 2];
      if (pdd) {
        const pu = (cx + 0.5 - photoRect.x) / photoRect.w, pv = (cy + 0.5 - photoRect.y) / photoRect.h;
        const qx = Math.min(pwid - 1, Math.max(0, (pu * pwid) | 0));
        const qy = Math.min(phid - 1, Math.max(0, (pv * phid) | 0));
        const qp = (qy * pwid + qx) * 4;
        const pl = (pdd[qp] * 0.2126 + pdd[qp + 1] * 0.7152 + pdd[qp + 2] * 0.0722) / 255;
        // سمتِ روشن فشرده‌تر: الگوی خودِ سنگ دیوار روی کاشی نو «ابر» نسازد،
        // ولی براقیتِ پنجره/نور حفظ شود
        const dev = pl - avgL;
        let f = 1 + a1 * (dev > 0 ? dev * (photoS.posK || 0.5) : dev);
        if (f < 0.30) f = 0.30; else if (f > 1.30) f = 1.30;
        r *= f; g *= f; b *= f;
        if (LS.real) {
          // ۱) هم‌رنگ‌شدن کاشی با دمای نورِ اتاق
          r *= wbR; g *= wbG; b *= wbB;
          // ۲) بازتاب براقیتِ پنجره/منبع نور (screen blend)
          if (specD) {
            const sv = specD[(qy * pwid + qx) * 4] / 255;
            if (sv > 0.02) {
              const add = sv * 0.45 * cv0;
              r = 255 - (255 - r) * (1 - add);
              g = 255 - (255 - g) * (1 - add);
              b = 255 - (255 - b) * (1 - add);
            }
          }
          // ۳) سایهٔ تماس در لبهٔ پَرِ ماسک (وصل دیوار/مبلمان به کف)
          if (cv0 < 0.999) { const ao = 1 - (1 - cv0) * 0.22; r *= ao; g *= ao; b *= ao; }
        }
      }
      od[o] = r; od[o + 1] = g; od[o + 2] = b;
      od[o + 3] = cv0 >= 0.999 ? 248 : Math.round(248 * cv0);
    }
  }
  // putImageData جای‌گذاری مطلق است (پیکسل‌های شفاف، عکس زیر را پاک می‌کنند)،
  // پس روی canvas موقت می‌نویسیم و بعد composite می‌کنیم.
  const tmp = document.createElement('canvas');
  tmp.width = W; tmp.height = Hh;
  tmp.getContext('2d').putImageData(out, 0, 0);
  ctx.drawImage(tmp, x0, y0);
}

/* --- آمار کاشی/کارتنِ انتخاب‌شده (همان موتور statsFor خودِ برنامه) --- */
function lsStats() {
  const el = document.getElementById('lsStats');
  if (!el || !LS.open) return;
  const sp = lsSpaceAt(LS.idx);
  let waste = 10;
  try { const wv = document.getElementById('rmWaste'); if (wv) waste = +wv.value || 10; } catch (e) {}
  const parts = [];
  const ft = tileByIdSafe(LS.floorId);
  if (sp.floor && ft && typeof statsFor === 'function') {
    const st = statsFor(ft, sp.dims.W, sp.dims.L, LS.off, waste, LS.grout);
    if (st) parts.push('کف: ' + fa(st.tiles) + ' کاشی ≈ ' + fa(st.boxes) + ' کارتن');
  }
  const wt = tileByIdSafe(LS.wallId);
  if (sp.wall && wt && typeof statsFor === 'function') {
    const st = statsFor(wt, sp.dims.W, sp.dims.wallH, LS.off, waste, LS.grout);
    if (st) parts.push('دیوار: ' + fa(st.tiles) + ' کاشی ≈ ' + fa(st.boxes) + ' کارتن');
  }
  el.style.display = 'block';
  el.textContent = parts.length ? parts.join('  ·  ') : 'برای دیدن محاسبه، کاشی انتخاب کنید';
}

/* --- رندر صحنهٔ زنده --- */
function lsRender() {
  const cv = document.getElementById('lsCanvas');
  if (!cv || !LS.open) return;
  lsStats();
  const sp = lsSpaceAt(LS.idx);
  const img = tileImageSafe(sp);
  const wrap = cv.parentElement;
  const cssW = Math.max(240, wrap.clientWidth - 4);
  const iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
  const cssH = Math.round(cssW * ih / iw);
  // سقف رزولوشن warp تا رندر روی دستگاه‌های پرچگالی سبک بماند
  const dpr = Math.min(window.devicePixelRatio || 1, 2, 1500 / cssW);
  cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  const rect = { x: 0, y: 0, w: cv.width, h: cv.height };
  // ماسک‌ها باید بارگذاری شده باشند، وگرنه تا loading‌شدن صبر کن
  // (یک فریمِ بدون ماسک یعنی کاشی روی مبل — بدترین حالت)
  /* ماسک: اتاق‌های آماده ماسک PNG دارند؛ اتاق کاربر ماسکِ کشیده‌شده با قلم.
   * ماسک کاربر برای هر دو سطح داده می‌شود چون کاربر یک‌بار روی عکس کشیده
   * و همان ناحیه در هر دو صدق می‌کند (اشیای صحنه، نه ناحیهٔ کاشی). */
  const userMask = lsRoomMask(sp);
  const mF = userMask || lsMaskGet(sp.maskF), mW = userMask || lsMaskGet(sp.maskW);
  if (mF === 'loading' || mW === 'loading') return;   // فقط وقتی مسیر PNG در حال بارگذاری است
  // کف: blur ملایم (سایه تیز + براقیت پنجره) | دیوار: blur شدید (الگوی سنگ نشت نکند)
  const photoSf = lsPhotoSample(img, 4, 0.85);
  const photoSw = lsPhotoSample(img, 10, 0.40);
  const specF = LS.real ? lsSpecGet(sp.img, photoSf) : null;
  const grout = LS.grout;
  const splitX = LS.compare ? Math.round(cv.width * Math.min(0.95, Math.max(0.05, LS.split || 0.5))) : 0;
  if (LS.compare) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, cv.width - splitX, cv.height);
    ctx.clip();
  }
  // کف
  if (sp.floor) {
    const t = tileByIdSafe(LS.floorId);
    if (t) {
      const tim = tileImageSafe(t);
      if (tim && !tim.complete && !tim._lsWait) {
        tim._lsWait = true;
        tim.addEventListener('load', () => { tim._lsWait = false; if (LS.open) lsRenderSoon(); }, { once: true });
      }
      const pat = lsPattern(t, sp.dims.W, sp.dims.L, grout, LS.off, tim, 1400);
      const lum = tileLum(t);
      lsQuads(sp.floor).forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv, mF, lum, photoSf, specF));
    }
  }
  // دیوار
  if (sp.wall) {
    const t = tileByIdSafe(LS.wallId);
    if (t) {
      const tim = tileImageSafe(t);
      if (tim && !tim.complete && !tim._lsWait) {
        tim._lsWait = true;
        tim.addEventListener('load', () => { tim._lsWait = false; if (LS.open) lsRenderSoon(); }, { once: true });
      }
      const pat = lsPattern(t, sp.dims.W, sp.dims.wallH, grout, LS.off, tim, 1400);
      const lum = tileLum(t);
      lsQuads(sp.wall).forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv, mW, lum, photoSw));
    }
  }
  if (LS.compare) {
    ctx.restore();
    // خط و دستگیرهٔ مقایسهٔ قبل / بعد
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = Math.max(2, 2.5 * dpr);
    ctx.beginPath(); ctx.moveTo(splitX, 0); ctx.lineTo(splitX, cv.height); ctx.stroke();
    const cy = cv.height / 2, hr = 18 * dpr;
    ctx.fillStyle = '#c05f2e';
    ctx.beginPath(); ctx.arc(splitX, cy, hr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold ' + Math.round(12 * dpr) + 'px Vazir, Tahoma, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('◀ ▶', splitX, cy);
    const pill = (txt, x, align) => {
      ctx.font = 'bold ' + Math.round(11 * dpr) + 'px Vazir, Tahoma, sans-serif';
      const pad = 10 * dpr, bw = ctx.measureText(txt).width + pad * 2, bh = 22 * dpr;
      const bx = align === 'left' ? x : x - bw;
      ctx.fillStyle = 'rgba(24,20,16,.72)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, 12 * dpr, bw, bh, 999); else ctx.rect(bx, 12 * dpr, bw, bh);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(txt, bx + bw / 2, 12 * dpr + bh / 2);
    };
    pill('قبل', Math.max(10 * dpr, splitX - 10 * dpr), 'right');
    pill('جدید', Math.min(cv.width - 10 * dpr, splitX + 10 * dpr), 'left');
    ctx.restore();
  }
  // حاشیهٔ ناحیه‌ها وقتی انتخاب شده‌اند
  if (!LS.compare) {
    ctx.lineWidth = Math.max(1.5, 2 * dpr);
    ctx.strokeStyle = 'rgba(163,76,32,.85)';
    ctx.setLineDash([7 * dpr, 5 * dpr]);
    [['floor', sp.floor], ['wall', sp.wall]].forEach(([k, q]) => {
      if (!q) return;
      const active = (k === 'floor' && LS.floorId) || (k === 'wall' && LS.wallId);
      if (!active) return;
      lsQuads(q).forEach(qq => {
        ctx.beginPath();
        qq.forEach(([u, v], i) => {
          const x = rect.x + u * rect.w, y = rect.y + v * rect.h;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.closePath(); ctx.stroke();
      });
    });
    ctx.setLineDash([]);
  }
}

const _lumCache = new Map();
function tileLum(t) {
  if (!t) return 0.6;
  if (_lumCache.has(t.id)) return _lumCache.get(t.id);
  let v = 0.6;
  try {
    const src = tileImageSafe(t);
    if (src && src.naturalWidth) {
      const c = document.createElement('canvas');
      const w = 24, h = 24; c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.drawImage(src, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 4) s += (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255;
      v = s / (d.length / 4);
    }
  } catch (e) {}
  _lumCache.set(t.id, v);
  return v;
}

function tileImageSafe(t) {
  if (!t) return new Image();
  try { return tileImage(t) || new Image(); } catch (e) { return new Image(); }
}
function tileByIdSafe(id) {
  try { return id ? tileById(id) : null; } catch (e) { return null; }
}

/* --- رابط کاربری --- */
function lsOpen(idx, pf, pw) {
  LS.open = true; LS.idx = idx;
  const sp = lsSpaceAt(idx);
  LS.floorId = pf || db.selRoom || (db.tiles[0] && db.tiles[0].id);
  LS.wallId = pw || null;
  try { const rv = localStorage.getItem('kc30real_v1'); LS.real = rv === null ? true : rv === '1'; } catch (e) {}
  const rl0 = document.getElementById('lsReal'); if (rl0) rl0.checked = LS.real;
  const m = document.getElementById('liveModal');
  if (!m) return;
  document.getElementById('lsTitle').textContent = sp.title;
  document.getElementById('lsSub').textContent = sp.wall
    ? `کف ${fa(sp.dims.W)}×${fa(sp.dims.L)} · دیوار ${fa(sp.dims.W)}×${fa(sp.dims.wallH)} سانتی‌متر`
    : `کف ${fa(sp.dims.W)}×${fa(sp.dims.L)} سانتی‌متر`;
  lsFillSel();
  m.classList.add('show');
  const im = tileImageSafe(sp);
  const go = () => { if (!LS.open) return; LS.ready = true; lsRender(); };
  if (im.complete && im.naturalWidth) go();
  else {
    im.addEventListener('load', go, { once: true });
    im.addEventListener('error', go, { once: true });
  }
}
function lsClose() { LS.open = false; const m = document.getElementById('liveModal'); if (m) m.classList.remove('show'); }

function lsFillSel() {
  const f = document.getElementById('lsFloor'), w = document.getElementById('lsWall');
  if (!f) return;
  const fillOpts = sel => {
    sel.textContent = '';
    db.tiles.forEach(t => {
      const o = document.createElement('option');
      o.value = t.id;
      o.textContent = (t.brand ? t.brand + ' · ' : '') + (t.name || 'بی‌نام') + ' — ' + fa(t.w) + '×' + fa(t.h);
      sel.appendChild(o);
    });
  };
  fillOpts(f);
  if (LS.floorId) f.value = LS.floorId;
  if (w) {
    const sp = lsSpaceAt(LS.idx);
    if (sp.wall) {
      fillOpts(w);
      w.disabled = false;
      if (LS.wallId) w.value = LS.wallId;
    } else {
      w.textContent = '';
      const o = document.createElement('option');
      o.value = '';
      o.textContent = '— این فضا دیوار ندارد —';
      w.appendChild(o);
      w.disabled = true;
    }
  }
  const g = document.getElementById('lsGrout');
  if (g) { g.value = LS.grout; const gv = document.getElementById('lsGroutVal'); if (gv) gv.textContent = fa(LS.grout); }
  const o = document.getElementById('lsOff');
  if (o) o.value = String(LS.off);
}

function lsBind() {
  const m = document.getElementById('liveModal');
  if (!m) return;
  const closeBtn = document.getElementById('lsClose');
  if (closeBtn) closeBtn.onclick = lsClose;
  m.addEventListener('click', e => { if (e.target.id === 'liveModal') lsClose(); });
  const f = document.getElementById('lsFloor'), w = document.getElementById('lsWall');
  if (f) f.onchange = () => { LS.floorId = f.value; lsRender(); };
  if (w) w.onchange = () => { LS.wallId = w.value || null; lsRender(); };
  const g = document.getElementById('lsGrout');
  if (g) g.oninput = () => {
    LS.grout = +g.value;
    const gv = document.getElementById('lsGroutVal'); if (gv) gv.textContent = fa(LS.grout);
    lsRenderSoon();
  };
  const o = document.getElementById('lsOff');
  if (o) o.onchange = () => { LS.off = o.value; lsRender(); };
  const rl = document.getElementById('lsReal');
  if (rl) rl.onchange = () => {
    LS.real = rl.checked;
    try { localStorage.setItem('kc30real_v1', rl.checked ? '1' : '0'); } catch (e) {}
    lsRender();
  };
  const cmp = document.getElementById('lsCompare');
  const cvEl = document.getElementById('lsCanvas');
  if (cmp) cmp.onchange = () => {
    LS.compare = cmp.checked;
    if (cvEl && cvEl.parentElement) cvEl.parentElement.classList.toggle('comparing', LS.compare);
    lsRender();
  };
  if (cvEl) {
    let draggingSplit = false;
    const moveSplit = e => {
      const r = cvEl.getBoundingClientRect();
      if (!r.width) return;
      LS.split = Math.min(0.95, Math.max(0.05, (e.clientX - r.left) / r.width));
      lsRenderSoon();
    };
    cvEl.addEventListener('pointerdown', e => {
      if (!LS.compare) return;
      draggingSplit = true;
      try { cvEl.setPointerCapture(e.pointerId); } catch (err) {}
      moveSplit(e);
    });
    cvEl.addEventListener('pointermove', e => { if (draggingSplit) moveSplit(e); });
    const endSplit = () => { draggingSplit = false; };
    cvEl.addEventListener('pointerup', endSplit);
    cvEl.addEventListener('pointercancel', endSplit);
  }
  const sh = document.getElementById('lsShare');
  if (sh) sh.onclick = lsShare;
  const ex = document.getElementById('lsExport');
  if (ex) ex.onclick = () => {
    const cv = document.getElementById('lsCanvas');
    if (!cv) return;
    (window.kcWatermark ? kcWatermark.stampCanvas(cv) : Promise.resolve(cv)).then(out => out.toBlob(b => {
      if (!b) { toast('ساخت عکس ناموفق بود'); return; }
      const file = new File([b], 'فضای-زنده-' + ((lsSpaceAt(LS.idx) || {}).title || '') + '.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'هلدینگ سامان' }).catch(() => {});
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('عکس فضای زنده ذخیره شد 📷');
    }, 'image/png'));
  };
  /* استعلام واتساپ (v2.9 — مثل Tilelook: تصویرسازی → استعلام) */
  const wa = document.getElementById('lsWa');
  if (wa) wa.onclick = () => {
    const sp = lsSpaceAt(LS.idx);
    let waste = 10;
    try { const wv = document.getElementById('rmWaste'); if (wv) waste = +wv.value || 10; } catch (e) {}
    const lines = ['🏡 استعلام کاشی — هلدینگ سامان', 'فضا: ' + sp.title];
    const ft = tileByIdSafe(LS.floorId);
    if (ft) {
      lines.push('کاشی کف: ' + (ft.brand ? ft.brand + ' · ' : '') + (ft.name || 'بی‌نام') + ' — ' + fa(ft.w) + '×' + fa(ft.h));
      if (typeof statsFor === 'function') {
        const st = statsFor(ft, sp.dims.W, sp.dims.L, LS.off, waste, LS.grout);
        if (st) lines.push('مقدار کف: ' + fa(st.tiles) + ' کاشی ≈ ' + fa(st.boxes) + ' کارتن (' + fa(st.cuts) + ' برش‌خور)');
      }
    }
    const wt = tileByIdSafe(LS.wallId);
    if (sp.wall && wt && typeof statsFor === 'function') {
      lines.push('کاشی دیوار: ' + (wt.brand ? wt.brand + ' · ' : '') + (wt.name || 'بی‌نام'));
      const st = statsFor(wt, sp.dims.W, sp.dims.wallH, LS.off, waste, LS.grout);
      if (st) lines.push('مقدار دیوار: ' + fa(st.tiles) + ' کاشی ≈ ' + fa(st.boxes) + ' کارتن');
    }
    lines.push('بندکشی: ' + fa(LS.grout) + ' میلی‌متر · چیدمان: ' + (OFFSET_LABEL[String(LS.off)] || 'معمولی'));
    lines.push('—');
    lines.push('ارسال‌شده از استودیوی هلدینگ سامان');
    let shop = '';
    try { shop = (localStorage.getItem('kcShopWa_v1') || '').replace(/\D/g, ''); } catch (e) {}
    window.open('https://wa.me/' + shop + '?text=' + encodeURIComponent(lines.join('\n')), '_blank');
  };
  const prev = document.getElementById('lsPrev'), next = document.getElementById('lsNext');
  if (prev) prev.onclick = () => lsOpen((LS.idx - 1 + LIVE_SPACES.length) % LIVE_SPACES.length);
  if (next) next.onclick = () => lsOpen((LS.idx + 1) % LIVE_SPACES.length);
  window.addEventListener('resize', () => { if (LS.open) lsRender(); });
}

/* کارت‌های «فضای زنده» داخل تب فضاها — با اضافه‌شدن فضای شخصی بازسازی می‌شود (v2.9) */
function lsMount() {
  const host = document.getElementById('lsRow');
  if (!host) return;
  if (host.dataset.bound === '1' && host.childElementCount === lsAllSpaces().length + 1) return;
  host.textContent = '';
  const all = lsAllSpaces();
  all.forEach((sp, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ls-card' + (sp.user ? ' is-user' : '');
    btn.dataset.ls = String(i);
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = sp.img;
    img.alt = sp.title || '';
    const badge = document.createElement('span');
    badge.className = 'ls-badge';
    badge.textContent = sp.user ? 'اتاق شما' : 'زنده';
    const meta = document.createElement('span');
    meta.className = 'ls-meta';
    const b = document.createElement('b');
    b.textContent = sp.title || '';
    const it = document.createElement('i');
    it.textContent = sp.wall ? 'کف + دیوار قابل تعویض' : 'کف قابل تعویض';
    meta.append(b, it);
    btn.append(img, badge, meta);
    if (sp.user) {
      // حذف: کلیک روی ضربدر نباید اتاق را هم باز کند
      const del = document.createElement('span');
      del.className = 'ls-del';
      del.setAttribute('role', 'button');
      del.setAttribute('aria-label', 'حذف این اتاق');
      del.textContent = '×';
      del.onclick = (ev) => {
        ev.stopPropagation();
        if (typeof window.confirm === 'function' && !window.confirm('این اتاق حذف شود؟')) return;
        lsRemoveRoom(i);
      };
      btn.appendChild(del);
    }
    btn.onclick = () => lsOpen(i);
    host.appendChild(btn);
  });

  /* کارت «اتاق خودت را بساز» — همیشه ته فهرست، تا کاربر راه ورود ببیند */
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'ls-card ls-add';
  add.innerHTML = '<span class="ls-add-ico">+</span><span class="ls-meta"><b>اتاق خودت را بساز</b><i>عکس اتاقت را بده، کف را بکش</i></span>';
  add.onclick = () => lsOpenUploader();
  host.appendChild(add);

  const c = document.getElementById('lsCount');
  if (c) {
    const u = USER_ROOMS.length;
    c.textContent = fa(all.length) + ' فضای قابل ویرایش' + (u ? ' (' + fa(u) + ' اتاق خودتان)' : '');
  }
  host.dataset.bound = '1';
}

/* ---------- v2.16: ساخت اتاق از عکس کاربر ----------
 * کاربر روی عکس کلیک می‌کند و گوشه می‌گذارد. هر بار که چهار گوشه کامل شد،
 * یک پیش‌نمایش زنده از کاشی روی همان ناحیه کشیده می‌شود تا قبل از ذخیره
 * ببیند درست نشسته یا نه. ذخیره: عکس فشرده + چهارگوش در localStorage. */
const RU = {
  img: null, quads: [], cur: [],        // تکه‌های تأییدشده + تکهٔ در حال کشیدن
  kind: 'floor', dims: null, ready: false,
  tool: 'quad',                          // 'quad' | 'mascara'
  strokes: [],                           // مسیرهای قلم برای ماسک اشیا
  drawing: false, curStroke: null,
  mask: null,                            // ماسک ساخته‌شده (برای پیش‌نمایش و ذخیره)
};

function ruStatus(msg) {
  const el = document.getElementById('ruStatus');
  if (el) el.textContent = msg || '';
}

/* همهٔ تکه‌ها + قلم را روی بوم بکش و پیش‌نمایش کاشی بده */
function ruAllQuads() {
  const all = RU.quads.slice();
  if (RU.cur.length === 4) all.push(RU.cur);
  return all;
}
function ruSyncMask() {
  const imgEl = document.getElementById('ruPhoto');
  if (!imgEl || !RU.strokes.length) { RU.mask = null; return; }
  // ماسک با رزولوشن کوچک ساخته می‌شود؛ lsWarp آن را به اندازهٔ بوم می‌کشد
  const u = (typeof kcObjectMask !== 'undefined') ? kcObjectMask : null;
  if (!u) { RU.mask = null; return; }
  const W = Math.max(64, Math.min(320, Math.round(imgEl.naturalWidth / 4) || 160));
  const H = Math.max(64, Math.round(W * (imgEl.naturalHeight || 1) / (imgEl.naturalWidth || 1)));
  const strokes = RU.strokes.map(st => ({ pts: st, radius: (+((document.getElementById('ruBrush') || {}).value) || 6) / 100 }));
  RU.mask = u.buildMask(W, H, strokes, { grow: 2, soft: 3 });
}

function ruDraw() {
  const cv = document.getElementById('ruCanvas');
  const imgEl = document.getElementById('ruPhoto');
  if (!cv || !imgEl || !RU.ready) return;
  const stage = cv.parentElement;
  const cssW = Math.max(200, stage.clientWidth || 400);
  const iw = imgEl.naturalWidth || 1, ih = imgEl.naturalHeight || 1;
  const cssH = Math.round(cssW * ih / iw);
  cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);

  const rect = { x: 0, y: 0, w: cv.width, h: cv.height };
  const t = tileByIdSafe(LS.floorId);
  const widthCm = +((document.getElementById('ruWidth') || {}).value) || 350;

  /* پیش‌نمایش کاشی روی هر تکه (و ماسک اشیا اگر کشیده شده) */
  const valid = ruAllQuads().filter(q => kcRoomUpload.validateQuad(q).ok);
  if (t && valid.length && typeof lsWarp === 'function') {
    ruSyncMask();
    const tim = tileImageSafe(t);
    const d = RU.dims || kcRoomUpload.guessRoomDims(valid[0], widthCm) || { W: 350, L: 350, wallH: 260 };
    const W = d.W, H = RU.kind === 'wall' ? d.wallH : d.L;
    const pat = lsPattern(t, W, H, LS.grout || 2, LS.off || 50, tim, 900);
    const ps = lsPhotoSample(imgEl, 4, 0.85);
    valid.forEach(q => {
      const chk = kcRoomUpload.validateQuad(q);
      lsWarp(g, rect, chk.quad, pat.scale, pat.cv, RU.mask, tileLum(t), ps, null);
    });
  }

  /* مسیر قلم */
  if (RU.strokes.length) {
    g.lineWidth = Math.max(2, ((+((document.getElementById('ruBrush') || {}).value) || 6) / 100) * Math.min(cv.width, cv.height) * 2);
    g.strokeStyle = 'rgba(190,30,45,.42)';
    g.lineCap = 'round'; g.lineJoin = 'round';
    RU.strokes.forEach(st => {
      if (st.length < 2) return;
      g.beginPath();
      st.forEach((p, i) => i ? g.lineTo(p[0] * cv.width, p[1] * cv.height) : g.moveTo(p[0] * cv.width, p[1] * cv.height));
      g.stroke();
    });
    if (RU.curStroke && RU.curStroke.length > 1) {
      g.beginPath();
      RU.curStroke.forEach((p, i) => i ? g.lineTo(p[0] * cv.width, p[1] * cv.height) : g.moveTo(p[0] * cv.width, p[1] * cv.height));
      g.stroke();
    }
  }

  /* چهارگوش‌های تأییدشده + تکهٔ جاری */
  const drawQuad = (q, dashed, colour) => {
    const px = q.map(([u, v]) => [u * cv.width, v * cv.height]);
    g.lineWidth = Math.max(2, 2 * dpr);
    g.strokeStyle = colour || 'rgba(201,162,39,.95)';
    g.setLineDash(dashed ? [6 * dpr, 5 * dpr] : []);
    g.beginPath();
    px.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    if (!dashed) g.closePath();
    g.stroke();
    g.setLineDash([]);
    px.forEach((p, i) => {
      g.beginPath();
      g.arc(p[0], p[1], (dashed ? 5 : 7) * dpr, 0, Math.PI * 2);
      g.fillStyle = 'rgba(20,20,20,.75)'; g.fill();
      g.lineWidth = 2 * dpr; g.strokeStyle = colour || '#e8c76a'; g.stroke();
      if (!dashed) {
        g.fillStyle = '#fff';
        g.font = Math.round(11 * dpr) + 'px sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(i + 1), p[0], p[1]);
      }
    });
  };
  RU.quads.forEach((q, i) => drawQuad(q, false, i ? 'rgba(120,200,140,.95)' : 'rgba(201,162,39,.95)'));
  if (RU.cur.length) drawQuad(RU.cur, RU.cur.length < 4, 'rgba(120,180,255,.95)');

  /* وضعیت و دکمه‌ها */
  const save = document.getElementById('ruSave');
  const dims = document.getElementById('ruDimsRow');
  const info = document.getElementById('ruPieceInfo');
  if (info) {
    info.textContent = RU.quads.length
      ? fa(RU.quads.length) + ' تکه ثبت شده' + (RU.cur.length ? ' · تکهٔ جدید: ' + fa(RU.cur.length) + '/۴' : '')
      : '';
  }
  const all = ruAllQuads();
  const check = all.length ? kcRoomUpload.validateAll(all) : { ok: false, reason: '' };
  if (!all.length || RU.cur.length && RU.cur.length < 4) {
    ruStatus(RU.tool === 'mascara'
      ? 'روی مبل و اشیا بکشید تا کاشی رویشان نیفتد'
      : (RU.cur.length ? fa(RU.cur.length) + ' از ۴ گوشه — ادامه بدهید' : 'روی تصویر ضربه بزنید تا گوشه بگذارید'));
    if (save) save.disabled = true;
    if (dims) dims.hidden = true;
    return;
  }
  if (!check.ok) {
    ruStatus(check.reason);
    if (save) save.disabled = true;
    if (dims) dims.hidden = true;
    return;
  }
  RU.dims = kcRoomUpload.guessRoomDims(check.quads[0], widthCm) || { W: 350, L: 350, wallH: 260 };
  ruStatus('');
  if (save) save.disabled = false;
  if (dims) {
    dims.hidden = false;
    let txt = 'اندازهٔ حدسی: ' + fa(RU.dims.W) + '×' + fa(RU.dims.L) + ' سانتی‌متر';
    if (check.quads.length > 1) txt += ' · ' + fa(check.quads.length) + ' تکه';
    if (RU.strokes.length) txt += ' · ماسک اشیا فعال';
    dims.textContent = txt;
  }
}

function ruBindCanvas() {
  const cv = document.getElementById('ruCanvas');
  if (!cv || cv.dataset.bound === '1') return;
  cv.dataset.bound = '1';

  const relPos = (ev) => {
    const r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width;
    const y = (ev.clientY - r.top) / r.height;
    return (x < 0 || x > 1 || y < 0 || y > 1) ? null : [x, y];
  };

  /* --- ابزار چهارگوش: هر کلیک یک گوشه --- */
  const addCorner = (p) => {
    if (!p) return;
    if (RU.cur.length >= 4) RU.cur = [];
    RU.cur.push(p);
    // با کامل شدن چهار گوشه، خودکار به فهرست تکه‌ها می‌رود
    if (RU.cur.length === 4) {
      const chk = kcRoomUpload.validateQuad(RU.cur);
      if (chk.ok) {
        RU.quads.push(chk.quad);
        RU.cur = [];
      }
    }
    ruDraw();
  };

  /* --- ابزار قلم: کشیدن با فشردن --- */
  const strokeStart = (p) => {
    if (!p) return;
    RU.drawing = true;
    RU.curStroke = [p];
  };
  const strokeMove = (p) => {
    if (!RU.drawing || !p || !RU.curStroke) return;
    const last = RU.curStroke[RU.curStroke.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.004) return;  // فیلتر نقطه‌های ریز
    RU.curStroke.push(p);
    ruDraw();
  };
  const strokeEnd = () => {
    if (!RU.drawing) return;
    RU.drawing = false;
    if (RU.curStroke && RU.curStroke.length > 1 && RU.strokes.length < kcObjectMask.MAX_STROKES) {
      RU.strokes.push(RU.curStroke);
    }
    RU.curStroke = null;
    ruDraw();
  };

  const isBrush = () => RU.tool === 'mascara';

  cv.addEventListener('mousedown', (ev) => {
    const p = relPos(ev);
    if (isBrush()) { ev.preventDefault(); strokeStart(p); } else addCorner(p);
  });
  cv.addEventListener('mousemove', (ev) => { if (isBrush() && RU.drawing) { ev.preventDefault(); strokeMove(relPos(ev)); } });
  window.addEventListener('mouseup', () => { if (RU.drawing) strokeEnd(); });

  cv.addEventListener('touchstart', (ev) => {
    const t = ev.touches && ev.touches[0];
    if (!t) return;
    ev.preventDefault();
    const p = relPos({ clientX: t.clientX, clientY: t.clientY });
    if (isBrush()) strokeStart(p); else addCorner(p);
  }, { passive: false });
  cv.addEventListener('touchmove', (ev) => {
    const t = ev.touches && ev.touches[0];
    if (!t || !RU.drawing) return;
    ev.preventDefault();
    strokeMove(relPos({ clientX: t.clientX, clientY: t.clientY }));
  }, { passive: false });
  cv.addEventListener('touchend', (ev) => { if (RU.drawing) { ev.preventDefault(); strokeEnd(); } }, { passive: false });
}

function lsOpenUploader() {
  const m = document.getElementById('roomUploadModal');
  if (!m) return;
  RU.quads = []; RU.cur = []; RU.img = null; RU.ready = false;
  RU.strokes = []; RU.drawing = false; RU.curStroke = null; RU.mask = null; RU.tool = 'quad';
  const stage = document.getElementById('ruStage');
  const opts = document.getElementById('ruOpts');
  const tools = document.getElementById('ruTools');
  const brushRow = document.getElementById('ruBrushRow');
  if (stage) stage.hidden = true;
  if (opts) opts.hidden = true;
  if (tools) tools.hidden = true;
  if (brushRow) brushRow.hidden = true;
  document.querySelectorAll('.ru-tool').forEach(b => b.classList.toggle('is-on', b.dataset.tool === 'quad'));
  const nameEl = document.getElementById('ruName'); if (nameEl) nameEl.value = '';
  ruStatus('');
  const save = document.getElementById('ruSave'); if (save) save.disabled = true;
  m.classList.add('show');
}

/* ---------- v2.18: لینک قابل‌اشتراک‌گذاری طرح ----------
 * فروشنده طرح را برای مشتری می‌فرستد؛ مشتری همان اتاق/کاشی/چیدمان را
 * باز می‌کند. کل طرح در hash می‌رود، پس به سرور نمی‌رسد.
 * ⚠️ عکس اتاقِ آپلودی در لینک جا نمی‌شود — صریح به کاربر می‌گوییم. */
function lsShare() {
  const S = (typeof kcShareLink !== 'undefined') ? kcShareLink : null;
  const sp = lsSpaceAt(LS.idx);
  if (!S || !sp) { toast('اشتراک‌گذاری در این مرورگر پشتیبانی نمی‌شود'); return; }
  if (sp.user) {
    toast('اتاق آپلودی در لینک جا نمی‌شود (عکسش بزرگ است) — اتاق‌های آماده را می‌شود فرستاد');
    return;
  }
  const url = S.buildUrl(location.href, {
    roomId: sp.id, floorId: LS.floorId, wallId: LS.wallId,
    grout: LS.grout, offset: LS.off, real: LS.real, split: LS.split, tab: 'spaces',
  });
  if (!url) { toast('ساخت لینک ممکن نشد'); return; }
  if (!S.isSafeLength(url)) { toast('طرح برای لینک بیش از حد بزرگ شد'); return; }
  const done = (ok) => {
    if (ok) toast('لینک کپی شد — برای مشتری بفرستید');
    else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => toast('لینک کپی شد — برای مشتری بفرستید'),
        () => window.prompt('لینک را کپی کنید:', url)
      );
    } else {
      window.prompt('لینک را کپی کنید:', url);
    }
  };
  if (navigator.share) {
    navigator.share({ title: sp.title || 'طرح کاشی', url }).then(() => {}, () => {});
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => done(true), () => done(false));
  } else {
    window.prompt('لینک را کپی کنید:', url);
  }
}

/* خواندن طرح از لینک و باز کردن همان صحنه.
 * فقط وقتی کار می‌کند که فهرست کاشی‌ها بارگذاری شده باشد. */
function lsRestoreFromUrl() {
  const S = (typeof kcShareLink !== 'undefined') ? kcShareLink : null;
  if (!S) return false;
  const st = S.parseHash(location.hash);
  if (!st) return false;
  if (!st.roomId && !st.floorId) return false;
  const all = lsAllSpaces();
  let idx = all.findIndex(x => x.id === st.roomId);
  if (idx < 0) idx = 0;
  // فقط اگر کاشی‌ها هنوز در db هستند
  const has = id => !!(id && (typeof tileByIdSafe === 'function') && tileByIdSafe(id));
  LS.grout = isFinite(st.grout) ? st.grout : LS.grout;
  LS.off = st.offset != null ? st.offset : LS.off;
  LS.real = typeof st.real === 'boolean' ? st.real : LS.real;
  if (isFinite(st.split)) LS.split = st.split;
  lsOpen(idx, has(st.floorId) ? st.floorId : undefined, has(st.wallId) ? st.wallId : undefined);
  if (isFinite(st.grout)) { const el = document.getElementById('lsGrout'); if (el) el.value = String(st.grout); }
  if (st.offset != null) { const el = document.getElementById('lsOff'); if (el) el.value = String(st.offset); }
  const rl = document.getElementById('lsReal'); if (rl) rl.checked = LS.real;
  return true;
}

function lsCloseUploader() {
  const m = document.getElementById('roomUploadModal');
  if (m) m.classList.remove('show');
}

function ruLoadFile(file) {
  if (!file) return;
  if (!/^image\//.test(file.type || '')) { ruStatus('این فایل تصویر نیست'); return; }
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const fit = kcRoomUpload.fitRoomSize(img.naturalWidth, img.naturalHeight, 1600);
      const cv = document.createElement('canvas');
      cv.width = fit.w; cv.height = fit.h;
      cv.getContext('2d').drawImage(img, 0, 0, fit.w, fit.h);
      /* فشرده‌سازی: سقف حجم، تا localStorage پر نشود و رندر سبک بماند */
      let dataUrl = '';
      let q = 0.82;
      for (let i = 0; i < 5; i++) {
        dataUrl = cv.toDataURL('image/jpeg', q);
        const kb = Math.round(dataUrl.length * 0.75 / 1024);
        if (kb <= kcRoomUpload.MAX_ROOM_KB) break;
        q -= 0.12;
      }
      const photo = document.getElementById('ruPhoto');
      photo.src = dataUrl;
      RU.img = dataUrl;
      photo.onload = () => {
        RU.ready = true;
        const stage = document.getElementById('ruStage');
        const opts = document.getElementById('ruOpts');
        const tools = document.getElementById('ruTools');
        if (stage) stage.hidden = false;
        if (opts) opts.hidden = false;
        if (tools) tools.hidden = false;
        ruBindCanvas();
        ruDraw();
      };
    };
    img.onerror = () => ruStatus('عکس باز نشد — فایل دیگری امتحان کنید');
    img.src = fr.result;
  };
  fr.onerror = () => ruStatus('خواندن فایل ممکن نشد');
  fr.readAsDataURL(file);
}

function ruSaveRoom() {
  const valid = ruAllQuads();
  if (!valid.length) { ruStatus('حداقل یک ناحیه بکشید'); return; }
  const chk = kcRoomUpload.validateAll(valid);
  if (!chk.ok) { ruStatus(chk.reason); return; }
  if (!RU.img) { ruStatus('اول عکس انتخاب کنید'); return; }
  if (USER_ROOMS.length >= kcRoomUpload.MAX_ROOMS) {
    ruStatus('حداکثر ' + fa(kcRoomUpload.MAX_ROOMS) + ' اتاق ذخیره می‌شود — یکی را حذف کنید');
    return;
  }
  const nameEl = document.getElementById('ruName');
  const widthEl = document.getElementById('ruWidth');
  const surfEl = document.getElementById('ruSurface');
  const kind = (surfEl && surfEl.value) || 'floor';
  const dims = kcRoomUpload.guessRoomDims(chk.quads[0], +((widthEl || {}).value) || 350) || { W: 350, L: 350, wallH: 260 };
  const title = ((nameEl && nameEl.value) || '').trim() || 'اتاق من';

  /* ماسک اشیا: همان قالبی که lsWarp می‌خواند. اگر قلمی کشیده نشده، null
   * می‌ماند تا رندر مثل قبل کار کند. */
  ruSyncMask();
  const mask = RU.mask && kcObjectMask.maskCoverage(RU.mask) > 0.0005 ? RU.mask : null;

  /* هندسه: یک تکه → چهارگوش تنها (سازگار با v2.16)، چند تکه → فهرست */
  const geo = chk.quads.length === 1 ? chk.quads[0] : chk.quads;

  const room = {
    id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    img: RU.img,
    title,
    room: 'custom',
    dims,
    floor: kind === 'floor' ? geo : null,
    wall: kind === 'wall' ? geo : null,
    maskF: null, maskW: null,
    /* مسیرهای قلم را ذخیره می‌کنیم، نه ماسکِ رستری.
     * ماسک ۸۰ هزار پیکسل دارد و در JSON چند صد کیلوبایت می‌شود؛
     * مسیرها چند صد نقطه‌اند و ماسک هر بار از نو ساخته می‌شود. */
    userStrokes: RU.strokes.length ? RU.strokes.map(st => st.map(p => [
      Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000,
    ])) : null,
    userBrush: +((document.getElementById('ruBrush') || {}).value) || 6,
    user: true,
    added: Date.now(),
  };
  USER_ROOMS.push(room);
  if (!roomsSave()) {
    USER_ROOMS.pop();
    ruStatus('حافظهٔ مرورگر پر است — چند اتاق قدیمی را حذف کنید');
    return;
  }
  lsCloseUploader();
  lsMount();
  const idx = lsAllSpaces().findIndex(x => x.id === room.id);
  if (idx >= 0) lsOpen(idx);
}

function ruBind() {
  const close = document.getElementById('ruClose');
  if (close) close.onclick = lsCloseUploader;
  const file = document.getElementById('ruFile');
  if (file) file.onchange = () => { ruLoadFile(file.files && file.files[0]); file.value = ''; };
  const reset = document.getElementById('ruReset');
  if (reset) reset.onclick = () => { RU.quads = []; RU.cur = []; RU.strokes = []; RU.mask = null; ruDraw(); };
  const save = document.getElementById('ruSave');
  if (save) save.onclick = ruSaveRoom;
  const width = document.getElementById('ruWidth');
  if (width) width.oninput = () => { if (RU.quads.length) ruDraw(); };
  const surf = document.getElementById('ruSurface');
  if (surf) surf.onchange = () => { RU.kind = surf.value; ruDraw(); };
  /* انتخاب ابزار */
  document.querySelectorAll('.ru-tool').forEach(btn => {
    btn.onclick = () => {
      RU.tool = btn.dataset.tool || 'quad';
      document.querySelectorAll('.ru-tool').forEach(b => b.classList.toggle('is-on', b === btn));
      const brushRow = document.getElementById('ruBrushRow');
      if (brushRow) brushRow.hidden = RU.tool !== 'mascara';
      ruDraw();
    };
  });
  const brush = document.getElementById('ruBrush');
  if (brush) brush.oninput = () => ruDraw();
  const maskClear = document.getElementById('ruMaskClear');
  if (maskClear) maskClear.onclick = () => { RU.strokes = []; RU.mask = null; ruDraw(); };
  const addPiece = document.getElementById('ruAddPiece');
  if (addPiece) addPiece.onclick = () => {
    // تکهٔ نیمه‌کاره دور ریخته می‌شود؛ تکهٔ بعدی از نو کشیده می‌شود
    RU.cur = [];
    if (RU.tool !== 'quad') {
      RU.tool = 'quad';
      document.querySelectorAll('.ru-tool').forEach(b => b.classList.toggle('is-on', b.dataset.tool === 'quad'));
      const brushRow = document.getElementById('ruBrushRow');
      if (brushRow) brushRow.hidden = true;
    }
    ruDraw();
  };
  const m = document.getElementById('roomUploadModal');
  if (m) m.addEventListener('click', (ev) => { if (ev.target === m) lsCloseUploader(); });
}

document.addEventListener('DOMContentLoaded', () => {
  const t = setInterval(() => {
    if (document.getElementById('spGrid')) {
      roomsLoad(); lsMount(); lsBind(); ruBind(); clearInterval(t);
      /* v2.18: اگر کاربر از یک لینک اشتراکی آمده، همان طرح را باز کن.
       * کمی صبر می‌کنیم تا app.js فهرست کاشی‌ها را بارگذاری کند. */
      setTimeout(() => { try { lsRestoreFromUrl(); } catch (e) {} }, 900);
    }
  }, 400);
});