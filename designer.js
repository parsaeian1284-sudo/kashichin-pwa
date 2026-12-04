/* ============================================================
   کاشی‌چین v2.8 — «اتاق فکر طراحی» (طراح هوشمند)
   عکس فضا تحلیل رنگی می‌شود (k-means روی LAB)، ۳۰۷ کاشی کاتالوگ
   با پالِت + سبک انتخابی + قواعد فرمت/روشنی نمره می‌گیرند و سه
   پیشنهاد کامل (هم‌آوا / تضاد / امضا) با دلیل و آمار کارتن ساخته
   می‌شود. پیش‌نمایش زنده با موتور فضاهای زنده + کارت پیشنهاد PNG.
   همه‌چیز روی دستگاه خود کاربر — بدون سرور و بدون API.
   ============================================================ */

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
    else { img.onload = go; img.onerror = () => resolve(null); }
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
    const stF = (typeof statsFor === 'function') ? statsFor(fx.t, sp.dims.W, sp.dims.L, LS.off, dsWaste(), LS.grout) : null;
    const stW = (wx2 && sp.wall && typeof statsFor === 'function') ? statsFor(wx2.t, sp.dims.W, sp.dims.wallH, LS.off, dsWaste(), LS.grout) : null;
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
        <b>${p.name}</b>
        <span class="ds-match">${fa(p.match)}٪ هماهنگی</span>
      </div>
      <div class="ds-pair">
        <figure>
          <img loading="lazy" src="${dsTileImgSrc(fT)}" alt="${fT.name || ''}">
          <figcaption><b>کف · ${fT.name || 'بی‌نام'}</b>
            <i>${fT.brand ? fT.brand + ' · ' : ''}${fa(fT.w)}×${fa(fT.h)} — ${chips[0].chips.join(' · ')}</i></figcaption>
        </figure>
        ${wT ? `<figure>
          <img loading="lazy" src="${dsTileImgSrc(wT)}" alt="${wT.name || ''}">
          <figcaption><b>دیوار · ${wT.name || 'بی‌نام'}</b>
            <i>${wT.brand ? wT.brand + ' · ' : ''}${fa(wT.w)}×${fa(wT.h)} — ${chips[1] ? chips[1].chips.join(' · ') : ''}</i></figcaption>
        </figure>` : `<figure class="ds-only">
          <div class="ds-only-in"><b>فقط کف</b><i>این فضا دیوار قابل تعویض ندارد</i></div>
        </figure>`}
      </div>
      ${stats.length ? `<div class="ds-stats">${stats.join(' &nbsp;·&nbsp; ')}</div>` : ''}
      <div class="btn-row">
        <button type="button" class="btn primary ds-apply" data-p="${i}" style="flex:1">▶ نمایش زنده روی عکس فضا</button>
        <button type="button" class="btn ghost ds-card" data-p="${i}">کارت پیشنهاد</button>
      </div>
    </div>`;
  }).join('');
  host.querySelectorAll('.ds-apply').forEach(b => b.onclick = () => {
    const p = DS.props[+b.dataset.p];
    if (!p) return;
    lsOpen(DS.spIdx, p.floor.t.id, p.wall ? p.wall.t.id : null);
  });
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
  grad.addColorStop(0, '#c98a4b'); grad.addColorStop(1, '#8a5a2b');
  g.fillStyle = grad; g.fillRect(0, 0, W, 16);
  // سربرگ
  g.fillStyle = '#211d18';
  g.font = '800 52px Vazir, sans-serif'; g.textAlign = 'right';
  g.fillText('کاشی‌چین', W - 60, 108);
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
  g.fillText('طراحی‌شده با اتاق فکر هوشمند کاشی‌چین · kashichin-pwa.vercel.app', W / 2, 1300);
  cv.toBlob(b => {
    if (!b) { toast('ساخت عکس ناموفق بود'); return; }
    const file = new File([b], 'کارت-پیشنهاد-' + sp.title + '.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'کاشی‌چین — ' + p.name }).catch(() => {});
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
function dsMount() {
  const host = document.getElementById('tab-designer');
  if (!host || DS.mounted) return;
  DS.mounted = true;
  dsFeatLoad();

  // ۱) انتخاب فضا
  const rooms = document.getElementById('dsRooms');
  if (rooms) {
    rooms.innerHTML = LIVE_SPACES.map((sp, i) => `
      <button type="button" class="ds-room${i === 0 ? ' active' : ''}" data-r="${i}">
        <img loading="lazy" src="${sp.img}" alt="${sp.title}">
        <span class="ds-room-meta"><b>${sp.title}</b><i>${fa(sp.dims.W)}×${fa(sp.dims.L)}${sp.wall ? ' · کف+دیوار' : ' · فقط کف'}</i></span>
      </button>`).join('');
    rooms.querySelectorAll('.ds-room').forEach(b => b.onclick = () => {
      DS.spIdx = +b.dataset.r;
      rooms.querySelectorAll('.ds-room').forEach(x => x.classList.toggle('active', x === b));
      const res = document.getElementById('dsResult');
      if (res) res.style.display = 'none';
    });
  }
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
}

document.addEventListener('DOMContentLoaded', () => {
  dsWarmup();
  const t = setInterval(() => {
    if (document.getElementById('tab-designer')) { dsMount(); clearInterval(t); }
  }, 400);
});