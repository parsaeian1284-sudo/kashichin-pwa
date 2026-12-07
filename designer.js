/* ============================================================
   کاشی‌چین v2.11 — «اتاق فکر طراحی» (طراح هوشمند)
   عکس فضا تحلیل رنگی می‌شود (k-means روی LAB)، کاشی‌های کاتالوگ
   با پالِت + سبک انتخابی + قواعد فرمت/روشنی نمره می‌گیرند و سه
   پیشنهاد کامل (هم‌آوا / تضاد / امضا) با دلیل و آمار کارتن ساخته
   می‌شود. پیش‌نمایش زنده با موتور فضاهای زنده + کارت پیشنهاد PNG.
   همه‌چیز روی دستگاه خود کاربر — بدون سرور و بدون API.
   ============================================================ */
'use strict';

const dsEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DS = {
  mounted: false, running: false,
  spIdx: 0, style: 'modern', tone: 'neutral',
  feat: {},            // id → [L,a,b,std,warm]
  featReady: false,
  palette: null,       // [{lab:[L,a,b], hex, w}]
  props: [],           // سه پیشنهاد
};

const DS_STYLE_KEY = 'kc28style_v1';
const DS_FEAT_KEY = 'kc28feat_v1';

const DS_STYLES = [
  { id: 'modern', label: 'مدرن' },
  { id: 'classic', label: 'کلاسیک' },
  { id: 'minimal', label: 'مینیمال' },
  { id: 'luxury', label: 'لوکس' },
  { id: 'rustic', label: 'روستیک' },
];
const DS_TONES = [
  { id: 'warm', label: 'گرم' },
  { id: 'neutral', label: 'خنثی' },
  { id: 'cool', label: 'سرد' },
];

/* ---------- ابزار رنگ: sRGB → LAB (D65) ---------- */
function dsRgb2Lab(r, g, b) {
  const f = u => { u /= 255; return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); };
  const R = f(r), G = f(g), B = f(b);
  let X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let Y = (R * 0.2126 + G * 0.7152 + B * 0.0722);
  let Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const h = u => u > 0.008856 ? Math.cbrt(u) : (7.787 * u + 16 / 116);
  X = h(X); Y = h(Y); Z = h(Z);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
function dsLab2Rgb(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = u => { const u3 = u * u * u; return u3 > 0.008856 ? u3 : (u - 16 / 116) / 7.787; };
  const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const R = X * 3.2406 + Y * -1.5372 + Z * -0.4986;
  const G = X * -0.9689 + Y * 1.8758 + Z * 0.0415;
  const B = X * 0.0557 + Y * -0.2040 + Z * 1.0570;
  const g2 = u => { u = Math.max(0, Math.min(1, u)); return u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055; };
  return [Math.round(g2(R) * 255), Math.round(g2(G) * 255), Math.round(g2(B) * 255)];
}
const dsHexOf = lab => '#' + dsLab2Rgb(lab[0], lab[1], lab[2]).map(v => v.toString(16).padStart(2, '0')).join('');

/* ---------- ویژگی رنگی هر کاشی (۲۴×۲۴ نمونه) ---------- */
function dsFeatKey(t) {
  return t.id + '|' + (t.pattern || '') + '|' + (t.seed || 0) + '|' + (t.base || '') + '|' + (t.img || '');
}
function dsComputeFeat(tile) {
  return new Promise(resolve => {
    let src = '';
    try { src = tileImgSrc(tile); } catch (e) { return resolve(null); }
    if (!src) return resolve(null);
    const im = new Image();
    im.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = 24; cv.height = 24;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(im, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data;
        let sL = 0, sA = 0, sB = 0, warm = 0;
        const Ls = [];
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          const lab = dsRgb2Lab(d[i], d[i + 1], d[i + 2]);
          sL += lab[0]; sA += lab[1]; sB += lab[2];
          if (lab[2] > 6) warm++;
          Ls.push(lab[0]);
        }
        const n = Math.max(1, Ls.length);
        const mL = sL / n, mA = sA / n, mB = sB / n;
        let vv = 0;
        for (const L of Ls) vv += (L - mL) * (L - mL);
        const std = Math.sqrt(vv / n);
        resolve([+mL.toFixed(1), +mA.toFixed(1), +mB.toFixed(1), +std.toFixed(1), +(warm / n)]);
      } catch (e) { resolve(null); }
    };
    im.onerror = () => resolve(null);
    im.src = src;
  });
}
function dsFeatLoad() {
  try {
    const raw = JSON.parse(localStorage.getItem(DS_FEAT_KEY) || 'null');
    if (raw && raw.v === 1 && raw.map) DS.feat = raw.map;
  } catch (e) {}
}
function dsFeatSave() {
  try { localStorage.setItem(DS_FEAT_KEY, JSON.stringify({ v: 1, map: DS.feat })); } catch (e) {}
}
/* اطمینان از وجود ویژگی همهٔ کاشی‌ها — دسته‌ای تا UI فریز نشود */
function dsEnsureFeats() {
  return new Promise(resolve => {
    const tiles = (typeof db !== 'undefined' && db && db.tiles) || [];
    const missing = tiles.filter(t => !DS.feat[dsFeatKey(t)]);
    if (!missing.length) { DS.featReady = true; return resolve(); }
    let i = 0, done = 0;
    const CHUNK = 14;
    const step = () => {
      const batch = missing.slice(i, i + CHUNK);
      if (!batch.length) { dsFeatSave(); DS.featReady = true; return resolve(); }
      i += CHUNK;
      batch.forEach(t => {
        dsComputeFeat(t).then(f => {
          if (f) DS.feat[dsFeatKey(t)] = f;
          done++;
          if (done >= missing.length) { dsFeatSave(); DS.featReady = true; resolve(); }
        });
      });
      setTimeout(step, 30);
    };
    step();
  });
}
/* گرم‌کردن پس‌زمینه: وقتی بیکار است ویژگی همهٔ کاشی‌ها را از قبل بساز */
function dsWarmup() {
  const t = setInterval(() => {
    if (typeof db !== 'undefined' && db && db.tiles && db.tiles.length) {
      clearInterval(t);
      const ric = window.requestIdleCallback || (fn => setTimeout(fn, 400));
      ric(() => dsEnsureFeats());
    }
  }, 800);
}

