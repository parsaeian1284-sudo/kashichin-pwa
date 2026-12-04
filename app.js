/* ===== کاشی‌چین v1.0 — استودیوی زندهٔ چیدمان کاشی =====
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

/* ---------- کاتالوگ تأمین‌کننده‌ها (گهرفام، حافظ، ستاره، امین، …) ---------- */
async function mergeCatalog() {
  try {
    const res = await fetch('tiles/catalog.json', { cache: 'no-store' });
    if (!res.ok) return 0;
    const cat = await res.json();
    if (!cat || !Array.isArray(cat.tiles)) return 0;
    db.catalogRemoved = db.catalogRemoved || [];
    const have = new Map((db.tiles || []).map(t => [t.id, t]));
    let added = 0, synced = 0;
    cat.tiles.forEach(ct => {
      if (!ct || !ct.id || db.catalogRemoved.includes(ct.id)) return;
      const ex = have.get(ct.id);
      if (ex) {
        // همگام‌سازی فیلدهای کاتالوگ (اصلاح ابعاد/کارتن در نسخه‌های قدیمی) — کاشی‌های کاتالوگ دستی ویرایش نمی‌شوند
        let ch = false;
        ['w', 'h', 'perBox', 'boxM2', 'grout', 'groutColor', 'name', 'brand'].forEach(k => {
          if (ct[k] !== undefined && ex[k] !== ct[k]) { ex[k] = ct[k]; ch = true; }
        });
        if (ct.img && !ex.img) { ex.img = ct.img; ch = true; }
        if (ch) synced++;
        return;
      }
      const t = Object.assign({ grout: 2, groutColor: '#d8d2c4' }, ct);
      if (!t.img) delete t.img;
      db.tiles.push(t);
      added++;
    });
    if (cat.version && db.catalogVersion !== cat.version) db.catalogVersion = cat.version;
    if (added || synced) saveDb();
    if (synced) toast(fa(synced) + ' کاشی کاتالوگ همگام‌سازی شد (ابعاد/کارتن اصلاح‌شده)');
    return added;
  } catch (e) { return 0; }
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

  const offFrac = (o.offsetPct || 0) / 100;
  const r0 = Math.floor(world.y / pitchY) - 1, r1 = Math.ceil((world.y + world.h) / pitchY) + 1;
  const maxCells = 6000;
  let drawn = 0;
  for (let r = r0; r <= r1 && drawn < maxCells; r++) {
    const y = r * pitchY;
    const shift = ((r % 2) + 2) % 2 === 1 ? offFrac * pitchX : 0;
    const c0 = Math.floor((world.x - shift) / pitchX) - 1;
    const c1 = Math.ceil((world.x + world.w - shift) / pitchX) + 1;
    for (let c = c0; c <= c1 && drawn < maxCells; c++) {
      const x = c * pitchX + shift;
      const ix0 = Math.max(x, world.x), ix1 = Math.min(x + tw, world.x + world.w);
      const iy0 = Math.max(y, world.y), iy1 = Math.min(y + th, world.y + world.h);
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      drawn++;
      const dx = cm2px(ix0), dy = cm2py(iy0), dw = (ix1 - ix0) * scale, dh = (iy1 - iy0) * scale;
      if (img && img.complete && img.naturalWidth) {
        const sx = (ix0 - x) / tw * img.naturalWidth;
        const sy = (iy0 - y) / th * img.naturalHeight;
        const sw = (ix1 - ix0) / tw * img.naturalWidth;
        const sh = (iy1 - iy0) / th * img.naturalHeight;
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = o.fallbackColor || '#cfc8ba';
        ctx.fillRect(dx, dy, dw, dh);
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
    offsetPct: +$('#pvOffset').value || 0,
    dprEff: geo.dpr,
    fallbackColor: tile.base || '#cfc8ba',
  });
}

function roomNumbers() {
  const W = clamp(+$('#rmW').value || 300, 50, 3000);
  const L = clamp(+$('#rmL').value || 300, 50, 3000);
  return { W, L };
}

function statsFor(tile, W, L, offVal, waste, groutMmOverride) {
  if (!tile) return null;
  const tw = tile.w, th = tile.h;
  const grout = (groutMmOverride === undefined ? (+$('#rmGrout').value || 0) : (+groutMmOverride || 0)) / 10;
  const offSel = String(offVal);
  const rot90 = offSel === 'rot';
  const twr = rot90 ? th : tw, thr = rot90 ? tw : th;
  const pitchX = twr + grout, pitchY = thr + grout;
  const offFrac = rot90 ? 0 : ((parseFloat(offVal) || 0) / 100);
  const rows = Math.ceil(L / pitchY);
  const colsEst = Math.ceil(W / pitchX) + 2;
  let cells = 0, cuts = 0;
  const tileArea = tw * th;
  if (rows * colsEst > 60000) {
    cells = Math.round(W * L / (pitchX * pitchY));
    cuts = Math.round(cells * 0.2);
  } else for (let r = 0; r < rows; r++) {
    const y = r * pitchY;
    if (y >= L) break;
    const shift = ((r % 2) + 2) % 2 === 1 ? offFrac * pitchX : 0;
    for (let c = -1; c <= colsEst; c++) {
      const x = c * pitchX + shift;
      const ix0 = Math.max(x, 0), ix1 = Math.min(x + twr, W);
      const iy0 = Math.max(y, 0), iy1 = Math.min(y + thr, L);
      if (ix1 <= ix0 + 0.01 || iy1 <= iy0 + 0.01) continue;
      cells++;
      const area = (ix1 - ix0) * (iy1 - iy0);
      if (area < tileArea * 0.985) cuts++;
    }
  }
  const m2 = W * L / 10000;
  const need = Math.ceil(cells * (1 + (waste || 0) / 100));
  let boxes;
  if (tile.perBox > 0) boxes = Math.ceil(need / tile.perBox);
  else boxes = Math.ceil(need * tileArea / 10000 / (tile.boxM2 || 1.44));
  return { W, L, m2, tiles: cells, cuts, boxes, waste: waste || 0, tile, rot90, offSel };
}
function computeStats() {
  const { W, L } = roomNumbers();
  return statsFor(tileById(db.selRoom), W, L, offFloor(), +$('#rmWaste').value || 0);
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
    const per = WALL_SLOTS.map(x => {
      const t = wallTile(x.id);
      const span = x.span === 'L' ? st.L : st.W;
      return { x, t, st: t ? statsFor(t, span, wallH, offWall(), waste) : null };
    });
    const tot = { m2: 0, tiles: 0, boxes: 0, cuts: 0, waste };
    per.forEach(p => { if (p.st) { tot.m2 += p.st.m2; tot.tiles += p.st.tiles; tot.boxes += p.st.boxes; tot.cuts += p.st.cuts; } });
    html = '<div class="stat-group-h">کف</div>' + floorCards(st) +
           '<div class="stat-group-h">دیوارها — جمع هر ۴ دیوار</div>' + floorCards(tot) +
           '<div class="wall-lines">' + per.map(p =>
             `<div class="wall-line"><span>${p.x.name}</span><b>${p.t ? (p.t.name || 'بی‌نام') : '—'}</b>` +
             `<i>${p.st ? fa(Math.round(p.st.boxes)) + ' کارتن' : '—'}</i></div>`).join('') + '</div>';
  } else {
    html = floorCards(st);
  }
  $('#rmStats').innerHTML = html;
}
function floorCards(st) {
  return stat(fmt(st.m2) + ' م²', 'متراژ') +
    stat(fmt(st.tiles, 0), 'کاشی لازم (تقریبی)') +
    stat(fmt(st.boxes, 0), `کارتن (با ${fa(st.waste)}٪ پرت)`, true) +
    stat(fmt(st.cuts, 0), 'کاشی برش‌خور');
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
    offsetPct: st.rot90 ? 0 : (parseFloat(st.offSel) || 0),
    rot90: st.rot90,
    grid: $('#rmGrid').checked,
    dprEff: geo.dpr,
    fallbackColor: tile.base || '#cfc8ba',
  });
}
function stat(v, k, gold) { return `<div class="stat"><div class="v${gold ? ' gold' : ''}">${v}</div><div class="k">${k}</div></div>`; }

