/* ===== EMPARS v1.0 — استودیوی زندهٔ چیدمان کاشی =====
   همه‌چیز روی گوشی: localStorage + canvas. بدون سرور کار می‌کند. */
'use strict';

/* ---------- ابزار پایه ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = n => String(n).replace(/[0-9]/g, d => FA[+d]).replace(/\./g, '٫');
const fmt = (n, dec = 1) => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: dec });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function rectUnionArea(rects) {
  if (!rects || !rects.length) return 0;
  if (rects.length === 1) return Math.max(0, rects[0].w || 0) * Math.max(0, rects[0].h || 0);
  const xs = [], ys = [];
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (!r || !(r.w > 0) || !(r.h > 0)) continue;
    xs.push(r.x, r.x + r.w);
    ys.push(r.y, r.y + r.h);
  }
  if (!xs.length) return 0;
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    if (dx <= 1e-9) continue;
    const mx = (xs[i] + xs[i + 1]) * 0.5;
    for (let j = 0; j < ys.length - 1; j++) {
      const dy = ys[j + 1] - ys[j];
      if (dy <= 1e-9) continue;
      const my = (ys[j] + ys[j + 1]) * 0.5;
      for (let k = 0; k < rects.length; k++) {
        const r = rects[k];
        if (r && r.w > 0 && r.h > 0 && mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
          area += dx * dy;
          break;
        }
      }
    }
  }
  return area;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hexRgb(h) {
  h = (h || '#888888').replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(h, amt) {
  const [r, g, b] = hexRgb(h);
  const f = v => clamp(Math.round(v + amt), 0, 255);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
function rgba(h, a) { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; }

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}

/* ---------- ذخیره‌سازی ---------- */
const LS_KEY = 'kashichin_v1';
let db = null;
function loadDb() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.tiles)) return d;
    }
  } catch (e) {}
  return null;
}
function saveDb() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(db)); }
  catch (e) { toast('حافظه پر است؛ چند کاشی قدیمی را حذف کنید'); }
}

/* ---------- نظارت بر حافظهٔ مرورگر (v2.13) ---------- */
function storageReport() {
  let pairs = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k != null) pairs.push([k, localStorage.getItem(k) || '']);
    }
  } catch (e) {}
  const used = (typeof kcStore !== 'undefined' && kcStore.estimateBytes)
    ? kcStore.estimateBytes(pairs)
    : pairs.reduce((n, kv) => n + (kv[0].length + kv[1].length) * 2, 0);
  const quota = (typeof kcStore !== 'undefined' && kcStore.QUOTA) ? kcStore.QUOTA : 5 * 1024 * 1024;
  const level = (typeof kcStore !== 'undefined' && kcStore.storageLevel)
    ? kcStore.storageLevel(used, quota)
    : (used / quota >= 0.92 ? 'crit' : used / quota >= 0.75 ? 'warn' : 'ok');
  return { used, quota, level };
}
function fmtKB(bytes) {
  return fmt(Math.round(bytes / 1024), 0) + ' کیلوبایت';
}
function renderStoreMeter(el) {
  if (!el) return;
  const r = storageReport();
  const pct = Math.min(100, Math.round((r.used / r.quota) * 100));
  const label = r.level === 'crit' ? 'حافظه تقریباً پر است — همین حالا پشتیبان بگیرید'
    : r.level === 'warn' ? 'حافظه رو به پر شدن است — پشتیبان بگیرید'
    : 'حافظه';
  el.innerHTML = `<div class="store-meter-bar"><span class="fill ${r.level}" style="width:${pct}%"></span></div>` +
    `<div class="store-meter-txt"><b>${label}</b><span>${fmtKB(r.used)} از ~${fmtKB(r.quota)} (${fa(pct)}٪)</span></div>`;
}
let _lastStoreWarn = 0;
function warnIfStorageTight() {
  const r = storageReport();
  if (r.level === 'ok') return;
  const now = Date.now();
  if (now - _lastStoreWarn < 5 * 60 * 1000) return; // هر ۵ دقیقه بیشتر هشدار نده
  _lastStoreWarn = now;
  if (r.level === 'crit') toast('⚠حافظه تقریباً پر است — از «پشتیبان‌گیری» استفاده کنید');
  else toast('حافظهٔ مرورگر رو به پر شدن است — پشتیبان بگیرید');
}

/* ---------- آلبوم شرکت‌ها (v2.14) ----------
 * هر شرکت = یک پوشه: tiles/img/<slug>/
 *   brands.json            فهرست شرکت‌ها و آلبوم‌ها (سبک، بدون تک‌تک کاشی‌ها)
 *   albums/<album>/album.json   کاشی‌های همان آلبوم
 *   albums/<album>/*.jpg        عکس‌های محصول
 *   spaces/*.jpg                عکس فضاهای اجراشده (اختیاری، فعلاً ALI)
 * کش: خلاصه و هر آلبوم در localStorage نگه داشته می‌شود تا بار دوم آفلاین هم کار کند.
 */
const ALBUM_CACHE = 'kc_albums_v1';
function readAlbumCache() {
  try {
    const d = JSON.parse(localStorage.getItem(ALBUM_CACHE) || 'null');
    return (d && d.albums) ? d : { brands: null, albums: {} };
  } catch (e) { return { brands: null, albums: {} }; }
}
function writeAlbumCache(c) {
  try { localStorage.setItem(ALBUM_CACHE, JSON.stringify(c)); } catch (e) {}
}
function albumUrl(slug, album) { return 'tiles/img/' + slug + '/albums/' + album + '/album.json'; }

/* فهرست شرکت‌ها: اول شبکه، در خطا کش، در نهایت حداقلِ داخلی */
async function loadBrands() {
  const cache = readAlbumCache();
  try {
    const res = await fetch('tiles/brands.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.brands) && data.brands.length) {
        cache.brands = data; writeAlbumCache(cache);
        return data;
      }
    }
  } catch (e) {}
  if (cache.brands) return cache.brands;
  return {
    version: 3, order: [], brands: (db.ui && db.ui.knownBrands || []).map(s => ({ slug: s, name: s, albums: [] })),
  };
}

/* بارگذاری یک آلبوم با کش؛ فقط اگر عوض شده باشد دوباره از شبکه می‌گیرد */
async function loadAlbum(slug, album) {
  const cache = readAlbumCache();
  const key = slug + '/' + album;
  const hit = cache.albums[key];
  try {
    const res = await fetch(albumUrl(slug, album), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.tiles)) {
        cache.albums[key] = data; writeAlbumCache(cache);
        return data;
      }
    }
  } catch (e) {}
  return hit || null;
}

/* بازسازی db.tiles از همهٔ آلبوم‌ها؛ کاشی‌های دست‌ساز کاربر (بدون brandSlug) دست‌نخورده می‌مانند */
async function loadCatalog() {
  const cats = await loadBrands();
  const list = (cats.brands || []).slice();
  // ترتیب نمایش: order در brands.json، بقیه ته صف
  const ord = (cats.order || []).map(s => list.findIndex(b => b.slug === s)).filter(i => i >= 0);
  const ordered = ord.length ? ord.map(i => list[i]).concat(list.filter((_, i) => !ord.includes(i))) : list;

  const removed = db.catalogRemoved || [];
  const customs = (db.tiles || []).filter(t => !t.brandSlug);
  const fresh = [];
  const names = {}, slugs = {};
  for (const b of ordered) {
    names[b.slug] = b.name; slugs[b.slug] = b.slug;
    for (const a of (b.albums || [])) {
      const data = await loadAlbum(b.slug, a.id || a.album || 'default');
      if (!data) continue;
      for (const ct of (data.tiles || [])) {
        if (!ct || !ct.id || removed.includes(ct.id)) continue;
        const t = Object.assign({ grout: 2, groutColor: '#d8d2c4' }, ct);
        t.brand = b.name;
        t.brandSlug = b.slug;
        t.album = a.id || 'default';
        t.albumTitle = a.title || '';
        if (t.img) t.img = 'tiles/img/' + b.slug + '/albums/' + t.album + '/' + t.img;
        else delete t.img;
        fresh.push(t);
      }
    }
  }
  // فضاهای آمادهٔ هر شرکت (فعلاً فقط برای تب فضاها استفاده می‌شود)
  db.albumSpaces = db.albumSpaces || {};
  ordered.forEach(b => { if (b.spaces) db.albumSpaces[b.slug] = b.spaces; });
  db.brandsIndex = ordered.map(b => ({ slug: b.slug, name: b.name, note: b.note || '', albums: b.albums || [], spaces: b.spaces || null }));
  db.ui.knownBrands = ordered.map(b => b.slug);

  const added = fresh.length;
  db.tiles = fresh.concat(customs);
  bindAlbumTiles();
  saveDb();
  return added;
}

/* اتصال کاشی‌های هر شرکت به نام آلبوم برای نمایش */
function bindAlbumTiles() {
  if (!db.brandsIndex) return;
  const by = new Map(db.brandsIndex.map(b => [b.slug, b]));
  (db.tiles || []).forEach(t => {
    if (!t.brandSlug) return;
    const b = by.get(t.brandSlug);
    if (b) { t.brand = b.name; }
  });
}

/* سازگاری با نسخه‌های قبل: کاشی‌های کاتالوگ قدیمی (بدون brandSlug) یک‌بار پاک می‌شوند
 * تا کاشی‌های حذف‌شده از آلبوم دوباره زنده نشوند. کاشی دست‌ساز کاربر می‌ماند. */
function migrateTilesV214() {
  if (db.migratedV214) return;
  const before = (db.tiles || []).length;
  db.tiles = (db.tiles || []).filter(t => {
    if (t.brandSlug) return true;                 // کاشی آلبومی
    if (t.img && /^data:/.test(String(t.img))) return true;  // عکس آپلودی کاربر
    if (t.pattern) return true;                    // کاشی ساخته‌شده در برنامه
    return false;                                  // باقی‌ماندهٔ کاتالوگ قدیمی
  });
  db.migratedV214 = 1;
  if (db.tiles.length !== before) saveDb();
}

/* ---------- تولید طرح (بدون عکس) ---------- */
function genTileImage(pattern, base, seed, wCm, hCm) {
  const W = 300, H = Math.round(300 * clamp(hCm / wCm, 0.34, 3));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const rnd = mulberry32(seed | 0);

  g.fillStyle = base; g.fillRect(0, 0, W, H);

  if (pattern === 'marble') {
    for (let i = 0; i < 6; i++) {
      const x = rnd() * W, y = rnd() * H, r = 30 + rnd() * 90;
      const c = shade(base, rnd() > .5 ? 26 : -22);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, c);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.10 + rnd() * 0.08;
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      let x = rnd() * W, y = -10;
      g.moveTo(x, y);
      const steps = 5 + Math.floor(rnd() * 4);
      for (let s = 0; s < steps; s++) {
        const nx = x + (rnd() - .5) * W * .55, ny = y + H / steps * (.6 + rnd() * .8);
        g.quadraticCurveTo(x + (rnd() - .5) * 60, (y + ny) / 2, nx, ny);
        x = nx; y = ny;
      }
      g.strokeStyle = rnd() > .72 ? rgba('#c9a227', .16 + rnd() * .14) : rgba(shade(base, -70), .10 + rnd() * .16);
      g.lineWidth = .7 + rnd() * 2.2;
      g.stroke();
    }
    const sheen = g.createLinearGradient(0, 0, W, H);
    sheen.addColorStop(0, 'rgba(255,255,255,.10)'); sheen.addColorStop(.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,.06)');
    g.fillStyle = sheen; g.fillRect(0, 0, W, H);
  } else if (pattern === 'speckle') {
    const dark = hexRgb(base).reduce((a, b) => a + b, 0) < 380;
    const cols = dark ? ['#ffffff', '#cfc8bc', '#8f887c', '#c9a227'] : ['#57504a', '#8a8278', '#ffffff', '#3d3833'];
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * W, y = rnd() * H, r = .4 + rnd() * (dark ? 1.8 : 1.4);
      g.globalAlpha = .12 + rnd() * .5;
      g.fillStyle = cols[Math.floor(rnd() * cols.length)];
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  } else if (pattern === 'wood') {
    const horizontal = wCm >= hCm;
    for (let i = 0; i < 60; i++) {
      g.beginPath();
      const p = rnd();
      if (horizontal) {
        const y = p * H;
        g.moveTo(-5, y);
        for (let x = 0; x <= W + 5; x += 22) g.lineTo(x, y + Math.sin(x * .05 + i) * (1.5 + rnd() * 2.5));
      } else {
        const x = p * W;
        g.moveTo(x, -5);
        for (let y = 0; y <= H + 5; y += 22) g.lineTo(x + Math.sin(y * .05 + i) * (1.5 + rnd() * 2.5), y);
      }
      g.strokeStyle = rgba(shade(base, -46 - rnd() * 40), .10 + rnd() * .16);
      g.lineWidth = .6 + rnd() * 1.8;
      g.stroke();
    }
    for (let k = 0; k < 2; k++) {
      const kx = rnd() * W, ky = rnd() * H;
      for (let r = 8; r > 1; r -= 2) {
        g.beginPath(); g.ellipse(kx, ky, r * 1.5, r, rnd() * 3, 0, 7);
        g.strokeStyle = rgba(shade(base, -60), .16); g.lineWidth = 1; g.stroke();
      }
    }
    const g2 = g.createLinearGradient(0, 0, horizontal ? 0 : W, horizontal ? H : 0);
    g2.addColorStop(0, 'rgba(255,255,255,.07)'); g2.addColorStop(1, 'rgba(0,0,0,.08)');
    g.fillStyle = g2; g.fillRect(0, 0, W, H);
  } else { /* solid */
    for (let i = 0; i < 2600; i++) {
      g.globalAlpha = .015 + rnd() * .03;
      g.fillStyle = rnd() > .5 ? '#ffffff' : '#000000';
      g.fillRect(rnd() * W, rnd() * H, 1.4, 1.4);
    }
    g.globalAlpha = 1;
    const sg = g.createLinearGradient(0, 0, W * .3, H);
    sg.addColorStop(0, 'rgba(255,255,255,.12)'); sg.addColorStop(.6, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,.07)');
    g.fillStyle = sg; g.fillRect(0, 0, W, H);
  }
  /* v2.15: پخِ لبه. هر کاشی واقعی لبهٔ گرد دارد؛ بدون آن، تصویر «چاپ‌شده» دیده
   * می‌شود. سه خط: سایهٔ بیرونی، خط روشن داخلی، و تیره‌شدن ملایم گوشه‌ها. */
  if (typeof kcRelief !== 'undefined') {
    const bw = Math.max(1.5, Math.min(W, H) * 0.012);
    g.strokeStyle = '#ffffff'; g.globalAlpha = 0.15; g.lineWidth = bw;
    g.strokeRect(bw / 2, bw / 2, W - bw, H - bw);
    g.strokeStyle = '#000000'; g.globalAlpha = 0.12; g.lineWidth = bw * 1.5;
    g.strokeRect(bw * 1.4, bw * 1.4, W - bw * 2.8, H - bw * 2.8);
    g.globalAlpha = 1;
    /* دانهٔ سطح: مثل سرامیکِ واقعی، حتی رویهٔ صاف هم ریزبافت دارد.
     * با گام ۳ پیکسل تا هزینهٔ تولید تصویر چند برابر نشود. */
    const grain = kcRelief.rng(kcRelief.hashStr('grain|' + pattern + '|' + seed));
    // بودجهٔ دانه با اندازهٔ تصویر تنظیم می‌شود: کارت کوچک نباید مثل تصویر HD هزینه ببرد
    const dots = Math.round(clamp((W * H) / 900, 90, 420));
    for (let i = 0; i < dots; i++) {
      g.globalAlpha = 0.03 + grain() * 0.05;
      g.fillStyle = grain() > 0.5 ? '#ffffff' : '#000000';
      g.fillRect(grain() * W, grain() * H, 1.5, 1.5);
    }
    g.globalAlpha = 1;
  }
  return cv.toDataURL('image/jpeg', 0.86);
}

/* ---------- عکس: کوچک‌سازی ---------- */
function shrinkPhoto(file, cb) {
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 640;
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * s));
      cv.height = Math.max(1, Math.round(img.height * s));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      cb(cv.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => toast('این فایل تصویر نبود');
    img.src = fr.result;
  };
  fr.readAsDataURL(file);
}

/* ---------- دادهٔ اولیه ---------- */
function seedTiles() {
  const defs = [
    { name: 'مرمر کرم شاهان', pattern: 'marble', base: '#ece5d6', w: 60, h: 60, perBox: 4, boxM2: 1.44 },
    { name: 'گرانیت مشکی یزد', pattern: 'speckle', base: '#2d2b29', w: 80, h: 80, perBox: 2, boxM2: 1.28 },
    { name: 'چوب بلوط روشن', pattern: 'wood', base: '#b98d5f', w: 20, h: 120, perBox: 6, boxM2: 1.44 },
    { name: 'سفید مات', pattern: 'solid', base: '#f1eee6', w: 30, h: 60, perBox: 8, boxM2: 1.44 },
  ];
  db.tiles = defs.map((d, i) => ({
    id: uid(), name: d.name, w: d.w, h: d.h, perBox: d.perBox, boxM2: d.boxM2,
    grout: 2, groutColor: '#d8d2c4', pattern: d.pattern, base: d.base,
    seed: 1234 + i * 777, img: genTileImage(d.pattern, d.base, 1234 + i * 777, d.w, d.h),
  }));
  db.selPreview = db.tiles[0].id;
  db.selRoom = db.tiles[0].id;
}

/* ---------- بارگذاری تصاویر ---------- */
const imgCache = new Map();
const lazyGen = new Map();
/* آدرس تصویر کاشی: عکس فایل/آپلود؛ وگرنه طرحِ تولیدشدهٔ لحظه‌ای (بدون اشغال حافظه) */
function tileImgSrc(tile) {
  if (!tile) return '';
  if (tile.img) return tile.img;
  if (tile.pattern) {
    let s = lazyGen.get(tile.id);
    if (!s) {
      s = genTileImage(tile.pattern, tile.base || '#d8d2c4', tile.seed || 7, tile.w || 60, tile.h || 60);
      lazyGen.set(tile.id, s);
    }
    return s;
  }
  return '';
}
function tileImage(tile, onReady) {
  if (!tile) { onReady && onReady(null); return null; }
  const src = tileImgSrc(tile);
  if (!src) { onReady && onReady(null); return null; }
  let im = imgCache.get(tile.id);
  if (!im) {
    im = new Image();
    im.onload = () => { onReady && onReady(im); scheduleRender(); };
    im.src = src;
    imgCache.set(tile.id, im);
  }
  return imgCache.get(tile.id);
}

/* ---------- موتور رسم ---------- */
function randRowFrac(r) {
  return (((Math.imul(((r + 4096) * 374761393) | 0, 668265263) >>> 0) % 700) + 150) / 1000;
}
function rowShiftFor(r, pitchX, offSel) {
  const s = String(offSel);
  if (s === '369') return [0, 1 / 3, 2 / 3][(((r % 3) + 3) % 3)] * pitchX;
  if (s === 'rand') return randRowFrac(r) * pitchX;
  if (s === 'rot' || s === 'herr' || s === 'book') return 0;
  return (((r % 2) + 2) % 2 === 1) ? ((parseFloat(s) || 0) / 100) * pitchX : 0;
}
function forEachHerringbone(rect, tile, grout, sx0, sy0, maxCells, fn) {
  const Wtile = Math.min(tile.w, tile.h), Ltile = Math.max(tile.w, tile.h);
  const u = Ltile + grout, v = Wtile + grout;
  if (u <= 0 || v <= 0) return;
  const rx0 = rect.x - u - v, rx1 = rect.x + rect.w + u + v;
  const ry0 = rect.y - u - v, ry1 = rect.y + rect.h + u + v;
  const corners = [[rx0, ry0], [rx1, ry0], [rx1, ry1], [rx0, ry1]];
  let iMin = Infinity, iMax = -Infinity, jMin = Infinity, jMax = -Infinity;
  for (let k = 0; k < 4; k++) {
    const dx = corners[k][0] - sx0, dy = corners[k][1] - sy0;
    const ci = (dx - dy) / (2 * v), cj = (dx + dy) / (2 * u);
    if (ci < iMin) iMin = ci; if (ci > iMax) iMax = ci;
    if (cj < jMin) jMin = cj; if (cj > jMax) jMax = cj;
  }
  const i0 = Math.floor(iMin) - 1, i1 = Math.ceil(iMax) + 1;
  const j0 = Math.floor(jMin) - 1, j1 = Math.ceil(jMax) + 1;
  let n = 0;
  const rotH = tile.w < tile.h, rotV = tile.w >= tile.h;
  for (let j = j0; j <= j1 && n < maxCells; j++) {
    for (let i = i0; i <= i1 && n < maxCells; i++) {
      const px = i * v + j * u + sx0;
      const py = -i * v + j * u + sy0;
      const c1 = { x: px, y: py, w: Ltile, h: Wtile, rot: rotH };
      let ix0 = Math.max(c1.x, rect.x), ix1 = Math.min(c1.x + c1.w, rect.x + rect.w);
      let iy0 = Math.max(c1.y, rect.y), iy1 = Math.min(c1.y + c1.h, rect.y + rect.h);
      if (ix1 > ix0 + 0.01 && iy1 > iy0 + 0.01) { fn(c1, ix0, iy0, ix1, iy1); n++; if (n >= maxCells) break; }
      const c2 = { x: px + u, y: py, w: Wtile, h: Ltile, rot: rotV };
      ix0 = Math.max(c2.x, rect.x); ix1 = Math.min(c2.x + c2.w, rect.x + rect.w);
      iy0 = Math.max(c2.y, rect.y); iy1 = Math.min(c2.y + c2.h, rect.y + rect.h);
      if (ix1 > ix0 + 0.01 && iy1 > iy0 + 0.01) { fn(c2, ix0, iy0, ix1, iy1); n++; }
    }
  }
}