/* ---------- پالت عکس فضا: k-means روی ۶۴×۶۴ ---------- */
function dsPaletteOf(img) {
  return new Promise(resolve => {
    const go = () => {
      try {
        const S = 64;
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const cv = document.createElement('canvas');
        cv.width = S; cv.height = Math.max(8, Math.round(S * ih / iw));
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, cv.width, cv.height);
        const d = g.getImageData(0, 0, cv.width, cv.height).data;
        const px = [];
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          px.push(dsRgb2Lab(d[i], d[i + 1], d[i + 2]));
        }
        if (px.length < 50) return resolve(null);
        const K = 5;
        // مقداردهی اولیه قطعی: نمونه‌های پخش‌شده بر اساس روشنایی
        const sorted = px.slice().sort((a, b) => a[0] - b[0]);
        const cents = [];
        for (let k = 0; k < K; k++) cents.push(sorted[Math.floor((k + 0.5) / K * sorted.length)].slice());
        for (let it = 0; it < 12; it++) {
          const sum = cents.map(() => [0, 0, 0, 0]);
          for (const p of px) {
            let bi = 0, bd = 1e9;
            for (let k = 0; k < K; k++) {
              const c = cents[k];
              const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
              if (dd < bd) { bd = dd; bi = k; }
            }
            const s = sum[bi];
            s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
          }
          for (let k = 0; k < K; k++) {
            if (sum[k][3]) { cents[k] = [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]]; }
          }
        }
        const counts = cents.map(() => 0);
        for (const p of px) {
          let bi = 0, bd = 1e9;
          for (let k = 0; k < K; k++) {
            const c = cents[k];
            const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
            if (dd < bd) { bd = dd; bi = k; }
          }
          counts[bi]++;
        }
        const out = [];
        for (let k = 0; k < K; k++) {
          if (!counts[k]) continue;
          out.push({ lab: cents[k], hex: dsHexOf(cents[k]), w: counts[k] / px.length });
        }
        out.sort((a, b) => b.w - a.w);
        resolve(out);
      } catch (e) { resolve(null); }
    };
    if (img.complete && img.naturalWidth) go();
    else {
      img.addEventListener('load', go, { once: true });
      img.addEventListener('error', () => resolve(null), { once: true });
    }
  });
}

/* ---------- موتور نمره‌دهی ---------- */
function dsScoreTile(t, f, sp, style, tone, pal) {
  if (!f) return -1;
  const [L, A, Bc, std, warm] = f;
  const area = (t.w || 60) * (t.h || 60);
  let s = 0.35; // پایه

  // ۱) پیش‌فرض سبک
  if (style === 'modern') {
    s += area >= 3600 ? 0.16 : area >= 1600 ? 0.08 : 0;
    s += std < 9 ? 0.12 : std < 16 ? 0.04 : -0.05;
    s += Math.abs(Bc) < 16 ? 0.08 : 0;
  } else if (style === 'classic') {
    s += L >= 62 ? 0.14 : L >= 50 ? 0.05 : -0.06;
    s += std >= 7 && std <= 30 ? 0.14 : std > 30 ? 0.02 : -0.02;
    s += Bc > 4 ? 0.08 : 0;
  } else if (style === 'minimal') {
    s += std < 6 ? 0.16 : std < 12 ? 0.05 : -0.06;
    s += (L >= 68 && L <= 88) ? 0.12 : (L >= 48 && L <= 66 && Math.abs(A) < 6 && Math.abs(Bc) < 8) ? 0.10 : 0;
    s += area >= 2400 ? 0.07 : 0;
  } else if (style === 'luxury') {
    s += std >= 13 ? 0.15 : std >= 7 ? 0.05 : -0.03;
    s += (L <= 38 && std >= 10) ? 0.12 : L >= 70 ? 0.06 : 0;
    s += area >= 3600 ? 0.10 : 0;
  } else if (style === 'rustic') {
    s += Bc > 6 ? 0.12 : 0;
    s += (L >= 38 && L <= 72) ? 0.10 : 0;
    s += std >= 5 && std <= 22 ? 0.08 : 0;
    s += (t.pattern === 'wood' || t.pattern === 'speckle') ? 0.10 : 0;
  }

  // ۲) دمای انتخابی کاربر
  if (tone === 'warm') s += Bc > 6 ? 0.12 : Bc > 0 ? 0.05 : -0.04;
  else if (tone === 'cool') s += (Bc < 2 || A < 0) ? 0.10 : Bc > 10 ? -0.05 : 0;
  else s += Math.abs(Bc) < 14 ? 0.05 : 0;

  // ۳) هماهنگی با پالت واقعی فضا
  if (pal && pal.length) {
    let bd = 1e9;
    for (const c of pal) {
      const dd = Math.sqrt((L - c.lab[0]) ** 2 + (A - c.lab[1]) ** 2 + (Bc - c.lab[2]) ** 2);
      if (dd < bd) bd = dd;
    }
    s += Math.exp(-bd / 26) * 0.22;
  }

  // ۴) پیش‌فرض نوع فضا
  if (sp.room === 'bath') {
    s += L >= 55 ? 0.08 : 0;
    s += area <= 3600 ? 0.05 : 0; // فرمت کوچک‌تر برای حمام
  } else {
    s += area >= 2400 ? 0.06 : 0;
  }
  return s;
}