/* ---------- خروجی عکس ---------- */
async function shareOrDownload(blob, name) {
  if (!blob) { toast('ساخت عکس ناموفق بود'); return; }
  const file = new File([blob], name, { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'کاشی‌چین' });
      return;
    }
  } catch (e) {}
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('عکس ذخیره شد 📷');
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
      offsetPct: +$('#pvOffset').value || 0,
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
    offsetPct: st.rot90 ? 0 : (parseFloat(st.offSel) || 0),
    rot90: st.rot90, grid: $('#rmGrid').checked,
    dprEff: 2, fallbackColor: st.tile.base || '#cfc8ba',
  };
  const pxW = 1400;
  const off = document.createElement('canvas');
  off.width = pxW; off.height = Math.round(pxW * world.h / world.w);
  drawScene(off.getContext('2d'), off.width, off.height, world, opts);
  off.toBlob(b => shareOrDownload(b, 'چیدمان-' + st.W + 'x' + st.L + '.png'), 'image/png');
}

/* ---------- متن مشتری ---------- */
const OFFSET_LABEL = { '0': 'راسته', '25': 'یک‌چهارم', '33': 'یک‌سوم', '50': 'نیم‌برش (آجری)', 'rot': 'چرخیده ۹۰ درجه' };
function customerText() {
  const s = roomStudio(); const ty = curType();
  const st = computeStats();
  if (!st) return '';
  const t = st.tile;
  const lines = [
    '🏡 چیدمان کاشی — کاشی‌چین',
    `فضا: ${ty.name}`,
    `ابعاد: ${fa(st.W)}×${fa(st.L)} سانتی‌متر (${fmt(st.m2)} متر مربع)`,
    `کاشی کف: ${t.name} — ${fa(t.w)}×${fa(t.h)}`,
    `چیدمان کف: ${OFFSET_LABEL[offFloor()] || 'معمولی'}`,
    `بندکشی: ${fa($('#rmGrout').value)} میلی‌متر`,
    '—',
    `کف: ${fmt(st.tiles, 0)} کاشی ≈ ${fmt(st.boxes, 0)} کارتن (${fmt(st.cuts, 0)} برش‌خور)`,
  ];
  if (ty.wall) {
    const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
    const waste = +$('#rmWaste').value || 0;
    const per = WALL_SLOTS.map(x => {
      const t = wallTile(x.id);
      const span = x.span === 'L' ? st.L : st.W;
      return { x, t, st: t ? statsFor(t, span, wallH, offWall(), waste) : null };
    }).filter(p => p.t && p.st);
    if (per.length) {
      const wTiles = per.reduce((a, p) => a + p.st.tiles, 0);
      const wBoxes = per.reduce((a, p) => a + p.st.boxes, 0);
      const wCuts = per.reduce((a, p) => a + p.st.cuts, 0);
      lines.push(`چیدمان دیوار: ${OFFSET_LABEL[offWall()] || 'معمولی'} (ارتفاع ${fa(wallH)} سانتی‌متر)`);
      per.forEach(p => lines.push(
        `— ${p.x.name}: ${p.t.name} ${fa(p.t.w)}×${fa(p.t.h)} ≈ ${fmt(p.st.boxes, 0)} کارتن`));
      lines.push(
        `دیوارها جمع: ${fmt(wTiles, 0)} کاشی ≈ ${fmt(wBoxes, 0)} کارتن (${fmt(wCuts, 0)} برش)`,
        `جمع کارتن: ${fmt(st.boxes + wBoxes, 0)} کارتن (با ${fa(st.waste)}٪ پرت)`,
      );
    }
  }
  return lines.join('\n');
}

