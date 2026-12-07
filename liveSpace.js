/* ===== کاشی‌چین v2.11 — فضای زنده: تعویض کاشی روی عکس واقعی =====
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
  {
    id: 'ls-living-beige', img: 'tiles/img/ali/spaces/g21.jpg', title: 'پذیرایی بژ روشن', room: 'living',
    dims: { W: 400, L: 450, wallH: 260 },
    floor: [[0.000, 0.452], [1.000, 0.510], [1.000, 1.000], [0.000, 1.000]],
    maskF: 'tiles/img/ali/spaces/ls-living-beige-f.png',
    wall: [[0.420, 0.000], [1.000, 0.000], [1.000, 0.505], [0.428, 0.485]],
    maskW: 'tiles/img/ali/spaces/ls-living-beige-w.png',
  },
  {
    id: 'ls-living-white', img: 'tiles/img/ali/spaces/g05.jpg', title: 'پذیرایی مرمر سفید', room: 'living',
    dims: { W: 380, L: 420, wallH: 250 },
    floor: [[0.000, 0.000], [1.000, 0.000], [1.000, 1.000], [0.000, 1.000]],
    maskF: 'tiles/img/ali/spaces/ls-living-white-f.png',
    wall: null, maskW: null,
  },
  {
    id: 'ls-bath-white', img: 'tiles/img/ali/spaces/g10.jpg', title: 'حمام مرمر کلاکاتا', room: 'bath',
    dims: { W: 300, L: 320, wallH: 260 },
    floor: [[0.000, 0.875], [0.700, 0.885], [0.740, 1.000], [0.000, 1.000]],
    maskF: 'tiles/img/ali/spaces/ls-bath-white-f.png',
    wall: [[0.000, 0.000], [1.000, 0.000], [1.000, 0.875], [0.000, 0.875]],
    maskW: 'tiles/img/ali/spaces/ls-bath-white-w.png',
  },
  {
    id: 'ls-living-black', img: 'tiles/img/ali/spaces/g09.jpg', title: 'پذیرایی سنگ مشکی', room: 'living',
    dims: { W: 420, L: 460, wallH: 260 },
    floor: [[0.000, 0.372], [1.000, 0.320], [1.000, 1.000], [0.000, 1.000]],
    maskF: 'tiles/img/ali/spaces/ls-living-black-f.png',
    wall: null, maskW: null,
  },
  {
    id: 'ls-living-top', img: 'tiles/img/ali/spaces/g24.jpg', title: 'پذیرایی از بالا', room: 'living',
    dims: { W: 400, L: 400, wallH: 250 },
    floor: [[0.000, 0.000], [1.000, 0.000], [1.000, 1.000], [0.000, 1.000]],
    maskF: 'tiles/img/ali/spaces/ls-living-top-f.png',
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
];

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
  const sp = LIVE_SPACES[LS.idx];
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
  const sp = LIVE_SPACES[LS.idx];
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
  const mF = lsMaskGet(sp.maskF), mW = lsMaskGet(sp.maskW);
  if (mF === 'loading' || mW === 'loading') return;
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
  const sp = LIVE_SPACES[idx];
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
    const sp = LIVE_SPACES[LS.idx];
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
  const ex = document.getElementById('lsExport');
  if (ex) ex.onclick = () => {
    const cv = document.getElementById('lsCanvas');
    if (!cv) return;
    cv.toBlob(b => {
      if (!b) { toast('ساخت عکس ناموفق بود'); return; }
      const file = new File([b], 'فضای-زنده-' + (LIVE_SPACES[LS.idx].title || '') + '.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'هلدینگ سامان' }).catch(() => {});
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('عکس فضای زنده ذخیره شد 📷');
    }, 'image/png');
  };
  /* استعلام واتساپ (v2.9 — مثل Tilelook: تصویرسازی → استعلام) */
  const wa = document.getElementById('lsWa');
  if (wa) wa.onclick = () => {
    const sp = LIVE_SPACES[LS.idx];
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
  if (host.childElementCount === LIVE_SPACES.length && host.dataset.bound === '1') return;
  host.textContent = '';
  LIVE_SPACES.forEach((sp, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ls-card';
    btn.dataset.ls = String(i);
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = sp.img;
    img.alt = sp.title || '';
    const badge = document.createElement('span');
    badge.className = 'ls-badge';
    badge.textContent = 'زنده';
    const meta = document.createElement('span');
    meta.className = 'ls-meta';
    const b = document.createElement('b');
    b.textContent = sp.title || '';
    const it = document.createElement('i');
    it.textContent = sp.wall ? 'کف + دیوار قابل تعویض' : 'کف قابل تعویض';
    meta.append(b, it);
    btn.append(img, badge, meta);
    btn.onclick = () => lsOpen(i);
    host.appendChild(btn);
  });
  const c = document.getElementById('lsCount');
  if (c) c.textContent = fa(LIVE_SPACES.length) + ' فضای قابل ویرایش';
  host.dataset.bound = '1';
}

document.addEventListener('DOMContentLoaded', () => {
  const t = setInterval(() => {
    if (document.getElementById('spGrid')) { lsMount(); lsBind(); clearInterval(t); }
  }, 400);
});