/* ---------- ساخت سه پیشنهاد ---------- */
function dsBuildProps(sp, pal) {
  const tiles = (db.tiles || []).filter(t => {
    const k = dsFeatKey(t);
    return DS.feat[k];
  });
  const feats = tiles.map(t => ({ t, f: DS.feat[dsFeatKey(t)] }));
  const sc = feats.map(x => ({ ...x, s: dsScoreTile(x.t, x.f, sp, DS.style, DS.tone, pal) }));
  const byScore = sc.slice().sort((a, b) => b.s - a.s);
  const roomL = pal && pal.length
    ? pal.reduce((a, c) => a + c.lab[0] * c.w, 0) / pal.reduce((a, c) => a + c.w, 0)
    : 60;

  const used = new Set();
  const pick = (fn, exclude) => {
    let best = null;
    for (const x of byScore) {
      if (used.has(x.t.id) || (exclude && exclude(x))) continue;
      const v = fn(x);
      if (v < 0) continue;
      if (!best || v > best.v) best = { x, v };
    }
    return best ? best.x : null;
  };
  const dLab = (x, lab) => Math.sqrt((x.f[0] - lab[0]) ** 2 + (x.f[1] - lab[1]) ** 2 + (x.f[2] - lab[2]) ** 2);

  /* درصد هماهنگی: برای هر فلسفه فرمول جدا — واقعاً تفاوت‌دار می‌شود */
  const domLab = pal && pal.length ? pal[0].lab : [roomL, 0, 0];
  const dTo = x => Math.sqrt((x.f[0] - domLab[0]) ** 2 + (x.f[1] - domLab[1]) ** 2 + (x.f[2] - domLab[2]) ** 2);
  const dsMatchFor = (key, fx, wx) => {
    const harm = 0.6 * Math.exp(-dTo(fx) / 30) + (wx ? 0.4 * Math.exp(-dTo(wx) / 34) : 0.4 * Math.exp(-dTo(fx) / 34));
    let m;
    if (key === 'tone') m = 0.84 * harm + 0.16 * Math.min(1, fx.s);
    else if (key === 'contrast') {
      const dl = Math.abs(Math.abs(fx.f[0] - roomL) - 24);
      m = 0.52 * Math.exp(-dl / 16) + 0.28 * Math.exp(-(wx ? dTo(wx) : dTo(fx)) / 36) + 0.20 * Math.min(1, fx.s);
    } else {
      m = 0.46 * Math.min(1, fx.f[3] / 28) + 0.26 * Math.exp(-(wx ? dTo(wx) : dTo(fx)) / 42) + 0.28 * Math.min(1, fx.s * 0.92);
    }
    const cap = key === 'tone' ? 96 : key === 'contrast' ? 93 : 90;
    return Math.max(70, Math.min(cap, Math.round(56 + 44 * m)));
  };

  const mk = (key, name, fx, wx) => {
    if (!fx) return null;
    used.add(fx.t.id);
    let wx2 = wx || null;
    if (wx2) used.add(wx2.t.id);
    const lsOff = (typeof LS !== 'undefined' && LS.off != null) ? LS.off : 50;
    const lsGrout = (typeof LS !== 'undefined' && LS.grout != null) ? LS.grout : 2;
    const stF = (typeof statsFor === 'function') ? statsFor(fx.t, sp.dims.W, sp.dims.L, lsOff, dsWaste(), lsGrout) : null;
    const stW = (wx2 && sp.wall && typeof statsFor === 'function') ? statsFor(wx2.t, sp.dims.W, sp.dims.wallH, lsOff, dsWaste(), lsGrout) : null;
    const match = dsMatchFor(key, fx, wx2);
    return { key, name, floor: fx, wall: wx2, match, stF, stW };
  };

  const props = [];
  // ۱) هم‌آوای فضا — کف هم‌خانواده پالت، دیوار روشن‌تر و آرام‌تر
  {
    const fl = pick(x => x.s + Math.exp(-dLab(x, domLab) / 18), null);
    let wl = null;
    if (sp.wall && fl) {
      const targetL = Math.min(88, fl.f[0] + 16);
      wl = pick(x => x.s - Math.abs(x.f[0] - targetL) / 40 - x.f[3] / 90, x => x.t.id === (fl && fl.t.id));
    }
    const p = mk('tone', 'هم‌آوای فضا', fl, wl);
    if (p) props.push(p);
  }
  // ۲) تضاد متعادل — کف تیره‌تر + دیوار روشن (یا برعکس در اتاق تاریک)
  {
    const darkFirst = roomL > 55;
    let fl = null, wl = null;
    if (darkFirst) {
      fl = pick(x => x.s + (x.f[0] >= 26 && x.f[0] <= 52 ? 0.22 : -0.1) - Math.abs(x.f[3] - 9) / 80, null);
      if (sp.wall) wl = pick(x => x.s + (x.f[0] >= 64 ? 0.2 : -0.1) - x.f[3] / 90, x => x.t.id === (fl && fl.t.id));
    } else {
      if (sp.wall) wl = pick(x => x.s + (x.f[0] <= 46 ? 0.2 : -0.08), null);
      fl = pick(x => x.s + (x.f[0] >= 62 ? 0.18 : 0), x => x.t.id === (wl && wl.t.id));
    }
    const p = mk('contrast', 'تضاد متعادل', fl, wl);
    if (p) props.push(p);
  }
  // ۳) امضای طراح — کف با شخصیت (رگه/تیرگی)، دیوار آرام
  {
    const fl = pick(x => x.s * 0.5 + x.f[3] / 55 + (x.f[0] < 40 ? 0.10 : 0) + ((x.t.w || 0) >= 70 ? 0.06 : 0), null);
    let wl = null;
    if (sp.wall) wl = pick(x => x.s + (60 - Math.min(60, x.f[3])) / 70 + (x.f[0] >= 60 ? 0.08 : 0), x => x.t.id === (fl && fl.t.id));
    const p = mk('signature', 'امضای طراح', fl, wl);
    if (p) props.push(p);
  }
  return props.filter(Boolean);
}
function dsWaste() {
  try { const el = document.getElementById('rmWaste'); return el ? (+el.value || 10) : 10; } catch (e) { return 10; }
}

/* ---------- دلیل‌ها (چیز‌ها) هر پیشنهاد ---------- */
function dsChips(p) {
  const styleLabel = (DS_STYLES.find(s => s.id === DS.style) || {}).label || '';
  const toneLabel = (DS_TONES.find(s => s.id === DS.tone) || {}).label || '';
  const out = [];
  const chip = (x, role) => {
    const [L, A, Bc, std] = x.f;
    const t = x.t;
    const list = [];
    list.push('فرمت ' + fa(t.w || 60) + '×' + fa(t.h || 60));
    list.push('روشنی ' + fa(Math.round(L)));
    list.push(std >= 13 ? 'رگهٔ خاص' : std >= 6 ? 'بافت ملایم' : 'سطح یکدست');
    if (role === 'floor') list.push('هماهنگ ' + fa(p.match) + '٪ با پالت');
    if (Bc > 8) list.push('تن رنگ گرم');
    else if (Bc < -2 || A < -2) list.push('تن رنگ سرد');
    return list.slice(0, role === 'floor' ? 4 : 3);
  };
  out.push({ role: 'floor', label: 'کف', chips: chip(p.floor, 'floor') });
  if (p.wall) out.push({ role: 'wall', label: 'دیوار', chips: chip(p.wall, 'wall') });
  out.push({ role: 'meta', label: '', chips: [styleLabel + ' · ' + toneLabel, p.name] });
  return out;
}

/* ---------- اجرای «اتاق فکر» ---------- */
const DS_STEPS = [
  'خواندن رنگ‌های فضا…',
  'ثبت سلیقهٔ شما…',
  'اسکن کاشی‌های کاتالوگ…',
  'گزینش بهترین جفت‌ها…',
  'نگارش پیشنهاد…',
];
async function dsRun() {
  if (DS.running) return;
  DS.running = true;
  const runBtn = document.getElementById('dsRun');
  if (runBtn) { runBtn.disabled = true; runBtn.textContent = 'در حال تفکر…'; }
  const think = document.getElementById('dsThink');
  const result = document.getElementById('dsResult');
  if (result) result.style.display = 'none';
  if (think) {
    think.style.display = 'block';
    think.innerHTML = '<div class="ds-prog"><i></i></div>' +
      DS_STEPS.map((s, i) => `<div class="ds-step" data-i="${i}"><span class="ds-dot"></span>${s}</div>`).join('');
  }
  const markStep = i => {
    if (!think) return;
    const el = think.querySelector(`.ds-step[data-i="${i}"]`);
    if (el) el.classList.add('done');
    const bar = think.querySelector('.ds-prog i');
    if (bar) bar.style.width = Math.round((i + 1) / DS_STEPS.length * 100) + '%';
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    markStep(0);
    const sp = LIVE_SPACES[DS.spIdx];
    const img = tileImageSafe(sp);
    DS.palette = await dsPaletteOf(img);
    await wait(420);
    markStep(1); await wait(360);
    markStep(2);
    if (!DS.featReady) await dsEnsureFeats();
    const n = (db.tiles || []).length;
    const st2 = think && think.querySelector('.ds-step[data-i="2"]');
    if (st2) st2.innerHTML = '<span class="ds-dot"></span>اسکن ' + fa(n) + ' کاشی کاتالوگ…';
    await wait(520);
    markStep(3); await wait(420);
    markStep(4);
    DS.props = dsBuildProps(sp, DS.palette);
    await wait(360);
    if (!DS.props.length) { toast('پیشنهادی ساخته نشد؛ دوباره تلاش کنید'); }
    dsRenderResult(sp);
  } catch (e) {
    toast('اتاق فکر خطا داد: ' + (e && e.message || e));
  }
  DS.running = false;
  if (runBtn) { runBtn.disabled = false; runBtn.textContent = '✨ دوباره بیندیش'; }
}