function drawScene(ctx, pxW, pxH, world, o) {
  const scale = Math.min(pxW / world.w, pxH / world.h);
  const ox = (pxW - world.w * scale) / 2, oy = (pxH - world.h * scale) / 2;
  const dprEff = o.dprEff || 1;
  const tile = o.tile;
  const tw = o.rot90 ? tile.h : tile.w;
  const th = o.rot90 ? tile.w : tile.h;
  const grout = o.grout || 0;
  const pitchX = tw + grout, pitchY = th + grout;
  const img = o.img;

  ctx.clearRect(0, 0, pxW, pxH);

  if (o.mode === 'room') {
    ctx.fillStyle = o.outsideBg || '#e9e2d5';
    ctx.fillRect(0, 0, pxW, pxH);
  } else {
    ctx.fillStyle = o.groutColor || '#d8d2c4';
    ctx.fillRect(0, 0, pxW, pxH);
  }

  const cm2px = v => ox + (v - world.x) * scale;
  const cm2py = v => oy + (v - world.y) * scale;

  ctx.save();
  if (o.mode === 'room') {
    ctx.beginPath();
    ctx.rect(cm2px(0), cm2py(0), o.roomW * scale, o.roomL * scale);
    ctx.clip();
    if (o.groutColor) { ctx.fillStyle = o.groutColor; ctx.fillRect(cm2px(0), cm2py(0), o.roomW * scale, o.roomL * scale); }
  }

  const offSel = o.offSel != null ? String(o.offSel) : (o.mode369 ? '369' : (o.rot90 ? 'rot' : String(o.offsetPct || 0)));
  const sx0 = (o.startX || 0), sy0 = (o.startY || 0);
  const openings = (o.mode === 'room' && Array.isArray(o.openings)) ? o.openings : null;
  const maxCells = 9000;
  let drawn = 0;
  const opRects = [];
  if (openings && openings.length) for (let k = 0; k < openings.length; k++) {
    const op = openings[k];
    opRects.push({ x: op.x, y: op.y, w: op.w, h: op.h, kind: op.kind || 'door', sel: (o.selOp === k) });
  }
  const drawCell = (cx, cy, cw, ch, rotImg, ix0, iy0, ix1, iy1, fx, fy) => {
    let cov = 0;
    if (opRects.length) {
      if (opRects.length === 1) {
        const op = opRects[0];
        const ox0 = Math.max(ix0, op.x), ox1 = Math.min(ix1, op.x + op.w);
        const oy0 = Math.max(iy0, op.y), oy1 = Math.min(iy1, op.y + op.h);
        if (ox1 > ox0 && oy1 > oy0) cov = (ox1 - ox0) * (oy1 - oy0);
      } else {
        const clipped = [];
        for (let k = 0; k < opRects.length; k++) {
          const op = opRects[k];
          const ox0 = Math.max(ix0, op.x), ox1 = Math.min(ix1, op.x + op.w);
          const oy0 = Math.max(iy0, op.y), oy1 = Math.min(iy1, op.y + op.h);
          if (ox1 > ox0 && oy1 > oy0) clipped.push({ x: ox0, y: oy0, w: ox1 - ox0, h: oy1 - oy0 });
        }
        cov = rectUnionArea(clipped);
      }
      if (cov >= (ix1 - ix0) * (iy1 - iy0) * 0.985) return;
    }
    drawn++;
    const dx = cm2px(ix0), dy = cm2py(iy0), dw = (ix1 - ix0) * scale, dh = (iy1 - iy0) * scale;
    if (img && img.complete && img.naturalWidth) {
      if (rotImg || fx < 0 || fy < 0) {
        ctx.save();
        ctx.beginPath(); ctx.rect(dx, dy, dw, dh); ctx.clip();
        ctx.translate(cm2px(cx + cw / 2), cm2py(cy + ch / 2));
        if (rotImg) ctx.rotate(Math.PI / 2);
        if (fx < 0 || fy < 0) ctx.scale(fx || 1, fy || 1);
        const rw = rotImg ? ch : cw, rh = rotImg ? cw : ch;
        ctx.drawImage(img, -rw * scale / 2, -rh * scale / 2, rw * scale, rh * scale);
        ctx.restore();
      } else {
        const sx = (ix0 - cx) / cw * img.naturalWidth;
        const sy = (iy0 - cy) / ch * img.naturalHeight;
        const sw = (ix1 - ix0) / cw * img.naturalWidth;
        const sh = (iy1 - iy0) / ch * img.naturalHeight;
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      }
    } else {
      ctx.fillStyle = o.fallbackColor || '#cfc8ba';
      ctx.fillRect(dx, dy, dw, dh);
    }
    if (o.cutMap && o.mode === 'room') {
      const cutW = ix1 - ix0, cutH = iy1 - iy0;
      const netArea = cutW * cutH - cov;
      const fullArea = cw * ch;
      if (netArea < fullArea * 0.985) {
        const sliverLim = Math.min(10, Math.min(cw, ch) * 0.25);
        const isSliver = (cutW < sliverLim - 0.05) || (cutH < sliverLim - 0.05);
        ctx.save();
        ctx.fillStyle = isSliver ? 'rgba(220, 38, 38, 0.36)' : 'rgba(217, 119, 6, 0.22)';
        ctx.fillRect(dx, dy, dw, dh);
        ctx.strokeStyle = isSliver ? 'rgba(185, 28, 28, 0.92)' : 'rgba(180, 83, 9, 0.72)';
        ctx.lineWidth = Math.max(1.2 * dprEff, isSliver ? 2 * dprEff : 1.2 * dprEff);
        if (isSliver) ctx.setLineDash([4 * dprEff, 3 * dprEff]);
        ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(0, dw - 1), Math.max(0, dh - 1));
        ctx.restore();
      }
    }
  };
  if (offSel === 'herr') {
    forEachHerringbone(world, tile, grout, sx0, sy0, maxCells, (cell, ix0, iy0, ix1, iy1) => {
      drawCell(cell.x, cell.y, cell.w, cell.h, cell.rot, ix0, iy0, ix1, iy1, 1, 1);
    });
  } else {
    const isBook = offSel === 'book';
    const r0 = Math.floor((world.y - sy0) / pitchY) - 1, r1 = Math.ceil((world.y + world.h - sy0) / pitchY) + 1;
    for (let r = r0; r <= r1 && drawn < maxCells; r++) {
      const y = r * pitchY + sy0;
      const shift = rowShiftFor(r, pitchX, offSel);
      const fy = isBook && (((r % 2) + 2) % 2 === 1) ? -1 : 1;
      const c0 = Math.floor((world.x - shift - sx0) / pitchX) - 1;
      const c1 = Math.ceil((world.x + world.w - shift - sx0) / pitchX) + 1;
      for (let c = c0; c <= c1 && drawn < maxCells; c++) {
        const x = c * pitchX + shift + sx0;
        const ix0 = Math.max(x, world.x), ix1 = Math.min(x + tw, world.x + world.w);
        const iy0 = Math.max(y, world.y), iy1 = Math.min(y + th, world.y + world.h);
        if (ix1 <= ix0 || iy1 <= iy0) continue;
        const fx = isBook && (((c % 2) + 2) % 2 === 1) ? -1 : 1;
        drawCell(x, y, tw, th, !!o.rot90, ix0, iy0, ix1, iy1, fx, fy);
      }
    }
  }
  ctx.restore();

  if (o.mode === 'room') {
    // خطوط راهنمای متر
    if (o.grid) {
      ctx.strokeStyle = 'rgba(34,22,25,.30)';
      ctx.lineWidth = 1 * dprEff;
      ctx.setLineDash([5 * dprEff, 5 * dprEff]);
      for (let x = 100; x < o.roomW; x += 100) {
        ctx.beginPath(); ctx.moveTo(cm2px(x), cm2py(0)); ctx.lineTo(cm2px(x), cm2py(o.roomL)); ctx.stroke();
      }
      for (let y = 100; y < o.roomL; y += 100) {
        ctx.beginPath(); ctx.moveTo(cm2px(0), cm2py(y)); ctx.lineTo(cm2px(o.roomW), cm2py(y)); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(34,22,25,.55)';
      ctx.font = `${10 * dprEff}px Vazir, Tahoma`;
      ctx.textAlign = 'center';
      for (let x = 100; x < o.roomW; x += 100) ctx.fillText(fa(x / 100) + 'م', cm2px(x), cm2py(o.roomL) - 4 * dprEff);
      for (let y = 100; y < o.roomL; y += 100) { ctx.textAlign = 'left'; ctx.fillText(fa(y / 100) + 'م', cm2px(0) + 4 * dprEff, cm2py(y) - 3 * dprEff); }
    }
    // بازشوها: در و پنجره از محاسبه و نقشه کسر می‌شوند
    if (opRects.length) for (let k = 0; k < opRects.length; k++) {
      const op = opRects[k];
      const dx2 = cm2px(op.x), dy2 = cm2py(op.y), dw2 = op.w * scale, dh2 = op.h * scale;
      ctx.fillStyle = op.kind === 'win' ? 'rgba(70,150,190,.34)' : 'rgba(163,76,32,.20)';
      ctx.fillRect(dx2, dy2, dw2, dh2);
      ctx.strokeStyle = op.kind === 'win' ? '#1f6c8f' : '#8f4a1c';
      ctx.lineWidth = Math.max(1.5 * dprEff, (op.sel ? 3 : 1.8) * dprEff);
      ctx.strokeRect(dx2, dy2, dw2, dh2);
      if (op.kind === 'win') {   // خط وسط پنجره
        ctx.beginPath();
        ctx.moveTo(dx2, dy2 + dh2 / 2); ctx.lineTo(dx2 + dw2, dy2 + dh2 / 2);
        ctx.moveTo(dx2 + dw2 / 2, dy2); ctx.lineTo(dx2 + dw2 / 2, dy2 + dh2);
        ctx.lineWidth = Math.max(1 * dprEff, 1 * dprEff);
        ctx.stroke();
      }
      if (op.sel) {
        ctx.setLineDash([4 * dprEff, 3 * dprEff]);
        ctx.strokeStyle = '#a34c20';
        ctx.lineWidth = Math.max(1.5 * dprEff, 2 * dprEff);
        ctx.strokeRect(dx2 - 3, dy2 - 3, dw2 + 6, dh2 + 6);
        ctx.setLineDash([]);
      }
    }
    // دیواره‌ها
    ctx.strokeStyle = '#2a241d';
    ctx.lineWidth = Math.max(2 * dprEff, 1.6 * scale);
    ctx.strokeRect(cm2px(0), cm2py(0), o.roomW * scale, o.roomL * scale);
    // ابعاد اتاق
    ctx.fillStyle = '#a34c20';
    ctx.font = `700 ${13 * dprEff}px Vazir, Tahoma`;
    ctx.textAlign = 'center';
    ctx.fillText(fa(o.roomW) + ' × ' + fa(o.roomL) + ' سانتی‌متر', cm2px(o.roomW / 2), cm2py(0) - 8 * dprEff);
    ctx.save();
    ctx.translate(cm2px(o.roomW) + 14 * dprEff, cm2py(o.roomL / 2));
    ctx.rotate(Math.PI / 2);
    ctx.fillText(fa(Math.round(o.roomW * o.roomL / 10000 * 10) / 10) + ' متر مربع', 0, 0);
    ctx.restore();
  }
}

/* ---------- اندازهٔ بوم و رندر ---------- */
const view = {
  pv: { zoom: 100, panX: 0, panY: 0, dragging: false, lx: 0, ly: 0 },
};

function fitCanvas(cv, cssH) {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const cssW = cv.parentElement ? cv.parentElement.clientWidth - 20 : cv.clientWidth;
  cv.style.height = cssH + 'px';
  cv.width = Math.round(cssW * dpr);
  cv.height = Math.round(cssH * dpr);
  return { cssW, cssH, dpr };
}

let renderQueued = false;
function scheduleRender() {
  R3.dirty = true;
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; renderAll(); });
}

function renderAll() {
  const act = document.querySelector('.tab.active');
  if (!act) return;
  if (act.id === 'tab-preview') renderPreview();
  if (act.id === 'tab-room') renderRoom();
  if (act.id === 'tab-spaces') renderSpaces();
}

function tileById(id) { return (db.tiles || []).find(t => t.id === id) || db.tiles[0]; }

function renderPreview() {
  const cv = $('#cvPreview');
  const tile = tileById(db.selPreview);
  if (!tile) return;
  const [aw, ah] = ($('#pvArea').value || '150x200').split('x').map(Number);
  const geo = fitCanvas(cv, clamp(Math.round(cv.parentElement.clientWidth * (ah / aw) * 0.72), 240, 480));
  const zoom = view.pv.zoom / 100;
  const visW = aw / zoom, visH = visW * (geo.cssH / geo.cssW);
  const world = {
    x: clamp((aw - visW) / 2 + view.pv.panX, -aw * 0.3, aw - visW + aw * 0.3),
    y: clamp((ah - visH) / 2 + view.pv.panY, -ah * 0.3, ah - visH + ah * 0.3),
    w: visW, h: visH,
  };
  const img = tileImage(tile);
  drawScene(cv.getContext('2d'), cv.width, cv.height, world, {
    mode: 'preview', tile, img,
    grout: (+$('#pvGrout').value || 0) / 10,
    groutColor: db.ui && db.ui.groutColor || '#d8d2c4',
    offSel: $('#pvOffset').value,
    offsetPct: parseFloat($('#pvOffset').value) || 0,
    dprEff: geo.dpr,
    fallbackColor: tile.base || '#cfc8ba',
  });
}

function roomNumbers() {
  const W = clamp(+$('#rmW').value || 300, 50, 3000);
  const L = clamp(+$('#rmL').value || 300, 50, 3000);
  return { W, L };
}

function statsFor(tile, W, L, offVal, waste, groutMmOverride, opt) {
  if (!tile) return null;
  const tw = tile.w, th = tile.h;
  const grout = (groutMmOverride === undefined ? (+$('#rmGrout').value || 0) : (+groutMmOverride || 0)) / 10;
  const offSel = String(offVal);
  const rot90 = offSel === 'rot';
  const twr = rot90 ? th : tw, thr = rot90 ? tw : th;
  const pitchX = twr + grout, pitchY = thr + grout;
  /* v2.11: بازشوها + نقطهٔ شروع + چیدمان سه‌مرحله‌ای + تصادفی + جناغی */
  const openings = (opt && Array.isArray(opt.openings)) ? opt.openings : null;
  const sx = (opt && +opt.sx) || 0, sy = (opt && +opt.sy) || 0;
  const rows = Math.ceil(L / pitchY) + 2;
  const colsEst = Math.ceil(W / pitchX) + 3;
  let cells = 0, cuts = 0, slivers = 0;
  const tileArea = tw * th;
  const sliverLim = Math.min(10, Math.min(twr, thr) * 0.25);
  const countCell = (ix0, iy0, ix1, iy1) => {
    const cutW = ix1 - ix0, cutH = iy1 - iy0;
    let area = cutW * cutH;
    if (openings && openings.length) {
      let ov = 0;
      if (openings.length === 1) {
        const op = openings[0];
        const ox0 = Math.max(ix0, op.x), ox1 = Math.min(ix1, op.x + op.w);
        const oy0 = Math.max(iy0, op.y), oy1 = Math.min(iy1, op.y + op.h);
        if (ox1 > ox0 && oy1 > oy0) ov = (ox1 - ox0) * (oy1 - oy0);
      } else {
        const clipped = [];
        for (let k = 0; k < openings.length; k++) {
          const op = openings[k];
          const ox0 = Math.max(ix0, op.x), ox1 = Math.min(ix1, op.x + op.w);
          const oy0 = Math.max(iy0, op.y), oy1 = Math.min(iy1, op.y + op.h);
          if (ox1 > ox0 && oy1 > oy0) clipped.push({ x: ox0, y: oy0, w: ox1 - ox0, h: oy1 - oy0 });
        }
        ov = rectUnionArea(clipped);
      }
      area -= ov;
      if (area <= tileArea * 0.015) return;   // سوراخِ تمام‌وکمال: کاشی نمی‌خورد
    }
    cells++;
    if (area < tileArea * 0.985) {
      cuts++;
      if (cutW < sliverLim - 0.05 || cutH < sliverLim - 0.05) slivers++;
    }
  };
  if (rows * colsEst > 60000) {
    cells = Math.round(W * L / (pitchX * pitchY));
    cuts = Math.round(cells * 0.2);
  } else if (offSel === 'herr') {
    forEachHerringbone({ x: 0, y: 0, w: W, h: L }, tile, grout, sx, sy, 60000, (_, ix0, iy0, ix1, iy1) => {
      countCell(ix0, iy0, ix1, iy1);
    });
  } else for (let r = Math.floor(-sy / pitchY); r < rows + 40; r++) {
    const y = r * pitchY + sy;
    if (y >= L) break;
    const shift = rowShiftFor(r, pitchX, offSel);
    for (let c = Math.floor((-shift - sx) / pitchX); c < colsEst + 40; c++) {
      if (c * pitchX + shift + sx >= W) break;
      const x = c * pitchX + shift + sx;
      const ix0 = Math.max(x, 0), ix1 = Math.min(x + twr, W);
      const iy0 = Math.max(y, 0), iy1 = Math.min(y + thr, L);
      if (ix1 <= ix0 + 0.01 || iy1 <= iy0 + 0.01) continue;
      countCell(ix0, iy0, ix1, iy1);
    }
  }
  const m2 = W * L / 10000;
  let openCm2 = 0;
  if (openings && openings.length) {
    const roomClip = [];
    for (let k = 0; k < openings.length; k++) {
      const o = openings[k];
      const ox0 = Math.max(0, o.x), ox1 = Math.min(W, o.x + o.w);
      const oy0 = Math.max(0, o.y), oy1 = Math.min(L, o.y + o.h);
      if (ox1 > ox0 && oy1 > oy0) roomClip.push({ x: ox0, y: oy0, w: ox1 - ox0, h: oy1 - oy0 });
    }
    openCm2 = rectUnionArea(roomClip);
  }
  const openM2 = Math.min(openCm2 / 10000, m2);
  const need = Math.ceil(cells * (1 + (waste || 0) / 100));
  let boxes;
  if (tile.perBox > 0) boxes = Math.ceil(need / tile.perBox);
  else boxes = Math.ceil(need * tileArea / 10000 / (tile.boxM2 || 1.44));
  const boxM2 = tile.boxM2 || (tile.perBox ? tile.perBox * tileArea / 10000 : 1.44);
  const priceTotal = (tile.priceM2 > 0) ? Math.round(boxes * boxM2 * tile.priceM2) : 0;
  return { W, L, m2, openM2, netM2: Math.max(0, m2 - openM2), tiles: cells, cuts, slivers, boxes, waste: waste || 0, tile, rot90, offSel, priceTotal };
}
function boxesForTiles(tile, tileCount, waste) {
  if (!tile || !tileCount) return 0;
  const need = Math.ceil(tileCount * (1 + (waste || 0) / 100));
  if (tile.perBox > 0) return Math.ceil(need / tile.perBox);
  const tileArea = (tile.w || 60) * (tile.h || 60);
  return Math.ceil(need * tileArea / 10000 / (tile.boxM2 || 1.44));
}
function wallSummary(W, L, wallH, offVal, waste) {
  const s = roomStudio();
  const split = !!s.wallSplit && wallH >= 80;
  const splitH = split ? clamp(+s.wallSplitH || 120, 30, wallH - 30) : wallH;
  const topT = split ? wallTopTile() : null;
  const per = WALL_SLOTS.map(x => {
    const t = wallTile(x.id);
    const span = x.span === 'L' ? L : W;
    const stLow = t ? statsFor(t, span, split ? splitH : wallH, offVal, waste) : null;
    const stTop = (split && topT) ? statsFor(topT, span, wallH - splitH, offVal, waste) : null;
    let st = stLow;
    if (stLow && stTop) {
      st = Object.assign({}, stLow, {
        m2: stLow.m2 + stTop.m2,
        tiles: stLow.tiles + stTop.tiles,
        cuts: stLow.cuts + stTop.cuts,
        slivers: (stLow.slivers || 0) + (stTop.slivers || 0),
        boxes: stLow.boxes + stTop.boxes,
      });
    } else if (!stLow && stTop) {
      st = stTop;
    }
    return { x, t, topT, splitH, split: split && !!topT, stLow, stTop, st };
  });
  const byId = new Map();
  const tot = { m2: 0, tiles: 0, boxes: 0, cuts: 0, slivers: 0, waste: waste || 0 };
  const addPart = (tile, pst, label) => {
    if (!tile || !pst) return;
    tot.m2 += pst.m2;
    tot.tiles += pst.tiles;
    tot.cuts += pst.cuts;
    tot.slivers += (pst.slivers || 0);
    let g = byId.get(tile.id);
    if (!g) { g = { tile, names: [], tiles: 0, cuts: 0, m2: 0, boxes: 0 }; byId.set(tile.id, g); }
    if (!g.names.includes(label)) g.names.push(label);
    g.tiles += pst.tiles;
    g.cuts += pst.cuts;
    g.m2 += pst.m2;
  };
  per.forEach(p => {
    if (p.split) {
      addPart(p.t, p.stLow, p.x.short + ' (پایین)');
      addPart(p.topT, p.stTop, 'بالای دیوار');
    } else {
      addPart(p.t, p.st, p.x.short);
    }
  });
  const groups = [];
  byId.forEach(g => {
    g.boxes = boxesForTiles(g.tile, g.tiles, waste);
    tot.boxes += g.boxes;
    const boxM2 = g.tile.boxM2 || (g.tile.perBox ? g.tile.perBox * (g.tile.w * g.tile.h) / 10000 : 1.44);
    g.priceTotal = (g.tile.priceM2 > 0) ? Math.round(g.boxes * boxM2 * g.tile.priceM2) : 0;
    tot.priceTotal = (tot.priceTotal || 0) + g.priceTotal;
    groups.push(g);
  });
  return { per, groups, tot };
}
function computeStats() {
  const { W, L } = roomNumbers();
  const s = roomStudio();
  return statsFor(tileById(db.selRoom), W, L, offFloor(), +$('#rmWaste').value || 0, undefined,
    { openings: s.openings, sx: s.startX, sy: s.startY });
}

function renderRoom() {
  const s = roomStudio(); const ty = curType();
  const st = computeStats();
  if (!st) return;
  if (s.view === '3d') render3D(st);
  else {
    hide3D();
    if (s.view === 'wall' && ty.wall) renderWallView();
    else renderFloorView(st);
  }
  let html;
  if (ty.wall) {
    const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
    const waste = +$('#rmWaste').value || 0;
    const ws = wallSummary(st.W, st.L, wallH, offWall(), waste);
    html = '<div class="stat-group-h">کف</div>' + floorCards(st) +
           '<div class="stat-group-h">دیوارها — جمع هر ۴ دیوار</div>' + floorCards(ws.tot) +
           '<div class="wall-lines">' + ws.per.map(p =>
             `<div class="wall-line"><span>${esc(p.x.name)}</span><b>${p.t ? esc(p.t.name || 'بی‌نام') : '—'}${p.split && p.topT ? ' + ' + esc(p.topT.name || 'بی‌نام') : ''}</b>` +
             `<i>${p.st ? fa(Math.round(p.st.tiles)) + ' کاشی' : '—'}</i></div>`).join('') + '</div>';
  } else {
    html = floorCards(st);
  }
  $('#rmStats').innerHTML = html;
}
function floorCards(st) {
  const net = (st.openM2 || 0) > 0;
  return stat(fmt(net ? st.netM2 : st.m2, 2) + ' م²', net ? 'متراژ خالص (از ' + fmt(st.m2, 2) + ')' : 'متراژ') +
    stat(fmt(st.tiles, 0), 'کاشی لازم (تقریبی)') +
    stat(fmt(st.boxes, 0), `کارتن (با ${fa(st.waste)}٪ پرت)`, true) +
    stat(fmt(st.cuts, 0), 'کاشی برش‌خور') +
    (st.slivers > 0 ? `<div class="stat warn"><div class="v">${fmt(st.slivers, 0)}</div><div class="k">⚠تکهٔ باریک (پیشنهاد: ⌖ قرینه)</div></div>` : '') +
    (st.priceTotal > 0 ? stat(fmt(st.priceTotal, 0) + ' ت', 'برآورد هزینه (بر اساس کارتن)', true) : '');
}
function renderFloorView(st) {
  const cv = $('#cvRoom');
  const { W, L } = st;
  const m = 34;
  const world = { x: -m, y: -m, w: W + m * 2, h: L + m * 2 };
  const cssW = cv.parentElement.clientWidth - 20;
  const geo = fitCanvas(cv, clamp(Math.round(cssW * world.h / world.w), 240, 620));
  const tile = st.tile;
  const img = tileImage(tile);
  drawScene(cv.getContext('2d'), cv.width, cv.height, world, {
    mode: 'room', tile, img,
    roomW: W, roomL: L,
    grout: (+$('#rmGrout').value || 0) / 10,
    groutColor: tile.groutColor || '#d8d2c4',
    offSel: String(st.offSel),
    offsetPct: st.rot90 ? 0 : (parseFloat(st.offSel) || 0),
    mode369: String(st.offSel) === '369' && !st.rot90,
    rot90: st.rot90,
    startX: roomStudio().startX || 0, startY: roomStudio().startY || 0,
    openings: roomStudio().openings, selOp: roomStudio().selOp,
    grid: $('#rmGrid').checked,
    cutMap: !!($('#rmCutMap') && $('#rmCutMap').checked),
    dprEff: geo.dpr,
    fallbackColor: tile.base || '#cfc8ba',
  });
}
function stat(v, k, gold) { return `<div class="stat"><div class="v${gold ? ' gold' : ''}">${v}</div><div class="k">${k}</div></div>`; }

/* ---------- خروجی عکس ---------- */
async function shareOrDownload(blob, name) {
  if (!blob) { toast('ساخت عکس ناموفق بود'); return; }
  if (window.kcWatermark) { try { blob = await kcWatermark.stampBlob(blob); } catch (e) {} }
  const file = new File([blob], name, { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'EMPARS' });
      return;
    }
  } catch (e) {}
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('عکس ذخیره شد ');
}

