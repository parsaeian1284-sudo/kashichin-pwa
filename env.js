/* env.js — محیط عکس واقعی کاشی‌چین v2.32
 * صفحهٔ اول = عکس واقعی فضا (فضاهای اجراشده ALI) تمام‌صفحه؛ عکس کاشی با
 * هموگرافی پرسپکتیو و نور/سایه/براقیتِ خودِ عکس روی کف و دیوار می‌نشیند
 * (همان موتور فضای زنده). هیچ صحنهٔ کارتونی در کار نیست.
 * MOBO با صدا طرح زیبا خلق می‌کند و روی همین عکس واقعی می‌نشاند.
 * «واقعی‌تر با AI» فقط با کلید Vercel؛ بدون کلید همه‌چیز آفلاین کار می‌کند. */
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const C = window.kcEnvCore, R = window.kcRealCore;
  if (!C || !R || !$('#envCanvas') || typeof LIVE_SPACES === 'undefined') return;
  const cv = $('#envCanvas'), ctx = cv.getContext('2d');

  const ALL_PHOTOS = Array.from({ length: 26 }, (_, i) =>
    'tiles/img/ali/spaces/g' + String(i + 1).padStart(2, '0') + '.jpg');
  const state = {
    sceneId: 'ls-living-rattan', room: 'living', layout: 'brick', grout: 2,
    cols: 5, crop: 6, rotate: 0, compare: false, split: .5,
    company: 'هلدینگ سامان', tileName: '', tileData: '', logoData: '', groutColor: '#d8d2c4', catalogId: '', catalogSize: 'all', tileW: 60, tileH: 60,
  };
  try {
    const old = JSON.parse(localStorage.getItem('kcEnv231') || '{}');
    ['company', 'tileData', 'logoData', 'tileName', 'grout', 'cols', 'crop', 'rotate', 'layout']
      .forEach(k => { if (old[k] != null) state[k] = old[k]; });
    Object.assign(state, JSON.parse(localStorage.getItem('kcEnv232') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv233') || '{}'));
  } catch (e) {}
  let texture = null, logoImg = null, aiImg = null, sceneImg = null, proposals = [], proposalIdx = 0;
  let designSeed = Date.now() % 100000;

  function save() {
    try { localStorage.setItem('kcEnv233', JSON.stringify(state)); } catch (e) {
      try { localStorage.setItem('kcEnv233', JSON.stringify({ ...state, tileData: '', logoData: '' })); } catch (_) {}
    }
  }
  function loadImg(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }
  function toastSafe(t) { if (window.toast) toast(t); }
  const fa = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);

  function scene() {
    const sp = LIVE_SPACES.find(s => s.id === state.sceneId);
    if (sp) return sp;
    // عکس گالری بدون برچسب: کفِ پایین عکس با پرسپکتیو عمومی
    return { id: state.sceneId, img: state.sceneId, title: 'عکس فضای واقعی', room: state.room,
      dims: { W: 420, L: 480, wallH: 270 },
      floor: [[0, .62], [1, .60], [1, 1], [0, 1]], maskF: null, wall: null, maskW: null };
  }

  /* بافت پیش‌فرض مرمر تا قبل از عکس کاربر هم چیدمان روی عکس واقعی دیده شود */
  function defaultTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, '#e8e2d6'); g.addColorStop(.5, '#d9d0bf'); g.addColorStop(1, '#efe9dc');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 26; i++) {
      x.strokeStyle = `rgba(${120 + rnd() * 60},${105 + rnd() * 45},${80 + rnd() * 35},${.12 + rnd() * .25})`;
      x.lineWidth = .6 + rnd() * 2.4; x.beginPath();
      let px = rnd() * 512, py = 0; x.moveTo(px, py);
      while (py < 512) { py += 28 + rnd() * 40; px += (rnd() - .5) * 90; x.lineTo(px, py); }
      x.stroke();
    }
    return c;
  }
  texture = defaultTexture();

  function tileObj(sp) {
    const cm = R.tileCm(sp.dims.W, state.cols);
    const ratio = (state.tileH || 60) / (state.tileW || 60);
    return { id: 'env-tile', w: cm, h: Math.max(15, Math.round(cm * ratio)), groutColor: state.groutColor, pattern: 'photo', base: '#cfc8ba' };
  }
  function texForLayout() {
    if (state.layout !== 'diagonal') return texture;
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    x.translate(256, 256); x.rotate(Math.PI / 4); x.scale(1.42, 1.42);
    x.drawImage(texture, -256, -256, 512, 512);
    return c;
  }
  function texLum() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const g = c.getContext('2d'); g.drawImage(texture, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data; let s = 0;
      for (let i = 0; i < d.length; i += 4) s += (d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255;
      return s / (d.length / 4);
    } catch (e) { return .6; }
  }

  async function ensureSceneImg() {
    const sp = scene();
    if (sceneImg && sceneImg._src === sp.img) return sceneImg;
    const im = await loadImg(sp.img); im._src = sp.img; sceneImg = im;
    return im;
  }

  async function draw() {
    const sp = scene();
    let img;
    try { img = await ensureSceneImg(); } catch (e) { return; }
    if (scene().id !== sp.id) return; // صحنه عوض شده
    const W = 1000, H = Math.round(W * (img.naturalHeight || 1) / (img.naturalWidth || 1));
    cv.width = W; cv.height = H;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    if (aiImg) { ctx.drawImage(aiImg, 0, 0, W, H); brandBadge(W, H); status(sp); return; }
    const rect = { x: 0, y: 0, w: W, h: H };
    const mF = lsMaskGet(sp.maskF), mW = lsMaskGet(sp.maskW);
    if (mF === 'loading' || mW === 'loading') { setTimeout(draw, 350); return; }
    LS.real = true;
    const photoSf = lsPhotoSample(img, 4, .85), photoSw = lsPhotoSample(img, 10, .40);
    const specF = lsSpecGet(sp.img, photoSf);
    const off = state.layout === 'diagonal' ? '0' : R.layoutOff(state.layout);
    const tile = tileObj(sp), tex = texForLayout(), lum = texLum();
    const splitX = state.compare ? Math.round(W * R.clampSplit(state.split)) : 0;
    if (state.compare) { ctx.save(); ctx.beginPath(); ctx.rect(splitX, 0, W - splitX, H); ctx.clip(); }
    if (sp.floor) {
      const pat = lsPattern(tile, sp.dims.W, sp.dims.L, state.grout, off, tex, 1400);
      lsQuads(sp.floor).forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv, mF, lum, photoSf, specF));
    }
    if (sp.wall) {
      const pat = lsPattern(tile, sp.dims.W, sp.dims.wallH, state.grout, off, tex, 1400);
      lsQuads(sp.wall).forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv, mW, lum, photoSw));
    }
    if (state.compare) {
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(splitX, 0); ctx.lineTo(splitX, H); ctx.stroke();
      ctx.fillStyle = '#b9974f'; ctx.beginPath(); ctx.arc(splitX, H / 2, 24, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 17px Vazirmatn, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('◀ ▶', splitX, H / 2);
      ctx.restore();
    }
    brandBadge(W, H);
    status(sp);
  }
  function status(sp) {
    const st = $('#envStatus');
    if (st) st.textContent = sp.title + ' · چیدمان ' + R.LAYOUT_FA[state.layout] +
      (state.tileName ? ' · ' + state.tileName : ' · عکس کاشی را بده تا روی همین فضا بنشیند');
  }
  function brandBadge(W, H) {
    const name = (state.company || '').trim(); if (!name && !logoImg) return;
    ctx.save();
    const bw = Math.min(W * .56, 560), bh = 76, bx = W - bw - 26, by = 24;
    ctx.fillStyle = 'rgba(10,10,12,.58)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 38); ctx.fill();
    ctx.strokeStyle = 'rgba(217,180,91,.9)'; ctx.lineWidth = 2; ctx.stroke();
    if (logoImg) {
      ctx.save(); ctx.beginPath(); ctx.arc(bx + bw - 42, by + 38, 30, 0, 7); ctx.clip();
      ctx.drawImage(logoImg, bx + bw - 72, by + 8, 60, 60); ctx.restore();
    }
    ctx.fillStyle = '#f3e5bd'; ctx.font = '700 34px Vazirmatn, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(name, bx + bw - (logoImg ? 88 : 28), by + 40);
    ctx.restore();
  }

  /* ---------- عکس کاشی / شرکت ---------- */
  async function processTile(file) {
    const url = URL.createObjectURL(file);
    const img = await loadImg(url); URL.revokeObjectURL(url);
    const r = C.cropRect(img.naturalWidth, img.naturalHeight, state.crop);
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    x.translate(256, 256); x.rotate(state.rotate * Math.PI / 180);
    x.drawImage(img, r.x, r.y, r.w, r.h, -256, -256, 512, 512);
    texture = c; aiImg = null;
    state.tileData = c.toDataURL('image/jpeg', .86);
    state.tileName = 'کاشی شما';
    save(); draw();
    toastSafe('عکس کاشی روی فضای واقعی نشست ✅');
  }
  async function processLogo(file) {
    const url = URL.createObjectURL(file);
    const img = await loadImg(url); URL.revokeObjectURL(url);
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const r = C.cropRect(img.naturalWidth, img.naturalHeight, 0);
    c.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, 256, 256);
    state.logoData = c.toDataURL('image/png');
    logoImg = await loadImg(state.logoData);
    save(); draw(); toastSafe('عکس شرکت نشست ✅');
  }
  const tileInput = $('#envTileFile'), logoInput = $('#envLogoFile');
  tileInput.addEventListener('change', () => { if (tileInput.files[0]) processTile(tileInput.files[0]).catch(() => toastSafe('عکس خوانده نشد')); tileInput.value = ''; });
  logoInput.addEventListener('change', () => { if (logoInput.files[0]) processLogo(logoInput.files[0]).catch(() => toastSafe('عکس خوانده نشد')); logoInput.value = ''; });

  function proceduralTexture(d) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d'); const pal = d.palette;
    const rnd = window.kcDesignGen.rng(d.seed);
    x.fillStyle = pal.base; x.fillRect(0, 0, 512, 512);
    if (d.texture === 'marble') {
      for (let i = 0; i < 30; i++) {
        x.strokeStyle = pal.vein; x.globalAlpha = .10 + rnd() * .3; x.lineWidth = .7 + rnd() * 2.6;
        x.beginPath(); let px = rnd() * 512, py = -10; x.moveTo(px, py);
        while (py < 522) { py += 26 + rnd() * 42; px += (rnd() - .5) * 110; x.lineTo(px, py); }
        x.stroke();
      }
    } else if (d.texture === 'zellige') {
      for (let i = 0; i < 900; i++) {
        x.globalAlpha = .05 + rnd() * .16; x.fillStyle = rnd() > .5 ? pal.vein : pal.accent;
        x.beginPath(); x.ellipse(rnd() * 512, rnd() * 512, 14 + rnd() * 60, 8 + rnd() * 34, rnd() * 3, 0, 7); x.fill();
      }
      x.globalAlpha = .18; x.strokeStyle = pal.vein; x.lineWidth = 10; x.strokeRect(5, 5, 502, 502);
    } else if (d.texture === 'terrazzo') {
      const cols = [pal.vein, pal.accent, '#ffffff', '#3a3a3a'];
      for (let i = 0; i < 420; i++) {
        x.globalAlpha = .35 + rnd() * .6; x.fillStyle = cols[Math.floor(rnd() * cols.length)];
        const px = rnd() * 512, py = rnd() * 512, r = 3 + rnd() * 17;
        x.beginPath();
        for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28 + rnd(); x.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r); }
        x.closePath(); x.fill();
      }
    } else if (d.texture === 'geometric') {
      x.globalAlpha = .9; x.strokeStyle = pal.vein; x.lineWidth = 7;
      for (let i = -2; i < 6; i++) {
        x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128 + 512, 512); x.stroke();
        x.beginPath(); x.moveTo(i * 128 + 512, 0); x.lineTo(i * 128, 512); x.stroke();
      }
      x.fillStyle = pal.accent;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        x.save(); x.translate(64 + i * 128, 64 + j * 128); x.rotate(Math.PI / 4);
        x.globalAlpha = .85; x.fillRect(-26, -26, 52, 52); x.restore();
      }
    } else { /* wood */
      for (let i = 0; i < 90; i++) {
        x.globalAlpha = .08 + rnd() * .22; x.strokeStyle = rnd() > .4 ? pal.vein : pal.accent;
        x.lineWidth = 1 + rnd() * 4; x.beginPath();
        const y0 = rnd() * 512; x.moveTo(0, y0);
        for (let px = 0; px <= 512; px += 32) x.lineTo(px, y0 + Math.sin(px / 70 + i) * 7);
        x.stroke();
      }
    }
    x.globalAlpha = 1;
    return c;
  }

  /* ---------- کاتالوگ ستاره میبد ---------- */
  const CAT = window.kcSetarehCatalog;
  function catalogTexture(item) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * item.h / item.w);
    const x = c.getContext('2d'); x.fillStyle = item.base; x.fillRect(0, 0, c.width, c.height);
    let seed = [...item.id].reduce((a, ch) => a + ch.charCodeAt(0) * 17, 7);
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 34; i++) {
      x.strokeStyle = item.vein; x.globalAlpha = .10 + rnd() * .28; x.lineWidth = .7 + rnd() * 2.6;
      x.beginPath(); let px = rnd() * c.width, py = -10; x.moveTo(px, py);
      while (py < c.height + 10) { py += 26 + rnd() * 42; px += (rnd() - .5) * 90; x.lineTo(px, py); }
      x.stroke();
    }
    x.globalAlpha = 1; return c;
  }
  async function applyCatalog(item) {
    if (!item) return null;
    state.catalogId = item.id; state.tileName = item.name + ' · ' + item.size;
    state.tileW = item.w; state.tileH = item.h; state.groutColor = '#d8d2c4'; state.cols = Math.max(3, Math.min(10, Math.round(420 / item.w))); aiImg = null;
    if (item.img) {
      try { const im = await loadImg(item.img); const c = document.createElement('canvas');
        c.width = 512; c.height = Math.round(512 * item.h / item.w);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); texture = c;
      } catch (e) { texture = catalogTexture(item); }
    } else texture = catalogTexture(item);
    state.tileData = texture.toDataURL('image/jpeg', .86);
    save(); syncCatalog(); draw();
    toastSafe(item.name + ' ' + item.size + ' روی فضای واقعی نشست ✅' + (item.img ? '' : ' (عکس کاتالوگ در راه)'));
    return item;
  }
  function syncCatalog() {
    if (!CAT) return;
    const sz = $('#envSizes'), box = $('#envCatalog'); if (!sz || !box) return;
    sz.innerHTML = ['all', ...CAT.sizes()].map(v =>
      `<button type="button" class="env-chip${state.catalogSize === v ? ' active' : ''}" data-size="${v}">${v === 'all' ? 'همه سایزها' : v.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d])}</button>`).join('');
    sz.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => { state.catalogSize = b.dataset.size; save(); syncCatalog(); }));
    box.innerHTML = CAT.bySize(state.catalogSize).map(it =>
      `<button type="button" class="env-cat${state.catalogId === it.id ? ' active' : ''}" data-id="${it.id}">
        ${it.img ? `<img src="${it.img}" alt="${it.name}" loading="lazy">` : `<span class="env-cat-sw" style="background:linear-gradient(135deg,${it.base} 55%,${it.vein})"></span>`}
        <b>${it.name}</b><small>${it.size.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d])}${it.finish ? ' · ' + it.finish : ''}${it.img ? '' : ' · عکس در راه'}</small></button>`).join('');
    box.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => applyCatalog(CAT.find(b.dataset.id))));
  }

  /* ---------- خلق طرح زیبا روی عکس واقعی ---------- */
  function applyDesign(d) {
    texture = proceduralTexture(d); aiImg = null;
    state.layout = d.layout; state.grout = d.grout; state.cols = d.cols;
    state.groutColor = d.palette.grout; state.tileName = d.title;
    state.tileData = texture.toDataURL('image/jpeg', .86);
    const room = R.SCENE_ROOM[d.scene] || 'living';
    if (scene().room !== room) {
      const sp = R.pickScene(LIVE_SPACES, room, null);
      if (sp) { state.sceneId = sp.id; state.room = sp.room; sceneImg = null; }
    }
    save(); syncChips(); draw();
    document.querySelectorAll('.env-prop').forEach((el, i) => el.classList.toggle('active', i === proposalIdx));
    const st = $('#envStatus'); if (st) st.textContent = '✨ ' + d.title + ' — ' + d.reason;
  }
  function createDesigns() {
    designSeed = (designSeed * 31 + 7919) % 100000000;
    proposals = window.kcDesignGen.generate(designSeed, state.room === 'bath' ? 'bath' : 'living', 3);
    proposalIdx = 0;
    const box = $('#envProposals');
    if (box) box.innerHTML = proposals.map((d, i) =>
      `<button type="button" class="env-prop${i === 0 ? ' active' : ''}" data-i="${i}">
         <span class="env-sw" style="background:linear-gradient(135deg,${d.palette.base} 55%,${d.palette.vein})"></span>
         <b>${d.title}</b><small>چیدمان ${d.layoutName} · ${d.reason}</small>
       </button>`).join('');
    if (box) box.querySelectorAll('.env-prop').forEach(b =>
      b.addEventListener('click', () => { proposalIdx = +b.dataset.i; applyDesign(proposals[proposalIdx]); }));
    applyDesign(proposals[0]);
    return proposals;
  }
  function nextDesign() {
    if (!proposals.length) return createDesigns();
    proposalIdx = (proposalIdx + 1) % proposals.length;
    applyDesign(proposals[proposalIdx]);
    return proposals[proposalIdx];
  }
  const designBtn = $('#envDesignBtn');
  if (designBtn) designBtn.addEventListener('click', () => { createDesigns(); toastSafe('سه طرح زیبا روی فضای واقعی ساختم ✨'); });

  /* ---------- کنترل‌ها ---------- */
  function syncChips() {
    const strip = $('#envScenes');
    if (strip) {
      strip.innerHTML = LIVE_SPACES.map(sp =>
        `<button type="button" class="env-thumb${state.sceneId === sp.id ? ' active' : ''}" data-id="${sp.id}" title="${sp.title}">
           <img src="${sp.img}" alt="${sp.title}" loading="lazy"><span>${sp.title}</span></button>`).join('') +
        ALL_PHOTOS.filter(p => !LIVE_SPACES.some(s => s.img === p)).map(p =>
          `<button type="button" class="env-thumb${state.sceneId === p ? ' active' : ''}" data-id="${p}" title="عکس فضای واقعی">
             <img src="${p}" alt="عکس فضای واقعی" loading="lazy"><span>فضای واقعی</span></button>`).join('');
      strip.querySelectorAll('.env-thumb').forEach(b => b.addEventListener('click', () => setSceneId(b.dataset.id)));
    }
    const lay = $('#envLayouts');
    if (lay) {
      lay.innerHTML = Object.entries(R.LAYOUT_FA).map(([v, label]) =>
        `<button type="button" class="env-chip${state.layout === v ? ' active' : ''}" data-v="${v}">${label}</button>`).join('');
      lay.querySelectorAll('.env-chip').forEach(b => b.addEventListener('click', () => {
        state.layout = b.dataset.v; aiImg = null; save(); syncChips(); draw();
      }));
    }
  }
  function setSceneId(id) {
    state.sceneId = id;
    const sp = LIVE_SPACES.find(s => s.id === id);
    if (sp) state.room = sp.room;
    sceneImg = null; aiImg = null; save(); syncChips(); draw();
  }
  function bindRange(id, key, fmt) {
    const el = $(id); if (!el) return;
    el.value = state[key];
    const out = $(id + 'Val'); if (out) out.textContent = fmt(state[key]);
    el.addEventListener('input', () => { state[key] = +el.value; if (out) out.textContent = fmt(state[key]); aiImg = null; save(); draw(); });
  }
  bindRange('#envGrout', 'grout', v => fa(v));
  bindRange('#envCols', 'cols', v => fa(v));
  bindRange('#envCrop', 'crop', v => fa(v) + '٪');
  bindRange('#envRotate', 'rotate', v => fa(v) + '°');
  const cmpEl = $('#envCompare');
  if (cmpEl) cmpEl.addEventListener('change', () => { state.compare = cmpEl.checked; save(); draw(); });
  const splitEl = $('#envSplit');
  if (splitEl) splitEl.addEventListener('input', () => { state.split = R.clampSplit(+splitEl.value / 100); if (!state.compare) { state.compare = true; if (cmpEl) cmpEl.checked = true; } draw(); });
  cv.addEventListener('pointerdown', e => {
    if (!state.compare) return;
    const move = ev => {
      const r = cv.getBoundingClientRect();
      state.split = R.clampSplit((ev.clientX - r.left) / r.width);
      if (splitEl) splitEl.value = Math.round(state.split * 100);
      draw();
    };
    move(e);
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); save(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  const nameEl = $('#envCompany');
  if (nameEl) { nameEl.value = state.company; nameEl.addEventListener('input', () => { state.company = nameEl.value; save(); draw(); syncBrand(); }); }
  function syncBrand() {
    const h = document.querySelector('.brand-txt h1');
    if (h && state.company.trim()) h.textContent = state.company.trim();
  }
  $('#envTileBtn').addEventListener('click', () => tileInput.click());
  $('#envLogoBtn').addEventListener('click', () => logoInput.click());
  $('#envExport').addEventListener('click', exportImage);
  $('#envAi').addEventListener('click', aiEnhance);

  async function exportImage() {
    await draw();
    const W = cv.width, H = cv.height;
    const c = document.createElement('canvas'); c.width = W; c.height = H + 110;
    const x = c.getContext('2d');
    x.drawImage(cv, 0, 0);
    x.fillStyle = '#0d0d10'; x.fillRect(0, H, W, 110);
    if (logoImg) x.drawImage(logoImg, W - 100, H + 15, 80, 80);
    x.fillStyle = '#f3e5bd'; x.font = '700 40px Vazirmatn, sans-serif'; x.textAlign = 'right';
    x.fillText(state.company || '', W - 120, H + 68);
    x.fillStyle = '#cbb98d'; x.font = '28px Vazirmatn, sans-serif'; x.textAlign = 'left';
    x.fillText(scene().title + ' · ' + R.LAYOUT_FA[state.layout], 36, H + 68);
    const a = document.createElement('a');
    a.download = 'kashichin-real.png'; a.href = c.toDataURL('image/png'); a.click();
    toastSafe('عکس فضای واقعی با اسم شرکت ذخیره شد ✅');
  }

  async function aiEnhance() {
    const btn = $('#envAi'); btn.disabled = true; btn.textContent = 'در حال واقعی‌کردن…';
    try {
      await draw();
      const body = {
        image: cv.toDataURL('image/jpeg', .82),
        tileImage: state.tileData || '',
        tileName: state.tileName, scene: state.room, layout: state.layout,
        groutMm: state.grout, gloss: .65,
        panels: { floor: state.tileName || 'ceramic tile', back: state.tileName || 'ceramic tile' },
        room: { W: 3.5, L: 4, H: 2.7 },
      };
      const r = await fetch('api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.image) {
        aiImg = await loadImg(j.image); draw();
        toastSafe('عکس واقعی AI آماده شد ✅');
      } else {
        toastSafe('AI هنوز روشن نیست؛ کلید GEMINI_API_KEY را در Vercel کاشی‌چین بگذار. چیدمان روی عکس واقعی آفلاین کامل کار می‌کند.');
      }
    } catch (e) {
      toastSafe('AI در دسترس نیست؛ چیدمان روی عکس واقعی آفلاین کامل کار می‌کند.');
    } finally { btn.disabled = false; btn.textContent = '✨ واقعی‌تر با AI'; }
  }

  /* زوم: دو انگشت = اندازهٔ کاشی */
  let pinch = 0;
  cv.addEventListener('touchmove', e => {
    if (e.touches.length !== 2) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (pinch && Math.abs(d - pinch) > 26) {
      state.groutColor = '#d8d2c4'; state.cols = Math.max(3, Math.min(10, state.cols + (d > pinch ? -1 : 1)));
      pinch = d; aiImg = null; save(); draw();
      const el = $('#envCols'); if (el) el.value = state.cols;
    } else if (!pinch) pinch = d;
  }, { passive: true });
  cv.addEventListener('touchend', () => pinch = 0);

  (async () => {
    if (state.tileData) { try { const i = await loadImg(state.tileData); const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(i, 0, 0, 512, 512); texture = c; } catch (e) {} }
    if (state.logoData) { try { logoImg = await loadImg(state.logoData); } catch (e) {} }
    if (cmpEl) cmpEl.checked = !!state.compare;
    if (splitEl) splitEl.value = Math.round(R.clampSplit(state.split) * 100);
    syncChips(); syncCatalog(); syncBrand(); draw();
  })();

  window.kcEnv = {
    state, draw,
    setScene(v) {
      const room = R.SCENE_ROOM[v] || v;
      const sp = R.pickScene(LIVE_SPACES, room, state.sceneId);
      if (sp) setSceneId(sp.id);
    },
    setLayout(v) {
      const map = { '0': 'straight', '50': 'brick', herr: 'herringbone', rot: 'diagonal', book: 'bookmatch' };
      const l = map[v] || v;
      if (R.LAYOUT_FA[l]) { state.layout = l; aiImg = null; save(); syncChips(); draw(); }
    },
    openTileUpload() { tileInput.click(); },
    openCompanyUpload() { logoInput.click(); },
    setCompany(name) { state.company = name; if (nameEl) nameEl.value = name; save(); syncBrand(); draw(); },
    exportImage, aiEnhance, createDesigns, nextDesign, applyDesign, applyCatalog, catalog: CAT,
    setCatalogSize(v) { state.catalogSize = v; save(); syncCatalog(); },
    setTileFromDataUrl(data, name) {
      return loadImg(data).then(i => {
        const c = document.createElement('canvas'); c.width = c.height = 512;
        c.getContext('2d').drawImage(i, 0, 0, 512, 512);
        texture = c; state.tileData = data; state.tileName = name || state.tileName; aiImg = null; save(); draw();
      });
    },
  };
})();