/* ---------- نتایج ---------- */
function dsTileImgSrc(t) { try { return tileImgSrc(t); } catch (e) { return ''; } }
function dsRenderResult(sp) {
  const think = document.getElementById('dsThink');
  const result = document.getElementById('dsResult');
  if (think) think.style.display = 'none';
  if (!result) return;
  result.style.display = 'block';
  const palEl = document.getElementById('dsPal');
  if (palEl) {
    palEl.innerHTML = DS.palette ? DS.palette.map(c =>
      `<span class="ds-swatch" style="background:${c.hex}" title="${fa(Math.round(c.w * 100))}٪ فضا"></span>`).join('')
      + `<span class="ds-pal-label">پالت ${fa(DS.palette.length)}رنگِ استخراج‌شده از عکس فضا</span>` : '';
  }
  const sum = document.getElementById('dsSummary');
  if (sum) sum.textContent = fa((db.tiles || []).length) + ' کاشی اسکن شد · ' + fa(DS.props.length) + ' پیشنهاد';
  const host = document.getElementById('dsProps');
  if (!host) return;
  host.innerHTML = DS.props.map((p, i) => {
    const fT = p.floor.t;
    const wT = p.wall ? p.wall.t : null;
    const chips = dsChips(p);
    const stats = [];
    if (p.stF) stats.push('کف: ' + fa(p.stF.tiles) + ' کاشی ≈ ' + fa(p.stF.boxes) + ' کارتن');
    if (p.stW) stats.push('دیوار: ' + fa(p.stW.tiles) + ' کاشی ≈ ' + fa(p.stW.boxes) + ' کارتن');
    return `
    <div class="ds-prop" data-p="${i}">
      <div class="ds-prop-head">
        <b>${dsEsc(p.name)}</b>
        <span class="ds-match">${fa(p.match)}٪ هماهنگی</span>
      </div>
      <div class="ds-pair">
        <figure>
          <img loading="lazy" src="${dsEsc(dsTileImgSrc(fT))}" alt="${dsEsc(fT.name || '')}">
          <figcaption><b>کف · ${dsEsc(fT.name || 'بی‌نام')}</b>
            <i>${fT.brand ? dsEsc(fT.brand) + ' · ' : ''}${fa(fT.w)}×${fa(fT.h)} — ${dsEsc(chips[0].chips.join(' · '))}</i></figcaption>
        </figure>
        ${wT ? `<figure>
          <img loading="lazy" src="${dsEsc(dsTileImgSrc(wT))}" alt="${dsEsc(wT.name || '')}">
          <figcaption><b>دیوار · ${dsEsc(wT.name || 'بی‌نام')}</b>
            <i>${wT.brand ? dsEsc(wT.brand) + ' · ' : ''}${fa(wT.w)}×${fa(wT.h)} — ${dsEsc(chips[1] ? chips[1].chips.join(' · ') : '')}</i></figcaption>
        </figure>` : `<figure class="ds-only">
          <div class="ds-only-in"><b>فقط کف</b><i>این فضا دیوار قابل تعویض ندارد</i></div>
        </figure>`}
      </div>
      ${stats.length ? `<div class="ds-stats">${stats.map(dsEsc).join(' &nbsp;·&nbsp; ')}</div>` : ''}
      <div class="btn-row">
        <button type="button" class="btn primary ds-apply" data-p="${i}" style="flex:1">▶ نمایش زنده روی عکس فضا</button>
        <button type="button" class="btn ghost ds-save" data-p="${i}">💾 ذخیره</button>
        <button type="button" class="btn ghost ds-card" data-p="${i}">کارت پیشنهاد</button>
      </div>
    </div>`;
  }).join('');
  host.querySelectorAll('.ds-apply').forEach(b => b.onclick = () => {
    const p = DS.props[+b.dataset.p];
    if (!p) return;
    lsOpen(DS.spIdx, p.floor.t.id, p.wall ? p.wall.t.id : null);
  });
  host.querySelectorAll('.ds-save').forEach(b => b.onclick = () => dsSaveProp(+b.dataset.p));
  host.querySelectorAll('.ds-card').forEach(b => b.onclick = () => dsCard(DS.props[+b.dataset.p]));
}