function exportScene(mode) {
  if (mode === 'preview') {
    const tile = tileById(db.selPreview);
    const [aw, ah] = ($('#pvArea').value || '150x200').split('x').map(Number);
    const zoom = view.pv.zoom / 100;
    const cssW0 = ($('#cvPreview').parentElement.clientWidth - 20) || 340;
    const cssH0 = clamp(Math.round(cssW0 * (ah / aw) * 0.72), 240, 480);
    const visW = aw / zoom, visH = visW * (cssH0 / cssW0);
    const world = {
      x: clamp((aw - visW) / 2 + view.pv.panX, -aw * .3, aw - visW + aw * .3),
      y: clamp((ah - visH) / 2 + view.pv.panY, -ah * .3, ah - visH + ah * .3),
      w: visW, h: visH,
    };
    const opts = {
      mode: 'preview', tile, img: imgCache.get(tile.id),
      grout: (+$('#pvGrout').value || 0) / 10,
      groutColor: db.ui && db.ui.groutColor || '#d8d2c4',
      offSel: $('#pvOffset').value,
      offsetPct: parseFloat($('#pvOffset').value) || 0,
      dprEff: 2, fallbackColor: tile.base || '#cfc8ba',
    };
    const name = 'پیش‌نمایش-' + (tile.name || 'کاشی') + '.png';
    const pxW = 1400;
    const off = document.createElement('canvas');
    off.width = pxW; off.height = Math.round(pxW * world.h / world.w);
    drawScene(off.getContext('2d'), off.width, off.height, world, opts);
    off.toBlob(b => shareOrDownload(b, name), 'image/png');
    return;
  }
  const s = roomStudio(); const ty = curType();
  if (s.view === '3d' && R3.ready && R3.renderer) {
    update3DCam();
    R3.renderer.render(R3.scene, R3.cam);
    try {
      const url = R3.renderer.domElement.toDataURL('image/png');
      fetch(url).then(r => r.blob()).then(b =>
        shareOrDownload(b, 'چیدمان-سه‌بعدی-' + (+$('#rmW').value || 0) + 'x' + (+$('#rmL').value || 0) + '.png'));
    } catch (e) { toast('ساخت عکس سه‌بعدی ناموفق بود'); }
    return;
  }
  if (s.view === 'wall' && ty.wall) {
    const { world } = wallWorld();
    const pxW = 1400;
    const off = document.createElement('canvas');
    off.width = pxW; off.height = Math.round(pxW * world.h / world.w);
    drawWallScene(off.getContext('2d'), off.width, off.height, { dprEff: 2 });
    off.toBlob(b => shareOrDownload(b, 'چیدمان-دیوار-' + (+$('#rmW').value || 0) + '.png'), 'image/png');
    return;
  }
  const st = computeStats();
  if (!st) return;
  const m = 34;
  const world = { x: -m, y: -m, w: st.W + m * 2, h: st.L + m * 2 };
  const opts = {
    mode: 'room', tile: st.tile, img: imgCache.get(st.tile.id),
    roomW: st.W, roomL: st.L,
    grout: (+$('#rmGrout').value || 0) / 10,
    groutColor: st.tile.groutColor || '#d8d2c4',
    offSel: String(st.offSel),
    offsetPct: st.rot90 ? 0 : (parseFloat(st.offSel) || 0),
    mode369: String(st.offSel) === '369' && !st.rot90,
    rot90: st.rot90, grid: $('#rmGrid').checked,
    cutMap: !!($('#rmCutMap') && $('#rmCutMap').checked),
    startX: roomStudio().startX || 0, startY: roomStudio().startY || 0,
    openings: roomStudio().openings, selOp: null,
    dprEff: 2, fallbackColor: st.tile.base || '#cfc8ba',
  };
  const pxW = 1400;
  const off = document.createElement('canvas');
  off.width = pxW; off.height = Math.round(pxW * world.h / world.w);
  drawScene(off.getContext('2d'), off.width, off.height, world, opts);
  off.toBlob(b => shareOrDownload(b, 'چیدمان-' + st.W + 'x' + st.L + '.png'), 'image/png');
}

/* ---------- متن مشتری ---------- */
const OFFSET_LABEL = {
  '0': 'راسته', '25': 'یک‌چهارم', '33': 'یک‌سوم', '369': 'سه‌مرحله‌ای (۳۶۹)',
  '50': 'نیم‌برش (آجری)', 'rand': 'تصادفی', 'herr': 'جناغی (هفت‌وهشت)', 'book': 'بوک‌مچ (آینه‌ای)', 'rot': 'چرخیده ۹۰ درجه',
};
/* درصدِ معادل برای مسیرهای عددی — ۳۶۹ ≈ یک‌سوم */
function offNum(v) { const t = String(v); return t === '369' ? 33 : (parseFloat(t) || 0); }
function customerText() {
  const s = roomStudio(); const ty = curType();
  const st = computeStats();
  if (!st) return '';
  const t = st.tile;
  const lines = [
    'چیدمان کاشی — EMPARS',
    `فضا: ${ty.name}`,
    `ابعاد: ${fa(st.W)}×${fa(st.L)} سانتی‌متر (${fmt(st.m2)} متر مربع)`,
    `کاشی کف: ${t.name} — ${fa(t.w)}×${fa(t.h)}`,
    `چیدمان کف: ${OFFSET_LABEL[offFloor()] || 'معمولی'}`,
    ...(opArea() > 0 ? [`کسر بازشو: ${fmt(opArea() / 10000)} م² (${fa(s.openings.length)} در و پنجره)`] : []),
    ...((+s.startX || +s.startY) ? ['نقطهٔ شروع: ' + (s.startMode === 'center' ? 'قرینه از مرکز ⌖' : 'بهینه‌شده ')] : []),
    `بندکشی: ${fa($('#rmGrout').value)} میلی‌متر`,
    '—',
    `کف: ${fmt(st.tiles, 0)} کاشی ≈ ${fmt(st.boxes, 0)} کارتن (${fmt(st.cuts, 0)} برش‌خور)` +
      (st.priceTotal > 0 ? ` — حدود ${fmt(st.priceTotal, 0)} تومان` : ''),
  ];
  if (ty.wall) {
    const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
    const waste = +$('#rmWaste').value || 0;
    const ws = wallSummary(st.W, st.L, wallH, offWall(), waste);
    const per = ws.per.filter(p => p.t && p.st);
    if (per.length) {
      lines.push(`چیدمان دیوار: ${OFFSET_LABEL[offWall()] || 'معمولی'} (ارتفاع ${fa(wallH)} سانتی‌متر)`);
      if (s.wallSplit && wallH >= 80 && wallTopTile()) {
        const splitH = clamp(+s.wallSplitH || 120, 30, wallH - 30);
        lines.push(`دیوار دو رنگ: پایین تا ${fa(splitH)} سم · بالا ${wallTopTile().name}`);
      }
      per.forEach(p => lines.push(
        `— ${p.x.name}: ${p.t.name} ${fa(p.t.w)}×${fa(p.t.h)}${p.split && p.topT ? ' + ' + p.topT.name : ''} (${fmt(p.st.tiles, 0)} کاشی)`));
      const grandPrice = (st.priceTotal || 0) + (ws.tot.priceTotal || 0);
      lines.push(
        `دیوارها جمع: ${fmt(ws.tot.tiles, 0)} کاشی ≈ ${fmt(ws.tot.boxes, 0)} کارتن (${fmt(ws.tot.cuts, 0)} برش)`,
        `جمع کارتن: ${fmt(st.boxes + ws.tot.boxes, 0)} کارتن (با ${fa(st.waste)}٪ پرت)` +
          (grandPrice > 0 ? ` — برآورد کل: ${fmt(grandPrice, 0)} تومان` : ''),
      );
    }
  }
  return lines.join('\n');
}


/* ---------- ویرایشگر آلبوم شرکت (v2.14) ---------- */
/* سقف‌های حجم برای عکس آلبوم — هر عکس هنگام افزودن به این سقف می‌رسد */
const ALBUM_IMG_MAX_EDGE = 1400;      // بزرگ‌ترین ضلع
const ALBUM_IMG_TARGET_KB = 260;      // سقف حجم هر عکس
const ALBUM_IMG_HARD_KB  = 400;       // اگر نتوانست، از این بیشتر ذخیره نکن

/* کم‌کردن حجم عکس تا زیر سقف — با کاهش تدریجی کیفیت و ابعاد.
 * هم در مرورگر (canvas) و هم منطقش قابل تست است. */
function fitImageUnderLimit(canvas, maxKB, opts) {
  opts = opts || {};
  const hard = opts.hardKB || ALBUM_IMG_HARD_KB;
  const edge = opts.maxEdge || ALBUM_IMG_MAX_EDGE;
  let dataUrl = '', quality = 0.86, best = '';
  let cv = canvas;
  // یک‌بار کوچک‌کردن ابعاد اگر از سقف بزرگ‌تر است
  if (Math.max(cv.width, cv.height) > edge) {
    const k = edge / Math.max(cv.width, cv.height);
    const s = document.createElement('canvas');
    s.width = Math.round(cv.width * k); s.height = Math.round(cv.height * k);
    s.getContext('2d').drawImage(cv, 0, 0, s.width, s.height);
    cv = s;
  }
  for (let round = 0; round < 12; round++) {
    dataUrl = cv.toDataURL('image/jpeg', quality);
    const kb = Math.round((dataUrl.length - 23) * 3 / 4 / 1024);
    if (kb <= maxKB) return { dataUrl, kb, width: cv.width, height: cv.height, quality };
    best = dataUrl;
    if (quality > 0.6) { quality -= 0.08; continue; }
    const k = 0.82;
    const s = document.createElement('canvas');
    s.width = Math.max(200, Math.round(cv.width * k));
    s.height = Math.max(200, Math.round(cv.height * k));
    s.getContext('2d').drawImage(cv, 0, 0, s.width, s.height);
    cv = s;
  }
  return { dataUrl: best || dataUrl, kb: Math.round((best.length - 23) * 3 / 4 / 1024), width: cv.width, height: cv.height, quality };
}

/* آپلود عکس آلبوم: فشرده‌سازی + ذخیره در List شرکت */
const AL = (typeof kcAlbums !== 'undefined') ? kcAlbums : null;

/* آمار عکس‌های یک آلبوم برای سنجش سقف */
function albumImagesFor(slug, albumId) {
  const imported = ((db.albumImports || {})[slug + '/' + albumId]) || [];
  const fromCatalog = (db.tiles || []).filter(t => t.brandSlug === slug && (!t.album || t.album === albumId));
  const lim = ((db.brandsIndex || []).find(b => b.slug === slug) || {});
  const albumMeta = (lim.albums || []).find(a => a.id === albumId) || {};
  const known = [];
  // کاشی‌های کاتالوگ حجم مشخصی ندارند؛ با میانگین تقریبی حساب می‌شوند تا سقف واقعی بماند
  fromCatalog.forEach(t => known.push({ kb: Number(t.kb) || 0 }));
  imported.forEach(u => known.push({ kb: Number(u.kb) || 0 }));
  return { images: known, limit: albumMeta.limit || null };
}

/* v2.22: هر شرکت فقط «یک» نمونهٔ عکس دارد.
 * چرا: کاربر گفت عکس‌های فعلی اشتباه‌اند و خودش عکس می‌فرستد؛ آلبومِ ۱۵۰ عکسی
 * نمی‌خواهد. پس آپلود جدید جای قبلی را می‌گیرد (نه اضافه‌شدن).
 * limitCount = 1 و limitBytes خالی؛ سقف تعداد از ALBUM_ONE_IMAGE می‌آید. */
const ALBUM_ONE_IMAGE = 1;

async function albumImportFiles(slug, albumId, files) {
  const brand = (db.brandsIndex || []).find(b => b.slug === slug);
  if (!brand) { toast('شرکت پیدا نشد'); return 0; }
  const target = (db.albumImports = db.albumImports || {});
  const key = slug + '/' + albumId;
  // نمونهٔ قبلی همین شرکت پاک می‌شود — فقط یکی می‌ماند
  const replaced = (target[key] || []).length;
  target[key] = [];
  let ok = 0, skipped = 0, full = null;
  for (const f of files) {
    if (!/^image\//.test(f.type)) { skipped++; continue; }
    const res = await new Promise(resolve => {
      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        cv.getContext('2d').drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        resolve(fitImageUnderLimit(cv, ALBUM_IMG_TARGET_KB));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
    if (!res || !res.dataUrl) { skipped++; continue; }
    // v2.22: فقط یک نمونه در هر شرکت
    if (ok >= ALBUM_ONE_IMAGE) { skipped++; continue; }
    if (AL) {
      const cur = albumImagesFor(slug, albumId);
      // سقف تعداد عکس را نادیده بگیر و فقط سقف حجم را نگه دار
      const softLimit = cur.limit ? Object.assign({}, cur.limit, { count: 0 }) : null;
      const gate = AL.canAddImage([], res.kb, softLimit);
      if (!gate.ok) { full = gate.reason; skipped++; continue; }
    }
    const id = 'up-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4).toString(36);
    target[key].push({
      id, name: (f.name || id).replace(/\.[^.]+$/, ''), w: 60, h: 60,
      perBox: 4, boxM2: 1.44, imgData: res.dataUrl, kb: res.kb, added: Date.now(),
    });
    ok++;
  }
  if (ok) {
    saveDb();
    const extra = files.length > 1 ? ' — فقط اولی به‌عنوان نمونهٔ شرکت ذخیره شد' : '';
    const rep = replaced ? ' (نمونهٔ قبلی جای‌گزین شد)' : '';
    toast('عکس نمونهٔ ' + (brand.name || slug) + ' ثبت شد' + rep + extra);
  }
  else if (full === 'count') toast('سقف تعداد عکس این آلبوم پر است — چند عکس قدیمی را حذف کنید');
  else if (full === 'size') toast('سقف حجم این آلبوم پر است — عکس‌های بزرگ را حذف کنید');
  else toast('عکسی اضافه نشد');
  return ok;
}

/* جمع‌کردن آلبوم با عکس‌های آپلودی برای خروجی album.json */
function buildAlbumJson(slug, albumId) {
  const brand = (db.brandsIndex || []).find(b => b.slug === slug) || { name: slug };
  const base = (db.tiles || []).filter(t => t.brandSlug === slug && (!t.album || t.album === albumId));
  const ups = ((db.albumImports || {})[slug + '/' + albumId]) || [];
  const tiles = base.map(t => {
    const row = { id: t.id, name: t.name, w: t.w, h: t.h, perBox: t.perBox, boxM2: t.boxM2 };
    if (t.grout != null) row.grout = t.grout;
    if (t.groutColor) row.groutColor = t.groutColor;
    if (t.pattern) { row.pattern = t.pattern; row.base = t.base; row.seed = t.seed; }
    if (t.img && !/^data:/.test(t.img)) row.img = t.img.split('/').pop();
    return row;
  });
  ups.forEach(u => {
    tiles.push({ id: u.id, name: u.name, w: u.w, h: u.h, perBox: u.perBox, boxM2: u.boxM2, img: 'pending-' + u.id + '.jpg' });
  });
  return {
    version: 1, brand: slug, title: brand.name + ' — آلبوم ' + albumId,
    updated: new Date().toISOString().slice(0, 10), tiles,
  };
}
function downloadJson(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}


/* ---------- کارت شرکت‌ها و پنل آلبوم (v2.14) ---------- */
let _albumOpen = null;   // {slug, album}
function renderBrandCards() {
  const box = $('#brandCards');
  if (!box) return;
  const brands = db.brandsIndex || [];
  box.innerHTML = '';
  const tot = $('#brandsTotal');
  if (tot) {
    const c = brands.reduce((n, b) => n + (b.albums || []).reduce((m, a) => m + (+a.count || 0), 0), 0);
    tot.textContent = brands.length ? fa(brands.length) + ' شرکت · ' + fa(c) + ' طرح در آلبوم‌ها' : '';
  }
  if (!brands.length) {
    box.innerHTML = '<p class="hint">هنوز آلبومی بارگذاری نشده — با آنلاین‌شدن، آلبوم شرکت‌ها می‌آید.</p>';
    return;
  }
  brands.forEach(b => {
    const albums = b.albums || [];
    const imgs = albums.reduce((n, a) => n + (+a.count || 0), 0);
    const kb = albums.reduce((n, a) => n + (+a.sizeKB || 0), 0);
    // «تازه» = مجموع آپلودهای درون‌برنامه‌ای این شرکت روی همهٔ آلبوم‌هایش
    const up = albums.reduce((n, a) => n + (((db.albumImports || {})[b.slug + '/' + a.id]) || []).length, 0);
    const card = document.createElement('div');
    card.className = 'brand-card';
    card.innerHTML =
      `<div class="brand-card-top"><b>${esc(b.name)}</b><span class="brand-badge">${fa(albums.length)} آلبوم</span></div>` +
      (b.note ? `<span class="brand-note">${esc(b.note)}</span>` : '') +
      `<div class="brand-stats"><span>${fa(imgs)} عکس</span><span>${fmt(kb / 1024, 1)} مگابایت</span>${up ? `<span class="brand-new">${fa(up)} تازه</span>` : ''}</div>`;
    card.onclick = () => openAlbumPanel(b.slug, albums[0] ? albums[0].id : 'default');
    box.appendChild(card);
  });
}
function openAlbumPanel(slug, albumId) {
  const brand = (db.brandsIndex || []).find(b => b.slug === slug);
  if (!brand) return;
  _albumOpen = { slug, album: albumId || 'default' };
  const panel = $('#albumPanel');
  if (!panel) return;
  panel.hidden = false;
  $('#albumPanelTitle').textContent = brand.name;
  const a = (brand.albums || []).find(x => x.id === _albumOpen.album);
  const tiles = (db.tiles || []).filter(t => t.brandSlug === slug && (!t.album || t.album === _albumOpen.album));
  const ups = ((db.albumImports || {})[slug + '/' + _albumOpen.album]) || [];
  const kb = a ? a.sizeKB : Math.round(tiles.reduce((n, t) => n + (+t.kb || 0), 0));
  const cur = albumImagesFor(slug, _albumOpen.album);
  let metaTxt = fa(tiles.length) + ' کاشی · ' + fmt(kb / 1024, 1) + ' مگابایت';
  if (AL) {
    const st = AL.albumStatus(cur.images, cur.limit);
    metaTxt += ' · سقف ' + fa(st.limit.count) + ' عکس/' + fmt(st.limit.sizeKB / 1024, 0) + 'MB (' + fa(st.pctCount) + '٪)';
    if (st.over) metaTxt += ' — پر';
  }
  $('#albumPanelMeta').textContent = metaTxt;
  const grid = $('#albumTiles');
  grid.innerHTML = '';
  tiles.forEach(t => {
    const d = document.createElement('div');
    d.className = 'album-tile';
    const src = tileImgSrc(t);
    d.innerHTML = (src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : '<span class="thumb-gen"></span>') +
      `<span class="album-tile-name">${esc(t.name || '')}</span>`;
    d.onclick = () => openTileModal(t.id);
    grid.appendChild(d);
  });
  ups.forEach(u => {
    const d = document.createElement('div');
    d.className = 'album-tile is-new';
    d.innerHTML = `<img src="${esc(u.imgData)}" alt="" loading="lazy" decoding="async"><span class="album-tile-name">${esc(u.name)}</span><span class="album-tile-kb">${fa(u.kb)}KB</span>`;
    grid.appendChild(d);
  });
  if (!tiles.length && !ups.length) grid.innerHTML = '<p class="hint">این آلبوم هنوز عکس ندارد — با دکمهٔ پایین اضافه کنید.</p>';
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeAlbumPanel() {
  _albumOpen = null;
  const panel = $('#albumPanel'); if (panel) panel.hidden = true;
}

/* ---------- گالری کاشی‌ها ---------- */
const BRAND_ORDER = ['حافظ', 'ستاره میبد', 'امین'];
function tileBrands() {
  const set = [];
  (db.tiles || []).forEach(t => { const b = t.brand || 'سایر'; if (!set.includes(b)) set.push(b); });
  return BRAND_ORDER.filter(b => set.includes(b)).concat(set.filter(b => !BRAND_ORDER.includes(b)));
}
function renderTiles() {
  const grid = $('#tileGrid');
  grid.innerHTML = '';
  const row = $('#brandRow');
  const brands = tileBrands();
  const favSet = new Set((db.ui && db.ui.fav) || []);
  const query = (db.ui && db.ui.tileQuery || '').trim().toLowerCase();
  if (row) {
    row.innerHTML = '';
    if (brands.length > 1) {
      const allChips = [{ id: '__fav', label: '★ نشان‌شده‌ها' }, { id: 'همه', label: 'همه' }]
        .concat(brands.map(b => ({ id: b, label: b })));
      if (allChips.every(c => c.id !== db.ui.brandFilter)) db.ui.brandFilter = 'همه';
      allChips.forEach(c => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + ((db.ui.brandFilter || 'همه') === c.id ? ' on' : '') + (c.id === '__fav' ? ' chip-fav' : '');
        btn.textContent = c.label;
        btn.onclick = () => { db.ui.brandFilter = c.id; saveDb(); renderTiles(); };
        row.appendChild(btn);
      });
      row.hidden = false;
    } else row.hidden = true;
  }
  const filter = db.ui.brandFilter || 'همه';
  /* v2.18: فیلتر و مرتب‌سازی در lib/tilefilter.js (خالص و تست‌شده).
   * قبلاً فقط نام و برند جست‌وجو می‌شد و اندازه/ترتیب قابل انتخاب نبود. */
  const TF = (typeof kcTileFilter !== 'undefined') ? kcTileFilter : null;
  const list = TF
    ? TF.filterTiles(db.tiles || [], {
        query, brand: filter, size: db.ui.tileSize || 'همه',
        fav: favSet, sort: db.ui.tileSort || 'default',
      })
    : (db.tiles || []).filter(t => {
        if (filter === '__fav' && !favSet.has(t.id)) return false;
        if (filter !== '__fav' && filter !== 'همه' && (t.brand || 'سایر') !== filter) return false;
        if (query) {
          const hay = ((t.name || '') + ' ' + (t.brand || '')).toLowerCase();
          if (hay.indexOf(query) < 0) return false;
        }
        return true;
      });
  // شمارش: «۱۲ از ۳۰۷ کاشی» به کاربر حس کنترل می‌دهد
  const shownEl = $('#tileShown');
  if (shownEl && TF) shownEl.textContent = TF.describe((db.tiles || []).length, list.length);
  // پر کردن دراپ‌داون اندازه از خود داده (یک‌بار و فقط وقتی تغییر کرده)
  const sizeSel = $('#tileSize');
  if (sizeSel && TF) {
    const sizes = TF.listSizes(db.tiles || []);
    const sig = sizes.join(',');
    if (sizeSel.dataset.sig !== sig) {
      const cur = db.ui.tileSize || 'همه';
      sizeSel.textContent = '';
      const optAll = document.createElement('option');
      optAll.value = 'همه'; optAll.textContent = 'همهٔ اندازه‌ها';
      sizeSel.appendChild(optAll);
      sizes.forEach(sz => {
        const o = document.createElement('option');
        o.value = sz;
        const [w, h] = sz.split('x');
        o.textContent = fa(w) + '×' + fa(h) + ' سانتی‌متر';
        sizeSel.appendChild(o);
      });
      if ([...sizeSel.options].some(o => o.value === cur)) sizeSel.value = cur;
      else db.ui.tileSize = 'همه';
      sizeSel.dataset.sig = sig;
    }
  }
  // پر کردن دراپ‌داون ترتیب
  const sortSel = $('#tileSort');
  if (sortSel && TF && sortSel.options.length <= 1) {
    sortSel.textContent = '';
    TF.SORTS.forEach(o => {
      const el = document.createElement('option');
      el.value = o.id; el.textContent = o.label;
      sortSel.appendChild(el);
    });
  }
  if (sortSel) sortSel.value = db.ui.tileSort || 'default';
  list.forEach(t => {
    const card = document.createElement('div');
    card.className = 'tile-card';
    const src = tileImgSrc(t);
    card.innerHTML =
      (src
        ? `<img class="thumb" src="${esc(src)}" alt="" loading="lazy" decoding="async" width="320" height="320">`
        : `<span class="thumb thumb-gen"></span>`) +
      `<button type="button" class="fav-btn${favSet.has(t.id) ? ' on' : ''}" aria-label="نشان‌کردن کاشی">★</button>` +
      (t.brand ? `<span class="brandtag">${esc(t.brand)}</span>` : '') +
      `<span class="use">${fa(t.w)}×${fa(t.h)}</span>` +
      `<div class="meta"><b>${esc(t.name || 'بی‌نام')}</b><span>هر کارتن ≈ ${fmt(t.boxM2 || 0, 2)} متر مربع${t.cartonsPerPallet ? ' · پالت ' + fa(t.cartonsPerPallet) + ' کارتن (' + fmt(t.palletM2 || 0, 1) + ' م²)' : ''}</span>` +
      (t.code || t.use ? `<span class="tile-spec">${esc([t.code, t.use, t.finish].filter(Boolean).join(' · '))}</span>` : '') +
      (t.placeholder ? '<span class="tile-ph">عکس تولیدی — جای عکس واقعی</span>' : '') +
      `</div>`;
    const im = card.querySelector('img');
    if (im) im.addEventListener('error', () => { im.style.display = 'none'; card.classList.add('img-missing'); });
    const fav = card.querySelector('.fav-btn');
    if (fav) fav.addEventListener('click', e => {
      e.stopPropagation();
      const arr = (db.ui.fav || []).slice();
      const i = arr.indexOf(t.id);
      if (i >= 0) arr.splice(i, 1); else arr.push(t.id);
      db.ui.fav = arr;
      saveDb();
      renderTiles();
    });
    card.onclick = () => openTileModal(t.id);
    grid.appendChild(card);
  });
  $('#tileCount').textContent = db.tiles.length
    ? fa(db.tiles.length) + ' کاشی' + (filter !== 'همه' || query ? ' — ' + fa(list.length) + ' نمایشی' : '')
    : '';
  fillSelects();
}
function fillSelects() {
  if (!db.tiles.some(t => t.id === db.selPreview)) db.selPreview = db.tiles[0] ? db.tiles[0].id : null;
  if (!db.tiles.some(t => t.id === db.selRoom)) db.selRoom = db.tiles[0] ? db.tiles[0].id : null;
  const opt = t => `<option value="${esc(t.id)}">${esc(t.name || 'بی‌نام')} — ${fa(t.w)}×${fa(t.h)}</option>`;
  let opts;
  if (db.tiles.some(t => t.brand)) {
    const byB = {};
    db.tiles.forEach(t => { const b = t.brand || 'سایر'; (byB[b] = byB[b] || []).push(t); });
    opts = Object.keys(byB).map(b => `<optgroup label="${esc(b)}">` + byB[b].map(opt).join('') + '</optgroup>').join('');
  } else {
    opts = db.tiles.map(opt).join('');
  }
  const pv = $('#pvTile'), rm = $('#rmTile');
  pv.innerHTML = opts; rm.innerHTML = opts;
  if (db.selPreview) pv.value = db.selPreview;
  if (db.selRoom) rm.value = db.selRoom;
}

/* ---------- مودال کاشی ---------- */
const tm = { id: null, src: 'photo', imgData: null, seed: Date.now() % 100000 };
const SIZE_PRESETS = [[60, 60], [80, 80], [100, 100], [120, 60], [60, 120], [30, 60], [45, 45], [20, 120]];

function openTileModal(id) {
  tm.id = id; tm.src = 'photo'; tm.seed = Date.now() % 100000;
  const t = id ? db.tiles.find(x => x.id === id) : null;
  $('#tmTitle').textContent = t ? 'ویرایش کاشی' : 'کاشی جدید';
  $('#tmDelete').hidden = !t;
  $('#tmName').value = t ? t.name : '';
  $('#tmW').value = t ? t.w : 60;
  $('#tmH').value = t ? t.h : 60;
  $('#tmPerBox').value = t ? t.perBox : 4;
  $('#tmBoxM2').value = t ? t.boxM2 : 1.44;
  $('#tmGrout').value = t ? (t.grout || 2) : 2;
  $('#tmGroutColor').value = t ? (t.groutColor || '#d8d2c4') : '#d8d2c4';
  if ($('#tmPrice')) $('#tmPrice').value = (t && t.priceM2 > 0) ? t.priceM2 : '';
  $('#tmPattern').value = t ? (t.pattern || 'marble') : 'marble';
  $('#tmColor').value = t ? (t.base || '#e8e2d6') : '#e8e2d6';
  tm.imgData = t ? t.img : null;
  setSrc(t ? (t.img && !t.pattern ? 'photo' : (t.pattern ? 'gen' : 'photo')) : 'photo');
  renderSizeChips();
  drawTmThumb();
  $('#tileModal').classList.add('show');
}
function setSrc(s) {
  tm.src = s;
  $('#tmSrcPhoto').classList.toggle('active', s === 'photo');
  $('#tmSrcGen').classList.toggle('active', s === 'gen');
  $('#tmPhotoBox').hidden = s !== 'photo';
  $('#tmGenBox').hidden = s !== 'gen';
}
function renderSizeChips() {
  const box = $('#tmSizes');
  box.innerHTML = '';
  SIZE_PRESETS.forEach(([w, h]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (+$('#tmW').value === w && +$('#tmH').value === h ? ' active' : '');
    b.textContent = fa(w) + '×' + fa(h);
    b.onclick = () => {
      $('#tmW').value = w; $('#tmH').value = h;
      const area = w * h / 10000;
      const perBox = Math.max(1, Math.round(1.44 / area));
      $('#tmPerBox').value = perBox;
      $('#tmBoxM2').value = Math.round(perBox * area * 100) / 100;
      renderSizeChips();
    };
    box.appendChild(b);
  });
}
function drawTmThumb() {
  const cv = $('#tmThumb');
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  if (tm.imgData) {
    const im = new Image();
    im.onload = () => {
      const s = Math.min(cv.width / im.width, cv.height / im.height);
      g.drawImage(im, (cv.width - im.width * s) / 2, (cv.height - im.height * s) / 2, im.width * s, im.height * s);
    };
    im.src = tm.imgData;
  } else {
    g.fillStyle = '#efe9df'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#a89272'; g.font = '11px Vazir'; g.textAlign = 'center';
    g.fillText('عکس یا طرح انتخاب کنید', cv.width / 2, cv.height / 2);
  }
}
function currentGenPreview() {
  const w = +$('#tmW').value || 60, h = +$('#tmH').value || 60;
  return genTileImage($('#tmPattern').value, $('#tmColor').value, tm.seed, w, h);
}

/* ---------- گالری فضاهای ALI ---------- */
const SPACES = [
  { img: 'tiles/img/ali/spaces/g10.jpg', title: 'سنگ مرمر کلاکاتا',  sub: 'حمام روشن با دیوار شیاردار و نور مخفی' },
  { img: 'tiles/img/ali/spaces/g19.jpg', title: 'سنگ تیرهٔ دیزاین',   sub: 'فضای دراماتیک با آینهٔ گرد و کف طوسی' },
  { img: 'tiles/img/ali/spaces/g26.jpg', title: 'کف سنگ مشکی',       sub: 'رگه‌های سفید براق — مناسب کف پذیرایی لوکس' },
  { img: 'tiles/img/ali/spaces/g03.jpg', title: 'طوسی بتنی مات',     sub: 'سبک مینیمال و خنثی' },
  { img: 'tiles/img/ali/spaces/g05.jpg', title: 'مرمر سفید براق',    sub: 'نشیمن با میز گرد و صندلی چرم' },
  { img: 'tiles/img/ali/spaces/g21.jpg', title: 'بژ روشن و دلباز',    sub: 'نور طبیعی و کف براق' },
  { img: 'tiles/img/ali/spaces/g01.jpg', title: 'خاکستری مدرن',      sub: 'کف بزرگ‌فرمت با مبلمان خنثی' },
  { img: 'tiles/img/ali/spaces/g13.jpg', title: 'گرم و طبیعی',       sub: 'ترکیب چوب و سنگ کرم' },
  { img: 'tiles/img/ali/spaces/g22.jpg', title: 'سفید و آبی فیروزه‌ای', sub: 'پذیرایی روشن با لهجهٔ رنگی' },
  { img: 'tiles/img/ali/spaces/g04.jpg', title: 'کرم و rattan',      sub: 'فضای آرام با بافت طبیعی' },
  { img: 'tiles/img/ali/spaces/g24.jpg', title: 'سبز و سنگ',         sub: 'حمام باغی با دیوار سنگی روشن' },
];
let _spOpen = -1;
function openSpaceAt(i) {
  _spOpen = i;
  const sp = SPACES[i];
  if (!sp) return;
  $('#spImg').src = sp.img;
  $('#spTitle').textContent = sp.title || '';
  $('#spSub').textContent = sp.sub || '';
  $('#spaceLb').classList.add('show');
}
function closeSpace() { _spOpen = -1; $('#spaceLb').classList.remove('show'); }
function renderSpaces() {
  const grid = $('#spGrid');
  if (!grid || grid.childElementCount === SPACES.length) return;
  grid.innerHTML = SPACES.map((sp, i) => `
    <button class="sp-card" type="button" data-sp="${i}">
      <img loading="lazy" src="${esc(sp.img)}" alt="${esc(sp.title)}">
      <span class="sp-meta"><b>${esc(sp.title)}</b><i>${esc(sp.sub)}</i></span>
    </button>`).join('');
  const cnt = $('#spCount');
  if (cnt) cnt.textContent = fa(SPACES.length) + ' فضای آماده';
  grid.querySelectorAll('.sp-card').forEach(b => b.onclick = () => openSpaceAt(+b.dataset.sp));
}
function bindSpaceLb() {
  const lb = $('#spaceLb');
  if (!lb) return;
  lb.addEventListener('click', e => { if (e.target.id === 'spaceLb') return closeSpace(); });
  const cl = $('#spClose');
  if (cl) cl.onclick = closeSpace;
  const prev = $('#spPrev'), next = $('#spNext');
  if (prev) prev.onclick = () => openSpaceAt((_spOpen - 1 + SPACES.length) % SPACES.length);
  if (next) next.onclick = () => openSpaceAt((_spOpen + 1) % SPACES.length);
}

/* ---------- تب‌ها ---------- */
/* v2.44: حباب لغزان زیر کلمهٔ فعال — بدون آیکون، با کشیدن انگشت هم جابه‌جا می‌شود */
function moveTabBubble() {
  const bar = document.querySelector('.tabbar'), bub = bar && bar.querySelector('.tb-bubble');
  const act = bar && bar.querySelector('.tb.active');
  if (!bub || !act || !act.offsetWidth) return;
  const br = bar.getBoundingClientRect(), ar = act.getBoundingClientRect();
  bub.style.width = ar.width + 'px';
  bub.style.transform = 'translateX(' + (ar.left - br.left) + 'px)';
}
let _tabHistory=['env'],_tabBack=false;
function switchTab(name) {
  const cur=document.querySelector('.tab.active');
  if(!_tabBack&&cur&&cur.id!=='tab-'+name)_tabHistory.push(name);
  const bb=document.querySelector('#btnBack'); if(bb)bb.hidden=_tabHistory.length<2;
  $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  $$('.tb').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  moveTabBubble();
  window.scrollTo({ top: 0 });
  requestAnimationFrame(renderAll);
}
function initTabBubble() {
  const bar = document.querySelector('.tabbar');
  if (!bar) return;
  moveTabBubble();
  addEventListener('resize', moveTabBubble);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveTabBubble);
  let drag = null;
  bar.addEventListener('pointerdown', e => {
    const bub = bar.querySelector('.tb-bubble'); if (!bub) return;
    drag = { x: e.clientX, moved: false };
    bar.classList.add('dragging');
  });
  bar.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) > 8) drag.moved = true;
    if (!drag.moved) return;
    const bub = bar.querySelector('.tb-bubble'), r = bar.getBoundingClientRect();
    const w = bub.offsetWidth;
    const x = Math.max(6, Math.min(r.width - w - 6, e.clientX - r.left - w / 2));
    bub.style.transform = 'translateX(' + x + 'px) scale(1.06,.94)';
    drag.x = e.clientX;
  });
  const end = e => {
    if (!drag) return;
    const wasDrag = drag.moved; drag = null;
    bar.classList.remove('dragging');
    if (!wasDrag) { moveTabBubble(); return; }
    const r = bar.getBoundingClientRect();
    let best = null, bd = 1e9;
    $$('.tb').forEach(b => {
      const c = b.getBoundingClientRect(), d = Math.abs(c.left + c.width / 2 - e.clientX);
      if (d < bd) { bd = d; best = b; }
    });
    if (best) switchTab(best.dataset.tab); else moveTabBubble();
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
}