/* ---------- گالری کاشی‌ها ---------- */
const BRAND_ORDER = ['گهرفام', 'حافظ', 'ستاره میبد', 'امین'];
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
  if (row) {
    row.innerHTML = '';
    if (brands.length > 1) {
      if (['همه'].concat(brands).indexOf(db.ui.brandFilter) < 0) db.ui.brandFilter = 'همه';
      ['همه'].concat(brands).forEach(b => {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'chip' + ((db.ui.brandFilter || 'همه') === b ? ' on' : '');
        c.textContent = b;
        c.onclick = () => { db.ui.brandFilter = b; saveDb(); renderTiles(); };
        row.appendChild(c);
      });
      row.hidden = false;
    } else row.hidden = true;
  }
  const filter = db.ui.brandFilter || 'همه';
  const list = (db.tiles || []).filter(t => filter === 'همه' || (t.brand || 'سایر') === filter);
  list.forEach(t => {
    const card = document.createElement('div');
    card.className = 'tile-card';
    card.innerHTML =
      `<img class="thumb" src="${tileImgSrc(t)}" alt="" loading="lazy">` +
      (t.brand ? `<span class="brandtag">${t.brand}</span>` : '') +
      `<span class="use">${fa(t.w)}×${fa(t.h)}</span>` +
      `<div class="meta"><b>${t.name || 'بی‌نام'}</b><span>هر کارتن ≈ ${fmt(t.boxM2 || 0, 2)} متر مربع</span></div>`;
    card.onclick = () => openTileModal(t.id);
    grid.appendChild(card);
  });
  $('#tileCount').textContent = db.tiles.length
    ? fa(db.tiles.length) + ' کاشی' + (filter !== 'همه' ? ' — ' + fa(list.length) + ' نمایشی' : '')
    : '';
  fillSelects();
}
function fillSelects() {
  if (!db.tiles.some(t => t.id === db.selPreview)) db.selPreview = db.tiles[0] ? db.tiles[0].id : null;
  if (!db.tiles.some(t => t.id === db.selRoom)) db.selRoom = db.tiles[0] ? db.tiles[0].id : null;
  const opt = t => `<option value="${t.id}">${t.name || 'بی‌نام'} — ${fa(t.w)}×${fa(t.h)}</option>`;
  let opts;
  if (db.tiles.some(t => t.brand)) {
    const byB = {};
    db.tiles.forEach(t => { const b = t.brand || 'سایر'; (byB[b] = byB[b] || []).push(t); });
    opts = Object.keys(byB).map(b => `<optgroup label="${b}">` + byB[b].map(opt).join('') + '</optgroup>').join('');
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
  { img: 'tiles/img/ali/g10.jpg', title: 'سنگ مرمر کلاکاتا',  sub: 'حمام روشن با دیوار شیاردار و نور مخفی' },
  { img: 'tiles/img/ali/g19.jpg', title: 'سنگ تیرهٔ دیزاین',   sub: 'فضای دراماتیک با آینهٔ گرد و کف طوسی' },
  { img: 'tiles/img/ali/g26.jpg', title: 'کف سنگ مشکی',       sub: 'رگه‌های سفید براق — مناسب کفپذیرایی لوکس' },
  { img: 'tiles/img/ali/g03.jpg', title: 'طوسی بتنی مات',     sub: 'سبک مینیمال و خنثی' },
  { img: 'tiles/img/ali/g05.jpg', title: 'مرمر سفید براق',    sub: 'نشیست با میز گرد و صندلی چرم' },
  { img: 'tiles/img/ali/g21.jpg', title: 'بژ روشن و دلباز',    sub: 'نور طبیعی و کف براق' },
  { img: 'tiles/img/ali/g01.jpg', title: 'خاکستری مدرن',      sub: 'کف بزرگ‌فرمت با مبلمان خنثی' },
  { img: 'tiles/img/ali/g13.jpg', title: 'گرم و طبیعی',       sub: 'ترکیب چوب و سنگ کرم' },
  { img: 'tiles/img/ali/g22.jpg', title: 'سفید و آبی فیروزه‌ای', sub: 'پذیرایی روشن با لهجهٔ رنگی' },
  { img: 'tiles/img/ali/g04.jpg', title: 'کرم و rattan',      sub: 'فضای آرام با بافت طبیعی' },
  { img: 'tiles/img/ali/g24.jpg', title: 'سبز و سنگ',         sub: 'حمام باغی با دیوار سنگی روشن' },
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
      <img loading="lazy" src="${sp.img}" alt="${sp.title}">
      <span class="sp-meta"><b>${sp.title}</b><i>${sp.sub}</i></span>
    </button>`).join('');
  const cnt = $('#spCount');
  if (cnt) cnt.textContent = fa(SPACES.length) + ' فضای آماده';
  grid.querySelectorAll('.sp-card').forEach(b => b.onclick = () => openSpaceAt(+b.dataset.sp));
}
function bindSpaceLb() {
  const lb = $('#spaceLb');
  if (!lb) return;
  lb.addEventListener('click', e => { if (e.target.id === 'spaceLb') return closeSpace(); });
  const prev = $('#spPrev'), next = $('#spNext');
  if (prev) prev.onclick = () => openSpaceAt((_spOpen - 1 + SPACES.length) % SPACES.length);
  if (next) next.onclick = () => openSpaceAt((_spOpen + 1) % SPACES.length);
}

/* ---------- تب‌ها ---------- */
function switchTab(name) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  $$('.tb').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  window.scrollTo({ top: 0 });
  requestAnimationFrame(renderAll);
}

/* ---------- راه‌اندازی ---------- */
function init() {
  db = loadDb();
  if (!db) { db = { tiles: [], ui: { groutColor: '#d8d2c4' } }; seedTiles(); saveDb(); }
  db.ui = db.ui || { groutColor: '#d8d2c4' };

  renderTiles();
  initRoomStudio();
  mergeCatalog().then(n => {
    if (n > 0) { renderTiles(); scheduleRender(); toast(fa(n) + ' کاشی تازه از کاتالوگ اضافه شد ✨'); }
  });

  // تب‌ها
  $$('.tb').forEach(b => b.onclick = () => switchTab(b.dataset.tab));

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
      toast('کاشی اضافه شد ✨');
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
  ['#rmW', '#rmL', '#rmTile', '#rmOffset', '#rmWaste', '#rmGrid'].forEach(sel => {
    $(sel).addEventListener('input', () => { $('#rmWasteVal') && ($('#rmWasteVal').textContent = fa($('#rmWaste').value)); scheduleRender(); });
    $(sel).addEventListener('change', () => { if (sel === '#rmTile') { db.selRoom = $(sel).value; saveDb(); } scheduleRender(); });
  });
  $('#rmGrout').oninput = e => { $('#rmGroutVal').textContent = fa(e.target.value); scheduleRender(); };
  $('#rmWaste').oninput = e => { $('#rmWasteVal').textContent = fa(e.target.value); scheduleRender(); };
  $('#rmExport').onclick = () => exportScene('room');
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
    try { await navigator.clipboard.writeText(txt); toast('متن کپی شد 📋'); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('متن کپی شد 📋'); } catch (e2) { toast('کپی ناموفق بود'); }
      ta.remove();
    }
  };

  // تنظیمات
  $('#btnSettings').onclick = () => $('#aboutModal').classList.add('show');
  // شماره واتساپ انبار برای استعلام (v2.9)
  const abWa = $('#abWa');
  if (abWa) {
    try { abWa.value = localStorage.getItem('kcShopWa_v1') || ''; } catch (e) {}
    abWa.onchange = () => {
      try { localStorage.setItem('kcShopWa_v1', abWa.value.trim()); toast('شماره واتساپ ذخیره شد'); } catch (e) {}
    };
  }

  // حالت روز/شب (v2.2) — با ذخیرهٔ ماندگار در localStorage
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const syncThemeMeta = () => { if (metaTheme) metaTheme.setAttribute('content', document.documentElement.classList.contains('dark') ? '#161210' : '#f4f2ed'); };
  syncThemeMeta();
  $('#btnTheme').onclick = () => {
    const dark = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('kcDark', dark ? '1' : '0'); } catch (e) {}
    syncThemeMeta();
    toast(dark ? 'حالت شب 🌙' : 'حالت روز ☀️');
  };
  $('#abClose').onclick = () => $('#aboutModal').classList.remove('show');
  $('#aboutModal').addEventListener('click', e => { if (e.target.id === 'aboutModal') $('#aboutModal').classList.remove('show'); });
  $('#abExport').onclick = () => {
    const blob = new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'kashichin-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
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
        db = d; db.ui = db.ui || { groutColor: '#d8d2c4' };
        imgCache.clear();
        saveDb(); renderTiles(); scheduleRender();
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
    db = { tiles: [], ui: { groutColor: '#d8d2c4' } };
    seedTiles(); saveDb();
    imgCache.clear(); renderTiles(); scheduleRender();
    $('#aboutModal').classList.remove('show');
    toast('داده‌ها پاک و نمونه‌ها ساخته شدند');
  };

  // رندر اولیه
  window.addEventListener('resize', scheduleRender);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleRender);
  requestAnimationFrame(() => { renderAll(); });

  // سرویس‌ورکر
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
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
  return s;
}
function curType() { return ROOM_TYPES.find(t => t.id === roomStudio().type) || ROOM_TYPES[3]; }
function offFloor() { const v = roomStudio().offF; return v == null ? 50 : v; }
function offWall() { const v = roomStudio().offW; return v == null ? 33 : v; }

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
  $('#rmW').value = ty.defW; $('#rmL').value = ty.defL;
  if (ty.wall) $('#rmWallH').value = ty.defWallH || 240;
  $('#rmGrout').value = tpl.grout; $('#rmGroutVal').textContent = fa(tpl.grout);
  $('#rmWaste').value = 10; $('#rmWasteVal').textContent = '۱۰';
  saveDb(); renderRoomStudio(); fillSelects(); scheduleRender();
}

function slotChip(slot, label, tile) {
  return `<button type="button" class="slot-chip" data-slot="${slot}"><img src="${tileImgSrc(tile)}" alt=""><span><span class="lb">${label}:</span> ${tile.name || 'بی‌نام'}</span></button>`;
}

function renderRoomStudio() {
  const s = roomStudio(); const ty = curType();
  $('#roomTypes').innerHTML = ROOM_TYPES.map(t =>
    `<button type="button" class="type-chip${t.id === ty.id ? ' active' : ''}" data-t="${t.id}">${t.name}</button>`).join('');
  $('#tplRow').innerHTML = ty.tpls.map((tp, i) => {
    const f = genCached(tp.floor);
    const w = (ty.wall && tp.wall) ? genCached(tp.wall) : null;
    return `<button type="button" class="tpl-card${i === s.tpl ? ' active' : ''}" data-i="${i}">` +
      `<span class="thumbs"><img src="${f}" alt="">` + (w ? `<img src="${w}" alt="">` : '') + `</span>` +
      `<b>${tp.name}</b><span class="sz">${fa(tp.floor.w)}×${fa(tp.floor.h)}${w ? ' + دیوار' : ''}</span></button>`;
  }).join('');
  const ft = tileById(db.selRoom);
  let slots = '';
  if (ft) slots += slotChip('floor', 'کف', ft);
  if (ty.wall) WALL_SLOTS.forEach(x => {
    const t = wallTile(x.id);
    if (t) slots += slotChip('wall:' + x.id, x.short, t);
  });
  $('#slotRow').innerHTML = slots;
  const frow = $('#wallFaceRow');
  if (frow) {
    const show = !!ty.wall && s.view === 'wall';
    frow.hidden = !show;
    if (show) {
      if (!WALL_SLOTS.some(x => x.id === s.wallFocus)) s.wallFocus = 'back';
      frow.innerHTML = WALL_SLOTS.map(x => {
        const t = wallTile(x.id);
        return `<button type="button" class="wall-face-chip${x.id === s.wallFocus ? ' active' : ''}" data-w="${x.id}">${x.short}${t ? ' · ' + (t.name || 'بی‌نام') : ''}</button>`;
      }).join('');
    }
  }
  $('#wallHField').hidden = !ty.wall;
  $('#viewToggle').style.display = 'flex';
  $$('#viewToggle .seg[data-view="wall"]').forEach(b => { b.style.display = ty.wall ? '' : 'none'; });
  if (!ty.wall && s.view === 'wall') s.view = 'floor';
  $$('#viewToggle .seg').forEach(b => b.classList.toggle('active', b.dataset.view === s.view));
  $('#rmOffset').value = String(s.view === 'wall' ? offWall() : offFloor());
}

function openPicker(slot) {
  const s = roomStudio();
  const isWall = String(slot).indexOf('wall:') === 0;
  const wid = isWall ? String(slot).slice(5) : null;
  const wname = isWall ? wallSlot(wid).name : '';
  $('#pickTitle').textContent = isWall ? 'کاشی ' + wname + ' را انتخاب کنید' : 'کاشی کف را انتخاب کنید';
  const cur = isWall ? (wallTile(wid) || {}).id : db.selRoom;
  $('#pickGrid').innerHTML = db.tiles.map(t =>
    `<button type="button" class="pick-card${t.id === cur ? ' active' : ''}" data-id="${t.id}"><img src="${tileImgSrc(t)}" alt="" loading="lazy"><span>${t.brand ? t.brand + ' · ' : ''}${t.name || 'بی‌نام'} — ${fa(t.w)}×${fa(t.h)}</span></button>`).join('');
  const closePick = () => $('#pickModal').classList.remove('show');
  const done = msg => { closePick(); renderRoomStudio(); fillSelects(); scheduleRender(); toast(msg); };
  /* کف: با یک کلیک اعمال می‌شود (رفتار قبلی) — دیوار: انتخاب ثم «اعمال» */
  let picked = cur;
  const cards = $$('#pickGrid .pick-card');
  cards.forEach(b => b.onclick = () => {
    if (!isWall) { db.selRoom = b.dataset.id; saveDb(); done('کاشی کف جایگزین شد'); return; }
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
  const W = clamp(+$('#rmW').value || 300, 50, 3000);
  const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
  const m = 30, band = 16;
  return { W, wallH, band, m, world: { x: -m, y: -m, w: W + m * 2, h: wallH + band + m * 2 } };
}
function drawTilesRect(g, X, Y, scale, rect, tile, img, grout, offPct, fallback, groutColor) {
  g.save();
  g.beginPath(); g.rect(X(rect.x), Y(rect.y), rect.w * scale, rect.h * scale); g.clip();
  g.fillStyle = groutColor || '#d8d2c4';
  g.fillRect(X(rect.x), Y(rect.y), rect.w * scale, rect.h * scale);
  const tw = tile.w, th = tile.h;
  const px = tw + grout, py = th + grout;
  if (px <= 0 || py <= 0) { g.restore(); return; }
  const shift = ((parseFloat(offPct) || 0) / 100) * px;
  const r0 = Math.floor(rect.y / py) - 1, r1 = Math.ceil((rect.y + rect.h) / py) + 1;
  const c0 = Math.floor((rect.x - shift) / px) - 1, c1 = Math.ceil((rect.x + rect.w - shift) / px) + 1;
  let n = 0;
  for (let r = r0; r <= r1 && n < 6000; r++) {
    const y = r * py;
    const sh = ((r % 2) + 2) % 2 === 1 ? shift : 0;
    for (let c = c0; c <= c1 && n < 6000; c++) {
      const x = c * px + sh;
      const ix0 = Math.max(x, rect.x), ix1 = Math.min(x + tw, rect.x + rect.w);
      const iy0 = Math.max(y, rect.y), iy1 = Math.min(y + th, rect.y + rect.h);
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      n++;
      const dx = X(ix0), dy = Y(iy0), dw = (ix1 - ix0) * scale, dh = (iy1 - iy0) * scale;
      const iw = (img && (img.naturalWidth || img.width)) || 0;
      const ih = (img && (img.naturalHeight || img.height)) || 0;
      if (iw && ih && img.complete !== false) {
        const sx = (ix0 - x) / tw * iw, sy = (iy0 - y) / th * ih;
        const sw = (ix1 - ix0) / tw * iw, shh = (iy1 - iy0) / th * ih;
        g.drawImage(img, sx, sy, sw, shh, dx, dy, dw, dh);
      } else { g.fillStyle = fallback || '#cfc8ba'; g.fillRect(dx, dy, dw, dh); }
    }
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
  const wt = wallTile(focus), ft = tileById(db.selRoom);
  g.fillStyle = '#f1ece1'; g.fillRect(0, 0, pxW, pxH);
  const grout = (+$('#rmGrout').value || 0) / 10;
  if (wt) {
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
  g.fillText(wallSlot(focus).name + ' — ' + fa(W) + ' × ' + fa(wallH) + ' سانتی‌متر', X(W / 2), Y(0) - 8 * dprEff);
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
  const s = roomStudio();
  $('#rmPolish').value = s.polish != null ? s.polish : 65;
  $('#rmPolishVal').textContent = fa($('#rmPolish').value);
  $('#furn3d').classList.toggle('on', !!s.furn);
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
  });
  $('#env3dBtn').onclick = () => {
    s.env3d = !s.env3d;
    $('#env3dBtn').classList.toggle('on', !!s.env3d);
    saveDb();
    R3.dirty = true;
    toast(s.env3d ? 'پوستهٔ آپارتمان واقعی روشن شد' : 'پوستهٔ آپارتمان خاموش شد');
  };
  $$('#hud3 .chip3[data-light]').forEach(b => b.onclick = () => {
    R3.light = b.dataset.light;
    $$('#hud3 .chip3[data-light]').forEach(x => x.classList.toggle('active', x === b));
    applyLights(); R3.dirty = true;
  });
  $('#furn3d').onclick = () => {
    s.furn = !s.furn;
    $('#furn3d').classList.toggle('on', !!s.furn);
    saveDb(); R3.dirty = true;
    toast(s.furn ? 'مبلمان مقیاس اضافه شد' : 'مبلمان حذف شد');
  };
  $('#rmPolish').addEventListener('input', e => { $('#rmPolishVal').textContent = fa(+e.target.value); });
  $('#rmPolish').addEventListener('change', e => { s.polish = +e.target.value; saveDb(); R3.dirty = true; });
  $('#spin3d').onclick = () => {
    R3.spin = !R3.spin;
    $('#spin3d').textContent = R3.spin ? 'چرخش خودکار ✓' : 'چرخش خودکار';
    $('#spin3d').classList.toggle('on', R3.spin);
  };
  window.addEventListener('resize', () => {
    const act = document.querySelector('.tab.active');
    if (act && act.id === 'tab-room' && roomStudio().view === '3d' && R3.ready) size3D();
  });
  $('#rmWallH').addEventListener('input', scheduleRender);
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

/* ========== v1.2: نمای سه‌بعدی زنده ========== */
const R3 = {
  ready: false, failed: false, renderer: null, scene: null, cam: null,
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
function surfaceCanvas(t, wCm, hCm, offPct, groutCm, img) {
  const sc = 1280 / Math.max(wCm, hCm, 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(32, Math.round(wCm * sc));
  cv.height = Math.max(32, Math.round(hCm * sc));
  const g = cv.getContext('2d');
  const gc = groutShade(t.groutColor);
  g.fillStyle = gc;
  g.fillRect(0, 0, cv.width, cv.height);
  drawTilesRect(g, v => v * sc, v => v * sc, sc, { x: 0, y: 0, w: wCm, h: hCm }, t, img, groutCm, offPct, t.base, gc);
  return cv;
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
  const t = _texLoader.load(path);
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
    pbrSet('marbleDiff', PBR_DIR + 'marble_diff.jpg', true);
    pbrSet('marbleNor', PBR_DIR + 'marble_nor_gl.jpg', false);
    pbrSet('marbleRough', PBR_DIR + 'marble_rough.jpg', false);
    pbrSet('marbleAO', PBR_DIR + 'marble_ao.jpg', false);
    pbrSet('plasterDiff', PBR_DIR + 'plastered_wall_diff.jpg', true);
    pbrSet('plasterNor', PBR_DIR + 'plastered_wall_nor_gl.jpg', false);
    pbrSet('plasterRough', PBR_DIR + 'plastered_wall_rough.jpg', false);
    pbrSet('plasterAO', PBR_DIR + 'plastered_wall_ao.jpg', false);
    return true;
  } catch (e) { return false; }
}
function cloneRepeat(name, rx, ry) {
  const src = pbrCache.get(name); if (!src) return null;
  const t = src.clone(); t.needsUpdate = true;
  t.repeat.set(rx, ry || rx);
  return t;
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
      if (!R3.scene.background) R3.scene.background = new THREE.Color(0xefe9dc);
      R3.envReady = true;
      if (R3.winOn) R3.scene.background = R3.envBg;
      hdr.dispose();
    } catch (e) { /* HDRI اختیاری است — بدون آن صحنه کار می‌کند */ }
  });
}

/* پوستهٔ آپارتمان (GLB) — فقط وقتی ابعاد کاربر به یک اتاق واقعی نزدیک است */
let _aptScene = null, _aptBusy = false;
function aptFit(W, L) {
  const mx = Math.max(W, L), mn = Math.min(W, L);
  return mx >= 1.8 && mx <= 9 && mn >= 1.2;
}
function aptLoad(W, L) {
  if (!aptFit(W, L) || _aptBusy || typeof THREE.GLTFLoader === 'undefined') return;
  _aptBusy = true;
  new THREE.GLTFLoader().load('assets/models/architecture.glb', gltf => {
    try {
      _aptScene = gltf.scene;
      /* مقیاس ۰٫۶ تا پیرامونِ کاربر بماند، کف مدل روی زمین ourselves بنشیند (y از -1.3 به 0) */
      const s = 0.6;
      _aptScene.scale.setScalar(s);
      /* کف مدل روی سطح کاشی کاربر (y≈0) می‌نشیند و اتاق کاربر در مرکز پلان قرار می‌گیرد */
      _aptScene.position.set(-2.4 * s, 0.03 * s, 1.5 * s);
      _aptScene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      R3.scene.add(_aptScene);
    } catch (e) { _aptScene = null; }
    _aptBusy = false;
  }, undefined, () => { _aptBusy = false; });
}
function clearApt() {
  if (!_aptScene) return;
  R3.scene.remove(_aptScene);
  _aptScene.traverse(o => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m && m.dispose) m.dispose(); });
    }
  });
  _aptScene = null;
}

/* متریال PBR برای کف/دیوار با تکسچر چیدنِ کاشی روی آن */
function pbrSurfaceMat(kind, tileCm, tex, sizeCm) {
  const pre = kind === 'plaster' ? 'plaster' : 'marble';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0.04 });
  m.map = tex || null;
  const rep = Math.max(1, Math.round(sizeCm / (tileCm || 60)));
  const dm = cloneRepeat(pre + 'Diff', rep), nm = cloneRepeat(pre + 'Nor', rep),
        rm = cloneRepeat(pre + 'Rough', rep);
  if (dm) m.map = tex ? tex : dm; /* تکسچر چیدمان اولویت دارد */
  if (nm) { m.normalMap = nm; m.normalScale = new THREE.Vector2(0.55, 0.55); }
  if (rm) m.roughnessMap = rm;
  return m;
}

/* نورمال‌مپ ترکیبی: میکرو-بافت سنگ/گچ + شیار بندکشی با دیوارهٔ گرد (عمق واقعی) */
function makeDetailNormal(pre, tileCm, wCm, hCm, groutCm, offPct) {
  const sc = 1024 / Math.max(wCm, hCm, 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(64, Math.round(wCm * sc)); cv.height = Math.max(64, Math.round(hCm * sc));
  const g = cv.getContext('2d');
  g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, cv.width, cv.height);
  const src = pbrCache.get(pre + 'Nor');
  if (src && src.image && src.image.width) {
    const rep = Math.max(1, Math.round(Math.max(wCm, hCm) / (tileCm || 60)));
    const tw0 = cv.width / rep, th0 = cv.height / rep;
    g.globalAlpha = 0.8;
    for (let y = 0; y < rep; y++) for (let x = 0; x < rep; x++) g.drawImage(src.image, x * tw0, y * th0, tw0 + 0.5, th0 + 0.5);
    g.globalAlpha = 1;
  }
  const gw = Math.max(2, (groutCm || 0.2) * sc * 2);
  const tw = (tileCm || 60) * sc, th = (tileCm || 60) * sc;
  const off = (typeof offPct === 'number' ? offPct / 100 : 0) * tw;
  const seamV = (x, y0, y1) => {
    g.lineWidth = gw; g.strokeStyle = 'rgb(128,128,210)';
    g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
    g.lineWidth = Math.max(1, gw * 0.5);
    g.strokeStyle = 'rgb(228,128,255)'; g.beginPath(); g.moveTo(x - gw * 0.6, y0); g.lineTo(x - gw * 0.6, y1); g.stroke();
    g.strokeStyle = 'rgb(28,128,255)'; g.beginPath(); g.moveTo(x + gw * 0.6, y0); g.lineTo(x + gw * 0.6, y1); g.stroke();
  };
  const seamH = y => {
    g.lineWidth = gw; g.strokeStyle = 'rgb(128,128,210)';
    g.beginPath(); g.moveTo(0, y); g.lineTo(cv.width, y); g.stroke();
    g.lineWidth = Math.max(1, gw * 0.5);
    g.strokeStyle = 'rgb(228,128,255)'; g.beginPath(); g.moveTo(0, y - gw * 0.6); g.lineTo(cv.width, y - gw * 0.6); g.stroke();
    g.strokeStyle = 'rgb(28,128,255)'; g.beginPath(); g.moveTo(0, y + gw * 0.6); g.lineTo(cv.width, y + gw * 0.6); g.stroke();
  };
  for (let r = 0, y0 = 0; y0 < cv.height; r++, y0 += th) {
    const y1 = Math.min(cv.height, y0 + th);
    if (y0 > 0) seamH(y0);
    const shift = (offPct === 50 && r % 2 === 1) ? tw / 2 : 0;
    for (let x = off + tw + shift; x < cv.width; x += tw) seamV(x, y0, y1);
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
  if (R3.winOn && R3.envBg) R3.scene.background = R3.envBg;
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
let _furnScene = null, _furnBusy = false;
function furnLoad(W, L) {
  if (!roomStudio().furn || _furnBusy || typeof THREE.GLTFLoader === 'undefined') return;
  if (Math.min(W, L) < 2.0) return;
  _furnBusy = true;
  new THREE.GLTFLoader().load('assets/models/furniture_living_room.glb', g => {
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
    } catch (e) { _furnScene = null; }
    _furnBusy = false;
  }, undefined, () => { _furnBusy = false; });
}
function clearFurn() {
  if (!_furnScene) return;
  R3.scene.remove(_furnScene);
  _furnScene.traverse(o => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m && m.dispose) m.dispose(); });
    }
  });
  _furnScene = null;
}


function ensure3D() {
  if (R3.ready) return true;
  if (R3.failed) return false;
  if (typeof THREE === 'undefined') { R3.failed = true; return false; }
  const cv = $('#cv3d');
  try {
    R3.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (e) { R3.failed = true; return false; }
  R3.maxAniso = R3.renderer.capabilities.getMaxAnisotropy() || 4;
  R3.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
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
  R3.meshes.forEach(m => {
    R3.scene.remove(m);
    if (m.geometry) m.geometry.dispose();
    const ms = Array.isArray(m.material) ? m.material : [m.material];
    ms.forEach(mt => { if (mt && mt.map) mt.map.dispose(); if (mt) mt.dispose(); });
  });
  R3.meshes = [];
  clearApt();
  clearFurn();
  /* تکسچرهای کلون‌شدهٔ PBR با هر بازسازی صحنه آزاد می‌شوند */
  if (pbrCache.size) {
    const keep = new Set(Array.from(pbrCache.values()));
    R3.scene.traverse(o => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => {
        if (!m) return;
        ['map', 'normalMap', 'roughnessMap', 'aoMap'].forEach(k => {
          const t = m[k];
          if (t && !keep.has(t)) t.dispose();
        });
      });
    });
  }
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
      const tex = makeTex(surfaceCanvas(t, Wcm, Lcm, offPct, groutCm, img));
      const side = new THREE.MeshLambertMaterial({ color: 0x57504a });
      let top;
      if (pbrMaps()) {
        const pol = clamp((+($('#rmPolish') || { value: 65 }).value) / 100, 0, 1);
        top = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.62 - 0.3 * pol, metalness: 0.04,
          envMapIntensity: 0.9 + 0.6 * pol, clearcoat: pol * 0.9, clearcoatRoughness: 0.1 + 0.25 * (1 - pol) });
        const dn = makeDetailNormal('marble', t.w || 60, Wcm, Lcm, groutCm, offPct);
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
    /* هر دیوار بافت کاشی خودش را دارد */
    const texFor = (slot, gwCm, ghCm) => {
      const t = wallTile(slot); if (!t) return null;
      const img = tileImage(t);
      if (!img || img.complete === false) { pending = true; return null; }
      if (!(img.naturalWidth || img.width)) return null;
      return { t, tex: makeTex(surfaceCanvas(t, gwCm, ghCm, offWall(), groutCm, img)) };
    };
    if (WALL_SLOTS.some(x => wallTile(x.id))) {
      const b = texFor('back', Wcm, wallHcm);
      const f = texFor('front', Wcm, wallHcm);
      const l = texFor('left', Lcm, wallHcm);
      const r = texFor('right', Lcm, wallHcm);
      const wallMat = (t, tex, gw, gh) => {
        if (!pbrMaps()) return new THREE.MeshLambertMaterial({ map: tex });
        const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.7 });
        const dn = makeDetailNormal('plaster', t.w || 60, gw, gh, groutCm, offWall());
        m.normalMap = dn; m.normalScale = new THREE.Vector2(0.8, 0.8);
        return m;
      };
      const wallAdd = (o, gw, gh, x, z, ry) => {
        if (!o) return false;
        add(new THREE.PlaneGeometry(gw, gh), wallMat(o.t, o.tex, gw, gh), x, z, ry);
        return true;
      };
      R3.winOn = W >= 2.4 && wallH >= 2.2 && !!b;
      if (R3.winOn) {
        addWindowWall(W, wallH, L, wallMat(b.t, b.tex, W, wallH));
      } else {
        wallAdd(b, W, wallH, 0, -L / 2, 0);
      }
      wallAdd(f, W, wallH, 0, L / 2, Math.PI);
      wallAdd(l, L, wallH, -W / 2, 0, Math.PI / 2);
      wallAdd(r, L, wallH, W / 2, 0, -Math.PI / 2);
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
  $('#cv3d').style.height = h + 'px';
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
  });
  const up = e => { ptrs.delete(e.pointerId); if (!ptrs.size) R3.dragging = false; R3.pinch = 0; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    R3.dist = r3clamp(R3.dist * (1 + e.deltaY * 0.0012), R3.dims.maxD * 0.3, R3.dims.maxD * 7);
  }, { passive: false });
}

function loop3D() {
  R3.raf = 0;
  const act = document.querySelector('.tab.active');
  if (!act || act.id !== 'tab-room' || roomStudio().view !== '3d' || !R3.ready) return;
  if (R3.dirty) { buildRoom3D(); R3.dirty = false; }
  if (R3.spin && !R3.dragging) R3.theta += 0.0045;
  update3DCam();
  R3.renderer.render(R3.scene, R3.cam);
  R3.raf = requestAnimationFrame(loop3D);
}
function startLoop3D() { if (!R3.raf) R3.raf = requestAnimationFrame(loop3D); }
function stopLoop3D() { if (R3.raf) { cancelAnimationFrame(R3.raf); R3.raf = 0; } }

function hide3D() {
  const wrap = $('#cv3dWrap');
  if (wrap && !wrap.hidden) {
    wrap.hidden = true;
    $('#cvRoom').style.display = '';
    stopLoop3D();
  }
}

function render3D(st) {
  if (R3.failed) { if (st) renderFloorView(st); return; }
  const wrap = $('#cv3dWrap'), cv = $('#cvRoom');
  if (wrap.hidden) {
    if (!ensure3D()) {
      R3.failed = true;
      toast('نمایش سه‌بعدی روی این دستگاه پشتیبانی نمی‌شود');
      if (st) renderFloorView(st);
      return;
    }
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

document.addEventListener('DOMContentLoaded', init);