/* ---------- کارت پیشنهاد PNG (۱۰۸۰×۱۳۵۰) ---------- */
function dsRound(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function dsCover(g, img, x, y, w, h, r) {
  g.save(); dsRound(g, x, y, w, h, r); g.clip();
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih);
  g.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
  g.restore();
}
function loadImg(src) {
  return new Promise(res => {
    if (!src) return res(null);
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null);
    im.src = src;
  });
}
async function dsCard(p) {
  if (!p) return;
  toast('ساخت کارت پیشنهاد…');
  const sp = LIVE_SPACES[DS.spIdx];
  const fT = p.floor.t, wT = p.wall ? p.wall.t : null;
  const [imgPhoto, imgF, imgW] = await Promise.all([
    loadImg(sp.img), loadImg(dsTileImgSrc(fT)), wT ? loadImg(dsTileImgSrc(wT)) : Promise.resolve(null),
  ]);
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.direction = 'rtl';
  // زمینه و نوار برند
  g.fillStyle = '#f8f4ec'; g.fillRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#e5c358'); grad.addColorStop(1, '#a67c22');
  g.fillStyle = grad; g.fillRect(0, 0, W, 16);
  // سربرگ
  g.fillStyle = '#181612';
  g.font = '800 52px Vazir, sans-serif'; g.textAlign = 'right';
  g.fillText('هلدینگ سامان', W - 60, 108);
  g.font = '600 27px Vazir, sans-serif'; g.fillStyle = '#8a7a63';
  g.fillText('اتاق فکر طراحی — پیشنهاد ' + p.name, W - 60, 152);
  let dateStr = '';
  try { dateStr = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); } catch (e) {}
  g.font = '500 24px Vazir, sans-serif'; g.fillStyle = '#a2937d'; g.textAlign = 'left';
  g.fillText(dateStr, 60, 152);
  // عکس فضا
  if (imgPhoto) dsCover(g, imgPhoto, 60, 190, 960, 350, 26);
  g.textAlign = 'right';
  g.fillStyle = '#211d18'; g.font = '800 34px Vazir, sans-serif';
  g.fillText(sp.title, W - 84, 596);
  g.font = '500 24px Vazir, sans-serif'; g.fillStyle = '#8a7a63';
  g.fillText('کف ' + fa(sp.dims.W) + '×' + fa(sp.dims.L) + (sp.wall ? ' · دیوار ' + fa(sp.dims.W) + '×' + fa(sp.dims.wallH) : '') + ' سانتی‌متر', W - 84, 634);
  // پالت
  if (DS.palette) {
    let x = W - 84;
    const y = 678;
    g.font = '600 22px Vazir, sans-serif'; g.fillStyle = '#a2937d'; g.textAlign = 'right';
    g.fillText('پالت فضا:', x - 5 * 46 - 14, y + 9);
    for (const c of DS.palette.slice(0, 5)) {
      g.beginPath(); g.arc(x - 16, y, 16, 0, 7);
      g.fillStyle = c.hex; g.fill();
      g.lineWidth = 2; g.strokeStyle = 'rgba(33,29,24,.15)'; g.stroke();
      x -= 46;
    }
  }
  // پنل‌های کاشی
  const py = 730, ph = 360;
  const panel = (img, t, x, pw, roleLabel, st) => {
    if (img) dsCover(g, img, x, py, pw, 250, 20);
    else { g.fillStyle = '#e8e0d2'; dsRound(g, x, py, pw, 250, 20); g.fill(); }
    g.textAlign = 'right';
    g.fillStyle = '#8a5a2b'; g.font = '700 24px Vazir, sans-serif';
    g.fillText(roleLabel, x + pw, py + 296);
    g.fillStyle = '#211d18'; g.font = '800 28px Vazir, sans-serif';
    const nm = (t.name || 'بی‌نام');
    g.fillText(nm.length > 26 ? nm.slice(0, 25) + '…' : nm, x + pw, py + 334);
    g.fillStyle = '#6f6252'; g.font = '500 23px Vazir, sans-serif';
    g.fillText((t.brand ? t.brand + ' · ' : '') + fa(t.w) + '×' + fa(t.h) + (st ? ' · ≈ ' + fa(st.boxes) + ' کارتن' : ''), x + pw, py + 370);
  };
  if (wT) {
    panel(imgF, fT, 564, 456, 'کف', p.stF);
    panel(imgW, wT, 60, 456, 'دیوار', p.stW);
  } else {
    panel(imgF, fT, 210, 660, 'کف', p.stF);
  }
  // نوار آمار
  const stats = [];
  if (p.stF) stats.push('کف: ' + fa(p.stF.tiles) + ' کاشی ≈ ' + fa(p.stF.boxes) + ' کارتن');
  if (p.stW) stats.push('دیوار: ' + fa(p.stW.tiles) + ' کاشی ≈ ' + fa(p.stW.boxes) + ' کارتن');
  g.fillStyle = '#211d18'; dsRound(g, 60, 1150, 960, 92, 20); g.fill();
  g.fillStyle = '#f3e9d8'; g.font = '700 27px Vazir, sans-serif'; g.textAlign = 'center';
  g.fillText((stats.join('   ·   ') || 'انتخاب کاشی') + '  —  هماهنگی ' + fa(p.match) + '٪', W / 2, 1208);
  // پاورقی
  g.fillStyle = '#a2937d'; g.font = '500 23px Vazir, sans-serif';
  g.fillText('طراحی‌شده با استودیوی هوشمند هلدینگ سامان', W / 2, 1300);
  cv.toBlob(b => {
    if (!b) { toast('ساخت عکس ناموفق بود'); return; }
    const file = new File([b], 'کارت-پیشنهاد-' + sp.title + '.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'هلدینگ سامان — ' + p.name }).catch(() => {});
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('کارت پیشنهاد ذخیره شد 🎴');
  }, 'image/png');
}

/* ---------- رابط کاربری تب ---------- */
/* ============================================================
   v2.9 — «اتاق خودت» + «طرح‌های من»
   الهام از Marazzi Stylizer (عکس اتاق خودت) و Floorma (ذخیرهٔ طرح):
   کاربر عکس فضای خودش را می‌گذارد، چهار گوشهٔ کف را لمس می‌کند و
   کاشی دلخواه با هموگرافی پرسپکتیو روی کف واقعیِ او می‌نشیند.
   پیشنهادها هم با دکمهٔ «ذخیره» ماندگار می‌شوند. همه on-device.
   ============================================================ */
const DS_CUSTOM_KEY = 'kc29custom_v1';
const DS_SAVED_KEY = 'kc29saved_v1';
const DS_MAX_CUSTOM = 5;   /* v2.13: با عکس ۷۲۰px جا برای فضاهای بیشتر هست */
const DS_MAX_SAVED = 20;   /* v2.13: رکورد طرح‌ها سبک است؛ سقف قبلی (۹) زود پر می‌شد */