/* ---------- راه‌اندازی ---------- */
function init() {
  db = loadDb();
  if (!db) { db = { tiles: [], ui: { groutColor: '#d8d2c4' } }; seedTiles(); saveDb(); }
  db.ui = db.ui || { groutColor: '#d8d2c4' };

  migrateTilesV214();
  renderTiles();
  initRoomStudio();
  if (typeof initAssist === 'function') initAssist();
  // v2.14: آلبوم شرکت‌ها — هر شرکت پوشهٔ خودش را دارد و مستقل به‌روز می‌شود
  loadCatalog().then(n => {
    renderTiles();
    scheduleRender();
    if (typeof renderBrandCards === 'function') renderBrandCards();
    if (n > 0) toast(fa(n) + ' کاشی از آلبوم شرکت‌ها بارگذاری شد ');
  }).catch(() => {});

  // تب‌ها
  $$('.tb').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
  const bb=$('#btnBack'); if(bb)bb.onclick=()=>{if(_tabHistory.length<2)return;_tabHistory.pop();_tabBack=true;switchTab(_tabHistory[_tabHistory.length-1]);_tabBack=false;bb.hidden=_tabHistory.length<2;};
  initTabBubble();

  // آلبوم شرکت‌ها (v2.14)
  const albumBack = $('#albumBack');
  if (albumBack) albumBack.onclick = () => closeAlbumPanel();
  const albumFiles = $('#albumFiles');
  if (albumFiles) albumFiles.onchange = async e => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!_albumOpen || !files.length) return;
    await albumImportFiles(_albumOpen.slug, _albumOpen.album, files);
    renderBrandCards();
    openAlbumPanel(_albumOpen.slug, _albumOpen.album);
  };
  const albumExport = $('#albumExport');
  if (albumExport) albumExport.onclick = () => {
    if (!_albumOpen) return;
    downloadJson('album.json', buildAlbumJson(_albumOpen.slug, _albumOpen.album));
    toast('album.json دانلود شد — آن را در پوشهٔ همان آلبوم در مخزن جای‌گزین کنید');
  };
  /* v2.22: ZIP نمونهٔ هر شرکت — تنها راهی که عکس از مرورگر به مخزن برسد */
  const albumDownloadAll = $('#albumDownloadAll');
  if (albumDownloadAll) albumDownloadAll.onclick = () => {
    if (!_albumOpen) return;
    const slug = _albumOpen.slug, album = _albumOpen.album;
    const brand = (db.brandsIndex || []).find(b => b.slug === slug) || { name: slug };
    const ups = ((db.albumImports || {})[slug + '/' + album]) || [];
    const fromCatalog = (db.tiles || []).filter(t => t.brandSlug === slug && (!t.album || t.album === album) && t.img);
    const files = [];
    let n = 0;
    ups.forEach(u => { if (u.imgData) { n++; files.push({ name: slug + '-sample-' + n + '.jpg', data: u.imgData }); } });
    fromCatalog.forEach((t, i) => {
      const src = tileImgSrc(t);
      if (!src) return;
      files.push({ name: (t.img || ('tile-' + (i + 1))).split('/').pop(), data: src });
    });
    if (!files.length) { toast('این شرکت هنوز عکسی ندارد'); return; }
    const zip = (typeof kcZip !== 'undefined') ? kcZip : null;
    if (!zip) { toast('سازندهٔ ZIP بارگذاری نشده'); return; }
    // هر عکس آپلودی dataURL است؛ بقیه مسیر نسبی‌اند و باید fetch شوند
    Promise.all(files.map(f => {
      if (/^data:/.test(f.data)) return Promise.resolve(f);
      return fetch(f.data).then(r => r.blob()).then(b => new Promise(res => {
        const fr = new FileReader();
        fr.onload = () => res({ name: f.name, data: fr.result });
        fr.onerror = () => res(null);
        fr.readAsDataURL(b);
      })).catch(() => null);
    })).then(list => {
      const good = list.filter(Boolean);
      if (!good.length) { toast('عکسی برای بستن در ZIP پیدا نشد'); return; }
      // buildAsync فشرده می‌کند و اگر مرورگر پشتیبانی نکند، خودکار store می‌شود
      const done = (bytes) => {
      const blob = new Blob([bytes], { type: 'application/zip' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'empars-' + slug + '-photos.zip';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(fa(good.length) + ' عکس در ZIP — آن را باز کنید و با tools/add_company.js --images اضافه کنید');
      };
      const p = zip.buildAsync ? zip.buildAsync(good) : Promise.resolve(zip.build(good));
      p.then(done).catch(() => done(zip.build(good)));
    });
  };

  // جست‌وجوی کاشی‌ها (v2.13)
  const tSearch = $('#tileSearch');
  if (tSearch) {
    // مقدار ذخیره‌شده را برگردان تا با رفرش از دست نرود
    if (db.ui.tileQuery) tSearch.value = db.ui.tileQuery;
    let tq = 0;
    tSearch.addEventListener('input', () => {
      db.ui.tileQuery = tSearch.value;
      // ۱۲۰ms تعویق: با ۳۰۷ کاشی، رندر بی‌وقفه هنگام تایپ کند می‌شود
      clearTimeout(tq);
      tq = setTimeout(renderTiles, 120);
    });
  }
  const sizeSelB = $('#tileSize');
  if (sizeSelB) sizeSelB.onchange = () => { db.ui.tileSize = sizeSelB.value; saveDb(); renderTiles(); };
  const sortSelB = $('#tileSort');
  if (sortSelB) {
    if (db.ui.tileSort) sortSelB.value = db.ui.tileSort;
    sortSelB.onchange = () => { db.ui.tileSort = sortSelB.value; saveDb(); renderTiles(); };
  }

  // افزودن کاشی
  $('#btnAddTile').onclick = () => openTileModal(null);
  bindSpaceLb();
  $('#tmClose').onclick = () => $('#tileModal').classList.remove('show');
  $('#tileModal').addEventListener('click', e => { if (e.target.id === 'tileModal') $('#tileModal').classList.remove('show'); });
  $('#tmSrcPhoto').onclick = () => { setSrc('photo'); drawTmThumb(); };
  $('#tmSrcGen').onclick = () => { setSrc('gen'); tm.imgData = currentGenPreview(); drawTmThumb(); };
  $('#tmShuffle').onclick = () => { tm.seed = (tm.seed * 7919 + 13) % 1000000; tm.imgData = currentGenPreview(); drawTmThumb(); };
  $('#tmPattern').onchange = $('#tmColor').oninput = () => { if (tm.src === 'gen') { tm.imgData = currentGenPreview(); drawTmThumb(); } };
  $('#tmFile').onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    shrinkPhoto(f, data => { tm.imgData = data; drawTmThumb(); toast('عکس آمادهٔ ذخیره است'); });
    e.target.value = '';
  };
  ['#tmW', '#tmH'].forEach(sel => $(sel).addEventListener('change', () => { if (tm.src === 'gen') { tm.imgData = currentGenPreview(); drawTmThumb(); } renderSizeChips(); }));
  $('#tmSave').onclick = () => {
    const name = $('#tmName').value.trim() || 'کاشی بی‌نام';
    const w = clamp(+$('#tmW').value || 60, 5, 300), h = clamp(+$('#tmH').value || 60, 5, 300);
    let img = tm.imgData;
    if (!img) { toast('اول عکس بدهید یا طرح آماده بسازید'); return; }
    if (tm.src === 'gen') img = currentGenPreview();
    const data = {
      name, w, h,
      perBox: Math.max(1, +$('#tmPerBox').value || 1),
      boxM2: Math.max(.01, +$('#tmBoxM2').value || 1.44),
      grout: clamp(+$('#tmGrout').value || 0, 0, 8),
      groutColor: $('#tmGroutColor').value,
      priceM2: $('#tmPrice') ? Math.max(0, Math.round(+$('#tmPrice').value || 0)) : 0,
      pattern: tm.src === 'gen' ? $('#tmPattern').value : null,
      base: tm.src === 'gen' ? $('#tmColor').value : null,
      seed: tm.src === 'gen' ? tm.seed : null,
      img,
    };
    if (tm.id) {
      const t = db.tiles.find(x => x.id === tm.id);
      Object.assign(t, data);
      imgCache.delete(t.id);
      toast('کاشی به‌روز شد');
    } else {
      const t = Object.assign({ id: uid() }, data);
      db.tiles.push(t);
      db.selPreview = db.selPreview || t.id;
      toast('کاشی اضافه شد ');
    }
    saveDb(); renderTiles();
    $('#tileModal').classList.remove('show');
    scheduleRender();
  };
  $('#tmDelete').onclick = () => {
    if (!tm.id) return;
    if (!confirm('این کاشی حذف شود؟')) return;
    db.tiles = db.tiles.filter(t => t.id !== tm.id);
    if (/^(gf|hf|st|am)-/.test(tm.id)) {
      db.catalogRemoved = db.catalogRemoved || [];
      if (!db.catalogRemoved.includes(tm.id)) db.catalogRemoved.push(tm.id);
    }
    imgCache.delete(tm.id);
    if (db.selPreview === tm.id) db.selPreview = db.tiles[0] && db.tiles[0].id;
    if (db.selRoom === tm.id) db.selRoom = db.tiles[0] && db.tiles[0].id;
    saveDb(); renderTiles();
    $('#tileModal').classList.remove('show');
    scheduleRender();
    toast('حذف شد');
  };

  // پیش‌نمایش
  $('#pvTile').onchange = e => { db.selPreview = e.target.value; saveDb(); scheduleRender(); };
  $('#pvArea').onchange = () => { view.pv.panX = 0; view.pv.panY = 0; scheduleRender(); };
  $('#pvOffset').onchange = scheduleRender;
  $('#pvGrout').oninput = e => { $('#pvGroutVal').textContent = fa(e.target.value); scheduleRender(); };
  $('#pvZoom').oninput = e => { view.pv.zoom = +e.target.value; scheduleRender(); };
  $('#pvZoomIn').onclick = () => { view.pv.zoom = clamp(view.pv.zoom + 20, 30, 220); $('#pvZoom').value = view.pv.zoom; scheduleRender(); };
  $('#pvZoomOut').onclick = () => { view.pv.zoom = clamp(view.pv.zoom - 20, 30, 220); $('#pvZoom').value = view.pv.zoom; scheduleRender(); };
  const GCOLS = ['#d8d2c4', '#ffffff', '#b9b2a4', '#8a8378', '#5c564c', '#2e2a25', '#c9a227', '#7d2519'];
  const sw = $('#pvGroutColors');
  GCOLS.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'swatch' + (db.ui.groutColor === c ? ' active' : '');
    b.style.background = c; b.title = c;
    b.onclick = () => { db.ui.groutColor = c; saveDb(); $$('#pvGroutColors .swatch').forEach(x => x.classList.remove('active')); b.classList.add('active'); scheduleRender(); };
    sw.appendChild(b);
  });
  $('#pvExport').onclick = () => exportScene('preview');

  // جابه‌جایی با کشیدن (پیش‌نمایش)
  const cvPv = $('#cvPreview');
  cvPv.addEventListener('pointerdown', e => { view.pv.dragging = true; view.pv.lx = e.clientX; view.pv.ly = e.clientY; cvPv.setPointerCapture(e.pointerId); });
  cvPv.addEventListener('pointermove', e => {
    if (!view.pv.dragging) return;
    const tile = tileById(db.selPreview);
    const [aw] = ($('#pvArea').value || '150x200').split('x').map(Number);
    const scale = (cvPv.clientWidth || 340) / (aw / (view.pv.zoom / 100));
    view.pv.panX -= (e.clientX - view.pv.lx) / scale;
    view.pv.panY += (e.clientY - view.pv.ly) / scale;
    view.pv.lx = e.clientX; view.pv.ly = e.clientY;
    scheduleRender();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => cvPv.addEventListener(ev, () => { view.pv.dragging = false; }));
  cvPv.addEventListener('wheel', e => {
    e.preventDefault();
    view.pv.zoom = clamp(view.pv.zoom - Math.sign(e.deltaY) * 10, 30, 220);
    $('#pvZoom').value = view.pv.zoom;
    scheduleRender();
  }, { passive: false });

  // اتاق
  const resetStartIfStale = () => {
    const st = roomStudio();
    if (+st.startX || +st.startY || st.startMode) { st.startX = 0; st.startY = 0; st.startMode = null; renderOpUI(); }
  };
  const persistRoomNums = () => {
    const st = roomStudio();
    st.W = clamp(+$('#rmW').value || 300, 50, 3000);
    st.L = clamp(+$('#rmL').value || 300, 50, 3000);
    st.wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
    st.grout = clamp(+$('#rmGrout').value || 0, 0, 8);
    st.waste = clamp(+$('#rmWaste').value || 0, 0, 30);
    st.grid = !!$('#rmGrid').checked;
    saveDb();
  };
  ['#rmW', '#rmL', '#rmTile', '#rmOffset', '#rmWaste', '#rmGrid'].forEach(sel => {
    $(sel).addEventListener('input', () => {
      $('#rmWasteVal') && ($('#rmWasteVal').textContent = fa($('#rmWaste').value));
      if (sel === '#rmW' || sel === '#rmL' || (sel === '#rmOffset' && roomStudio().view !== 'wall')) resetStartIfStale();
      scheduleRender();
    });
    $(sel).addEventListener('change', () => {
      if (sel === '#rmTile') { db.selRoom = $(sel).value; resetStartIfStale(); saveDb(); }
      if (sel === '#rmW' || sel === '#rmL') { resetStartIfStale(); syncOpenings(); renderOpUI(); }
      persistRoomNums();
      scheduleRender();
    });
  });
  $('#rmGrout').oninput = e => { $('#rmGroutVal').textContent = fa(e.target.value); resetStartIfStale(); scheduleRender(); };
  $('#rmGrout').onchange = () => { persistRoomNums(); };
  $('#rmWaste').oninput = e => { $('#rmWasteVal').textContent = fa(e.target.value); scheduleRender(); };
  /* v2.11: کسر بازشو + شروع بهینه + شروع قرینه */
  $('#opAddDoor').onclick = () => opAdd('door');
  $('#opAddWin').onclick = () => opAdd('win');
  $('#opSmart').onclick = () => smartStart();
  if ($('#opCenter')) $('#opCenter').onclick = () => centerStart();
  $('#opDel').onclick = () => opDelSel();
  const opChipsEl = $('#opChips');
  if (opChipsEl) opChipsEl.addEventListener('click', e => {
    const st = roomStudio();
    const b = e.target.closest('[data-op]');
    if (b) { const i = +b.dataset.op; st.selOp = (st.selOp === i ? null : i); saveDb(); renderOpUI(); scheduleRender(); return; }
    if (e.target.closest('[data-opstart]')) { st.startX = 0; st.startY = 0; st.startMode = null; saveDb(); renderOpUI(); scheduleRender(); toast('نقطهٔ شروع به حالت پیش‌فرض برگشت'); }
  });
  [['#opX', 'x'], ['#opY', 'y'], ['#opW', 'w'], ['#opH', 'h']].forEach(([sel, key]) => {
    const el = $(sel); if (!el) return;
    el.onchange = () => {
      const i = roomStudio().selOp; const list = syncOpenings();
      if (i == null || !list[i]) return;
      list[i][key] = Math.round(+el.value || 0);
      saveDb(); renderOpUI(); scheduleRender();
    };
  });
  /* کشیدن بازشو روی نقشهٔ کف */
  const cvRoomEl = $('#cvRoom');
  if (cvRoomEl) {
    let drag = null;
    const ptToCm = e => {
      const r = cvRoomEl.getBoundingClientRect();
      const { W, L } = roomNumbers();
      const m = 34, world = { x: -m, y: -m, w: W + m * 2, h: L + m * 2 };
      const scale = Math.min(cvRoomEl.width / world.w, cvRoomEl.height / world.h);
      const ox = (cvRoomEl.width - world.w * scale) / 2, oy = (cvRoomEl.height - world.h * scale) / 2;
      const dpr = cvRoomEl.width / Math.max(1, r.width);
      const px = (e.clientX - r.left) * dpr, py = (e.clientY - r.top) * dpr;
      return { x: (px - ox) / scale + world.x, y: (py - oy) / scale + world.y };
    };
    cvRoomEl.addEventListener('pointerdown', e => {
      const st = roomStudio();
      if (st.view !== 'floor') return;
      const list = syncOpenings();
      const p = ptToCm(e);
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h) {
          st.selOp = i; drag = { i, dx: p.x - o.x, dy: p.y - o.y };
          saveDb(); renderOpUI(); scheduleRender();
          try { cvRoomEl.setPointerCapture(e.pointerId); } catch (err) {}
          e.preventDefault();
          return;
        }
      }
      if (st.selOp != null) { st.selOp = null; saveDb(); renderOpUI(); scheduleRender(); }
    });
    cvRoomEl.addEventListener('pointermove', e => {
      if (!drag) return;
      const list = syncOpenings(); const o = list[drag.i]; if (!o) return;
      const { W, L } = roomNumbers();
      const p = ptToCm(e);
      o.x = clamp(Math.round(p.x - drag.dx), 0, Math.max(0, W - o.w));
      o.y = clamp(Math.round(p.y - drag.dy), 0, Math.max(0, L - o.h));
      scheduleRender();
    });
    const endDrag = () => { if (!drag) return; drag = null; saveDb(); renderOpUI(); scheduleRender(); };
    cvRoomEl.addEventListener('pointerup', endDrag);
    cvRoomEl.addEventListener('pointercancel', endDrag);
  }
  $('#rmExport').onclick = () => exportScene('room');
  /* v2.19: پیشنهاد فروش برای مشتری (کاغذی جدا از نقشهٔ اجرایی) */
  const rmQuoteCsvBtn = $('#rmQuoteCsv');
  if (rmQuoteCsvBtn) rmQuoteCsvBtn.onclick = () => {
    try {
      if (typeof planExportQuoteCsv === 'function') planExportQuoteCsv();
      else toast('ساخت اکسل در دسترس نیست');
    } catch (e) {
      toast('خطا در ساخت اکسل: ' + (e && e.message ? e.message : 'نامشخص'));
    }
  };
  const rmQuoteBtn = $('#rmQuote');
  if (rmQuoteBtn) rmQuoteBtn.onclick = () => {
    try {
      if (typeof planExportQuote === 'function') planExportQuote();
      else toast('ساخت پیشنهاد در دسترس نیست');
    } catch (e) {
      toast('خطا در ساخت پیشنهاد: ' + (e && e.message ? e.message : 'نامشخص'));
    }
  };
  $('#rmPlan').onclick = () => {
    try { planExport(); }
    catch (e) { toast('ساخت نقشه ناموفق بود: ' + (e && e.message || e)); }
  };
  $('#rmWa').onclick = () => {
    const txt = customerText();
    if (!txt) return;
    window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
  };
  $('#rmCopy').onclick = async () => {
    const txt = customerText();
    try { await navigator.clipboard.writeText(txt); toast('متن کپی شد '); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('متن کپی شد '); } catch (e2) { toast('کپی ناموفق بود'); }
      ta.remove();
    }
  };

  // تنظیمات
  $('#btnSettings').onclick = () => {
    $('#aboutModal').classList.add('show');
    renderStoreMeter(document.getElementById('abStoreMeter'));
  };
  // نام فروشگاه، مشتری و شماره واتساپ انبار (v2.9 + v2.12)
  const abShop = $('#abShopName'), abClient = $('#abClientName');
  const bindPrefInput = (el, key, msg) => {
    if (!el) return;
    try { el.value = localStorage.getItem(key) || ''; } catch (e) {}
    el.onchange = () => {
      try { localStorage.setItem(key, el.value.trim()); toast(msg); } catch (e) {}
    };
  };
  const abWa = $('#abWa');
  bindPrefInput(abShop, 'kcShopName_v1', 'نام فروشگاه ذخیره شد');
  bindPrefInput(abClient, 'kcClientName_v1', 'نام مشتری/پروژه ذخیره شد');
  bindPrefInput(abWa, 'kcShopWa_v1', 'شماره واتساپ ذخیره شد');

  // حالت روز/شب — پیش‌فرض: تم تیره لوکس مشکی زغالی و طلایی
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const syncThemeMeta = () => { document.documentElement.classList.remove('dark'); if (metaTheme) metaTheme.setAttribute('content', '#f7f3ea'); };
  syncThemeMeta(); /* v2.52: فقط یک تم روز شیک، دکمهٔ شب حذف شد */
  $('#abClose').onclick = () => $('#aboutModal').classList.remove('show');
  $('#aboutModal').addEventListener('click', e => { if (e.target.id === 'aboutModal') $('#aboutModal').classList.remove('show'); });
  const PREF_KEYS = ['kcShopWa_v1', 'kcShopName_v1', 'kcClientName_v1', 'kcDark', 'kc30real_v1', 'kc28style_v1', 'kc29custom_v1', 'kc29saved_v1'];
  $('#abExport').onclick = () => {
    const prefs = {};
    PREF_KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v !== null) prefs[k] = v; } catch (e) {} });
    const payload = Object.assign({}, db, { _prefs: prefs });
    const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'empars-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('فایل پشتیبان ساخته شد');
  };
  $('#abFile').onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const d = JSON.parse(fr.result);
        if (!d || !Array.isArray(d.tiles)) throw 0;
        const prefs = d._prefs;
        delete d._prefs;
        db = d; db.ui = db.ui || { groutColor: '#d8d2c4' };
        if (prefs && typeof prefs === 'object') {
          PREF_KEYS.forEach(k => {
            if (typeof prefs[k] === 'string') { try { localStorage.setItem(k, prefs[k]); } catch (err) {} }
          });
          if (abWa) { try { abWa.value = localStorage.getItem('kcShopWa_v1') || ''; } catch (err) {} }
          if (abShop) { try { abShop.value = localStorage.getItem('kcShopName_v1') || ''; } catch (err) {} }
          if (abClient) { try { abClient.value = localStorage.getItem('kcClientName_v1') || ''; } catch (err) {} }
          document.documentElement.classList.remove('dark');
          syncThemeMeta();
        }
        imgCache.clear();
        saveDb(); renderTiles(); renderRoomStudio(); scheduleRender();
        if (typeof dsSavedRender === 'function') dsSavedRender();
        toast('بازیابی انجام شد ✅');
        $('#aboutModal').classList.remove('show');
      } catch (err) { toast('فایل پشتیبان معتبر نیست'); }
    };
    fr.readAsText(f);
    e.target.value = '';
  };
  $('#abReset').onclick = () => {
    if (!confirm('همهٔ کاشی‌ها و داده‌ها پاک شوند؟')) return;
    localStorage.removeItem(LS_KEY);
    PREF_KEYS.concat(['kc28feat_v1']).forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
    if (abWa) abWa.value = '';
    if (abShop) abShop.value = '';
    if (abClient) abClient.value = '';
    document.documentElement.classList.remove('dark');
    syncThemeMeta();
    db = { tiles: [], ui: { groutColor: '#d8d2c4' } };
    seedTiles(); saveDb();
    imgCache.clear(); renderTiles(); renderRoomStudio(); scheduleRender();
    if (typeof dsSavedRender === 'function') dsSavedRender();
    $('#aboutModal').classList.remove('show');
    toast('داده‌ها پاک و نمونه‌ها ساخته شدند');
  };

  // بستن مودال‌ها با Escape و پیمایش لایت‌باکس با کلیدهای چپ/راست
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if ($('#pickModal') && $('#pickModal').classList.contains('show')) { $('#pickModal').classList.remove('show'); return; }
      if ($('#tileModal') && $('#tileModal').classList.contains('show')) { $('#tileModal').classList.remove('show'); return; }
      if ($('#aboutModal') && $('#aboutModal').classList.contains('show')) { $('#aboutModal').classList.remove('show'); return; }
      if ($('#liveModal') && $('#liveModal').classList.contains('show')) { if (typeof lsClose === 'function') lsClose(); else $('#liveModal').classList.remove('show'); return; }
      if ($('#spaceLb') && $('#spaceLb').classList.contains('show')) { closeSpace(); return; }
    } else if ($('#spaceLb') && $('#spaceLb').classList.contains('show')) {
      if (e.key === 'ArrowLeft') openSpaceAt((_spOpen + 1) % SPACES.length);
      else if (e.key === 'ArrowRight') openSpaceAt((_spOpen - 1 + SPACES.length) % SPACES.length);
    }
  });

  // رندر اولیه
  window.addEventListener('resize', scheduleRender);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleRender);
  requestAnimationFrame(() => { renderAll(); });

  // سرویس‌ورکر
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const show = () => { const b = $('#updateBar'); if (b) b.hidden = false; };
      if (reg.waiting && navigator.serviceWorker.controller) show();
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) show();
        });
      });
      const ub = $('#updateBtn');
      if (ub) ub.addEventListener('click', () => location.reload());
    }).catch(() => {});
  }
}

