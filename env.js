/* env.js — محیط عکس واقعی کاشی‌چین v2.38 (Gemini + Flux، نگهبان سهمیهٔ Cloudflare)
 * صفحهٔ اول = عکس واقعی فضا (فضاهای اجراشده ALI) تمام‌صفحه؛ عکس کاشی با
 * هموگرافی پرسپکتیو و نور/سایه/براقیتِ خودِ عکس روی کف و دیوار می‌نشیند
 * (همان موتور فضای زنده). هیچ صحنهٔ کارتونی در کار نیست.
 * MOBO با صدا طرح زیبا خلق می‌کند و روی همین عکس واقعی می‌نشاند.
 * «واقعی‌تر با AI» فقط با کلید Vercel؛ بدون کلید همه‌چیز آفلاین کار می‌کند. */
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const C = window.kcEnvCore, R = window.kcRealCore, DP = window.kcDesignParams, DT = window.kcDesignTools;
  const Q = window.kcCfQuota, SEM = window.kcSemantic;
  if (!C || !R || !$('#envCanvas') || typeof LIVE_SPACES === 'undefined') return;
  const cv = $('#envCanvas'), ctx = cv.getContext('2d');

  const ALL_PHOTOS = Array.from({ length: 26 }, (_, i) =>
    'tiles/img/ali/spaces/g' + String(i + 1).padStart(2, '0') + '.jpg');
  const state = {
    sceneId: 'ls-living-cream', room: 'living', layout: 'brick', grout: 2,
    cols: 5, crop: 6, rotate: 0, compare: false, split: .5,
    company: 'هلدینگ سامان', tileName: '', tileData: '', logoData: '', groutColor: '#d8d2c4', catalogId: '', catalogSize: 'all', tileW: 60, tileH: 60, surface: 'floor', decor: [], tileScale: 1, tileRot: false, design: DP ? DP.normalize(null) : {}, customImg: '', customQuad: null, cornerEdit: false, calc: { roomW: 350, roomL: 400, waste: 10, perCarton: 0 }, cmpA: 0, cmpB: 1,
  };
  try {
    const old = JSON.parse(localStorage.getItem('kcEnv231') || '{}');
    ['company', 'tileData', 'logoData', 'tileName', 'grout', 'cols', 'crop', 'rotate', 'layout']
      .forEach(k => { if (old[k] != null) state[k] = old[k]; });
    Object.assign(state, JSON.parse(localStorage.getItem('kcEnv232') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv233') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv234') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv235') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv237') || '{}')); if (DP) state.design = DP.normalize(state.design); if (!Array.isArray(state.decor)) state.decor = []; if (!localStorage.getItem('kcEnv234') && state.sceneId === 'ls-living-rattan') state.sceneId = 'ls-living-cream';
  } catch (e) {}
  let texture = null, logoImg = null, aiImg = null, sceneImg = null, proposals = [], proposalIdx = 0;
  let designSeed = Date.now() % 100000;

  function save() {
    try { localStorage.setItem('kcEnv237', JSON.stringify(state)); } catch (e) {
      try { localStorage.setItem('kcEnv237', JSON.stringify({ ...state, tileData: '', logoData: '' })); } catch (_) {}
    }
  }
  function loadImg(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }
  function toastSafe(t) { if (window.toast) toast(t); }
  const fa = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);

  /* شمارندهٔ سهمیهٔ Cloudflare روی همین گوشی (برآورد؛ عدد قطعی داشبورد است) */
  function quotaCounter() {
    try { return JSON.parse(localStorage.getItem('kcCfQuota238') || 'null'); } catch (e) { return null; }
  }
  function renderQuota() {
    const el = $('#envQuota'); if (!el || !Q) return;
    el.textContent = Q.counterTextFa(quotaCounter());
  }
  function recordQuota(feature, neurons) {
    if (!Q || !feature || !(neurons > 0)) { renderQuota(); return; }
    try {
      localStorage.setItem('kcCfQuota238',
        JSON.stringify(Q.addUsage(quotaCounter(), feature, neurons)));
    } catch (e) {}
    renderQuota();
  }
  window.kcRecordQuota = recordQuota;

  function scene() {
    if (state.sceneId === 'custom-room' && state.customImg) {
      return { id: 'custom-room', img: state.customImg, title: 'اتاق مشتری', room: state.room,
        dims: { W: (state.calc && state.calc.roomW) || 350, L: (state.calc && state.calc.roomL) || 400, wallH: 270 },
        floor: DT ? DT.normalizeQuad(state.customQuad) : [[.1,.62],[.9,.62],[1,1],[0,1]], maskF: null, wall: null, maskW: null };
    }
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
    // سایز واقعی کاشی نسبت به ابعاد واقعی اتاق — ۶۰×۱۲۰ یعنی همان
    const cm = R.tileRealCm(state.tileRot ? state.tileH : state.tileW, state.tileRot ? state.tileW : state.tileH, state.tileScale);
    return { id: 'env-tile', w: cm.w, h: cm.h, groutColor: state.groutColor, pattern: 'photo', base: '#cfc8ba' };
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
    // بوم = اندازهٔ واقعی صحنهٔ تمام‌صفحه؛ عکس با cover پرش می‌کند
    const cw = cv.clientWidth || innerWidth || 412, ch = cv.clientHeight || innerHeight || 800;
    const W = 900, H = Math.max(700, Math.min(1600, Math.round(W * ch / cw)));
    cv.width = W; cv.height = H;
    const rect = R.stageRect(img.naturalWidth, img.naturalHeight, W, H);
    ctx.clearRect(0, 0, W, H);
    const bg = R.coverRect(img.naturalWidth, img.naturalHeight, W, H, .5);
    ctx.save(); ctx.filter = 'blur(42px) brightness(.72) saturate(1.05)';
    ctx.drawImage(img, bg.x - 60, bg.y - 60, bg.w + 120, bg.h + 120); ctx.restore();
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 36;
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h); ctx.restore();
    if (aiImg) { const ar = R.coverRect(aiImg.naturalWidth, aiImg.naturalHeight, W, H, .5);
      if (state.compare) { /* قبل/بعد: چپ عکس اصلی، راست نتیجهٔ AI */
        const sx = Math.round(W * R.clampSplit(state.split));
        ctx.save(); ctx.beginPath(); ctx.rect(sx, 0, W - sx, H); ctx.clip();
        ctx.drawImage(aiImg, ar.x, ar.y, ar.w, ar.h); ctx.restore();
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); ctx.stroke();
        ctx.fillStyle = '#b9974f'; ctx.beginPath(); ctx.arc(sx, H / 2, 24, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 17px Vazirmatn, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('◀ ▶', sx, H / 2); ctx.restore();
      } else ctx.drawImage(aiImg, ar.x, ar.y, ar.w, ar.h);
      brandBadge(W, H); status(sp); return; }
    const mF = lsMaskGet(sp.maskF), mW = lsMaskGet(sp.maskW);
    if (mF === 'loading' || mW === 'loading') { setTimeout(draw, 350); return; }
    LS.real = true;
    const photoSf = lsPhotoSample(img, 4, .85), photoSw = lsPhotoSample(img, 10, .40);
    const specF = lsSpecGet(sp.img, photoSf);
    const off = state.layout === 'diagonal' ? '0' : R.layoutOff(state.layout);
    const tile = tileObj(sp), tex = texForLayout(), lum = texLum();
    const splitX = state.compare ? Math.round(W * R.clampSplit(state.split)) : 0;
    if (state.compare) { ctx.save(); ctx.beginPath(); ctx.rect(splitX, 0, W - splitX, H); ctx.clip(); }
    if (sp.floor && state.surface !== 'wall') {
      const pat = lsPattern(tile, sp.dims.W, sp.dims.L, state.grout, off, tex, 1400);
      lsQuads(sp.floor).forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv, mF, lum, photoSf, specF));
    }
    if (sp.wall && state.surface !== 'floor') {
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
    drawDecor(W, H);
    if (state.cornerEdit && state.sceneId === 'custom-room') drawCorners(rect);
    lightMood(W, H);
    brandBadge(W, H);
    status(sp);
  }
  /* حال‌وهوای نور انتخابی روی صحنهٔ آفلاین هم دیده می‌شود */
  function lightMood(W, H) {
    if (!DP) return;
    const L = DP.LIGHTING[state.design.lighting] || DP.LIGHTING.day;
    ctx.save();
    ctx.fillStyle = L.tint; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H * .42, Math.min(W, H) * .34, W / 2, H * .5, Math.max(W, H) * .78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(8,6,4,' + L.vignette + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  function status(sp) {
    const st = $('#envStatus');
    if (st) st.textContent = sp.title + ' · ' + ({floor:'کف',wall:'دیوار',both:'کف و دیوار'}[state.surface] || 'کف') + ' · چیدمان ' + R.LAYOUT_FA[state.layout] +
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


  /* ---------- دکور روی کفِ تازه: مبل، گلدون، فرش… با سایه و مقیاس پرسپکتیو ---------- */
  const DECOR_H = { sofa: .52, rug: .30, plant: 1.15, lamp: 1.9, table: .55, chair: .95 };
  function decorBox(it, W, H) {
    const w = (R.DECOR[it.type] ? R.DECOR[it.type].w : .4) * W * (it.s || 1);
    const h = w * (DECOR_H[it.type] || .6);
    return { x: it.x * W - w / 2, y: it.y * H - h, w, h };
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function grad(x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
  function contactShadow(cx, cy, w) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, .16);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    g.addColorStop(0, 'rgba(20,14,8,.42)'); g.addColorStop(.7, 'rgba(20,14,8,.20)'); g.addColorStop(1, 'rgba(20,14,8,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, w / 2, 0, 7); ctx.fill(); ctx.restore();
  }
  function fabric(x, y, w, h, seed) {
    ctx.save(); rr(x, y, w, h, Math.min(18, h / 3)); ctx.clip();
    let sd = seed; const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < w * h / 900; i++) {
      ctx.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(60,45,30,.05)';
      ctx.fillRect(x + rnd() * w, y + rnd() * h, 2.2, 1.1);
    } ctx.restore();
  }
  function drawSofa(b) {
    const { x, y, w, h } = b, u = w / 100;
    contactShadow(x + w / 2, y + h + 4 * u, w * 1.04);
    ctx.fillStyle = '#5d4632';
    [[8, 94], [88, 94]].forEach(([lx, ly]) => ctx.fillRect(x + lx * u, y + ly * u * h / w * 2, 3.4 * u, h * .10));
    // پشتی و کوسن‌ها
    ctx.fillStyle = grad(x, y, x, y + h, [[0, '#cbb99e'], [.55, '#b3a084'], [1, '#97835f']]);
    rr(x + 4 * u, y + h * .06, w - 8 * u, h * .62, 9 * u); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const cx = x + (10 + i * 27) * u;
      ctx.fillStyle = grad(cx, y, cx, y + h * .6, [[0, '#d8c8ab'], [1, '#ab9877']]);
      rr(cx, y + h * .12, 24 * u, h * .46, 6 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(90,70,45,.35)'; ctx.lineWidth = 1.4; ctx.stroke();
      fabric(cx, y + h * .12, 24 * u, h * .46, 31 + i * 7);
    }
    // نشیمن
    for (let i = 0; i < 3; i++) {
      const cx = x + (10 + i * 27) * u;
      ctx.fillStyle = grad(cx, y + h * .55, cx, y + h * .88, [[0, '#e0d1b4'], [.7, '#bfae8e'], [1, '#9a8663']]);
      rr(cx, y + h * .56, 24 * u, h * .30, 5 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(90,70,45,.30)'; ctx.stroke();
    }
    ctx.fillStyle = grad(x, y + h * .8, x, y + h, [[0, '#a8926f'], [1, '#7e6a4b']]);
    rr(x + 4 * u, y + h * .84, w - 8 * u, h * .13, 4 * u); ctx.fill();
    // دسته‌ها
    [0, 1].forEach(side => {
      const ax = side ? x + w - 11 * u : x;
      ctx.fillStyle = grad(ax, y, ax + 11 * u, y, side ? [[0, '#a8926f'], [1, '#c9b797']] : [[0, '#c9b797'], [1, '#a8926f']]);
      rr(ax, y + h * .30, 11 * u, h * .64, 5 * u); ctx.fill();
      ctx.fillStyle = 'rgba(255,246,225,.35)';
      rr(ax + 1.2 * u, y + h * .30, 8.6 * u, h * .10, 4 * u); ctx.fill();
    });
    // کوسن‌های رنگی
    [['#8a4b2f', 15, -.16], ['#27536b', 72, .14]].forEach(([c, px, rot], i) => {
      ctx.save(); ctx.translate(x + px * u, y + h * .47); ctx.rotate(rot);
      ctx.fillStyle = grad(-8 * u, -8 * u, 8 * u, 8 * u, [[0, c], [1, '#00000055']]);
      rr(-8 * u, -8 * u, 16 * u, 16 * u, 4 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,210,.5)'; ctx.lineWidth = 1.6;
      rr(-6.4 * u, -6.4 * u, 12.8 * u, 12.8 * u, 3 * u); ctx.stroke(); ctx.restore();
    });
  }
  function drawRug(b) {
    const { x, y, w, h } = b;
    const inset = w * .10;
    const poly = (k, fill) => { ctx.beginPath();
      ctx.moveTo(x + inset * k, y + h * .06 * k); ctx.lineTo(x + w - inset * k, y + h * .06 * k);
      ctx.lineTo(x + w - inset * .25 * k, y + h); ctx.lineTo(x + inset * .25 * k, y + h);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    ctx.save(); ctx.shadowColor = 'rgba(25,16,8,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    poly(1, grad(x, y, x, y + h, [[0, '#7d3b34'], [1, '#5d2a26']])); ctx.restore();
    poly(.88, '#8f4a3e'); poly(.72, '#e4d3b2'); poly(.62, '#7d3b34');
    ctx.save(); ctx.beginPath();
    ctx.moveTo(x + inset * .62, y + h * .04); ctx.lineTo(x + w - inset * .62, y + h * .04);
    ctx.lineTo(x + w - inset * .16, y + h); ctx.lineTo(x + inset * .16, y + h); ctx.closePath(); ctx.clip();
    ctx.strokeStyle = 'rgba(228,211,178,.75)'; ctx.lineWidth = Math.max(2, w * .006);
    for (let i = -4; i < 9; i++) { ctx.beginPath();
      ctx.moveTo(x + i * w / 6, y + h); ctx.lineTo(x + i * w / 6 + w * .22, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + i * w / 6, y); ctx.lineTo(x + i * w / 6 + w * .22, y + h); ctx.stroke(); }
    ctx.restore();
  }
  function drawPlant(b) {
    const { x, y, w, h } = b, cx = x + w / 2, potY = y + h * .72, potH = h * .28;
    contactShadow(cx, y + h + 3, w * .8);
    let sd = 97; const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 46; i++) {
      const a = -Math.PI / 2 + (rnd() - .5) * 1.9, len = h * (.34 + rnd() * .38);
      const ex = cx + Math.cos(a) * len * .62, ey = potY - Math.abs(Math.sin(a)) * len;
      ctx.strokeStyle = 'rgba(43,84,45,.8)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(cx, potY); ctx.quadraticCurveTo(cx + (ex - cx) * .4, potY - len * .55, ex, ey); ctx.stroke();
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a + .7);
      ctx.fillStyle = grad(0, -w * .16, 0, w * .16, [[0, '#5d9c59'], [.55, '#35703d'], [1, '#1f4d2c']]);
      ctx.beginPath(); ctx.ellipse(0, 0, w * (.10 + rnd() * .07), w * .045, 0, 0, 7); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = grad(x, potY, x + w, potY, [[0, '#a85f3d'], [.5, '#c47a4e'], [1, '#7e4227']]);
    ctx.beginPath(); ctx.moveTo(x + w * .16, potY); ctx.lineTo(x + w * .84, potY);
    ctx.lineTo(x + w * .74, y + h); ctx.lineTo(x + w * .26, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a4e30'; rr(x + w * .11, potY - potH * .16, w * .78, potH * .22, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,225,190,.28)'; ctx.fillRect(x + w * .30, potY + 4, w * .10, potH * .8);
  }
  function drawLamp(b) {
    const { x, y, w, h } = b, cx = x + w / 2;
    const glow = ctx.createRadialGradient(cx, y + h * .16, 0, cx, y + h * .16, w * 1.5);
    glow.addColorStop(0, 'rgba(255,205,110,.5)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, y + h * .16, w * 1.5, 0, 7); ctx.fill();
    contactShadow(cx, y + h + 3, w * .9);
    ctx.strokeStyle = '#3c3428'; ctx.lineWidth = Math.max(4, w * .05);
    ctx.beginPath(); ctx.moveTo(cx, y + h * .24); ctx.lineTo(cx, y + h * .97); ctx.stroke();
    ctx.fillStyle = '#2e2820'; ctx.beginPath(); ctx.ellipse(cx, y + h * .985, w * .34, w * .09, 0, 0, 7); ctx.fill();
    ctx.fillStyle = grad(x, y, x + w, y, [[0, '#e8d9b8'], [.5, '#fff3d6'], [1, '#cdb586']]);
    ctx.beginPath(); ctx.moveTo(cx - w * .30, y); ctx.lineTo(cx + w * .30, y);
    ctx.lineTo(cx + w * .46, y + h * .26); ctx.lineTo(cx - w * .46, y + h * .26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,110,60,.55)'; ctx.lineWidth = 2; ctx.stroke();
  }
  function drawTable(b) {
    const { x, y, w, h } = b, cx = x + w / 2, topY = y + h * .34;
    contactShadow(cx, y + h + 3, w * .96);
    ctx.strokeStyle = '#4a3626'; ctx.lineWidth = Math.max(5, w * .035); ctx.lineCap = 'round';
    [[-.36, -.30], [.36, .30]].forEach(([a, c]) => { ctx.beginPath();
      ctx.moveTo(cx + a * w, topY + h * .08); ctx.lineTo(cx + c * w, y + h); ctx.stroke(); });
    ctx.fillStyle = '#5d4630'; ctx.beginPath(); ctx.ellipse(cx, topY + h * .10, w / 2, h * .20, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = grad(x, topY - h * .2, x + w, topY + h * .2, [[0, '#a97c50'], [.5, '#c99a67'], [1, '#7e5a38']]);
    ctx.beginPath(); ctx.ellipse(cx, topY, w / 2, h * .21, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(80,55,30,.45)'; ctx.lineWidth = 2;
    [.72, .45].forEach(k => { ctx.beginPath(); ctx.ellipse(cx, topY, w / 2 * k, h * .21 * k, 0, 0, 7); ctx.stroke(); });
    // گلدان کوچک و کتاب روی میز
    ctx.fillStyle = '#27536b'; ctx.beginPath();
    ctx.moveTo(cx - w * .05, topY - h * .02); ctx.lineTo(cx + w * .05, topY - h * .02);
    ctx.lineTo(cx + w * .035, topY - h * .30); ctx.lineTo(cx - w * .035, topY - h * .30); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#35703d'; ctx.lineWidth = 3;
    [-.10, 0, .10].forEach(o => { ctx.beginPath(); ctx.moveTo(cx, topY - h * .28);
      ctx.quadraticCurveTo(cx + o * w, topY - h * .48, cx + o * w * 1.5, topY - h * .58); ctx.stroke(); });
    ctx.fillStyle = '#8a4b2f'; rr(cx + w * .14, topY - h * .10, w * .24, h * .09, 3); ctx.fill();
    ctx.fillStyle = '#e8dcc2'; rr(cx + w * .15, topY - h * .13, w * .22, h * .05, 2); ctx.fill();
  }
  function drawChair(b) {
    const { x, y, w, h } = b;
    contactShadow(x + w / 2, y + h + 3, w);
    ctx.strokeStyle = '#4a3626'; ctx.lineWidth = Math.max(4, w * .045); ctx.lineCap = 'round';
    [[.18, .12], [.82, .88]].forEach(([a, c]) => { ctx.beginPath();
      ctx.moveTo(x + a * w, y + h * .72); ctx.lineTo(x + c * w, y + h); ctx.stroke(); });
    ctx.fillStyle = grad(x, y, x + w, y + h, [[0, '#7d8b99'], [1, '#4e5d6b']]);
    rr(x + w * .10, y, w * .80, h * .58, w * .16); ctx.fill(); fabric(x + w * .10, y, w * .80, h * .58, 53);
    ctx.fillStyle = grad(x, y + h * .5, x, y + h * .8, [[0, '#93a5b4'], [1, '#5d6f7e']]);
    rr(x + w * .06, y + h * .52, w * .88, h * .24, w * .08); ctx.fill();
    [0, 1].forEach(side => { const ax = side ? x + w * .84 : x;
      ctx.fillStyle = '#5d6f7e'; rr(ax, y + h * .34, w * .16, h * .42, w * .07); ctx.fill(); });
    ctx.save(); ctx.translate(x + w / 2, y + h * .40); ctx.rotate(-.08);
    ctx.fillStyle = '#c9973f'; rr(-w * .17, -w * .17, w * .34, w * .34, w * .06); ctx.fill(); ctx.restore();
  }
  const DECOR_DRAW = { sofa: drawSofa, rug: drawRug, plant: drawPlant, lamp: drawLamp, table: drawTable, chair: drawChair };
  function drawDecor(W, H) {
    (state.decor || []).forEach(it => { const fn = DECOR_DRAW[it.type]; if (fn) fn(decorBox(it, W, H)); });
  }
  function addDecor(type) {
    const it = R.decorItem(type, state.decor.filter(d => d.type === type).length);
    if (!it) return null;
    state.decor.push(it); aiImg = null; save(); draw();
    toastSafe((R.DECOR[type] ? R.DECOR[type].fa : type) + ' روی کف نشست؛ با انگشت جابه‌جاش کن 🛋');
    return it;
  }
  function stageDecor() {
    state.decor = R.stagePlan(state.room); aiImg = null; save(); draw();
    toastSafe('خودم چیدم عزیزم؛ مبل و گلدون و فرش روی کف تازه نشستن ✨');
    return state.decor;
  }
  function clearDecor() { state.decor = []; aiImg = null; save(); draw(); }
  function setSurface(v) {
    if (!['floor', 'wall', 'both'].includes(v)) return;
    state.surface = v; aiImg = null; save(); syncSurface(); syncTools(); draw();
  }
  function syncSurface() {
    document.querySelectorAll('#envSurface [data-surface]').forEach(b =>
      b.classList.toggle('active', b.dataset.surface === state.surface));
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
    state.tileW = item.w; state.tileH = item.h; state.tileScale = 1; state.groutColor = '#d8d2c4'; aiImg = null;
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
    state.layout = d.layout; state.grout = d.grout; state.tileW = 60; state.tileH = 60; state.tileScale = 1;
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
  if (designBtn) designBtn.addEventListener('click', () => { createDesigns(); if (!state.decor.length) stageDecor(); toastSafe('ست آماده ساختم: طرح زیبا + دکور هماهنگ ✨'); });

  /* ---------- پارامترهای طراحی v2.36 ---------- */
  let gallery = [];
  try { gallery = JSON.parse(localStorage.getItem('kcGallery235') || '[]'); if (!Array.isArray(gallery)) gallery = []; } catch (e) {}
  function saveGallery() {
    try { localStorage.setItem('kcGallery235', JSON.stringify(gallery.slice(0, 12))); }
    catch (e) { try { localStorage.setItem('kcGallery235', JSON.stringify(gallery.slice(0, 4))); } catch (_) {} }
  }
  function syncGallery() {
    const box = $('#envGallery'); if (!box) return;
    box.innerHTML = gallery.length ? gallery.map((g, i) =>
      `<button type="button" class="env-thumb" data-g="${i}" title="${g.label || 'طرح ساخته‌شده'}">
         <img src="${g.img}" alt="${g.label || ''}"><span>${g.label || 'طرح AI'}</span></button>`).join('')
      : '<p class="env-hint">هنوز طرحی ساخته نشده؛ پارامترها را بچین و «بسازش» را بزن ✨</p>';
    syncTools();
    box.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', async () => {
      aiImg = await loadImg(gallery[+b.dataset.g].img); fadeScene(); draw();
    }));
  }
  async function addToGallery(dataUrl, label) {
    try {
      const im = await loadImg(dataUrl);
      const c = document.createElement('canvas');
      const k = Math.min(1, 720 / im.naturalWidth);
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      gallery.unshift({ img: c.toDataURL('image/jpeg', .8), label, at: Date.now() });
      gallery = gallery.slice(0, 12); saveGallery(); syncGallery();
    } catch (e) {}
  }
  function fadeScene() {
    cv.classList.remove('env-fade'); void cv.offsetWidth; cv.classList.add('env-fade');
  }
  function chipGroup(elId, table, key, render) {
    const box = $(elId); if (!box || !DP) return;
    box.innerHTML = Object.entries(table).map(([v, it]) =>
      `<button type="button" class="env-chip${state.design[key] === v ? ' active' : ''}" data-v="${v}">${render(it)}</button>`).join('');
    box.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => {
      setDesign({ [key]: b.dataset.v, preset: '' });
    }));
  }
  function syncDesign() {
    if (!DP) return;
    const pr = $('#envPresets');
    if (pr) {
      pr.innerHTML = DP.PRESETS.map(p =>
        `<button type="button" class="env-chip env-preset${state.design.preset === p.id ? ' active' : ''}" data-p="${p.id}">${p.icon} ${p.fa}</button>`).join('');
      pr.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => applyPreset(b.dataset.p)));
    }
    chipGroup('#envStyle', DP.STYLES, 'style', it => it.icon + ' ' + it.fa);
    chipGroup('#envLighting', DP.LIGHTING, 'lighting', it => it.icon + ' ' + it.fa);
    chipGroup('#envPalette', DP.PALETTES, 'palette', it =>
      `<i class="env-dot" style="background:linear-gradient(135deg,${it.sw[0]} 50%,${it.sw[1]} 50%)"></i>${it.fa}`);
    chipGroup('#envCamera', DP.CAMERAS, 'camera', it => it.icon + ' ' + it.fa);
    chipGroup('#envDensity', DP.DENSITY, 'density', it => it.fa);
    document.querySelectorAll('#envEngine [data-engine]').forEach(b =>
      b.classList.toggle('active', b.dataset.engine === state.design.engine));
    const sum = $('#envDesignSummary');
    if (sum) sum.textContent = '🎨 ' + DP.summaryFa(state.design) +
      ' — MOBO: «لوکس، نور غروب، فیروزه، بسازش»';
  }
  function setDesign(patch) {
    if (!DP) return state.design;
    const before = state.design.density;
    state.design = DP.normalize({ ...state.design, ...(patch || {}) });
    if (patch && patch.density && patch.density !== before) {
      state.decor = DP.decorFor(state.design).map(t => R.decorItem(t, 1)).filter(Boolean);
    }
    aiImg = null; save(); syncDesign(); fadeScene(); draw();
    return state.design;
  }
  function applyPreset(id) {
    if (!DP) return null;
    state.design = DP.applyPreset(id);
    state.decor = DP.decorFor(state.design).map(t => R.decorItem(t, 1)).filter(Boolean);
    aiImg = null; save(); syncDesign(); fadeScene(); draw();
    const p = DP.PRESETS.find(x => x.id === id);
    toastSafe('🎨 ' + (p ? p.fa : 'پیش‌تنظیم') + ' نشست؛ «بسازش» را بزن تا واقعی شود');
    return state.design;
  }
  document.querySelectorAll('#envEngine [data-engine]').forEach(b =>
    b.addEventListener('click', () => setDesign({ engine: b.dataset.engine })));
  const aiTop = $('#envAiTop');
  if (aiTop) aiTop.addEventListener('click', () => aiEnhance());
  const finalBtn = $('#envFinalBtn');
  if (finalBtn) finalBtn.addEventListener('click', () => aiEnhance('final'));
  async function checkAiState() {
    const el = $('#envAiState'); if (!el) return;
    try {
      const r = await fetch('api/render'); const j = await r.json().catch(() => ({}));
      if (j.configured) {
        const names = (j.chain || []).map(s => s.label + (s.role === 'decor' ? ' (دکور)' : ' (اتاق)')).join(' ← ');
        el.textContent = '✅ هوش مصنوعی روشن است: ' + names +
          (j.cloudflareConfigured ? ' — دست‌کم ۸٬۹۰۰ از ۱۰٬۰۰۰ نورون روزانه برای طراحی رزرو است.' : '');
      } else {
        el.textContent = '⚠️ کلید هوش مصنوعی هنوز نیست؛ در Vercel کاشی‌چین این‌ها را خودت بگذار: ' +
          ((j.missingEnv || ['GEMINI_API_KEY', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']).join(' و ')) +
          ' — تا آن وقت چیدمان آفلاین کامل کار می‌کند.';
      }
    } catch (e) { el.textContent = 'هوش مصنوعی در دسترس نیست؛ چیدمان آفلاین کامل کار می‌کند.'; }
    renderQuota();
  }


  /* ---------- ابزار v2.37: اتاق مشتری، مقایسه، کارتن، واتساپ، حذف پس‌زمینه ---------- */
  function drawCorners(rect) {
    const q = DT ? DT.normalizeQuad(state.customQuad) : [];
    ctx.save();
    ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 4; ctx.setLineDash([14, 10]);
    ctx.beginPath();
    q.forEach(([u, v], i) => { const x = rect.x + u * rect.w, y = rect.y + v * rect.h;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    q.forEach(([u, v], i) => {
      const x = rect.x + u * rect.w, y = rect.y + v * rect.h;
      ctx.fillStyle = '#191204'; ctx.beginPath(); ctx.arc(x, y, 26, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#f2c94c'; ctx.font = 'bold 24px Vazirmatn, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]), x, y);
    });
    ctx.restore();
  }
  async function processRoomPhoto(file) {
    const url = URL.createObjectURL(file);
    const img = await loadImg(url); URL.revokeObjectURL(url);
    const k = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
    /* پیشنهاد خودکار کف: قوی‌ترین لبهٔ افقی نیمهٔ میانی عکس */
    let quad = null, conf = 'low';
    if (DT) {
      const sw = 96, sh = Math.max(48, Math.round(96 * c.height / c.width));
      const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
      const sx = sc.getContext('2d'); sx.drawImage(c, 0, 0, sw, sh);
      const d = sx.getImageData(0, 0, sw, sh).data, lum = [];
      for (let i = 0; i < sw * sh; i++) lum.push((d[i*4]*.2126 + d[i*4+1]*.7152 + d[i*4+2]*.0722) / 255);
      const rows = [];
      for (let yy = 1; yy < sh; yy++) {
        let e = 0; for (let xx = 0; xx < sw; xx++) e += Math.abs(lum[yy*sw+xx] - lum[(yy-1)*sw+xx]);
        rows.push({ y: yy / sh, edge: e / sw });
      }
      const sug = DT.suggestFloorQuad(rows); quad = sug.quad; conf = sug.confidence;
    }
    state.customImg = c.toDataURL('image/jpeg', .82);
    state.customQuad = quad; state.sceneId = 'custom-room'; state.surface = 'floor';
    state.cornerEdit = true; sceneImg = null; aiImg = null;
    save(); syncChips(); syncSurface(); syncTools(); draw();
    toastSafe('اتاق مشتری نشست 🏠 کف خودکار پیشنهاد شد' +
      (conf === 'high' ? ' (اطمینان بالا)' : '؛ گوشه‌های طلایی را با انگشت دقیق کن'));
    const hint = $('#envRoomHint');
    if (hint) hint.textContent = 'گوشه‌های ۱ تا ۴ را بکش تا دقیق روی کف بنشینند؛ بعد «تنظیم گوشه‌های کف» را خاموش کن.';
  }
  function currentCalc() {
    if (!DT) return null;
    const c = state.calc || {};
    return DT.cartonCalc({ roomWcm: c.roomW, roomLcm: c.roomL, surface: state.surface,
      tileWcm: state.tileW, tileHcm: state.tileH, wastePct: c.waste,
      tilesPerCarton: c.perCarton || undefined });
  }
  function syncTools() {
    const calc = currentCalc(), out = $('#envCalcOut');
    if (out && calc && DT) out.textContent = '📐 ' + DT.calcTextFa(calc, state.tileName);
    const per = $('#envCalcPer');
    if (per && calc && !per.value) per.placeholder = 'خودکار: ' + fa(calc.tilesPerCarton);
    const a = $('#envCmpA'), b = $('#envCmpB'), box = $('#envCompareBox');
    if (a && b) {
      const opts = gallery.map((g, i) => `<option value="${i}">${g.label || ('طرح ' + fa(i + 1))}</option>`).join('');
      a.innerHTML = opts; b.innerHTML = opts;
      a.value = String(Math.min(state.cmpA || 0, Math.max(0, gallery.length - 1)));
      b.value = String(Math.min(state.cmpB == null ? 1 : state.cmpB, Math.max(0, gallery.length - 1)));
    }
    if (box) {
      const pair = DT ? DT.comparePair(gallery, state.cmpA, state.cmpB) : null;
      box.innerHTML = pair
        ? [pair.a, pair.b].map(g => `<figure><img src="${g.img}" alt=""><figcaption>${g.label || 'طرح AI'}</figcaption></figure>`).join('')
        : '<p class="env-hint">دو طرح با «بسازش» بساز تا اینجا کنار هم مقایسه شوند.</p>';
    }
    const cb = $('#envCornerBtn');
    if (cb) cb.textContent = state.cornerEdit ? '✅ گوشه‌ها دقیق شد' : '⌖ تنظیم گوشه‌های کف';
  }
  async function compositeCanvas() {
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
    x.fillText((state.tileName || scene().title) + ' · ' + R.LAYOUT_FA[state.layout], 36, H + 68);
    return c;
  }
  async function shareWhatsApp() {
    const calc = currentCalc();
    const text = DT ? DT.whatsappText({ company: state.company, tileName: state.tileName,
      designSummary: DP ? DP.summaryFa(state.design) : '',
      calcText: calc ? DT.calcTextFa(calc, '') : '' }) : (state.company || '');
    try {
      const c = await compositeCanvas();
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      const file = new File([blob], 'kashichin-design.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: state.company || 'طرح کاشی', text });
        toastSafe('از منوی اشتراک، واتساپ را انتخاب کن 💬');
        return;
      }
      const a = document.createElement('a');
      a.download = 'kashichin-design.png'; a.href = c.toDataURL('image/png'); a.click();
      window.open(DT ? DT.whatsappUrl(text) : 'https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      toastSafe('عکس ذخیره شد و واتساپ باز شد؛ عکس را همان‌جا پیوست کن 💬');
    } catch (e) { /* کاربر اشتراک را بست؛ چیزی ارسال نشد */ }
  }
  async function bgRemove() {
    const hint = $('#envBgHint');
    if (!state.tileData) { toastSafe('اول عکس کاشی را بده، بعد پس‌زمینه‌اش را برمی‌دارم ✂️'); return; }
    try {
      const r = await fetch('api/bgremove', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: state.tileData }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.image) {
        const im = await loadImg(j.image);
        const c = document.createElement('canvas'); c.width = c.height = 512;
        const x = c.getContext('2d'); x.fillStyle = '#f4efe4'; x.fillRect(0, 0, 512, 512);
        x.drawImage(im, 0, 0, 512, 512);
        texture = c; state.tileData = c.toDataURL('image/jpeg', .88); aiImg = null;
        save(); draw(); toastSafe('پس‌زمینهٔ عکس کاشی برداشته شد ✂️✅');
      } else if (j.mode === 'rate-limited') toastSafe('کمی صبر کن عزیزم؛ سقف حذف پس‌زمینه پر شده.');
      else {
        toastSafe('حذف پس‌زمینه هنوز روشن نیست؛ کلید Poof رایگان را در Vercel بگذار: POOF_API_KEY');
        if (hint) hint.textContent = 'برای روشن‌شدن: در poof.bg حساب رایگان بساز و POOF_API_KEY را خودت در Vercel کاشی‌چین (Production) بگذار؛ ماهی ۱۰۰ عکس رایگان.';
      }
    } catch (e) { toastSafe('حذف پس‌زمینه در دسترس نیست؛ چیدمان آفلاین کامل کار می‌کند.'); }
  }
  const roomInput = $('#envRoomFile');
  if (roomInput) roomInput.addEventListener('change', () => {
    if (roomInput.files[0]) processRoomPhoto(roomInput.files[0]).catch(() => toastSafe('عکس اتاق خوانده نشد'));
    roomInput.value = '';
  });
  const roomBtn = $('#envRoomBtn'); if (roomBtn && roomInput) roomBtn.addEventListener('click', () => roomInput.click());
  const cornerBtn = $('#envCornerBtn');
  if (cornerBtn) cornerBtn.addEventListener('click', () => {
    if (state.sceneId !== 'custom-room') { toastSafe('اول عکس اتاق مشتری را بده 🏠'); return; }
    state.cornerEdit = !state.cornerEdit; save(); syncTools(); draw();
  });
  [['#envCalcW', 'roomW'], ['#envCalcL', 'roomL'], ['#envCalcWaste', 'waste'], ['#envCalcPer', 'perCarton']]
    .forEach(([id, key]) => { const el = $(id); if (!el) return;
      if (state.calc && state.calc[key]) el.value = state.calc[key];
      el.addEventListener('input', () => { state.calc = state.calc || {};
        state.calc[key] = +el.value || 0; save(); syncTools(); if (state.sceneId === 'custom-room') draw(); }); });
  [['#envCmpA', 'cmpA'], ['#envCmpB', 'cmpB']].forEach(([id, key]) => {
    const el = $(id); if (el) el.addEventListener('change', () => { state[key] = +el.value; save(); syncTools(); }); });
  /* ---------- v2.38: تحلیل اتاق OpenRouter رایگان/Moondream + جست‌وجوی معنایی bge-m3 ---------- */
  let lastHints = null;
  async function roomAnalyze() {
    const box = $('#envAnalysis'), applyBtn = $('#envAnalyzeApply');
    const image = state.customImg || cv.toDataURL('image/jpeg', .8);
    if (box) { box.hidden = false; box.textContent = '👁 هوش مصنوعی دارد اتاق را می‌بیند… (اول OpenRouter رایگان)'; }
    try {
      const r = await fetch('api/room-analyze', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.analysis) {
        if (j.neurons > 0) recordQuota('moondream', j.neurons);
        lastHints = j.hints || null;
        const who = j.provider === 'openrouter-vision' ? 'OpenRouter رایگان — بدون مصرف سهمیهٔ طراحی' : 'Moondream';
        if (box) box.textContent = '👁 تحلیل اتاق (' + who + '):\n' + j.analysis +
          (j.warningFa ? '\n' + j.warningFa : '');
        if (applyBtn) applyBtn.hidden = !(lastHints && (lastHints.room || lastHints.style));
      } else if (j.mode === 'quota') {
        if (box) box.textContent = j.messageFa || 'سقف تحلیل امروز پر شد.';
      } else {
        if (box) box.textContent = 'تحلیل اتاق هنوز روشن نیست؛ در Vercel بگذار: ' +
          ((j.missingEnv || ['OPENROUTER_API_KEY', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']).join(' و ')) +
          ' — پیشنهاد خودکار کف و چیدمان آفلاین کامل کار می‌کند.';
      }
    } catch (e) {
      if (box) box.textContent = 'تحلیل اتاق در دسترس نیست؛ چیدمان آفلاین کامل کار می‌کند.';
    }
  }
  function applyHints() {
    if (!lastHints) return;
    if (lastHints.room) {
      const sp = R.pickScene(LIVE_SPACES, lastHints.room, state.sceneId);
      if (sp && state.sceneId !== 'custom-room') setSceneId(sp.id);
      state.room = lastHints.room;
    }
    const preset = { luxury: 'luxuryHotel', modern: 'modernMinimal', classic: 'classicDay' }[lastHints.style];
    if (preset) applyPreset(preset);
    save(); draw();
    toastSafe('پیشنهاد تحلیل روی صحنه نشست 👁✨');
  }
  async function semanticSearch() {
    const input = $('#envSearchInput'), box = $('#envSearchResults'), hint = $('#envSearchHint');
    const query = input ? input.value.trim() : '';
    if (!query || !CAT || !box) return;
    const candidates = CAT.ITEMS.map(it => ({ id: it.id,
      text: SEM ? SEM.candidateText(it) : it.name + ' ' + it.size }));
    let results = null, online = false;
    try {
      const r = await fetch('api/search', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, candidates }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok && Array.isArray(j.results)) { results = j.results; online = true; recordQuota('search', j.neurons); }
      else if (Array.isArray(j.results)) results = j.results;
    } catch (e) {}
    if (!results && SEM) results = SEM.offlineRank(query, candidates, 6);
    if (hint) hint.textContent = online
      ? '🔎 نتیجهٔ معنایی bge-m3 — روی هر طرح بزن تا روی کف بنشیند.'
      : '🔎 نتیجهٔ آفلاین کلیدواژه‌ای — روی هر طرح بزن تا روی کف بنشیند.';
    box.innerHTML = (results && results.length)
      ? results.map(x => { const it = CAT.find(x.id); if (!it) return '';
          return '<button type="button" data-id="' + it.id + '"><span><b>' + it.name + '</b> · ' +
            it.size.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]) + (it.finish ? ' · ' + it.finish : '') +
            '</span><small>' + (online ? 'شباهت ' + fa(Math.round(x.score * 100)) + '٪' : 'امتیاز ' + fa(x.score)) + '</small></button>'; }).join('')
      : '<p class="env-hint">طرحی پیدا نشد؛ جور دیگری بگو، مثلاً «روشن لوکس» یا «طوسی مدرن».</p>';
    box.querySelectorAll('[data-id]').forEach(b =>
      b.addEventListener('click', () => applyCatalog(CAT.find(b.dataset.id))));
  }
  const analyzeBtn = $('#envAnalyzeBtn');
  if (analyzeBtn) analyzeBtn.addEventListener('click', roomAnalyze);
  const analyzeApply = $('#envAnalyzeApply');
  if (analyzeApply) analyzeApply.addEventListener('click', applyHints);
  const searchBtn = $('#envSearchBtn');
  if (searchBtn) searchBtn.addEventListener('click', semanticSearch);
  const searchInput = $('#envSearchInput');
  if (searchInput) searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') semanticSearch(); });
  const waBtn = $('#envWaBtn'); if (waBtn) waBtn.addEventListener('click', shareWhatsApp);
  const bgBtn = $('#envBgBtn'); if (bgBtn) bgBtn.addEventListener('click', bgRemove);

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
  const scaleEl = $('#envTileScale');
  if (scaleEl) { scaleEl.value = Math.round((state.tileScale || 1) * 100);
    const so = $('#envTileScaleVal'); if (so) so.textContent = fa(scaleEl.value) + '٪';
    scaleEl.addEventListener('input', () => { state.tileScale = +scaleEl.value / 100;
      if (so) so.textContent = fa(scaleEl.value) + '٪'; aiImg = null; save(); draw(); }); }
  bindRange('#envCrop', 'crop', v => fa(v) + '٪');
  bindRange('#envRotate', 'rotate', v => fa(v) + '°');
  const cmpEl = $('#envCompare');
  if (cmpEl) cmpEl.addEventListener('change', () => { state.compare = cmpEl.checked; save(); draw(); });
  const splitEl = $('#envSplit');
  if (splitEl) splitEl.addEventListener('input', () => { state.split = R.clampSplit(+splitEl.value / 100); if (!state.compare) { state.compare = true; if (cmpEl) cmpEl.checked = true; } draw(); });
  cv.addEventListener('pointerdown', e => {
    const r0 = cv.getBoundingClientRect();
    const px = (e.clientX - r0.left) / r0.width, py = (e.clientY - r0.top) / r0.height;
    if (state.cornerEdit && state.sceneId === 'custom-room' && sceneImg && DT) {
      const W = cv.width, H = cv.height;
      const rect = R.stageRect(sceneImg.naturalWidth, sceneImg.naturalHeight, W, H);
      const q = DT.normalizeQuad(state.customQuad);
      let best = -1, bd = 1e9;
      q.forEach(([u, v], i) => {
        const cx = (rect.x + u * rect.w) / W, cy = (rect.y + v * rect.h) / H;
        const d = Math.hypot(cx - px, cy - py);
        if (d < bd) { bd = d; best = i; }
      });
      if (best >= 0 && bd < .18) {
        const mv = ev => { const r = cv.getBoundingClientRect();
          const bx = (ev.clientX - r.left) / r.width * W, by = (ev.clientY - r.top) / r.height * H;
          state.customQuad = DT.moveCorner(state.customQuad, best, (bx - rect.x) / rect.w, (by - rect.y) / rect.h);
          draw(); };
        const up2 = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up2); save(); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up2);
        return;
      }
    }
    for (let i = state.decor.length - 1; i >= 0; i--) {
      const b = decorBox(state.decor[i], 1, 1);
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        const it = state.decor[i], dx = it.x - px, dy = it.y - py;
        state.decor.splice(i, 1); state.decor.push(it);
        const mv = ev => { const r = cv.getBoundingClientRect();
          it.x = (ev.clientX - r.left) / r.width + dx;
          it.y = (ev.clientY - r.top) / r.height + dy;
          R.clampDecor(it); draw(); };
        const up2 = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up2); save(); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up2);
        return;
      }
    }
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
  const sheet = $('#envSheet'), handle = $('#envHandle');
  if (handle && sheet) handle.addEventListener('click', () => sheet.classList.toggle('open'));
  const stageBtn = $('#envStageBtn'); if (stageBtn) stageBtn.addEventListener('click', stageDecor);
  document.querySelectorAll('#envSurface [data-surface]').forEach(b =>
    b.addEventListener('click', () => setSurface(b.dataset.surface)));
  document.querySelectorAll('#envDecor [data-decor]').forEach(b =>
    b.addEventListener('click', () => addDecor(b.dataset.decor)));
  const clearBtn = $('#envDecorClear'); if (clearBtn) clearBtn.addEventListener('click', clearDecor);
  const rotBtn = $('#envRotateTile');
  if (rotBtn) rotBtn.addEventListener('click', () => { state.tileRot = !state.tileRot; aiImg = null; save(); draw(); });
  document.querySelectorAll('[data-grout]').forEach(b => b.addEventListener('click', () => {
    state.groutColor = b.dataset.grout; aiImg = null; save(); draw(); }));
  syncSurface();
  addEventListener('resize', () => { if (document.querySelector('#tab-env.active')) draw(); });
  $('#envLogoBtn').addEventListener('click', () => logoInput.click());
  $('#envExport').addEventListener('click', exportImage);
  $('#envAi').addEventListener('click', aiEnhance);

  async function exportImage() {
    const c = await compositeCanvas();
    const a = document.createElement('a');
    a.download = 'kashichin-real.png'; a.href = c.toDataURL('image/png'); a.click();
    toastSafe('عکس فضای واقعی با اسم شرکت ذخیره شد ✅');
  }

  async function aiEnhance(quality) {
    const finalQ = quality === 'final';
    const btn = $('#envAi'), top = $('#envAiTop'), fin = $('#envFinalBtn');
    [btn, top, fin].forEach(b => { if (b) { b.disabled = true; b.dataset.old = b.textContent; b.textContent = finalQ ? '💎 کیفیت نهایی klein-9b در حال ساخت…' : '✨ Gemini اتاق را می‌سازد، Flux رایگان دکور را می‌نشاند…'; } });
    try {
      aiImg = null; await draw();
      const body = {
        image: cv.toDataURL('image/jpeg', .82),
        tileImage: state.tileData || '',
        tileName: state.tileName, scene: state.room, layout: state.layout,
        groutMm: state.grout, gloss: .65,
        panels: { floor: state.tileName || 'ceramic tile', back: state.tileName || 'ceramic tile' },
        surface: state.surface,
        decor: state.decor.map(d => d.type),
        decorItems: state.decor.map(d => ({ type: d.type, x: d.x, y: d.y })),
        design: state.design, quality: finalQ ? 'final' : 'standard',
        room: { W: 3.5, L: 4, H: 2.7 },
      };
      const r = await fetch('api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.image) {
        recordQuota(finalQ ? 'final' : 'design', j.neurons);
        aiImg = await loadImg(j.image); fadeScene(); draw();
        const label = (DP ? DP.summaryFa(state.design) : 'طرح AI') + (finalQ ? ' · کیفیت نهایی 💎' : '');
        addToGallery(j.image, label);
        toastSafe('عکس واقعی آماده شد ✅ (' + (j.used || []).join(' + ') + ') در گالری ذخیره شد');
      } else if (j.mode === 'quota') {
        toastSafe(j.messageFa || 'سقف سهمیهٔ امروز پر شد؛ چیدمان آفلاین کامل کار می‌کند.');
        renderQuota();
      } else if (j.mode === 'rate-limited') {
        toastSafe('کمی صبر کن عزیزم؛ سقف ساخت عکس در دقیقه پر شده.');
      } else {
        toastSafe('AI هنوز روشن نیست؛ در Vercel کاشی‌چین خودت بگذار: ' +
          ((j.missingEnv || ['GEMINI_API_KEY', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']).join(' و ')) +
          '. چیدمان روی عکس واقعی آفلاین کامل کار می‌کند.');
        checkAiState();
      }
    } catch (e) {
      toastSafe('AI در دسترس نیست؛ چیدمان روی عکس واقعی آفلاین کامل کار می‌کند.');
    } finally {
      [btn, top, fin].forEach(b => { if (b) { b.disabled = false; b.textContent = b.dataset.old || '✨ واقعی‌تر با AI'; } });
    }
  }

  /* زوم: دو انگشت = اندازهٔ کاشی */
  let pinch = 0;
  cv.addEventListener('touchmove', e => {
    if (e.touches.length !== 2) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (pinch && Math.abs(d - pinch) > 26) {
      state.tileScale = Math.min(1.5, Math.max(.6, (state.tileScale || 1) + (d > pinch ? .08 : -.08)));
      pinch = d; aiImg = null; save(); draw();
      const el = $('#envTileScale'); if (el) el.value = Math.round(state.tileScale * 100);
    } else if (!pinch) pinch = d;
  }, { passive: true });
  cv.addEventListener('touchend', () => pinch = 0);

  (async () => {
    if (state.tileData) { try { const i = await loadImg(state.tileData); const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(i, 0, 0, 512, 512); texture = c; } catch (e) {} }
    if (state.logoData) { try { logoImg = await loadImg(state.logoData); } catch (e) {} }
    if (cmpEl) cmpEl.checked = !!state.compare;
    if (splitEl) splitEl.value = Math.round(R.clampSplit(state.split) * 100);
    syncChips(); syncCatalog(); syncBrand(); syncDesign(); syncGallery(); syncTools(); checkAiState();
    // حالت نمایشی برای عکس/نمایش فروشگاه: ?demo=stage&scene=ls-bath-dark&cat=artiam-005
    try { const q = new URLSearchParams(location.search);
      if (q.get('scene')) setSceneId(q.get('scene'));
      if (q.get('cat') && CAT) await applyCatalog(CAT.find(q.get('cat')));
      if (q.get('surface')) setSurface(q.get('surface'));
      if (q.get('preset')) applyPreset(q.get('preset'));
      if (q.get('demo') === 'stage') stageDecor();
      if (q.get('sheet') === 'design') { const sh2 = $('#envSheet'); if (sh2) sh2.classList.add('open'); }
      if (q.get('theme') === 'light') document.documentElement.classList.remove('dark');
      if (q.get('sheet') === 'open') { const sh = $('#envSheet'); if (sh) sh.classList.add('open'); }
      if (q.get('demo') === 'quota') { const sh = $('#envSheet'); if (sh) sh.classList.add('open');
        recordQuota('design', 390); recordQuota('final', 1450); recordQuota('whisper', 24);
        recordQuota('chat', 20); recordQuota('search', 3); recordQuota('moondream', 100);
        const si = $('#envSearchInput'); if (si) si.value = 'روشن و لوکس برای حمام کوچک';
        await semanticSearch();
        const tb = q.get('view') === 'tools' ? document.querySelector('.env-tools') : $('#envQuota');
        if (tb) tb.scrollIntoView(); }
      if (q.get('demo') === 'tools') { const sh = $('#envSheet'); if (sh) sh.classList.add('open');
        if (gallery.length < 2) { gallery = [
          { img: 'tiles/img/ali/spaces/g01.jpg', label: 'طرح اول — هتل لوکس' },
          { img: 'tiles/img/ali/spaces/g02.jpg', label: 'طرح دوم — مدرن مینیمال' }]; }
        state.cmpA = 0; state.cmpB = 1; syncGallery(); syncTools();
        const tb = document.querySelector('.env-tools'); if (tb) tb.scrollIntoView(); }
    } catch (e) {}
    draw();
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
    exportImage, aiEnhance, shareWhatsApp, bgRemove, roomAnalyze, semanticSearch, renderQuota, processRoomPhoto, currentCalc, syncTools, createDesigns, nextDesign, applyDesign, applyCatalog, catalog: CAT, addDecor, stageDecor, clearDecor, setSurface, setDesign, applyPreset, syncDesign,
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