/* --- ماسکِ ساختهٔ لحظه‌ای برای اتاق کاربر: سفید = رنگ نکن، چهارگوشِ سیاه = رنگ کن --- */
function dsMakeMaskRast(quad) {
  const S = 512;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#000000';
  try { g.filter = 'blur(9px)'; } catch (e) {}
  g.beginPath();
  quad.forEach((pt, i) => { const x = pt[0] * S, y = pt[1] * S; i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.closePath(); g.fill();
  try { g.filter = 'none'; } catch (e) {}
  const d = g.getImageData(0, 0, S, S).data;
  return { w: S, h: S, d };
}

function dsCustomLoad() {
  try { const a = JSON.parse(localStorage.getItem(DS_CUSTOM_KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function dsCustomStore(list) {
  try {
    localStorage.setItem(DS_CUSTOM_KEY, JSON.stringify(list));
    if (typeof warnIfStorageTight === 'function') warnIfStorageTight();
    return true;
  }
  catch (e) { return false; }
}

/* رکورد ذخیره‌شده را به فضای زنده تبدیل می‌کند و اندیس آن را برمی‌گرداند */
function dsCustomAdd(rec) {
  const key = 'kc29mask_' + rec.id;
  if (typeof _maskCache !== 'undefined' && !_maskCache.has(key)) _maskCache.set(key, dsMakeMaskRast(rec.floor));
  const sp = {
    id: rec.id, img: rec.img, title: rec.title, room: 'custom',
    dims: { W: rec.dims.W, L: rec.dims.L, wallH: rec.wallH || 260 },
    floor: rec.floor, maskF: key, wall: null, maskW: null, custom: true,
  };
  LIVE_SPACES.push(sp);
  return LIVE_SPACES.length - 1;
}

/* بازیابی فضاهای ذخیره‌شدهٔ کاربر — قبل از هر مانتی اجرا می‌شود */
function dsCustomRestore() {
  try {
    dsCustomLoad().forEach(rec => {
      if (!rec || !rec.img || !Array.isArray(rec.floor) || rec.floor.length !== 4) return;
      try { dsCustomAdd(rec); } catch (e) {}
    });
  } catch (e) {}
}

/* --- استودیوی عکس اتاق خودت --- */
const DSph = { img: null, imgSmall: null, pts: [] };

function dsTapHintUpdate() {
  const el = document.getElementById('dsTapHint');
  if (!el) return;
  const n = DSph.pts.length;
  if (n >= 4) el.innerHTML = 'چهار گوشه ثبت شد ✓ حالا <b>«ساخت فضای زنده»</b> را بزنید.';
  else el.innerHTML = 'گوشهٔ ' + fa(n + 1) + ' از ۴ را لمس کنید: <b>بالا‌چپ ← بالا‌راست ← پایین‌راست ← پایین‌چپ</b>';
  const done = document.getElementById('dsTapDone');
  if (done) done.disabled = n < 4;
}

function dsTapDraw() {
  const im = document.getElementById('dsTapImg'), cv = document.getElementById('dsTapCv');
  if (!im || !cv || !im.naturalWidth) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = im.clientWidth || im.naturalWidth, h = im.clientHeight || im.naturalHeight;
  cv.width = Math.max(2, Math.round(w * dpr)); cv.height = Math.max(2, Math.round(h * dpr));
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  const pts = DSph.pts;
  if (pts.length > 1) {
    g.beginPath();
    pts.forEach((p, i) => { const x = p[0] * cv.width, y = p[1] * cv.height; i ? g.lineTo(x, y) : g.moveTo(x, y); });
    if (pts.length === 4) g.closePath();
    g.strokeStyle = 'rgba(163,76,32,.7)'; g.lineWidth = 2 * dpr;
    g.setLineDash([6 * dpr, 4 * dpr]); g.stroke(); g.setLineDash([]);
  }
  pts.forEach((p, i) => {
    const x = p[0] * cv.width, y = p[1] * cv.height, r = 13 * dpr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(163,76,32,.93)'; g.fill();
    g.lineWidth = 2.5 * dpr; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff';
    g.font = 'bold ' + Math.round(14 * dpr) + 'px Vazir,Tahoma,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(fa(i + 1), x, y + dpr);
  });
}

function dsPhotoOpen() {
  const inp = document.getElementById('dsPhotoIn');
  if (inp) inp.click();
}

function dsPhotoChosen(file) {
  if (!file) return;
  const fr = new FileReader();
  fr.onload = () => {
    const im = new Image();
    im.onload = () => {
      try {
        /* v2.13: سقف عکس ذخیره‌شده ۷۲۰px — حافظهٔ localStorage را خالی نگه می‌دارد */
        const MAX = 720;
        const k = Math.min(1, MAX / Math.max(im.naturalWidth, im.naturalHeight));
        const w = Math.max(2, Math.round(im.naturalWidth * k)), h = Math.max(2, Math.round(im.naturalHeight * k));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(im, 0, 0, w, h);
        DSph.img = c.toDataURL('image/jpeg', 0.82);
        DSph.imgSmall = DSph.img;
      } catch (e) { DSph.img = fr.result; DSph.imgSmall = fr.result; }
      DSph.pts = [];
      const tap = document.getElementById('dsTapImg');
      const wrap = document.getElementById('dsTapWrap');
      if (tap) {
        tap.onload = () => { dsTapDraw(); };
        tap.src = DSph.img;
        if (tap.complete && tap.naturalWidth) dsTapDraw();
      }
      if (wrap) wrap.style.display = 'block';
      dsTapHintUpdate();
      const btn = document.getElementById('dsPhotoBtn');
      if (btn) btn.textContent = '📷 عکس دیگری بگذار';
      toast('عکس دریافت شد — حالا گوشه‌های کف را لمس کنید 📐');
    };
    im.onerror = () => toast('خواندن عکس ناموفق بود');
    im.src = fr.result;
  };
  fr.onerror = () => toast('خواندن عکس ناموفق بود');
  fr.readAsDataURL(file);
}

function dsTapBuild() {
  const pts = DSph.pts;
  if (pts.length !== 4 || !DSph.img) return;
  const rw = document.getElementById('dsRoomW'), rl = document.getElementById('dsRoomL');
  const W = Math.max(100, Math.min(3000, Math.round(+((rw && rw.value) || 400) || 400)));
  const L = Math.max(100, Math.min(3000, Math.round(+((rl && rl.value) || 450) || 450)));
  let dateStr = '';
  try { dateStr = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' }).format(new Date()); } catch (e) {}
  // سقف ۳ فضای شخصی: قدیمی‌ترین حذف می‌شود
  const list = dsCustomLoad();
  while (list.length >= DS_MAX_CUSTOM) {
    const old = list.shift();
    if (!old) break;
    const evictIdx = LIVE_SPACES.findIndex(s => s && s.id === old.id);
    if (evictIdx >= 0) {
      LIVE_SPACES.splice(evictIdx, 1);
      if (LS && LS.open) {
        if (LS.idx === evictIdx) lsClose();
        else if (LS.idx > evictIdx) LS.idx--;
      }
    }
  }
  const rec = {
    id: 'ls-custom-' + Date.now().toString(36),
    img: DSph.imgSmall || DSph.img,
    title: 'اتاق شما' + (dateStr ? ' · ' + dateStr : ''),
    dims: { W: W, L: L, wallH: 260 },
    floor: pts.map(p => [Math.max(0, Math.min(1, p[0])), Math.max(0, Math.min(1, p[1]))]),
  };
  list.push(rec);
  const saved = dsCustomStore(list);
  const idx = dsCustomAdd(rec);
  try { dsRenderRooms(); } catch (e) {}
  try { lsMount(); } catch (e) {}   // بازسازی ردیف فضاهای زنده
  DS.spIdx = idx;
  const pf = (DS.props && DS.props[0] && DS.props[0].floor && DS.props[0].floor.t.id) || db.selRoom || (db.tiles[0] && db.tiles[0].id);
  lsOpen(idx, pf, null);
  DSph.pts = [];
  const wrap = document.getElementById('dsTapWrap');
  if (wrap) wrap.style.display = 'none';
  dsTapHintUpdate();
  toast(saved ? 'فضای شما ساخته شد — کاشی‌ها را امتحان کنید! 🎨' : 'فضا ساخته شد (حافظه پر بود؛ موقت است) 🎨');
}

function dsTapReset() {
  DSph.pts = [];
  dsTapDraw();
  dsTapHintUpdate();
}

/* --- طرح‌های من (ذخیرهٔ ماندگار پیشنهادها) --- */
function dsSavedLoad() {
  try { const a = JSON.parse(localStorage.getItem(DS_SAVED_KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function dsSavedStore(list) {
  try {
    localStorage.setItem(DS_SAVED_KEY, JSON.stringify(list));
    if (typeof warnIfStorageTight === 'function') warnIfStorageTight();
    return true;
  }
  catch (e) { toast('حافظه پر است؛ طرح قدیمی‌تری را حذف کنید'); return false; }
}
function dsSavedDate(ts) {
  try { return new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' }).format(new Date(ts)); }
  catch (e) { return ''; }
}

function dsSaveProp(i) {
  const p = DS.props && DS.props[i];
  if (!p) return;
  const sp = LIVE_SPACES[DS.spIdx];
  const rec = {
    id: 'ds-' + Date.now().toString(36),
    ts: Date.now(),
    spaceId: sp ? sp.id : '', spaceTitle: sp ? sp.title : '',
    style: DS.style, tone: DS.tone,
    pal: DS.palette ? DS.palette.map(c => ({ lab: c.lab, hex: c.hex, w: c.w })) : null,
    focus: i,
    props: DS.props.map(q => ({
      key: q.key, name: q.name, match: q.match,
      floor: q.floor.t.id, wall: q.wall ? q.wall.t.id : null,
      stF: q.stF ? { tiles: q.stF.tiles, boxes: q.stF.boxes, cuts: q.stF.cuts } : null,
      stW: q.stW ? { tiles: q.stW.tiles, boxes: q.stW.boxes, cuts: q.stW.cuts } : null,
    })),
  };
  const list = dsSavedLoad();
  list.unshift(rec);
  while (list.length > DS_MAX_SAVED) list.pop();
  if (dsSavedStore(list)) { toast('در «طرح‌های من» ذخیره شد 💾'); dsSavedRender(); }
}

function dsOpenSaved(id) {
  const rec = dsSavedLoad().find(r => r.id === id);
  if (!rec) { toast('این طرح پیدا نشد'); return; }
  let idx = LIVE_SPACES.findIndex(s => s && s.id === rec.spaceId);
  if (idx < 0) idx = 0;
  DS.spIdx = idx;
  DS.style = rec.style || DS.style;
  DS.tone = rec.tone || DS.tone;
  DS.palette = rec.pal && rec.pal.length ? rec.pal : null;
  const props = (rec.props || []).map(q => {
    if (!q || !q.floor) return null;
    let ft = null; try { ft = tileById(q.floor); } catch (e) {}
    if (!ft) return null;
    let wt = null;
    if (q.wall) { try { wt = tileById(q.wall); } catch (e) {} }
    const featOf = t => { try { const k = dsFeatKey(t); return DS.feat[k] || [60, 0, 0, 5, 0]; } catch (e) { return [60, 0, 0, 5, 0]; } };
    return { key: q.key, name: q.name, match: q.match, floor: { t: ft, f: featOf(ft) }, wall: wt ? { t: wt, f: featOf(wt) } : null, stF: q.stF || null, stW: q.stW || null };
  }).filter(Boolean);
  if (!props.length) { toast('کاشی‌های این طرح دیگر در کاتالوگ نیستند'); return; }
  DS.props = props;
  try { dsRenderRooms(); } catch (e) {}
  const st = document.getElementById('dsStyles'), tn = document.getElementById('dsTones');
  if (st) st.querySelectorAll('.type-chip').forEach(x => x.classList.toggle('active', x.dataset.s === DS.style));
  if (tn) tn.querySelectorAll('.type-chip').forEach(x => x.classList.toggle('active', x.dataset.t === DS.tone));
  dsRenderResult(LIVE_SPACES[idx]);
  const think = document.getElementById('dsThink');
  if (think) think.style.display = 'none';
  toast('طرح بازگشایی شد — «نمایش زنده» یا «کارت پیشنهاد» ✨');
}

function dsDeleteSaved(id) {
  const list = dsSavedLoad().filter(r => r.id !== id);
  dsSavedStore(list);
  dsSavedRender();
  toast('طرح حذف شد');
}

function dsSavedRender() {
  const host = document.getElementById('dsSaved');
  if (!host) return;
  if (typeof renderStoreMeter === 'function') renderStoreMeter(document.getElementById('dsStoreMeter'));
  const list = dsSavedLoad();
  const cnt = document.getElementById('dsSavedCount');
  if (cnt) cnt.textContent = list.length ? fa(list.length) + ' طرح ذخیره‌شده' : '';
  if (!list.length) {
    host.innerHTML = '<p class="hint" style="margin:0">بعد از اجرای اتاق فکر، با دکمهٔ «💾 ذخیره» هر پیشنهادی را نگه دار تا همیشه قابل بازکردن و اشتراک باشد.</p>';
    return;
  }
  host.innerHTML = list.map(r => {
    const q = (r.props || [])[r.focus || 0] || (r.props || [])[0] || {};
    let fname = '—';
    try { const t = q.floor ? tileById(q.floor) : null; if (t) fname = (t.brand ? t.brand + ' · ' : '') + (t.name || 'بی‌نام'); } catch (e) {}
    return `
    <div class="ds-saved-row" data-s="${dsEsc(r.id)}">
      <div class="ds-saved-meta">
        <b>${dsEsc(q.name || 'طرح')} ${q.match ? '· ' + fa(q.match) + '٪' : ''}</b>
        <i>${dsEsc(fname)} — ${dsEsc(r.spaceTitle || '')}${r.ts ? ' · ' + dsEsc(dsSavedDate(r.ts)) : ''}</i>
      </div>
      <button type="button" class="btn primary ds-open" data-s="${dsEsc(r.id)}">بازکردن</button>
      <button type="button" class="btn ghost ds-del" data-s="${dsEsc(r.id)}" aria-label="حذف">🗑</button>
    </div>`;
  }).join('');
  host.querySelectorAll('.ds-open').forEach(b => b.onclick = () => dsOpenSaved(b.dataset.s));
  host.querySelectorAll('.ds-del').forEach(b => b.onclick = () => dsDeleteSaved(b.dataset.s));
}

/* --- پشتیبان/بازیابی طرح‌های من (v2.13 — lib/backup.js) --- */
const DS_BACKUP_KEYS = [DS_SAVED_KEY, DS_CUSTOM_KEY, DS_FEAT_KEY, DS_STYLE_KEY];

function dsBackupDownload() {
  if (typeof kcStore === 'undefined') { toast('کتابخانهٔ پشتیبان بار نشده است'); return; }
  const map = {};
  DS_BACKUP_KEYS.forEach(k => {
    try { const v = localStorage.getItem(k); if (v != null) map[k] = v; } catch (e) {}
  });
  const payload = kcStore.buildBackup(map, Date.now());
  const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'kashichin-designs-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('پشتیبان طرح‌ها ساخته شد ⬇');
}

function dsBackupRestoreText(text) {
  if (typeof kcStore === 'undefined') { toast('کتابخانهٔ پشتیبان بار نشده است'); return false; }
  const parsed = kcStore.parseBackup(text);
  if (!parsed.ok) { toast('فایل پشتیبان معتبر نیست'); return false; }
  DS_BACKUP_KEYS.forEach(k => {
    try {
      if (typeof parsed.data[k] === 'string') localStorage.setItem(k, parsed.data[k]);
      else localStorage.removeItem(k);
    } catch (e) {}
  });
  // بازسازی فضاهای شخصی: اول نسخه‌های قبلی از فضاهای زنده جدا، بعد از فایل
  try {
    for (let i = LIVE_SPACES.length - 1; i >= 0; i--) {
      if (LIVE_SPACES[i] && LIVE_SPACES[i].custom) {
        LIVE_SPACES.splice(i, 1);
        if (typeof LS !== 'undefined' && LS.open) {
          if (LS.idx === i) { try { lsClose(); } catch (e) {} }
          else if (LS.idx > i) LS.idx--;
        }
      }
    }
    dsCustomRestore();
  } catch (e) {}
  try { dsSavedRender(); } catch (e) {}
  try { dsRenderRooms(); } catch (e) {}
  try { lsMount(); } catch (e) {}
  toast('طرح‌ها بازیابی شدند ✅');
  return true;
}

function dsBackupWire() {
  const dl = document.getElementById('dsBackupDl');
  if (dl) dl.onclick = dsBackupDownload;
  const up = document.getElementById('dsBackupUp');
  const file = document.getElementById('dsBackupFile');
  if (up && file) {
    up.onclick = () => file.click();
    file.onchange = () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      const fr = new FileReader();
      fr.onload = () => dsBackupRestoreText(String(fr.result || ''));
      fr.onerror = () => toast('خواندن فایل ممکن نشد');
      fr.readAsText(f);
    };
  }
}

function dsRenderRooms() {
  const rooms = document.getElementById('dsRooms');
  if (!rooms) return;
  rooms.innerHTML = LIVE_SPACES.map((sp, i) => `
      <button type="button" class="ds-room${i === DS.spIdx ? ' active' : ''}" data-r="${i}">
        <img loading="lazy" src="${dsEsc(sp.img)}" alt="${dsEsc(sp.title)}">
        <span class="ds-room-meta"><b>${dsEsc(sp.title)}${sp.custom ? ' 🏠' : ''}</b><i>${fa(sp.dims.W)}×${fa(sp.dims.L)}${sp.wall ? ' · کف+دیوار' : ' · فقط کف'}</i></span>
      </button>`).join('');
  rooms.querySelectorAll('.ds-room').forEach(b => b.onclick = () => {
    DS.spIdx = +b.dataset.r;
    rooms.querySelectorAll('.ds-room').forEach(x => x.classList.toggle('active', x === b));
    const res = document.getElementById('dsResult');
    if (res) res.style.display = 'none';
  });
}

function dsMount() {
  const host = document.getElementById('tab-designer');
  if (!host || DS.mounted) return;
  DS.mounted = true;
  dsFeatLoad();

  // ۱) انتخاب فضا
  dsRenderRooms();
  // ۲) سبک و دما
  const sTry = (() => { try { return localStorage.getItem(DS_STYLE_KEY) || null; } catch (e) { return null; } })();
  const stHost = document.getElementById('dsStyles');
  if (stHost) {
    stHost.innerHTML = DS_STYLES.map(s =>
      `<button type="button" class="type-chip${s.id === DS.style ? ' active' : ''}" data-s="${s.id}">${s.label}</button>`).join('');
    stHost.querySelectorAll('.type-chip').forEach(b => b.onclick = () => {
      DS.style = b.dataset.s;
      stHost.querySelectorAll('.type-chip').forEach(x => x.classList.toggle('active', x === b));
      try { localStorage.setItem(DS_STYLE_KEY, JSON.stringify({ style: DS.style, tone: DS.tone })); } catch (e) {}
    });
  }
  const tnHost = document.getElementById('dsTones');
  if (tnHost) {
    tnHost.innerHTML = DS_TONES.map(s =>
      `<button type="button" class="type-chip${s.id === DS.tone ? ' active' : ''}" data-t="${s.id}">${s.label}</button>`).join('');
    tnHost.querySelectorAll('.type-chip').forEach(b => b.onclick = () => {
      DS.tone = b.dataset.t;
      tnHost.querySelectorAll('.type-chip').forEach(x => x.classList.toggle('active', x === b));
      try { localStorage.setItem(DS_STYLE_KEY, JSON.stringify({ style: DS.style, tone: DS.tone })); } catch (e) {}
    });
  }
  if (sTry) {
    try {
      const v = JSON.parse(sTry);
      if (v && v.style) {
        DS.style = v.style; DS.tone = v.tone || 'neutral';
        stHost && stHost.querySelectorAll('.type-chip').forEach(x => x.classList.toggle('active', x.dataset.s === DS.style));
        tnHost && tnHost.querySelectorAll('.type-chip').forEach(x => x.classList.toggle('active', x.dataset.t === DS.tone));
      }
    } catch (e) {}
  }
  // ۳) دکمه اجرا
  const run = document.getElementById('dsRun');
  if (run) run.onclick = dsRun;

  // ۴) استودیوی «اتاق خودت» (v2.9)
  const pb = document.getElementById('dsPhotoBtn');
  if (pb) pb.onclick = dsPhotoOpen;
  const pi = document.getElementById('dsPhotoIn');
  if (pi) pi.onchange = () => { dsPhotoChosen(pi.files && pi.files[0]); pi.value = ''; };
  const tapCv = document.getElementById('dsTapCv');
  if (tapCv) tapCv.addEventListener('pointerdown', e => {
    if (DSph.pts.length >= 4) return;
    const r = tapCv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    DSph.pts.push([
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ]);
    dsTapDraw();
    dsTapHintUpdate();
  });
  const tapDone = document.getElementById('dsTapDone');
  if (tapDone) tapDone.onclick = dsTapBuild;
  const tapReset = document.getElementById('dsTapReset');
  if (tapReset) tapReset.onclick = dsTapReset;
  window.addEventListener('resize', () => { if (DSph.pts.length) dsTapDraw(); });

  // ۵) طرح‌های من (v2.9) + پشتیبان طرح‌ها (v2.13)
  dsBackupWire();
  dsSavedRender();
}

document.addEventListener('DOMContentLoaded', () => {
  dsCustomRestore(); // فضاهای شخصی ذخیره‌شده قبل از هر مانتی به LIVE_SPACES برمی‌گردند
  dsWarmup();
  const t = setInterval(() => {
    if (document.getElementById('tab-designer')) { dsMount(); clearInterval(t); }
  }, 400);
});