/* ================= v1.1 — استودیوی فضاهای آماده ================= */

const TS = (name, pattern, base, w, h) => ({ name, pattern, base, w, h });
const TPL = (name, floor, wall, offF, offW, grout) => ({ name, floor, wall, offF, offW, grout });

const ROOM_TYPES = [
  {
    id: 'wc', name: 'سرویس بهداشتی', wall: true, defW: 160, defL: 200, defWallH: 240,
    tpls: [
      TPL('مرمر کلاسیک', TS('مرمر کرم', 'marble', '#ece5d6', 60, 60), TS('سفید مات', 'solid', '#f4f1e8', 30, 60), 50, 33, 2),
      TPL('مشکی و طلایی', TS('گرانیت مشکی', 'speckle', '#2d2b29', 80, 80), TS('مرمر کرم', 'marble', '#ece5d6', 60, 60), 50, 50, 2),
      TPL('کرم و قهوه', TS('مرمر قهوه‌ای', 'marble', '#c9b18f', 60, 60), TS('کرم مات', 'solid', '#efe7d6', 30, 60), 33, 33, 2),
      TPL('نعنایی', TS('سبز نعنایی', 'solid', '#cfe3d8', 45, 45), TS('سفید', 'solid', '#f5f5f0', 30, 60), 0, 33, 2),
      TPL('خاکستری مدرن', TS('گرانیت طوسی', 'speckle', '#6b6f73', 60, 60), TS('طوسی روشن', 'solid', '#e3e2de', 30, 60), 50, 50, 2),
      TPL('تراورتن', TS('تراورتن', 'marble', '#ddd2bd', 60, 60), TS('سفید شکری', 'solid', '#f6f2e7', 30, 60), 33, 33, 2),
      TPL('آبی اقیانوس', TS('آبی تیره', 'solid', '#2e4a6b', 45, 45), TS('سفید', 'solid', '#f4f4f0', 30, 60), 0, 33, 2),
      TPL('چوب و سنگ', TS('چوب گردو', 'wood', '#8a6a4f', 20, 120), TS('کرم', 'solid', '#efe9db', 30, 60), 33, 33, 2),
      TPL('سنگ کوهی', TS('گرانیت کوهی', 'speckle', '#8d9298', 80, 80), TS('مرمر طوسی', 'marble', '#dcd9d2', 60, 60), 50, 50, 3),
      TPL('صورتی چک', TS('صورتی', 'solid', '#e8cfc9', 45, 45), TS('کرم', 'solid', '#f3ece0', 30, 60), 0, 33, 2),
    ],
  },
  {
    id: 'bath', name: 'حمام', wall: true, defW: 180, defL: 220, defWallH: 240,
    tpls: [
      TPL('برفی', TS('گرانیت برفی', 'speckle', '#c9c9c6', 60, 60), TS('سفید مات', 'solid', '#f5f4ef', 30, 60), 50, 33, 2),
      TPL('مرمر کرم', TS('مرمر کرم', 'marble', '#ece5d6', 80, 80), TS('مرمر کرم روشن', 'marble', '#f0e9da', 60, 60), 50, 50, 2),
      TPL('مشکی مدرن', TS('گرانیت مشکی', 'speckle', '#2d2b29', 80, 80), TS('زغالی', 'solid', '#3a3733', 30, 60), 50, 50, 2),
      TPL('فیروزه‌ای', TS('سبز آبی', 'solid', '#bfe0dc', 45, 45), TS('سفید', 'solid', '#f2f7f4', 30, 60), 0, 33, 2),
      TPL('تراورتن گرم', TS('تراورتن', 'marble', '#ddd2bd', 60, 60), TS('کرم', 'solid', '#f0e9da', 30, 60), 33, 33, 2),
      TPL('چوب استخری', TS('چوب بلوط', 'wood', '#a8815a', 20, 120), TS('سفید', 'solid', '#f4f1e8', 30, 60), 33, 33, 2),
      TPL('سنگ کوهی', TS('گرانیت کوهی', 'speckle', '#7d8288', 60, 60), TS('مرمر طوسی', 'marble', '#e3e0d8', 60, 60), 50, 50, 3),
      TPL('سبز باغ', TS('سبز نعنایی', 'solid', '#cfe3d8', 60, 60), TS('سفید سبز', 'solid', '#eef5ef', 30, 60), 0, 33, 2),
      TPL('کرم و طلایی', TS('مرمر کرم', 'marble', '#e6d9b8', 60, 60), TS('کرم روشن', 'solid', '#f6efdd', 30, 60), 33, 33, 2),
      TPL('طوسی و سفید', TS('گرانیت طوسی', 'speckle', '#9aa0a6', 60, 60), TS('سفید', 'solid', '#f4f4f2', 30, 60), 50, 50, 2),
    ],
  },
  {
    id: 'kitchen', name: 'آشپزخانه', wall: true, defW: 250, defL: 350, defWallH: 240,
    tpls: [
      TPL('کرم کلاسیک', TS('مرمر کرم', 'marble', '#ece5d6', 60, 60), TS('سفید شکری', 'solid', '#f4f0e4', 30, 60), 50, 33, 2),
      TPL('مشکی و چوب', TS('گرانیت مشکی', 'speckle', '#2d2b29', 80, 80), TS('چوب بلوط', 'wood', '#c9a87c', 20, 120), 50, 33, 2),
      TPL('سفید مات', TS('سفید مات', 'solid', '#f1eee6', 60, 60), TS('سفید', 'solid', '#f7f5ee', 30, 60), 0, 33, 2),
      TPL('تراورتن', TS('تراورتن', 'marble', '#ddd2bd', 60, 60), TS('تراورتن روشن', 'marble', '#e8dfc9', 60, 60), 33, 33, 2),
      TPL('خاکستری', TS('گرانیت طوسی', 'speckle', '#8d9298', 60, 60), TS('طوسی روشن', 'solid', '#e6e5e1', 30, 60), 50, 33, 2),
      TPL('سبز بهاری', TS('سبز', 'solid', '#c3d0b7', 60, 60), TS('سفید', 'solid', '#f2f4ec', 30, 60), 0, 33, 2),
      TPL('چوب و سفید', TS('چوب بلوط روشن', 'wood', '#b98d5f', 20, 120), TS('کرم', 'solid', '#f5f2e9', 30, 60), 33, 33, 2),
      TPL('انار و کرم', TS('قرمز اناری', 'speckle', '#7a4a44', 60, 60), TS('کرم', 'solid', '#f0e8d8', 30, 60), 50, 33, 2),
      TPL('مرمر درشت', TS('مرمر کرم', 'marble', '#efe9dc', 120, 60), TS('سفید', 'solid', '#f4f1e6', 30, 60), 33, 33, 2),
      TPL('گرانیت مدرن', TS('گرانیت طوسی', 'speckle', '#6b6f73', 80, 80), TS('مرمر طوسی', 'marble', '#dcd9d2', 60, 60), 50, 50, 2),
    ],
  },
  {
    id: 'living', name: 'پذیرایی و اتاق‌ها', wall: false, defW: 400, defL: 500,
    tpls: [
      TPL('پارکه بلوط', TS('چوب بلوط روشن', 'wood', '#b98d5f', 20, 120), null, 33, null, 2),
      TPL('پارکه گردویی', TS('چوب گردو', 'wood', '#7a5a3f', 20, 120), null, 33, null, 2),
      TPL('مرمر کرم', TS('مرمر کرم', 'marble', '#ece5d6', 60, 60), null, 50, null, 2),
      TPL('مرمر کارارا', TS('مرمر کارارا', 'marble', '#f0ede4', 80, 80), null, 50, null, 2),
      TPL('گرانیت مشکی', TS('گرانیت مشکی', 'speckle', '#2d2b29', 80, 80), null, 50, null, 2),
      TPL('تراورتن', TS('تراورتن', 'marble', '#ddd2bd', 60, 60), null, 33, null, 2),
      TPL('طوسی مدرن', TS('گرانیت طوسی', 'speckle', '#8d9298', 80, 80), null, 50, null, 2),
      TPL('چوب فوفل', TS('چوب فوفل', 'wood', '#d6b98c', 20, 120), null, 33, null, 2),
      TPL('مرمر درشت', TS('مرمر کرم', 'marble', '#e9e2d2', 120, 60), null, 33, null, 2),
      TPL('سفید مات', TS('سفید مات', 'solid', '#f1eee6', 100, 100), null, 0, null, 2),
    ],
  },
  {
    id: 'yard', name: 'حیاط و بالکن', wall: false, defW: 300, defL: 400,
    tpls: [
      TPL('گرانیت خاکستری', TS('گرانیت خاکستری', 'speckle', '#8a8d90', 60, 60), null, 50, null, 4),
      TPL('سفالی', TS('سفالی', 'solid', '#c67b5c', 45, 45), null, 0, null, 4),
      TPL('چوب ترمو', TS('چوب ترمو', 'wood', '#6f5138', 20, 120), null, 33, null, 3),
      TPL('سنگ ماسه‌ای', TS('سنگ ماسه‌ای', 'marble', '#cfc9bb', 60, 60), null, 33, null, 4),
      TPL('مشکی باغ', TS('گرانیت مشکی', 'speckle', '#33312e', 60, 60), null, 50, null, 4),
      TPL('کرم بیابانی', TS('مرمر کرم', 'marble', '#e0d3b4', 60, 60), null, 33, null, 4),
      TPL('فیروزه‌ای کاشی', TS('فیروزه‌ای', 'solid', '#7fb5ad', 45, 45), null, 0, null, 3),
      TPL('سنگریزه‌ای', TS('گرانیت روشن', 'speckle', '#d8d2c2', 80, 80), null, 50, null, 4),
      TPL('سرمه‌ای', TS('سرمه‌ای', 'solid', '#2e3a5c', 45, 45), null, 0, null, 4),
      TPL('طوسی درشت', TS('گرانیت طوسی', 'speckle', '#a5a8ab', 80, 80), null, 33, null, 4),
    ],
  },
];

/* --- ساخت/بازیابی کاشی الگو (بدون تکرار در گالری) --- */
const _genMemo = new Map();
function seedOf(sp) {
  let h = 0;
  const s = sp.name + sp.base + sp.w + 'x' + sp.h;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 100000;
}
function genCached(sp) {
  const k = sp.pattern + '|' + sp.base + '|' + sp.w + 'x' + sp.h + '|' + seedOf(sp);
  if (!_genMemo.has(k)) _genMemo.set(k, genTileImage(sp.pattern, sp.base, seedOf(sp), sp.w, sp.h));
  return _genMemo.get(k);
}
function ensureTile(sp) {
  const sig = sp.pattern + '|' + sp.base + '|' + sp.w + '|' + sp.h;
  let t = db.tiles.find(x => x._sig === sig ||
    (x.pattern === sp.pattern && x.base === sp.base && x.w === sp.w && x.h === sp.h));
  if (t && !t._sig) { t._sig = sig; saveDb(); }
  if (!t) {
    const area = sp.w * sp.h / 10000;
    const perBox = Math.max(1, Math.round(1.44 / area));
    t = {
      id: uid(), name: sp.name, w: sp.w, h: sp.h,
      perBox, boxM2: Math.round(perBox * area * 100) / 100,
      grout: 2, groutColor: '#d8d2c4',
      pattern: sp.pattern, base: sp.base, seed: seedOf(sp),
      img: genCached(sp), _sig: sig,
    };
    db.tiles.push(t);
  }
  return t;
}

/* --- وضعیت استودیوی فضا --- */
function roomStudio() {
  db.ui = db.ui || {};
  if (!db.ui.room) db.ui.room = { type: 'living', tpl: 0, view: 'floor', offF: 50, offW: 33, wallId: null, wallIds: null, wallFocus: 'back', env3d: false, furn: false, polish: 65 };
  const s = db.ui.room;
  if (!ROOM_TYPES.some(t => t.id === s.type)) s.type = 'living';
  if (s.tpl == null || s.tpl < 0) s.tpl = 0;
  if (!Array.isArray(s.openings)) s.openings = [];   // v2.11: کسر در و پنجره
  if (!(+s.startX >= 0)) s.startX = 0;               // v2.11: نقطهٔ شروع بهینه
  if (!(+s.startY >= 0)) s.startY = 0;
  if (s.selOp == null) s.selOp = null;
  return s;
}
function curType() { return ROOM_TYPES.find(t => t.id === roomStudio().type) || ROOM_TYPES[3]; }
function offFloor() { const v = roomStudio().offF; return v == null ? 50 : v; }
function offWall() { const v = roomStudio().offW; return v == null ? 33 : v; }

/* ---------- v2.11: کسر بازشو (در و پنجره) + نقطهٔ شروع بهینه ---------- */
const OP_DEF = { door: { w: 90, h: 12, name: 'در' }, win: { w: 140, h: 15, name: 'پنجره' } };
function opArea() { return rectUnionArea(roomStudio().openings || []); }
function opName(o) { return (OP_DEF[o.kind] || OP_DEF.door).name; }

/* بازشوها را داخل اتاق نگه می‌دارد و با تغییر ابعاد اتاق تطبیق می‌دهد */
function syncOpenings() {
  const s = roomStudio(); const { W, L } = roomNumbers();
  const src = Array.isArray(s.openings) ? s.openings : [];
  const out = [];
  for (let i = 0; i < src.length && out.length < 12; i++) {
    const o = src[i]; if (!o) continue;
    const d = OP_DEF[o.kind === 'win' ? 'win' : 'door'];
    const w = clamp(Math.round(+o.w || d.w), 10, W);
    const h = clamp(Math.round(+o.h || d.h), 4, L);
    const x = clamp(Math.round(+o.x || 0), 0, Math.max(0, W - w));
    const y = clamp(Math.round(+o.y || 0), 0, Math.max(0, L - h));
    out.push({ kind: o.kind === 'win' ? 'win' : 'door', x, y, w, h });
  }
  s.openings = out;
  if (s.selOp != null && !out[s.selOp]) s.selOp = null;
  return out;
}
function opAdd(kind) {
  const s = roomStudio(); syncOpenings();
  const { W, L } = roomNumbers();
  const d = OP_DEF[kind === 'win' ? 'win' : 'door'];
  const list = s.openings;
  /* جای خالی روی دیوارها را می‌گردد: اول دیوار پایین، بعد چپ، بعد بالا، بعد راست */
  const spots = [
    { x: (W - d.w) / 2, y: 0, dx: 1 }, { x: (W - d.w) / 2, y: L - d.h, dx: 1 },
    { x: 0, y: (L - d.h) / 2, dy: 1 }, { x: W - d.w, y: (L - d.h) / 2, dy: 1 },
  ];
  let best = null;
  for (const sp of spots) {
    for (let t = 0; t <= 10; t++) {
      const px = sp.dx ? clamp(sp.x + sp.dx * t * 40, 0, W - d.w) : sp.x;
      const py = sp.dy ? clamp(sp.y + sp.dy * t * 40, 0, L - d.h) : sp.y;
      const cand = { x: Math.round(px), y: Math.round(py), w: d.w, h: d.h };
      const clash = list.some(o => !(cand.x + cand.w <= o.x || cand.x >= o.x + o.w || cand.y + cand.h <= o.y || cand.y >= o.y + o.h));
      if (!clash) { best = cand; break; }
    }
    if (best) break;
  }
  if (!best) { toast('جای خالی برای بازشو نیست'); return; }
  s.selOp = list.length;
  list.push({ kind: kind === 'win' ? 'win' : 'door', x: best.x, y: best.y, w: best.w, h: best.h });
  saveDb(); renderOpUI(); scheduleRender();
  toast(d.name + ' اضافه شد — ' + fa(d.w) + '×' + fa(d.h) + ' سانتی‌متر از متراژ کسر شد');
}
function opDelSel() {
  const s = roomStudio();
  if (s.selOp == null) { toast('اول یک بازشو را انتخاب کنید'); return; }
  s.openings.splice(s.selOp, 1); s.selOp = null;
  saveDb(); renderOpUI(); scheduleRender(); toast('بازشو حذف شد');
}
function renderOpUI() {
  const s = roomStudio();
  const list = syncOpenings();
  const chips = $('#opChips'); if (!chips) return;
  let html = '';
  list.forEach((o, i) => {
    html += `<button type="button" class="type-chip${s.selOp === i ? ' active' : ''}" data-op="${i}">` +
      `${o.kind === 'win' ? '' : ''} ${opName(o)} ${fa(o.w)}×${fa(o.h)}</button>`;
  });
  if (+s.startX || +s.startY || s.startMode === 'center') {
    const lbl = s.startMode === 'center' ? '⌖ قرینه از مرکز' : 'شروع بهینه';
    html += `<button type="button" class="type-chip" data-opstart="1" title="بازگشت به نقطهٔ شروع پیش‌فرض">` +
      `${lbl} ${fa(Math.round(s.startX))},${fa(Math.round(s.startY))} ✕</button>`;
  }
  if (!html) html = '<span class="hint" style="font-size:12px;opacity:.75">بازشویی ثبت نشده — متراژ کامل حساب می‌شود.</span>';
  chips.innerHTML = html;
  const sel = (s.selOp != null) ? list[s.selOp] : null;
  const ed = $('#opEdit');
  if (ed) {
    ed.style.display = sel ? '' : 'none';
    if (sel) {
      $('#opX').value = sel.x; $('#opY').value = sel.y;
      $('#opW').value = sel.w; $('#opH').value = sel.h;
    }
  }
  const del = $('#opDel'); if (del) del.style.display = sel ? '' : 'none';
}

/* امتیاز نقطهٔ شروع: برش‌های کم و تکه‌های باریکِ کمتر = بهتر */
function startCost(tile, W, L, offSel, groutCm, sx, sy, openings) {
  const sOff = String(offSel);
  const rot = sOff === 'rot';
  const tw = rot ? tile.h : tile.w, th = rot ? tile.w : tile.h;
  const px = tw + groutCm, py = th + groutCm;
  if (px <= 0 || py <= 0) return 1e9;
  const tileArea = tw * th;
  let cost = 0, n = 0;
  const scoreCell = (ix0, iy0, ix1, iy1) => {
    let area = (ix1 - ix0) * (iy1 - iy0);
    if (openings && openings.length) {
      let ov = 0;
      if (openings.length === 1) {
        const o = openings[0];
        const ax = Math.min(ix1, o.x + o.w) - Math.max(ix0, o.x);
        const ay = Math.min(iy1, o.y + o.h) - Math.max(iy0, o.y);
        if (ax > 0 && ay > 0) ov = ax * ay;
      } else {
        const clipped = [];
        for (let k = 0; k < openings.length; k++) {
          const o = openings[k];
          const ax0 = Math.max(ix0, o.x), ax1 = Math.min(ix1, o.x + o.w);
          const ay0 = Math.max(iy0, o.y), ay1 = Math.min(iy1, o.y + o.h);
          if (ax1 > ax0 && ay1 > ay0) clipped.push({ x: ax0, y: ay0, w: ax1 - ax0, h: ay1 - ay0 });
        }
        ov = rectUnionArea(clipped);
      }
      area -= ov;
    }
    if (area <= tileArea * 0.015) return;
    n++;
    if (area < tileArea * 0.985) cost += 1;
    if (area < tileArea * 0.5) cost += 1.5;   // تکهٔ باریک: پرت و نصبِ سخت
  };
  if (sOff === 'herr') {
    forEachHerringbone({ x: 0, y: 0, w: W, h: L }, tile, groutCm, sx, sy, 60000, (_, ix0, iy0, ix1, iy1) => {
      scoreCell(ix0, iy0, ix1, iy1);
    });
  } else for (let r = Math.floor(-sy / py); r * py + sy < L && r < 2000 && n < 60000; r++) {
    const y = r * py + sy;
    const shift = rowShiftFor(r, px, sOff);
    for (let c = Math.floor((-shift - sx) / px); c * px + shift + sx < W && c < 2000 && n < 60000; c++) {
      const x = c * px + shift + sx;
      const ix0 = Math.max(x, 0), ix1 = Math.min(x + tw, W);
      const iy0 = Math.max(y, 0), iy1 = Math.min(y + th, L);
      if (ix1 <= ix0 + 0.01 || iy1 <= iy0 + 0.01) continue;
      scoreCell(ix0, iy0, ix1, iy1);
    }
  }
  return n ? cost + n * 0.0001 : 1e9;
}
function centerStart() {
  const tile = tileById(db.selRoom);
  if (!tile) { toast('کاشی کف را انتخاب کنید'); return; }
  const s = roomStudio(); const { W, L } = roomNumbers();
  const grout = (+$('#rmGrout').value || 0) / 10;
  const offSel = String(offFloor());
  const rot = offSel === 'rot';
  const tw = rot ? tile.h : tile.w, th = rot ? tile.w : tile.h;
  const px = tw + grout, py = th + grout;
  if (px <= 0 || py <= 0) { toast('کاشی نامعتبر است'); return; }
  if (offSel === 'herr') {
    const u = Math.max(tile.w, tile.h) + grout;
    const period = 2 * u;
    s.startX = Math.round(((((W / 2) % period) + period) % period) * 10) / 10;
    s.startY = Math.round(((((L / 2) % period) + period) % period) * 10) / 10;
  } else {
    s.startX = Math.round(((((W / 2 - tw / 2) % px) + px) % px) * 10) / 10;
    s.startY = Math.round(((((L / 2 - th / 2) % py) + py) % py) * 10) / 10;
  }
  s.startMode = 'center';
  saveDb(); renderOpUI(); scheduleRender();
  toast('⌖ چیدمان از مرکز اتاق قرینه شد (برش لبه‌های مقابل برابر)');
}
function smartStart() {
  const tile = tileById(db.selRoom);
  if (!tile) { toast('کاشی کف را انتخاب کنید'); return; }
  const s = roomStudio(); const { W, L } = roomNumbers();
  const list = syncOpenings();
  const grout = (+$('#rmGrout').value || 0) / 10;
  const offSel = String(offFloor());
  const rot = offSel === 'rot';
  const tw = rot ? tile.h : tile.w, th = rot ? tile.w : tile.h;
  const px = offSel === 'herr' ? 2 * (Math.max(tile.w, tile.h) + grout) : tw + grout;
  const py = offSel === 'herr' ? px : th + grout;
  if (px <= 0 || py <= 0) { toast('کاشی نامعتبر است'); return; }
  const base = startCost(tile, W, L, offSel, grout, 0, 0, list);
  let best = { sx: 0, sy: 0, cost: base }, n = 0;
  const NX = 12, NY = 12;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const sx = (i / NX) * px, sy = (j / NY) * py;
    const c = startCost(tile, W, L, offSel, grout, sx, sy, list);
    n++;
    if (c < best.cost - 1e-6) best = { sx, sy, cost: c };
  }
  /* ریزگرد: حول بهترین نقطهٔ پیدا شده دقیق‌تر می‌گردیم */
  const stepX = px / NX, stepY = py / NY;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const sx = best.sx + i * stepX / 3, sy = best.sy + j * stepY / 3;
    if (sx < 0 || sy < 0) continue;
    const c = startCost(tile, W, L, offSel, grout, sx, sy, list);
    n++;
    if (c < best.cost - 1e-6) best = { sx, sy, cost: c };
  }
  if (best.cost >= base - 1e-6) {
    s.startX = 0; s.startY = 0; s.startMode = null;
    saveDb(); renderOpUI(); scheduleRender();
    toast('چیدمان فعلی همین حالا هم بهینه است ');
    return;
  }
  s.startX = Math.round(best.sx * 10) / 10;
  s.startY = Math.round(best.sy * 10) / 10;
  s.startMode = 'smart';
  saveDb(); renderOpUI(); scheduleRender();
  const before = startCost(tile, W, L, offSel, grout, 0, 0, list);
  toast(`نقطهٔ شروع بهینه: ${fa(Math.round(before - best.cost))} واحد برش کمتر (${fa(n)} حالت بررسی شد)`);
}

/* --- v2.6: هر دیوار کاشی جداگانه --- */
const WALL_SLOTS = [
  { id: 'back',  name: 'دیوار پشت',  short: 'پشت',  span: 'W' },
  { id: 'front', name: 'دیوار جلو',  short: 'جلو',  span: 'W' },
  { id: 'left',  name: 'دیوار چپ',   short: 'چپ',   span: 'L' },
  { id: 'right', name: 'دیوار راست', short: 'راست', span: 'L' },
];
function wallSlot(id) { return WALL_SLOTS.find(x => x.id === id) || WALL_SLOTS[0]; }
function wallIds() {
  const s = roomStudio();
  if (!s.wallIds || typeof s.wallIds !== 'object') {
    s.wallIds = { back: s.wallId || null, front: s.wallId || null, left: s.wallId || null, right: s.wallId || null };
  }
  return s.wallIds;
}
function wallTile(id) {
  const s = roomStudio(), w = wallIds();
  return tileById(w[id]) || tileById(s.wallId);
}
function wallTopTile() {
  const s = roomStudio();
  if (s.wallTopId) {
    const t = tileById(s.wallTopId);
    if (t) return t;
  }
  const base = wallTile('back');
  return (db.tiles || []).find(t => t.id !== (base && base.id) && t.id !== db.selRoom) || base || (db.tiles && db.tiles[0]) || null;
}
function setWallTile(id, tileId, all) {
  const s = roomStudio(), w = wallIds();
  if (all) { WALL_SLOTS.forEach(x => { w[x.id] = tileId; }); s.wallId = tileId; }
  else w[id] = tileId;
  saveDb();
}

function applyTemplate(i) {
  const s = roomStudio(); const ty = curType();
  s.tpl = i;
  const tpl = ty.tpls[i]; if (!tpl) return;
  const ft = ensureTile(tpl.floor);
  db.selRoom = ft.id;
  if (ty.wall && tpl.wall) {
    const wt = ensureTile(tpl.wall); s.wallId = wt.id;
    const w = wallIds(); WALL_SLOTS.forEach(x => { w[x.id] = wt.id; });
  }
  s.offF = tpl.offF;
  s.offW = tpl.offW != null ? tpl.offW : tpl.offF;
  s.startX = 0; s.startY = 0;
  s.W = ty.defW; s.L = ty.defL;
  s.wallH = ty.defWallH || 240;
  s.grout = tpl.grout; s.waste = 10;
  $('#rmW').value = s.W; $('#rmL').value = s.L;
  syncOpenings(); renderOpUI();
  if (ty.wall) $('#rmWallH').value = s.wallH;
  $('#rmGrout').value = tpl.grout; $('#rmGroutVal').textContent = fa(tpl.grout);
  $('#rmWaste').value = 10; $('#rmWasteVal').textContent = '۱۰';
  saveDb(); renderRoomStudio(); fillSelects(); scheduleRender();
}

function slotChip(slot, label, tile) {
  return `<button type="button" class="slot-chip" data-slot="${esc(slot)}"><img src="${esc(tileImgSrc(tile))}" alt="" loading="lazy" decoding="async"><span><span class="lb">${esc(label)}:</span> ${esc(tile.name || 'بی‌نام')}</span></button>`;
}

function renderRoomStudio() {
  const s = roomStudio(); const ty = curType();
  $('#roomTypes').innerHTML = ROOM_TYPES.map(t =>
    `<button type="button" class="type-chip${t.id === ty.id ? ' active' : ''}" data-t="${esc(t.id)}">${esc(t.name)}</button>`).join('');
  $('#tplRow').innerHTML = ty.tpls.map((tp, i) => {
    const f = genCached(tp.floor);
    const w = (ty.wall && tp.wall) ? genCached(tp.wall) : null;
    return `<button type="button" class="tpl-card${i === s.tpl ? ' active' : ''}" data-i="${i}">` +
      `<span class="thumbs"><img src="${esc(f)}" alt="" loading="lazy" decoding="async">` + (w ? `<img src="${esc(w)}" alt="" loading="lazy" decoding="async">` : '') + `</span>` +
      `<b>${esc(tp.name)}</b><span class="sz">${fa(tp.floor.w)}×${fa(tp.floor.h)}${w ? ' + دیوار' : ''}</span></button>`;
  }).join('');
  const ft = tileById(db.selRoom);
  let slots = '';
  if (ft) slots += slotChip('floor', 'کف', ft);
  if (ty.wall) WALL_SLOTS.forEach(x => {
    const t = wallTile(x.id);
    if (t) slots += slotChip('wall:' + x.id, x.short, t);
  });
  if (ty.wall && s.wallSplit) {
    const tt = wallTopTile();
    if (tt) slots += slotChip('wallTop', 'بالای دیوار', tt);
  }
  $('#slotRow').innerHTML = slots;
  const frow = $('#wallFaceRow');
  if (frow) {
    const show = !!ty.wall && s.view === 'wall';
    frow.hidden = !show;
    if (show) {
      if (!WALL_SLOTS.some(x => x.id === s.wallFocus)) s.wallFocus = 'back';
      frow.innerHTML = WALL_SLOTS.map(x => {
        const t = wallTile(x.id);
        return `<button type="button" class="wall-face-chip${x.id === s.wallFocus ? ' active' : ''}" data-w="${esc(x.id)}">${esc(x.short)}${t ? ' · ' + esc(t.name || 'بی‌نام') : ''}</button>`;
      }).join('');
    }
  }
  $('#wallHField').hidden = !ty.wall;
  if ($('#rmWallSplit')) $('#rmWallSplit').checked = !!s.wallSplit;
  if ($('#wallSplitHBox')) $('#wallSplitHBox').hidden = !s.wallSplit;
  if ($('#rmWallSplitH') && s.wallSplitH) $('#rmWallSplitH').value = clamp(+s.wallSplitH, 30, 350);
  if ($('#rmCutMap')) $('#rmCutMap').checked = !!s.cutMap;
  $('#viewToggle').style.display = 'flex';
  $$('#viewToggle .seg[data-view="wall"]').forEach(b => { b.style.display = ty.wall ? '' : 'none'; });
  if (!ty.wall && s.view === 'wall') s.view = 'floor';
  $$('#viewToggle .seg').forEach(b => b.classList.toggle('active', b.dataset.view === s.view));
  $('#rmOffset').value = String(s.view === 'wall' ? offWall() : offFloor());
  const opBox = $('#opBox');
  if (opBox) opBox.style.display = (s.view === 'floor') ? '' : 'none';
  if (s.view === 'floor') renderOpUI();
}

function openPicker(slot) {
  const s = roomStudio();
  const isTopWall = slot === 'wallTop';
  const isWall = !isTopWall && String(slot).indexOf('wall:') === 0;
  const wid = isWall ? String(slot).slice(5) : null;
  const wname = isWall ? wallSlot(wid).name : '';
  $('#pickTitle').textContent = isTopWall ? 'کاشی بخش بالای دیوار را انتخاب کنید' : (isWall ? 'کاشی ' + wname + ' را انتخاب کنید' : 'کاشی کف را انتخاب کنید');
  const cur = isTopWall ? (wallTopTile() || {}).id : (isWall ? (wallTile(wid) || {}).id : db.selRoom);
  $('#pickGrid').innerHTML = db.tiles.map(t =>
    `<button type="button" class="pick-card${t.id === cur ? ' active' : ''}" data-id="${esc(t.id)}"><img src="${esc(tileImgSrc(t))}" alt="" loading="lazy" decoding="async"><span>${t.brand ? esc(t.brand) + ' · ' : ''}${esc(t.name || 'بی‌نام')} — ${fa(t.w)}×${fa(t.h)}</span></button>`).join('');
  const closePick = () => $('#pickModal').classList.remove('show');
  const done = msg => { closePick(); renderRoomStudio(); fillSelects(); scheduleRender(); toast(msg); };
  /* کف و بالای دیوار: با یک کلیک اعمال می‌شود — دیوار: انتخاب ثم «اعمال» */
  let picked = cur;
  const cards = $$('#pickGrid .pick-card');
  cards.forEach(b => b.onclick = () => {
    if (isTopWall) { s.wallTopId = b.dataset.id; saveDb(); done('کاشی بخش بالای دیوار انتخاب شد'); return; }
    if (!isWall) { db.selRoom = b.dataset.id; s.startX = 0; s.startY = 0; s.startMode = null; saveDb(); done('کاشی کف جایگزین شد'); return; }
    picked = b.dataset.id;
    cards.forEach(x => x.classList.toggle('active', x === b));
  });
  const foot = $('#pickFoot');
  if (foot) foot.hidden = !isWall;
  const oneBtn = $('#pickOne'), allBtn = $('#pickAllWalls');
  if (oneBtn) oneBtn.onclick = () => {
    if (!picked) return;
    setWallTile(wid, picked, false);
    done('کاشی ' + wname + ' جایگزین شد');
  };
  if (allBtn) allBtn.onclick = () => {
    if (!picked) return;
    setWallTile(wid, picked, true);
    done('کاشی روی هر ۴ دیوار اعمال شد');
  };
  $('#pickModal').classList.add('show');
}

/* --- نمای دیوار (نما) --- */
function wallWorld() {
  const s = roomStudio();
  const focus = WALL_SLOTS.some(x => x.id === s.wallFocus) ? s.wallFocus : 'back';
  const W = wallSlot(focus).span === 'L'
    ? clamp(+$('#rmL').value || 300, 50, 3000)
    : clamp(+$('#rmW').value || 300, 50, 3000);
  const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
  const m = 30, band = 16;
  return { W, wallH, band, m, world: { x: -m, y: -m, w: W + m * 2, h: wallH + band + m * 2 } };
}
function drawTilesRect(g, X, Y, scale, rect, tile, img, grout, offPct, fallback, groutColor, opt) {
  g.save();
  g.beginPath(); g.rect(X(rect.x), Y(rect.y), rect.w * scale, rect.h * scale); g.clip();
  g.fillStyle = groutColor || '#d8d2c4';
  g.fillRect(X(rect.x), Y(rect.y), rect.w * scale, rect.h * scale);
  const offSel = String(offPct);
  const rotWall = offSel === 'rot';
  const tw = rotWall ? tile.h : tile.w, th = rotWall ? tile.w : tile.h;
  const px = tw + grout, py = th + grout;
  if (px <= 0 || py <= 0) { g.restore(); return; }
  const sx0 = (opt && +opt.startX) || 0, sy0 = (opt && +opt.startY) || 0;
  const ops = (opt && Array.isArray(opt.openings)) ? opt.openings : null;
  let n = 0;
  const drawOne = (cx, cy, cw, ch, rotImg, ix0, iy0, ix1, iy1, fx, fy) => {
    if (ops && ops.length) {
      let cov = 0;
      if (ops.length === 1) {
        const o = ops[0];
        const ax = Math.min(ix1, o.x + o.w) - Math.max(ix0, o.x);
        const ay = Math.min(iy1, o.y + o.h) - Math.max(iy0, o.y);
        if (ax > 0 && ay > 0) cov = ax * ay;
      } else {
        const clipped = [];
        for (let k = 0; k < ops.length; k++) {
          const o = ops[k];
          const ax0 = Math.max(ix0, o.x), ax1 = Math.min(ix1, o.x + o.w);
          const ay0 = Math.max(iy0, o.y), ay1 = Math.min(iy1, o.y + o.h);
          if (ax1 > ax0 && ay1 > ay0) clipped.push({ x: ax0, y: ay0, w: ax1 - ax0, h: ay1 - ay0 });
        }
        cov = rectUnionArea(clipped);
      }
      if (cov >= (ix1 - ix0) * (iy1 - iy0) * 0.985) return;
    }
    n++;
    const dx = X(ix0), dy = Y(iy0), dw = (ix1 - ix0) * scale, dh = (iy1 - iy0) * scale;
    const iw = (img && (img.naturalWidth || img.width)) || 0;
    const ih = (img && (img.naturalHeight || img.height)) || 0;
    if (iw && ih && img.complete !== false) {
      if (rotImg || fx < 0 || fy < 0) {
        g.save();
        g.beginPath(); g.rect(dx, dy, dw, dh); g.clip();
        g.translate(X(cx + cw / 2), Y(cy + ch / 2));
        if (rotImg) g.rotate(Math.PI / 2);
        if (fx < 0 || fy < 0) g.scale(fx || 1, fy || 1);
        const rw = rotImg ? ch : cw, rh = rotImg ? cw : ch;
        g.drawImage(img, -rw * scale / 2, -rh * scale / 2, rw * scale, rh * scale);
        g.restore();
      } else {
        const sx = (ix0 - cx) / cw * iw, sy = (iy0 - cy) / ch * ih;
        const sw = (ix1 - ix0) / cw * iw, shh = (iy1 - iy0) / ch * ih;
        g.drawImage(img, sx, sy, sw, shh, dx, dy, dw, dh);
      }
    } else { g.fillStyle = fallback || '#cfc8ba'; g.fillRect(dx, dy, dw, dh); }
  };
  if (offSel === 'herr') {
    forEachHerringbone(rect, tile, grout, sx0, sy0, 6000, (cell, ix0, iy0, ix1, iy1) => {
      drawOne(cell.x, cell.y, cell.w, cell.h, cell.rot, ix0, iy0, ix1, iy1, 1, 1);
    });
  } else {
    const isBook = offSel === 'book';
    const r0 = Math.floor((rect.y - sy0) / py) - 1, r1 = Math.ceil((rect.y + rect.h - sy0) / py) + 1;
    for (let r = r0; r <= r1 && n < 6000; r++) {
      const y = r * py + sy0;
      const sh = rowShiftFor(r, px, offSel);
      const fy = isBook && (((r % 2) + 2) % 2 === 1) ? -1 : 1;
      const c0 = Math.floor((rect.x - sh - sx0) / px) - 1, c1 = Math.ceil((rect.x + rect.w - sh - sx0) / px) + 1;
      for (let c = c0; c <= c1 && n < 6000; c++) {
        const x = c * px + sh + sx0;
        const ix0 = Math.max(x, rect.x), ix1 = Math.min(x + tw, rect.x + rect.w);
        const iy0 = Math.max(y, rect.y), iy1 = Math.min(y + th, rect.y + rect.h);
        if (ix1 <= ix0 || iy1 <= iy0) continue;
        const fx = isBook && (((c % 2) + 2) % 2 === 1) ? -1 : 1;
        drawOne(x, y, tw, th, rotWall, ix0, iy0, ix1, iy1, fx, fy);
      }
    }
  }
  if (ops && ops.length) {
    ops.forEach(o => {
      g.fillStyle = o.kind === 'win' ? 'rgba(130,175,200,.42)' : 'rgba(138,98,64,.35)';
      g.fillRect(X(o.x), Y(o.y), o.w * scale, o.h * scale);
    });
  }
  g.restore();
}
function drawWallScene(g, pxW, pxH, o) {
  const { W, wallH, band, world } = wallWorld();
  const scale = Math.min(pxW / world.w, pxH / world.h);
  const ox = (pxW - world.w * scale) / 2, oy = (pxH - world.h * scale) / 2;
  const dprEff = o.dprEff || 1;
  const X = v => ox + (v - world.x) * scale, Y = v => oy + (v - world.y) * scale;
  const s = roomStudio();
  const focus = WALL_SLOTS.some(x => x.id === s.wallFocus) ? s.wallFocus : 'back';
  const span = wallSlot(focus).span === 'L' ? clamp(+$('#rmL').value || 300, 50, 3000) : W;
  const wt = wallTile(focus), ft = tileById(db.selRoom);
  const split = !!s.wallSplit && wallH >= 80 && !!wallTopTile();
  const splitH = split ? clamp(+s.wallSplitH || 120, 30, wallH - 30) : wallH;
  const topH = wallH - splitH;
  g.fillStyle = '#f1ece1'; g.fillRect(0, 0, pxW, pxH);
  const grout = (+$('#rmGrout').value || 0) / 10;
  if (split) {
    const tt = wallTopTile();
    if (tt) {
      drawTilesRect(g, X, Y, scale, { x: 0, y: 0, w: W, h: topH }, tt, tileImage(tt), grout, offWall(), tt.base, tt.groutColor);
    } else {
      g.fillStyle = '#f3efe6'; g.fillRect(X(0), Y(0), W * scale, topH * scale);
    }
    if (wt) {
      drawTilesRect(g, X, Y, scale, { x: 0, y: topH, w: W, h: splitH }, wt, tileImage(wt), grout, offWall(), wt.base, wt.groutColor);
    } else {
      g.fillStyle = '#e5ddcc'; g.fillRect(X(0), Y(topH), W * scale, splitH * scale);
    }
    // نوار جداکننده (قرنیز / لیسته لو)
    g.fillStyle = '#c8aa7e';
    g.fillRect(X(0), Y(topH) - 1.5 * scale, W * scale, Math.max(2 * dprEff, 2.2 * scale));
  } else if (wt) {
    const wImg = tileImage(wt);
    drawTilesRect(g, X, Y, scale, { x: 0, y: 0, w: W, h: wallH }, wt, wImg, grout, offWall(), wt.base, wt.groutColor);
  } else {
    g.fillStyle = '#e5ddcc'; g.fillRect(X(0), Y(0), W * scale, wallH * scale);
  }
  if (ft) {
    const fImg = tileImage(ft);
    drawTilesRect(g, X, Y, scale, { x: 0, y: wallH, w: W, h: band }, ft, fImg, 0.4, 0, ft.base, ft.groutColor);
  } else {
    g.fillStyle = '#cdc5b3'; g.fillRect(X(0), Y(wallH), W * scale, band * scale);
  }
  g.strokeStyle = '#2a241d'; g.lineWidth = Math.max(2 * dprEff, 1.6 * scale);
  g.strokeRect(X(0), Y(0), W * scale, wallH * scale);
  g.beginPath(); g.moveTo(X(0), Y(wallH)); g.lineTo(X(W), Y(wallH)); g.stroke();
  g.fillStyle = '#a34c20'; g.font = `700 ${13 * dprEff}px Vazir, Tahoma`; g.textAlign = 'center';
  g.fillText(wallSlot(focus).name + ' — ' + fa(span) + ' × ' + fa(wallH) + ' سانتی‌متر', X(W / 2), Y(0) - 8 * dprEff);
  g.fillStyle = '#6b6459'; g.font = `${9.5 * dprEff}px Vazir, Tahoma`; g.textAlign = 'left';
  g.fillText('کف', X(0) + 2 * dprEff, Y(wallH + band) + 13 * dprEff);
}
function renderWallView() {
  const cv = $('#cvRoom');
  const { world } = wallWorld();
  const cssW = cv.parentElement.clientWidth - 20;
  const geo = fitCanvas(cv, clamp(Math.round(cssW * world.h / world.w), 240, 620));
  drawWallScene(cv.getContext('2d'), cv.width, cv.height, { dprEff: geo.dpr });
}

function initRoomStudio() {
  const s = roomStudio(); const ty = curType();
  if (s.W) $('#rmW').value = clamp(+s.W, 50, 3000);
  else $('#rmW').value = ty.defW;
  if (s.L) $('#rmL').value = clamp(+s.L, 50, 3000);
  else $('#rmL').value = ty.defL;
  if (s.wallH) $('#rmWallH').value = clamp(+s.wallH, 100, 400);
  else if (ty.wall) $('#rmWallH').value = ty.defWallH || 240;
  if (s.grout != null) { $('#rmGrout').value = clamp(+s.grout, 0, 8); $('#rmGroutVal').textContent = fa($('#rmGrout').value); }
  if (s.waste != null) { $('#rmWaste').value = clamp(+s.waste, 0, 30); $('#rmWasteVal').textContent = fa($('#rmWaste').value); }
  if (s.grid != null) $('#rmGrid').checked = !!s.grid;
  $('#rmPolish').value = s.polish != null ? s.polish : 65;
  $('#rmPolishVal').textContent = fa($('#rmPolish').value);
  $('#furn3d').classList.toggle('on', !!s.furn);
  $('#env3dBtn').classList.toggle('on', !!s.env3d);
  $('#roomTypes').addEventListener('click', e => {
    const b = e.target.closest('.type-chip'); if (!b) return;
    const t = ROOM_TYPES.find(x => x.id === b.dataset.t); if (!t) return;
    s.type = t.id; s.view = 'floor';
    applyTemplate(0);
    toast('فضای «' + t.name + '» ساخته شد');
  });
  $('#tplRow').addEventListener('click', e => {
    const b = e.target.closest('.tpl-card'); if (!b) return;
    applyTemplate(+b.dataset.i);
  });
  $('#slotRow').addEventListener('click', e => {
    const b = e.target.closest('.slot-chip'); if (!b) return;
    openPicker(b.dataset.slot);
  });
  const wfRow = $('#wallFaceRow');
  if (wfRow) wfRow.addEventListener('click', e => {
    const b = e.target.closest('.wall-face-chip'); if (!b) return;
    s.wallFocus = b.dataset.w;
    saveDb(); renderRoomStudio(); scheduleRender();
  });
  $$('#viewToggle .seg').forEach(b => b.onclick = () => {
    s.view = b.dataset.view;
    $('#rmOffset').value = String(s.view === 'wall' ? offWall() : offFloor());
    saveDb(); renderRoomStudio(); scheduleRender();
  });
  $$('#hud3 .chip3[data-cam]').forEach(b => b.onclick = () => {
    applyCamPreset(b.dataset.cam);
    $$('#hud3 .chip3[data-cam]').forEach(x => x.classList.toggle('active', x === b));
    startLoop3D();
  });
  $('#env3dBtn').onclick = () => {
    s.env3d = !s.env3d;
    $('#env3dBtn').classList.toggle('on', !!s.env3d);
    saveDb();
    R3.dirty = true;
    startLoop3D();
    toast(s.env3d ? 'پوستهٔ آپارتمان واقعی روشن شد' : 'پوستهٔ آپارتمان خاموش شد');
  };
  $$('#hud3 .chip3[data-light]').forEach(b => b.onclick = () => {
    R3.light = b.dataset.light;
    $$('#hud3 .chip3[data-light]').forEach(x => x.classList.toggle('active', x === b));
    applyLights(); R3.dirty = true; startLoop3D();
  });
  $('#furn3d').onclick = () => {
    s.furn = !s.furn;
    $('#furn3d').classList.toggle('on', !!s.furn);
    saveDb(); R3.dirty = true; startLoop3D();
    toast(s.furn ? 'مبلمان مقیاس اضافه شد' : 'مبلمان حذف شد');
  };
  $('#rmPolish').addEventListener('input', e => { $('#rmPolishVal').textContent = fa(+e.target.value); });
  $('#rmPolish').addEventListener('change', e => { s.polish = +e.target.value; saveDb(); R3.dirty = true; startLoop3D(); });
  $('#spin3d').onclick = () => {
    R3.spin = !R3.spin;
    $('#spin3d').textContent = R3.spin ? 'چرخش خودکار ✓' : 'چرخش خودکار';
    $('#spin3d').classList.toggle('on', R3.spin);
    if (R3.spin) startLoop3D();
  };
  window.addEventListener('resize', () => {
    const act = document.querySelector('.tab.active');
    if (act && act.id === 'tab-room' && roomStudio().view === '3d' && R3.ready) { size3D(); startLoop3D(); }
  });
  $('#rmWallH').addEventListener('input', scheduleRender);
  $('#rmWallH').addEventListener('change', () => { s.wallH = clamp(+$('#rmWallH').value || 240, 100, 400); saveDb(); scheduleRender(); });
  if ($('#rmWallSplit')) $('#rmWallSplit').addEventListener('change', e => {
    s.wallSplit = !!e.target.checked;
    if (s.wallSplit && !s.wallTopId) { const tt = wallTopTile(); if (tt) s.wallTopId = tt.id; }
    saveDb(); renderRoomStudio(); R3.dirty = true; scheduleRender();
  });
  if ($('#rmWallSplitH')) {
    $('#rmWallSplitH').addEventListener('input', e => { s.wallSplitH = clamp(+e.target.value || 120, 30, 350); scheduleRender(); });
    $('#rmWallSplitH').addEventListener('change', e => { s.wallSplitH = clamp(+e.target.value || 120, 30, 350); saveDb(); R3.dirty = true; scheduleRender(); });
  }
  if ($('#rmCutMap')) $('#rmCutMap').addEventListener('change', e => {
    s.cutMap = !!e.target.checked;
    saveDb(); scheduleRender();
  });
  $('#rmOffset').addEventListener('input', e => {
    const v = e.target.value;
    if (s.view === 'wall' && curType().wall) s.offW = v;
    else s.offF = v;
  });
  $('#rmOffset').addEventListener('change', saveDb);
  $('#rmTile').addEventListener('change', () => renderRoomStudio());
  $('#pickClose').onclick = () => $('#pickModal').classList.remove('show');
  $('#pickModal').addEventListener('click', e => { if (e.target.id === 'pickModal') $('#pickModal').classList.remove('show'); });
  renderRoomStudio();
}

/* ========== v2.13: بارگذاری تنبل موتور سه‌بعدی ==========
 * three.min.js + GLTFLoader + RGBELoader فقط هنگام نیاز (نمای سه‌بعدی یا
 * خروجی سه‌بعدی) لود می‌شوند؛ بار اول صفحه سبک می‌ماند. */
const THREE_DEPS = ['three.min.js', 'vendor/GLTFLoader.js', 'vendor/RGBELoader.js'];
let _threePromise = null;
function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => reject(new Error('load failed: ' + src));
    (document.head || document.body || document.documentElement).appendChild(s);
  });
}
function loadThreeDeps() {
  if (typeof THREE !== 'undefined' && THREE.WebGLRenderer) return Promise.resolve(true);
  if (_threePromise) return _threePromise;
  _threePromise = (async () => {
    for (const src of THREE_DEPS) {
      if (src === 'three.min.js' && typeof THREE !== 'undefined') continue;
      await loadScriptOnce(src);
    }
    return typeof THREE !== 'undefined';
  })().catch(() => { _threePromise = null; return false; });
  return _threePromise;
}
function show3DLoader(on) {
  const el = document.getElementById('load3d');
  if (el) el.hidden = !on;
}

/* ========== v1.2: نمای سه‌بعدی زنده ========== */
/* سقف pixelRatio متناسب با اندازهٔ صفحه:
 * صفحهٔ کوچک اصلاً به ۲x نیاز ندارد؛ صفحهٔ بزرگ می‌تواند.
 * مقدارها با آزمون دیداری انتخاب شده‌اند، نه حدس: بالاتر از ۱٫۵ روی
 * صفحهٔ زیر ۴۰۰px تفاوت دیداری ندارد ولی GPU را ۲ برابر می‌کند. */
function pixelRatioFor(widthPx) {
  const w = Number(widthPx) || 360;
  const dpr = window.devicePixelRatio || 1;
  const cap = w < 400 ? 1.5 : w < 900 ? 1.75 : 2;
  return Math.min(cap, dpr);
}

/* cache بافت سطوح سه‌بعدی.
 * چرا: buildRoom3D هر بار کف و دیوار را از نو با canvas می‌سازد
 * (تا ۱۲۸۰px، هزاران drawImage). با تغییر «براقیت» یا چرخش دوربین
 * دوباره ساخته می‌شد. حالا تا وقتی ورودی‌ها یکی باشند، همان بافت برمی‌گردد. */
const _texCache = new Map();
const _texCacheLimit = 6;
function texCacheKey(kind, t, wCm, hCm, offPct, groutCm, img, opt) {
  return [kind, t && t.id, t && t.w, t && t.h, Math.round(wCm), Math.round(hCm),
    offPct, groutCm, img && (img.naturalWidth || img.width),
    opt && opt.startX, opt && opt.startY,
    opt && opt.openings ? opt.openings.length : 0].join('|');
}

const R3 = {
  ready: false, failed: false, loading: false, entered: false, renderer: null, scene: null, cam: null,
  meshes: [], raf: 0, dirty: true, spin: false, dragging: false, pinch: 0,
  theta: Math.PI * 0.3, phi: 1.02, dist: 6, mode: 'orbit',
  dims: { W: 3, L: 4, wallH: 2.4, maxD: 4 },
  target: { x: 0, y: 0.7, z: 0 }, maxAniso: 4, envBg: null, pmrem: null, envReady: false,
  light: 'day', winOn: false, amb: null, d1: null, d2: null,
  cur: { theta: 0, phi: 1.02, dist: 6, x: 0, y: 0.7, z: 0 },
};

function r3clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

function rotatedTileImage(tile) {
  const base = tileImage(tile);
  if (!base || !base.naturalWidth) return null;
  const cv = document.createElement('canvas');
  cv.width = base.naturalHeight; cv.height = base.naturalWidth;
  const g = cv.getContext('2d');
  g.translate(cv.width / 2, cv.height / 2); g.rotate(Math.PI / 2);
  g.drawImage(base, -base.naturalWidth / 2, -base.naturalHeight / 2);
  return cv;
}

/* بندکشی کمی تیره‌تر برای دیده‌شدن خطوط کاشی در نمای سه‌بعدی */
function groutShade(c) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c || '');
  if (!m) return '#c9c2b2';
  const n = parseInt(m[1], 16);
  const f = v => Math.max(0, Math.round(v * 0.78));
  return 'rgb(' + f((n >> 16) & 255) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}
/* بوم پیوستهٔ یک سطح (کف/دیوار) با بندها و چیدمان — برای بوافتر سه‌بعدی */
function surfaceCanvas(t, wCm, hCm, offPct, groutCm, img, opt) {
  const sc = 1280 / Math.max(wCm, hCm, 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(32, Math.round(wCm * sc));
  cv.height = Math.max(32, Math.round(hCm * sc));
  const g = cv.getContext('2d');
  const gc = groutShade(t.groutColor);
  g.fillStyle = gc;
  g.fillRect(0, 0, cv.width, cv.height);
  drawTilesRect(g, v => v * sc, v => v * sc, sc, { x: 0, y: 0, w: wCm, h: hCm }, t, img, groutCm, offPct, t.base, gc, opt);
  return cv;
}
function wallSurfaceCanvas(lowT, topT, wCm, wallHcm, splitHcm, offPct, groutCm, lowImg, topImg) {
  const sc = 1280 / Math.max(wCm, wallHcm, 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(32, Math.round(wCm * sc));
  cv.height = Math.max(32, Math.round(wallHcm * sc));
  const g = cv.getContext('2d');
  const topH = Math.max(10, wallHcm - splitHcm);
  g.fillStyle = groutShade(lowT.groutColor);
  g.fillRect(0, 0, cv.width, cv.height);
  drawTilesRect(g, v => v * sc, v => v * sc, sc, { x: 0, y: 0, w: wCm, h: topH }, topT, topImg, groutCm, offPct, topT.base, groutShade(topT.groutColor));
  drawTilesRect(g, v => v * sc, v => v * sc, sc, { x: 0, y: topH, w: wCm, h: splitHcm }, lowT, lowImg, groutCm, offPct, lowT.base, groutShade(lowT.groutColor));
  g.fillStyle = '#c8aa7e';
  g.fillRect(0, topH * sc - 1.5 * sc, cv.width, Math.max(2, 2.2 * sc));
  return cv;
}
/* بافت از cache — همان canvas اگر ورودی‌ها یکی باشند.
 * با محدودیت اندازه: بدون آن، تغییر مکرر کاشی حافظهٔ GPU را پر می‌کند. */
function cachedTex(kind, t, wCm, hCm, offPct, groutCm, img, opt) {
  const key = texCacheKey(kind, t, wCm, hCm, offPct, groutCm, img, opt);
  const hit = _texCache.get(key);
  if (hit) return hit;
  let cv;
  try {
    cv = surfaceCanvas(t, wCm, hCm, offPct, groutCm, img, opt);
  } catch (e) { return makeTex(surfaceCanvas(t, wCm, hCm, offPct, groutCm, img, opt)); }
  const tex = makeTex(cv);
  if (_texCache.size >= _texCacheLimit) {
    const firstKey = _texCache.keys().next().value;
    const old = _texCache.get(firstKey);
    try { if (old && old.dispose) old.dispose(); } catch (e) {}
    _texCache.delete(firstKey);
  }
  _texCache.set(key, tex);
  return tex;
}

/* بافت دیوارِ دوگانه (قرنیز) هم کش می‌شود — در اتاق ۴ دیوار است
 * و هرکدام دو سطح = ۸ canvas در هر بازسازی. */
function cachedWallTex(lowT, topT, wCm, hCm, splitHcm, offPct, groutCm, lowImg, topImg) {
  const key = ['wall2', lowT && lowT.id, topT && topT.id, Math.round(wCm), Math.round(hCm),
    Math.round(splitHcm), offPct, groutCm,
    lowImg && (lowImg.naturalWidth || 1), topImg && (topImg.naturalWidth || 1)].join('|');
  const hit = _texCache.get(key);
  if (hit) return hit;
  let tex;
  try {
    tex = makeTex(wallSurfaceCanvas(lowT, topT, wCm, hCm, splitHcm, offPct, groutCm, lowImg, topImg));
  } catch (e) { return makeTex(wallSurfaceCanvas(lowT, topT, wCm, hCm, splitHcm, offPct, groutCm, lowImg, topImg)); }
  if (_texCache.size >= _texCacheLimit) {
    const firstKey = _texCache.keys().next().value;
    const old = _texCache.get(firstKey);
    try { if (old && old.dispose) old.dispose(); } catch (e) {}
    _texCache.delete(firstKey);
  }
  _texCache.set(key, tex);
  return tex;
}

function makeTex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.anisotropy = R3.maxAniso;
  if (THREE.sRGBEncoding != null) t.encoding = THREE.sRGBEncoding;
  return t;
}

/* ---------- نمای سه‌بعدی واقعی (v2.3): HDRI + بافت‌های PBR ---------- */
const PBR_DIR = 'assets/pbr/';
const pbrCache = new Map();
let _texLoader = null;
function pbrSet(name, path, srgb) {
  if (!_texLoader && window.THREE && THREE.TextureLoader) _texLoader = new THREE.TextureLoader();
  const t = _texLoader.load(path, () => {
    if (R3.ready && roomStudio().view === '3d') { R3.dirty = true; startLoop3D(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb && THREE.sRGBEncoding != null) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = R3.maxAniso || 4;
  pbrCache.set(name, t);
  return t;
}
function pbrMaps() {
  if (pbrCache.size) return true;
  if (!window.THREE || !THREE.TextureLoader) return false;
  try {
    pbrSet('marbleNor', PBR_DIR + 'marble_nor_gl.jpg', false);
    pbrSet('plasterNor', PBR_DIR + 'plastered_wall_nor_gl.jpg', false);
    return true;
  } catch (e) { return false; }
}
function envLoad() {
  if (R3.envReady || !R3.scene || typeof THREE.RGBELoader === 'undefined') return;
  new THREE.RGBELoader().load(PBR_DIR + 'studio_small_08_1k.hdr', hdr => {
    try {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pm = R3.pmrem || new THREE.PMREMGenerator(R3.renderer);
      R3.pmrem = pm;
      const rt = pm.fromEquirectangular(hdr);
      R3.envBg = rt.texture;
      R3.scene.environment = R3.envBg;
      R3.envReady = true;
      applyLights();
      startLoop3D();
      hdr.dispose();
    } catch (e) { /* HDRI اختیاری است — بدون آن صحنه کار می‌کند */ }
  });
}

/* پوستهٔ آپارتمان (GLB) — فقط وقتی ابعاد کاربر به یک اتاق واقعی نزدیک است */
let _aptScene = null, _aptBusy = false, _aptGen = 0;
function aptFit(W, L) {
  const mx = Math.max(W, L), mn = Math.min(W, L);
  return mx >= 1.8 && mx <= 9 && mn >= 1.2;
}
function disposeModel(root) {
  if (!root) return;
  root.traverse(o => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m && m.dispose) m.dispose(); });
    }
  });
}
function aptLoad(W, L) {
  if (!aptFit(W, L) || _aptBusy || typeof THREE.GLTFLoader === 'undefined') return;
  _aptBusy = true;
  const gen = _aptGen;
  new THREE.GLTFLoader().load('assets/models/architecture.glb', gltf => {
    _aptBusy = false;
    if (gen !== _aptGen || !R3.scene || !roomStudio().env3d) { disposeModel(gltf && gltf.scene); return; }
    try {
      _aptScene = gltf.scene;
      /* مقیاس ۰٫۶ تا پیرامونِ کاربر بماند، کف مدل روی زمین بنشیند */
      const s = 0.6;
      _aptScene.scale.setScalar(s);
      _aptScene.position.set(-2.4 * s, 0.03 * s, 1.5 * s);
      _aptScene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      R3.scene.add(_aptScene);
      startLoop3D();
    } catch (e) { _aptScene = null; }
  }, undefined, () => { _aptBusy = false; });
}
function clearApt() {
  _aptGen++;
  _aptBusy = false;
  if (!_aptScene) return;
  R3.scene.remove(_aptScene);
  disposeModel(_aptScene);
  _aptScene = null;
}

/* نورمال‌مپ ترکیبی: میکرو-بافت سنگ/گچ + شیار بندکشی با دیوارهٔ گرد (عمق واقعی) */
function makeDetailNormal(pre, tileWcm, tileHcm, wCm, hCm, groutCm, offSel, sxCm, syCm) {
  const sc = 1024 / Math.max(wCm, hCm, 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(64, Math.round(wCm * sc)); cv.height = Math.max(64, Math.round(hCm * sc));
  const g = cv.getContext('2d');
  g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, cv.width, cv.height);
  const src = pbrCache.get(pre + 'Nor');
  if (src && src.image && src.image.width) {
    const repX = Math.max(1, Math.round(wCm / (tileWcm || 60)));
    const repY = Math.max(1, Math.round(hCm / (tileHcm || tileWcm || 60)));
    const tw0 = cv.width / repX, th0 = cv.height / repY;
    g.globalAlpha = 0.8;
    for (let y = 0; y < repY; y++) for (let x = 0; x < repX; x++) g.drawImage(src.image, x * tw0, y * th0, tw0 + 0.5, th0 + 0.5);
    g.globalAlpha = 1;
  }
  const gw = Math.max(2, (groutCm || 0.2) * sc * 2);
  const offStr = String(offSel);
  const tw = (offStr === 'rot' ? (tileHcm || tileWcm || 60) : (tileWcm || 60)) * sc;
  const th = (offStr === 'rot' ? (tileWcm || 60) : (tileHcm || tileWcm || 60)) * sc;
  const px = tw + (groutCm || 0) * sc, py = th + (groutCm || 0) * sc;
  if (px > 0 && py > 0) {
    const sx0 = (sxCm || 0) * sc, sy0 = (syCm || 0) * sc;
    const seamV = (x, y0, y1) => {
      g.lineWidth = gw; g.strokeStyle = 'rgb(128,128,210)';
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
      g.lineWidth = Math.max(1, gw * 0.5);
      g.strokeStyle = 'rgb(228,128,255)'; g.beginPath(); g.moveTo(x - gw * 0.6, y0); g.lineTo(x - gw * 0.6, y1); g.stroke();
      g.strokeStyle = 'rgb(28,128,255)'; g.beginPath(); g.moveTo(x + gw * 0.6, y0); g.lineTo(x + gw * 0.6, y1); g.stroke();
    };
    const seamH = (y, x0 = 0, x1 = cv.width) => {
      g.lineWidth = gw; g.strokeStyle = 'rgb(128,128,210)';
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
      g.lineWidth = Math.max(1, gw * 0.5);
      g.strokeStyle = 'rgb(228,128,255)'; g.beginPath(); g.moveTo(x0, y - gw * 0.6); g.lineTo(x1, y - gw * 0.6); g.stroke();
      g.strokeStyle = 'rgb(28,128,255)'; g.beginPath(); g.moveTo(x0, y + gw * 0.6); g.lineTo(x1, y + gw * 0.6); g.stroke();
    };
    if (offStr === 'herr') {
      forEachHerringbone({ x: 0, y: 0, w: wCm, h: hCm }, { w: tileWcm || 60, h: tileHcm || tileWcm || 60 }, groutCm || 0, sxCm || 0, syCm || 0, 2500, cell => {
        const x0 = cell.x * sc, y0 = cell.y * sc, x1 = (cell.x + cell.w) * sc, y1 = (cell.y + cell.h) * sc;
        seamH(y0, Math.max(0, x0), Math.min(cv.width, x1));
        seamV(x0, Math.max(0, y0), Math.min(cv.height, y1));
      });
    } else {
      const r0 = Math.floor(-sy0 / py) - 1, r1 = Math.ceil((cv.height - sy0) / py) + 1;
      let n = 0;
      for (let r = r0; r <= r1 && n < 2000; r++) {
        const y0 = r * py + sy0;
        const y1 = Math.min(cv.height, y0 + py);
        if (y0 > 0 && y0 < cv.height) seamH(y0);
        const shift = rowShiftFor(r, px, offStr);
        const c0 = Math.floor((-shift - sx0) / px) - 1, c1 = Math.ceil((cv.width - shift - sx0) / px) + 1;
        for (let c = c0; c <= c1 && n < 2000; c++) {
          const x = c * px + shift + sx0;
          if (x > 0 && x < cv.width) { seamV(x, Math.max(0, y0), Math.max(0, y1)); n++; }
        }
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = R3.maxAniso || 4;
  return t;
}

/* پرست‌های نور: روز / عصر / شب */
function applyLights() {
  if (!R3.ready || !R3.scene) return;
  const m = R3.light || 'day';
  if (R3.amb) {
    R3.amb.intensity = m === 'night' ? 0.34 : m === 'evening' ? 0.5 : 0.68;
    R3.amb.color.set(m === 'evening' ? 0xffd9b0 : m === 'night' ? 0xbfc8ff : 0xfff6ea);
  }
  if (R3.d1) {
    R3.d1.intensity = m === 'night' ? 0.28 : m === 'evening' ? 0.9 : 0.72;
    R3.d1.color.set(m === 'evening' ? 0xffb066 : m === 'night' ? 0xafc4ff : 0xfff2e0);
    R3.d1.position.set(m === 'evening' ? 11 : 6, m === 'evening' ? 6 : 14, m === 'evening' ? 13 : 9);
  }
  if (R3.d2) R3.d2.intensity = m === 'night' ? 0.34 : 0.22;
  if (R3.renderer) R3.renderer.toneMappingExposure = m === 'night' ? 0.82 : m === 'evening' ? 1.0 : 1.05;
  if (m === 'day' && R3.winOn && R3.envBg) R3.scene.background = R3.envBg;
  else R3.scene.background = new THREE.Color(m === 'night' ? 0x1a1614 : m === 'evening' ? 0xf3e2cf : 0xefe9dc);
}

/* دیوار پشت با پنجرهٔ واقعی (سوراخ + قاب + شیشه) */
function normaliseWallUV(geo, W, wallH) {
  const pos = geo.attributes.position;
  if (!pos) return;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + W / 2) / W;
    uv[i * 2 + 1] = pos.getY(i) / wallH;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function addWindowWall(W, wallH, L, matPlain) {
  const winW = Math.min(1.6, W * 0.5), winH = Math.min(1.25, wallH - 1.4), sill = Math.max(0.8, wallH * 0.35);
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, wallH); shape.lineTo(-W / 2, wallH); shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-winW / 2, sill); hole.lineTo(winW / 2, sill); hole.lineTo(winW / 2, sill + winH); hole.lineTo(-winW / 2, sill + winH); hole.closePath();
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  normaliseWallUV(geo, W, wallH);
  const m = new THREE.Mesh(geo, matPlain);
  m.position.set(0, 0, -L / 2 - 0.12);
  m.castShadow = true; m.receiveShadow = true;
  R3.scene.add(m); R3.meshes.push(m);
  const fm = new THREE.MeshLambertMaterial({ color: 0xf2ede2 });
  const fr = (w, h, x, y) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), fm);
    b.position.set(x, y, -L / 2 - 0.06); b.castShadow = true;
    R3.scene.add(b); R3.meshes.push(b);
  };
  fr(winW + 0.12, 0.06, 0, sill - 0.03); fr(winW + 0.12, 0.06, 0, sill + winH + 0.03);
  fr(0.06, winH + 0.12, -winW / 2 - 0.03, sill + winH / 2); fr(0.06, winH + 0.12, winW / 2 + 0.03, sill + winH / 2);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH),
    new THREE.MeshPhysicalMaterial({ color: 0xdfe9f2, transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0, envMapIntensity: 1.6, side: THREE.DoubleSide }));
  glass.position.set(0, sill + winH / 2, -L / 2 - 0.05);
  R3.scene.add(glass); R3.meshes.push(glass);
}

/* مبلمان مقیاس (GLB سنتتیک CC) */
let _furnScene = null, _furnBusy = false, _furnGen = 0;
function furnLoad(W, L) {
  if (!roomStudio().furn || _furnBusy || typeof THREE.GLTFLoader === 'undefined') return;
  if (Math.min(W, L) < 2.0) return;
  _furnBusy = true;
  const gen = _furnGen;
  new THREE.GLTFLoader().load('assets/models/furniture_living_room.glb', g => {
    _furnBusy = false;
    if (gen !== _furnGen || !R3.scene || !roomStudio().furn) { disposeModel(g && g.scene); return; }
    try {
      _furnScene = g.scene;
      const box = new THREE.Box3().setFromObject(_furnScene);
      const size = box.getSize(new THREE.Vector3());
      const k = 1.7 / Math.max(size.x, size.z, 0.01);
      _furnScene.scale.setScalar(k);
      _furnScene.position.set(-W / 2 + 1.0, 0, -L / 2 + 1.0);
      _furnScene.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(m => { if (m && m.color && m.color.getHex() === 0xffffff) m.color.set(0xd9cfbf); });
      });
      R3.scene.add(_furnScene);
      startLoop3D();
    } catch (e) { _furnScene = null; }
  }, undefined, () => { _furnBusy = false; });
}
function clearFurn() {
  _furnGen++;
  _furnBusy = false;
  if (!_furnScene) return;
  R3.scene.remove(_furnScene);
  disposeModel(_furnScene);
  _furnScene = null;
}


function ensure3D() {
  if (R3.ready) return true;
  if (R3.failed) return false;
  if (typeof THREE === 'undefined') {
    // موتور هنوز لود نشده — شروع بارگذاری تنبل (نه شکست دائمی)
    if (!R3.loading) {
      R3.loading = true;
      show3DLoader(true);
      loadThreeDeps().then(ok => {
        R3.loading = false;
        show3DLoader(false);
        if (!ok) {
          R3.failed = true;
          toast('بارگذاری موتور سه‌بعدی ممکن نشد — اینترنت را بررسی کنید');
          scheduleRender();
          return;
        }
        scheduleRender(); // ادامهٔ رندر سه‌بعدی با موتور تازه‌بارگذاری‌شده
      });
    }
    return false;
  }
  const cv = $('#cv3d');
  try {
    R3.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (e) { R3.failed = true; return false; }
  R3.maxAniso = R3.renderer.capabilities.getMaxAnisotropy() || 4;
  /* v2.21: سقف pixelRatio بر اساس اندازهٔ واقعی صفحه.
   * روی گوشی ۳۶۰px، نسبت ۲ یعنی ۱٫۴۴ میلیون پیکسل برای بومی که ۳۶۰px
   * دیده می‌شود — ۴ برابر کار GPU بدون هیچ سود دیداری. */
  R3.renderer.setPixelRatio(R3.pixelRatioFor(window.innerWidth));
  if (THREE.sRGBEncoding != null) R3.renderer.outputEncoding = THREE.sRGBEncoding;
  R3.renderer.shadowMap.enabled = true;
  R3.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (THREE.ACESFilmicToneMapping != null) { R3.renderer.toneMapping = THREE.ACESFilmicToneMapping; R3.renderer.toneMappingExposure = 1.05; }
  R3.scene = new THREE.Scene();
  R3.cam = new THREE.PerspectiveCamera(52, 1.4, 0.05, 300);
  R3.amb = new THREE.AmbientLight(0xfff6ea, 0.68); R3.scene.add(R3.amb);
  const d1 = R3.d1 = new THREE.DirectionalLight(0xfff2e0, 0.72);
  d1.position.set(6, 14, 9); d1.castShadow = true;
  d1.shadow.mapSize.set(1024, 1024);
  d1.shadow.camera.left = -8; d1.shadow.camera.right = 8;
  d1.shadow.camera.top = 8; d1.shadow.camera.bottom = -8;
  d1.shadow.camera.near = 1; d1.shadow.camera.far = 40;
  d1.shadow.bias = -0.0006;
  R3.scene.add(d1);
  const d2 = R3.d2 = new THREE.DirectionalLight(0xdfe9ff, 0.22); d2.position.set(-9, 7, -7); R3.scene.add(d2);
  envLoad();
  bind3DControls(cv);
  R3.ready = true;
  applyLights();
  return true;
}

function clear3D() {
  if (!R3.scene) return;
  const keep = new Set(Array.from(pbrCache.values()));
  R3.meshes.forEach(m => {
    R3.scene.remove(m);
    if (m.geometry) m.geometry.dispose();
    const ms = Array.isArray(m.material) ? m.material : [m.material];
    ms.forEach(mt => {
      if (!mt) return;
      ['map', 'normalMap', 'roughnessMap', 'aoMap'].forEach(k => {
        const t = mt[k];
        if (t && !keep.has(t)) t.dispose();
      });
      mt.dispose();
    });
  });
  R3.meshes = [];
  clearApt();
  clearFurn();
}

function applyCamPreset(mode) {
  R3.mode = mode;
  const D = R3.dims;
  if (mode === 'eye') { R3.phi = 1.32; R3.dist = D.maxD * 1.55; R3.target = { x: 0, y: 1.25, z: 0 }; }
  else if (mode === 'top') { R3.phi = 0.12; R3.dist = D.maxD * 1.9; R3.target = { x: 0, y: 0, z: 0 }; }
  else { R3.phi = 1.02; R3.dist = D.maxD * 2.05; R3.target = { x: 0, y: D.wallH * 0.3, z: 0 }; }
  update3DCam();
}
function update3DCam() {
  if (!R3.cam) return;
  const D = R3.dims, c = R3.cur;
  R3.dist = r3clamp(R3.dist, D.maxD * 0.3, D.maxD * 7);
  R3.phi = r3clamp(R3.phi, 0.1, 1.52);
  const k = 0.14; /* میرایی نرم دوربین — حرکت مخملی */
  c.theta += (R3.theta - c.theta) * k;
  c.phi += (R3.phi - c.phi) * k;
  c.dist += (R3.dist - c.dist) * k;
  c.x += (R3.target.x - c.x) * k;
  c.y += (R3.target.y - c.y) * k;
  c.z += (R3.target.z - c.z) * k;
  const sp = Math.sin(c.phi);
  R3.cam.position.set(
    c.x + c.dist * sp * Math.sin(c.theta),
    c.y + c.dist * Math.cos(c.phi),
    c.z + c.dist * sp * Math.cos(c.theta));
  R3.cam.lookAt(c.x, c.y, c.z);
}

function buildRoom3D() {
  if (!ensure3D()) return false;
  clear3D();
  const s = roomStudio(), ty = curType();
  const Wcm = clamp(+$('#rmW').value || 300, 50, 3000);
  const Lcm = clamp(+$('#rmL').value || 300, 50, 3000);
  const wallHcm = clamp(+$('#rmWallH').value || 240, 100, 400);
  const groutCm = (+$('#rmGrout').value || 0) / 10;
  const W = Wcm / 100, L = Lcm / 100, wallH = wallHcm / 100;
  R3.dims = { W, L, wallH, maxD: Math.max(W, L) };
  let pending = false;

  /* کف:_slab_ با ضخامت، سطحِ بوافتردار */
  const ft = tileById(db.selRoom);
  if (ft) {
    let t = ft, offPct = offFloor(), img = tileImage(ft);
    if (!img || img.complete === false) pending = true;
    if (String(offFloor()) === 'rot') {
      const rot = rotatedTileImage(ft);
      if (rot) { img = rot; t = { w: ft.h, h: ft.w, base: ft.base, groutColor: ft.groutColor }; offPct = 0; }
    }
    if (img && img.complete !== false && (img.naturalWidth || img.width)) {
      const floorOpt = { startX: s.startX || 0, startY: s.startY || 0, openings: s.openings };
      const tex = cachedTex('floor', t, Wcm, Lcm, offPct, groutCm, img, floorOpt);
      const side = new THREE.MeshLambertMaterial({ color: 0x57504a });
      let top;
      if (pbrMaps()) {
        const pol = clamp((+($('#rmPolish') || { value: 65 }).value) / 100, 0, 1);
        top = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.62 - 0.3 * pol, metalness: 0.04,
          envMapIntensity: 0.9 + 0.6 * pol, clearcoat: pol * 0.9, clearcoatRoughness: 0.1 + 0.25 * (1 - pol) });
        const dn = makeDetailNormal('marble', t.w || 60, t.h || t.w || 60, Wcm, Lcm, groutCm, offPct, s.startX, s.startY);
        top.normalMap = dn; top.normalScale = new THREE.Vector2(0.9, 0.9);
      } else {
        top = new THREE.MeshPhongMaterial({ map: tex, shininess: 45, specular: 0x3a342c });
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.07, L), [side, side, top, side, side, side]);
      mesh.position.y = -0.035;
      mesh.castShadow = true; mesh.receiveShadow = true;
      R3.scene.add(mesh); R3.meshes.push(mesh);
    }
  }

  /* دیوارها: چهار صفحه با نرمال رو به داخل — دیوارهای نزدیک خودبه‌خود پشت‌صحنه‌اند */
  if (ty.wall) {
    const add = (geo, mat, x, z, ry) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, wallH / 2, z); m.rotation.y = ry;
      m.castShadow = true; m.receiveShadow = true;
      R3.scene.add(m); R3.meshes.push(m);
    };
    let ok = false;
    /* هر دیوار بافت کاشی خودش را دارد (یک‌تکه یا دو رنگ بالا/پایین) */
    const split = !!s.wallSplit && wallHcm >= 80 && !!wallTopTile();
    const splitHcm = split ? clamp(+s.wallSplitH || 120, 30, wallHcm - 30) : wallHcm;
    const topT = split ? wallTopTile() : null;
    const topImg = topT ? tileImage(topT) : null;
    if (topT && (!topImg || topImg.complete === false)) pending = true;
    const texFor = (slot, gwCm, ghCm) => {
      const t = wallTile(slot); if (!t) return null;
      const img = tileImage(t);
      if (!img || img.complete === false) { pending = true; return null; }
      if (!(img.naturalWidth || img.width)) return null;
      if (split && topT && topImg && topImg.complete !== false && (topImg.naturalWidth || topImg.width)) {
        return { t, tex: cachedWallTex(t, topT, gwCm, ghCm, splitHcm, offWall(), groutCm, img, topImg) };
      }
      return { t, tex: cachedTex('wall', t, gwCm, ghCm, offWall(), groutCm, img) };
    };
    if (WALL_SLOTS.some(x => wallTile(x.id))) {
      const b = texFor('back', Wcm, wallHcm);
      const f = texFor('front', Wcm, wallHcm);
      const l = texFor('left', Lcm, wallHcm);
      const r = texFor('right', Lcm, wallHcm);
      const wallMat = (t, tex, gwCm, ghCm) => {
        if (!pbrMaps()) return new THREE.MeshLambertMaterial({ map: tex });
        const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.7 });
        const dn = makeDetailNormal('plaster', t.w || 60, t.h || t.w || 60, gwCm, ghCm, groutCm, offWall());
        m.normalMap = dn; m.normalScale = new THREE.Vector2(0.8, 0.8);
        return m;
      };
      const wallAdd = (o, gw, gh, gwCm, ghCm, x, z, ry) => {
        if (!o) return false;
        add(new THREE.PlaneGeometry(gw, gh), wallMat(o.t, o.tex, gwCm, ghCm), x, z, ry);
        return true;
      };
      R3.winOn = W >= 2.4 && wallH >= 2.2 && !!b;
      if (R3.winOn) {
        addWindowWall(W, wallH, L, wallMat(b.t, b.tex, Wcm, wallHcm));
      } else {
        wallAdd(b, W, wallH, Wcm, wallHcm, 0, -L / 2, 0);
      }
      wallAdd(f, W, wallH, Wcm, wallHcm, 0, L / 2, Math.PI);
      wallAdd(l, L, wallH, Lcm, wallHcm, -W / 2, 0, Math.PI / 2);
      wallAdd(r, L, wallH, Lcm, wallHcm, W / 2, 0, -Math.PI / 2);
      ok = true;
    }
    if (!ok) {
      const pm = () => new THREE.MeshLambertMaterial({ color: 0xefe9dc });
      add(new THREE.PlaneGeometry(W, wallH), pm(), 0, -L / 2, 0);
      add(new THREE.PlaneGeometry(W, wallH), pm(), 0, L / 2, Math.PI);
      add(new THREE.PlaneGeometry(L, wallH), pm(), -W / 2, 0, Math.PI / 2);
      add(new THREE.PlaneGeometry(L, wallH), pm(), W / 2, 0, -Math.PI / 2);
    }
  }

  /* زمین زیر فضا */
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(W, L) * 5, 48),
    new THREE.MeshLambertMaterial({ color: 0xd8d0be }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08;
  ground.receiveShadow = true;
  R3.scene.add(ground); R3.meshes.push(ground);

  /* پوستهٔ آپارتمان واقعی (GLB) — با سوییچ کاربر (پیش‌فرض خاموش) */
  if (roomStudio().env3d) aptLoad(W, L);
  furnLoad(W, L);

  applyLights();
  applyCamPreset(R3.mode);
  size3D();
  if (pending) R3.dirty = true; /* بعد از بارگذاری تصویر کاشی، دوباره ساخته می‌شود */
  return true;
}

function size3D() {
  if (!R3.ready) return;
  const wrap = $('#cv3dWrap');
  const w = Math.max(200, wrap.clientWidth || 300);
  const h = Math.round(r3clamp(w * 0.86, 260, 540));
  /* v2.21: اگر اندازه عوض نشده، دوباره resize نکن.
   * هر setSize درخت renderer را از نو می‌سازد و بافت‌ها را بی‌دلیل
   * بارگذاری می‌کند — یکی از منابع کندی هنگام چرخش صفحه. */
  if (R3._lastW === w && R3._lastH === h) return;
  R3._lastW = w; R3._lastH = h;
  $('#cv3d').style.height = h + 'px';
  R3.renderer.setPixelRatio(pixelRatioFor(w));
  R3.renderer.setSize(w, h, false);
  R3.cam.aspect = w / h;
  R3.cam.updateProjectionMatrix();
}

function bind3DControls(cv) {
  const ptrs = new Map();
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    R3.dragging = true;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; R3.pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    startLoop3D();
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      R3.theta -= dx * 0.0075;
      R3.phi = r3clamp(R3.phi - dy * 0.006, 0.1, 1.52);
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (R3.pinch > 0 && d > 0) R3.dist = r3clamp(R3.dist * (R3.pinch / d), R3.dims.maxD * 0.3, R3.dims.maxD * 7);
      R3.pinch = d;
    }
    startLoop3D();
  });
  const up = e => { ptrs.delete(e.pointerId); if (!ptrs.size) R3.dragging = false; R3.pinch = 0; startLoop3D(); };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    R3.dist = r3clamp(R3.dist * (1 + e.deltaY * 0.0012), R3.dims.maxD * 0.3, R3.dims.maxD * 7);
    startLoop3D();
  }, { passive: false });
}

function camMoving3D() {
  const c = R3.cur;
  return Math.abs(R3.theta - c.theta) > 1e-4 ||
    Math.abs(R3.phi - c.phi) > 1e-4 ||
    Math.abs(R3.dist - c.dist) > 1e-3 ||
    Math.abs(R3.target.x - c.x) > 1e-3 ||
    Math.abs(R3.target.y - c.y) > 1e-3 ||
    Math.abs(R3.target.z - c.z) > 1e-3;
}

function loop3D() {
  R3.raf = 0;
  const act = document.querySelector('.tab.active');
  if (!act || act.id !== 'tab-room' || roomStudio().view !== '3d' || !R3.ready) return;
  if (R3.dirty) {
    R3.dirty = false;
    buildRoom3D();
  }
  if (R3.spin && !R3.dragging) R3.theta += 0.0045;
  update3DCam();
  R3.renderer.render(R3.scene, R3.cam);
  if (R3.dirty || R3.dragging || R3.spin || camMoving3D()) {
    R3.raf = requestAnimationFrame(loop3D);
  }
}
function startLoop3D() { if (!R3.raf) R3.raf = requestAnimationFrame(loop3D); }
function stopLoop3D() { if (R3.raf) { cancelAnimationFrame(R3.raf); R3.raf = 0; } }

function hide3D() {
  const wrap = $('#cv3dWrap');
  if (wrap && !wrap.hidden) {
    wrap.hidden = true;
    R3.entered = false;
    $('#cvRoom').style.display = '';
    stopLoop3D();
  }
}

function render3D(st) {
  if (R3.failed) { if (st) renderFloorView(st); return; }
  const wrap = $('#cv3dWrap'), cv = $('#cvRoom');
  if (!ensure3D()) {
    if (R3.loading) {
      // موتور در حال بارگذاری است — کاور لودینگ را نشان بده
      wrap.hidden = false;
      cv.style.display = 'none';
      show3DLoader(true);
      return;
    }
    R3.failed = true;
    show3DLoader(false);
    wrap.hidden = true; cv.style.display = '';
    toast('نمایش سه‌بعدی روی این دستگاه پشتیبانی نمی‌شود');
    if (st) renderFloorView(st);
    return;
  }
  show3DLoader(false);
  if (!R3.entered) {
    R3.entered = true;
    wrap.hidden = false; cv.style.display = 'none';
    size3D();
    R3.dirty = true;
    /* ورود سینمایی دوربین */
    R3.cur.theta = R3.theta - 1.25;
    R3.cur.phi = Math.max(0.12, R3.phi - 0.55);
    R3.cur.dist = R3.dist * 1.65;
  }
  startLoop3D();
}

function capture3DCanvas() {
  if (!R3.failed && (R3.ready || ensure3D())) {
    try {
      const w = 1200, h = 840;
      if (!R3.meshes.length || R3.dirty) {
        buildRoom3D();
        R3.dirty = false;
      }
      R3.renderer.setSize(w, h, false);
      R3.cam.aspect = w / h;
      R3.cam.updateProjectionMatrix();
      Object.assign(R3.cur, { theta: R3.theta, phi: R3.phi, dist: R3.dist, x: R3.target.x, y: R3.target.y, z: R3.target.z });
      update3DCam();
      R3.renderer.render(R3.scene, R3.cam);
      const out = document.createElement('canvas');
      out.width = w; out.height = h;
      out.getContext('2d').drawImage(R3.renderer.domElement, 0, 0, w, h);
      if (roomStudio().view === '3d') size3D();
      return out;
    } catch (e) { return null; }
  }
  return null;
}

document.addEventListener('DOMContentLoaded', init);