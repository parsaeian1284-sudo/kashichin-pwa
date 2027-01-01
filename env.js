/* env.js — محیط عکس واقعی EMPARS v2.38 (Gemini + Flux، نگهبان سهمیهٔ Cloudflare)
 * صفحهٔ اول = عکس واقعی فضا (فضاهای اجراشده ALI) تمام‌صفحه؛ عکس کاشی با
 * هموگرافی پرسپکتیو و نور/سایه/براقیتِ خودِ عکس روی کف و دیوار می‌نشیند
 * (همان موتور فضای زنده). هیچ صحنهٔ کارتونی در کار نیست.
 * MOBO با صدا طرح زیبا خلق می‌کند و روی همین عکس واقعی می‌نشاند.
 * «واقعی‌تر با AI» فقط با کلید Vercel؛ بدون کلید همه‌چیز آفلاین کار می‌کند. */
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const C = window.kcEnvCore, R = window.kcRealCore, DP = window.kcDesignParams, DT = window.kcDesignTools, BRAIN = window.kcMoboBrain;
  const Q = window.kcCfQuota, SEM = window.kcSemantic, CE = window.kcCompanyEnv, SA = window.kcSurfaceAssign, RD = window.kcRoomDetect, SV = window.kcSceneVariants;
  if (!C || !R || !$('#envCanvas') || typeof LIVE_SPACES === 'undefined') return;
  const cv = $('#envCanvas'), ctx = cv.getContext('2d');

  const ALL_PHOTOS = Array.from({ length: 26 }, (_, i) =>
    'tiles/img/ali/spaces/g' + String(i + 1).padStart(2, '0') + '.jpg');
  const state = {
    sceneId: 'ls-living-cream', room: 'living', layout: 'brick', grout: 2,
    cols: 5, crop: 6, rotate: 0, compare: false, split: .5,
    company: 'EMPARS', tileName: '', tileData: '', logoData: '', groutColor: '#d8d2c4', catalogId: '', catalogSize: 'all', catalogCompany: 'all', tileW: 60, tileH: 60, surface: 'floor', decor: [], tileScale: 1, tileRot: false, design: DP ? DP.normalize(null) : {}, customImg: '', customQuad: null, cornerEdit: false, calc: { roomW: 350, roomL: 400, waste: 10, perCarton: 0 }, cmpA: 0, cmpB: 1, companyId: 'all', envId: 'living-floor', assignments: SA ? SA.empty() : {}, activeSurface: 'floor', sampleCount: 1, sceneRound: 0, surfaceDims: {},
  };
  try {
    const old = JSON.parse(localStorage.getItem('kcEnv231') || '{}');
    ['company', 'tileData', 'logoData', 'tileName', 'grout', 'cols', 'crop', 'rotate', 'layout']
      .forEach(k => { if (old[k] != null) state[k] = old[k]; });
    Object.assign(state, JSON.parse(localStorage.getItem('kcEnv232') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv233') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv234') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv235') || '{}')); Object.assign(state, JSON.parse(localStorage.getItem('kcEnv237') || '{}')); if (DP) state.design = DP.normalize(state.design); if (!Array.isArray(state.decor)) state.decor = []; state.decor = state.decor.filter(d => d && d.type !== 'rug'); if (!localStorage.getItem('kcEnv276Clean')) { state.decor = state.decor.filter(d => d.type !== 'plant'); try { localStorage.setItem('kcEnv276Clean','1'); } catch(e) {} } if (!localStorage.getItem('kcEnv234') && state.sceneId === 'ls-living-rattan') state.sceneId = 'ls-living-cream'; if (['گروه امپارس','امپارس','کاشی‌چین','هلدینگ سامان'].includes(state.company)) state.company = 'EMPARS'; state.sampleCount = Math.max(1, Math.min(3, +state.sampleCount || 1)); state.sceneRound = Math.max(0, Math.floor(+state.sceneRound || 0)); if (SA) state.assignments = SA.normalize(state.assignments); if (!SA || !SA.SURFACES.includes(state.activeSurface)) state.activeSurface = 'floor';
  } catch (e) {}
  let texture = null, logoImg = null, aiImg = null, sceneImg = null, proposals = [], proposalIdx = 0, lastRect = null;
  let roomDetected = null, roomOverlay = null, roomOverlayOn = false, roomDetectAbort = null;
  const surfTex = {}; /* بافت هر سطح: کلید = catalogId یا نام */
  /* v2.53: صفحهٔ اول فقط عکس واقعی فضاست؛ بدون پلان و نقشه‌کشی.
     روی خود عکس سطح را لمس می‌کنی، کاشی می‌نشیند، بعد ساخت با AI. */
  let pickerMode = false;
  function exitPicker() {
    pickerMode = false;
    document.body.classList.remove('kc-picker');
  }
  function enterPicker() {
    pickerMode = false;
    document.body.classList.remove('kc-picker');
    syncSurfaces(); draw();
  }
  const exitHero = exitPicker;
  let designSeed = Date.now() % 100000;

  function save() {
    try { localStorage.setItem('kcEnv237', JSON.stringify(state)); } catch (e) {
      try { const slim = { ...state, tileData: '', logoData: '', assignments: SA ? SA.normalize(Object.fromEntries(Object.entries(state.assignments).map(([k, v]) => [k, v && { ...v, tileData: '' }]))) : state.assignments }; localStorage.setItem('kcEnv237', JSON.stringify(slim)); } catch (_) {}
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

  function rotateTex(t, rot) {
    if (!t || !rot) return t;
    const c = document.createElement('canvas');
    const swap = rot === 90 || rot === 270;
    c.width = swap ? t.height : t.width; c.height = swap ? t.width : t.height;
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180);
    x.drawImage(t, -t.width / 2, -t.height / 2);
    return c;
  }
  function texForLayoutOf(t, rot) {
    t = rotateTex(t, rot || 0);
    if (state.layout !== 'diagonal' || !t) return t;
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    x.translate(256, 256); x.rotate(Math.PI / 4); x.scale(1.42, 1.42);
    x.drawImage(t, -256, -256, 512, 512);
    return c;
  }
  function texLumOf(t) {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const g = c.getContext('2d'); g.drawImage(t, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data; let s2 = 0;
      for (let i = 0; i < d.length; i += 4) s2 += (d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255;
      return s2 / (d.length / 4);
    } catch (e) { return .6; }
  }
  function tileObjFor(a) {
    const swap = a.rot === 90 || a.rot === 270;
    const cm = R.tileRealCm(swap ? a.h : a.w, swap ? a.w : a.h, state.tileScale);
    return { id: 'env-tile-' + (a.catalogId || a.name), w: cm.w, h: cm.h,
      groutColor: state.groutColor, pattern: 'photo', base: a.base || '#cfc8ba' };
  }
  function surfTexture(a) {
    const key = a.catalogId || a.name;
    if (surfTex[key]) return surfTex[key];
    const item = a.catalogId && window.kcSetarehCatalog ? window.kcSetarehCatalog.find(a.catalogId) : null;
    surfTex[key] = item ? catalogTexture(item) : texture;
    if (item && item.img) loadImg(item.img).then(im => {
      const c = document.createElement('canvas');
      c.width = 768; c.height = Math.round(768 * item.h / item.w);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      surfTex[key] = c; if (!pickerMode) draw();
    }).catch(() => {});
    if (!item && a.tileData) loadImg(a.tileData).then(im => {
      const c = document.createElement('canvas');
      const aspect = Math.max(.2, Math.min(5, (a.w || 60) / (a.h || 60)));
      c.width = aspect >= 1 ? 768 : Math.round(768 * aspect);
      c.height = aspect >= 1 ? Math.round(768 / aspect) : 768;
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      surfTex[key] = c; if (!pickerMode) draw();
    }).catch(() => {});
    return surfTex[key];
  }
  async function ensureSceneImg() {
    const sp = scene();
    if (sceneImg && sceneImg._src === sp.img) return sceneImg;
    const im = await loadImg(sp.img); im._src = sp.img; sceneImg = im;
    return im;
  }

  async function draw() {
    if (pickerMode) { syncSurfaces(); return; }
    const sp = scene();
    let img;
    try { img = await ensureSceneImg(); } catch (e) { return; }
    if (scene().id !== sp.id) return; // صحنه عوض شده
    // بوم = اندازهٔ واقعی صحنهٔ تمام‌صفحه؛ عکس با cover پرش می‌کند
    const cw = cv.clientWidth || innerWidth || 412, ch = cv.clientHeight || innerHeight || 800;
    const W = 900, H = Math.max(700, Math.min(1600, Math.round(W * ch / cw)));
    cv.width = W; cv.height = H;
    const rect = R.stageRect(img.naturalWidth, img.naturalHeight, W, H); lastRect = rect;
    ctx.clearRect(0, 0, W, H);
    /* v2.76 عکس واقعی تمام قاب را پر می‌کند؛ پس‌زمینهٔ محو و نوار خالی نیست. */
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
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
      status(sp); return; }
    const mF = lsMaskGet(sp.maskF), mW = lsMaskGet(sp.maskW);
    if (mF === 'loading' || mW === 'loading') { setTimeout(draw, 350); return; }
    LS.real = true;
    const photoSf = lsPhotoSample(img, 4, .85), photoSw = lsPhotoSample(img, 10, .40);
    const specF = lsSpecGet(sp.img, photoSf);
    const off = state.layout === 'diagonal' ? '0' : R.layoutOff(state.layout);
    const tile = tileObj(sp), tex = texForLayout(), lum = texLum();
    const splitX = state.compare ? Math.round(W * R.clampSplit(state.split)) : 0;
    if (state.compare) { ctx.save(); ctx.beginPath(); ctx.rect(splitX, 0, W - splitX, H); ctx.clip(); }
    if (SA && SA.hasAny(state.assignments)) {
      /* هر سطح کاشی خودش، با پرسپکتیو و نور همان عکس.
         دیوارِ بدون ماسک کمی شفاف می‌نشیند تا مبل/پنجره زیرش گم نشود؛
         ساخت نهایی طبیعی با AI و پنل‌های جدا انجام می‌شود. */
      const qs = SA.quadsForScene(sp);
      const dims = { floor: [sp.dims.W, sp.dims.L], facing: [sp.dims.W, sp.dims.wallH],
        left: [sp.dims.L, sp.dims.wallH], right: [sp.dims.L, sp.dims.wallH] };
      for (const surf of ['left', 'right', 'facing', 'floor']) {
        const a = state.assignments[surf];
        if (!a && surf !== 'floor') continue;
        if (!qs[surf] || !qs[surf].length) continue;
        const t2 = a ? tileObjFor(a) : tile;
        const tex2 = a ? texForLayoutOf(surfTexture(a), a.rot) : tex;
        const pat = lsPattern(t2, dims[surf][0], dims[surf][1], state.grout, off, tex2, 1400);
        ctx.save();
        if (surf !== 'floor' && !sp.wall) ctx.globalAlpha = .45;
        qs[surf].forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv,
          surf === 'floor' ? mF : mW, a ? texLumOf(tex2) : lum,
          surf === 'floor' ? photoSf : photoSw, surf === 'floor' ? specF : null));
        ctx.restore();
      }
      /* قاب طلایی سطح فعال تا مشتری بداند الان کدام سطح را عوض می‌کند */
      const aq = qs[state.activeSurface] || [];
      ctx.save(); ctx.strokeStyle = 'rgba(242,201,76,.9)'; ctx.lineWidth = 3; ctx.setLineDash([12, 9]);
      aq.forEach(q => { ctx.beginPath();
        q.forEach(([u, v], i) => { const x = rect.x + u * rect.w, y = rect.y + v * rect.h;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath(); ctx.stroke(); });
      ctx.restore();
    } else {
      if (sp.floor && state.surface !== 'wall') {
        const pat = lsPattern(tile, sp.dims.W, sp.dims.L, state.grout, off, tex, 1400);
        lsQuads(sp.floor).forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv, mF, lum, photoSf, specF));
      }
      if (sp.wall && state.surface !== 'floor') {
        const pat = lsPattern(tile, sp.dims.W, sp.dims.wallH, state.grout, off, tex, 1400);
        lsQuads(sp.wall).forEach(q => lsWarp(ctx, rect, q, pat.scale, pat.cv, mW, lum, photoSw));
      }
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
    if (roomDetected && roomOverlay && roomOverlayOn && sp.id === 'custom-room') {
      ctx.save(); ctx.globalAlpha = .82; ctx.drawImage(roomOverlay, rect.x, rect.y, rect.w, rect.h); ctx.restore();
    }
    drawDecor(W, H);
    if (state.cornerEdit && state.sceneId === 'custom-room') drawCorners(rect);
    lightMood(W, H);
    /* v2.63 EMPARS بالای برنامه؛ روی عکس خروجی فقط نشان سازنده MFS */
    status(sp);
  }
  /* حال‌وهوای نور انتخابی روی صحنهٔ آفلاین هم دیده می‌شود */
  function lightMood(W, H) {
    if (!DP) return;
    const L = DP.LIGHTING[state.design.lighting] || DP.LIGHTING.day;
    ctx.save();
    /* رنگ کاشی دست نمی‌خورد؛ فقط سایهٔ بسیار ملایم لبه‌ها می‌ماند. */
    const g = ctx.createRadialGradient(W / 2, H * .42, Math.min(W, H) * .34, W / 2, H * .5, Math.max(W, H) * .78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(8,6,4,' + Math.min(.05, L.vignette) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  function status(sp) {
    const st = $('#envStatus');
    if (st) st.textContent = (SA && SA.hasAny(state.assignments))
      ? sp.title + ' · ' + SA.summaryFa(state.assignments)
      : sp.title + ' · ' + ({floor:'کف',wall:'دیوار',both:'کف و دیوار'}[state.surface] || 'کف') + ' · چیدمان ' + R.LAYOUT_FA[state.layout] +
        (state.tileName ? ' · ' + state.tileName : ' · عکس کاشی را بده تا روی همین فضا بنشیند');
  }


  /* ---------- دکور خلوت روی کفِ تازه: فقط جزئیات کم، بدون فرش ---------- */
  const DECOR_H = { sofa: .52, plant: 1.15, lamp: 1.9, table: .55, chair: .95 };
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
  const DECOR_DRAW = { sofa: drawSofa, plant: drawPlant, lamp: drawLamp, table: drawTable, chair: drawChair };
  function drawDecor(W, H) {
    (state.decor || []).forEach(it => { const fn = DECOR_DRAW[it.type]; if (fn) fn(decorBox(it, W, H)); });
  }
  function addDecor(type) { exitHero();
    const it = R.decorItem(type, state.decor.filter(d => d.type === type).length);
    if (!it) return null;
    state.decor.push(it); aiImg = null; save(); draw();
    toastSafe((R.DECOR[type] ? R.DECOR[type].fa : type) + ' روی کف نشست؛ با انگشت جابه‌جاش کن ');
    return it;
  }
  function stageDecor() { exitHero();
    state.decor = ['facade','pool-inside','pool-around','yard-outdoor','traditional'].includes(state.envId) ? [] : R.stagePlan(state.room); aiImg = null; save(); draw();
    toastSafe('خودم چیدم عزیزم؛ چیدمان ساده و خلوت، کاشی کامل دیده می‌شه ');
    return state.decor;
  }
  function clearDecor() { state.decor = []; aiImg = null; save(); draw(); }
  function setSurface(v) {
    if (SA && SA.SURFACES.includes(v)) { setActiveSurface(v, false); return; }
    if (!['floor', 'wall', 'both'].includes(v)) return;
    exitPicker();
    state.surface = v;
    if (SA) state.activeSurface = v === 'wall' ? 'facing' : 'floor';
    aiImg = null; save(); syncSurface(); syncSurfaces(); syncTools(); draw();
  }
  function syncSurface() {
    document.querySelectorAll('#envSurface [data-surface]').forEach(b =>
      b.classList.toggle('active', b.dataset.surface === state.surface));
  }

  /* ---------- v2.50 هر سطح، کاشی خودش ---------- */
  let assignReturnPicker = false;
  function companyInfo() {
    if (!CE || !CE.designerInfo) return null;
    const ci = state.catalogId && CAT ? CAT.find(state.catalogId) : null; return CE.designerInfo(ci ? ci.company : state.companyId);
  }
  function currentSnapshot() {
    const co = companyInfo();
    return { catalogId: state.catalogId || '', companyId: co ? co.id : '', companyName: co ? co.name : '',
      name: (state.tileName || 'کاشی شما').split(' · ')[0],
      size: state.tileW + '×' + state.tileH, w: state.tileW, h: state.tileH, base: '#e7ddcb', vein: '#c9b995',
      tileData: state.catalogId ? '' : (state.tileData || '') };
  }
  function assignSurface(surface, snap, opts) {
    if (!SA || !SA.SURFACES.includes(surface) || !snap) return null;
    state.assignments = SA.assign(state.assignments, surface, snap);
    state.activeSurface = surface; aiImg = null;
    if (snap.catalogId || snap.tileData) surfTexture(state.assignments[surface]);
    save(); syncSurfaces();
    if (!opts || !opts.quiet) toastSafe(SA.LABEL_FA[surface] + ': ' + state.assignments[surface].name + ' نشست');
    if (!pickerMode) draw();
    return state.assignments[surface];
  }
  function setActiveSurface(surface, openSheet) {
    if (!SA || !SA.SURFACES.includes(surface)) return;
    state.activeSurface = surface; save(); syncSurfaces();
    if (openSheet) {
      assignReturnPicker = true;
      setMore(true);
      const cat = $('#envCatalog');
      if (cat) setTimeout(() => cat.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } else if (!pickerMode) draw();
  }
  function syncSurfaces() {
    if (!SA) return;
    for (const surf of SA.SURFACES) {
      const a = state.assignments[surf];
      document.querySelectorAll('[data-surface-tile="' + surf + '"]').forEach(el => {
        el.textContent = a ? a.name + (a.size ? ' · ' + a.size.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]) : '') : 'انتخاب کن';
      });
      document.querySelectorAll('[data-surface-pick="' + surf + '"]').forEach(el => {
        el.classList.toggle('active', state.activeSurface === surf);
        el.classList.toggle('assigned', !!a);
        const item = a && a.catalogId && window.kcSetarehCatalog ? window.kcSetarehCatalog.find(a.catalogId) : null;
        /* v2.76 برچسب شناور فقط متن کوچک است؛ عکس کاشی رویش نمی‌نشیند. */
        el.style.backgroundImage = el.classList.contains('photo-surface') ? '' : (!a ? ''
          : item && item.img ? 'url("' + item.img + '")'
          : a.tileData ? 'url("' + a.tileData + '")'
          : 'linear-gradient(135deg,' + a.base + ' 55%,' + a.vein + ')');
      });
    }
    const sum = $('#surfSummary');
    if (sum) sum.textContent = SA.hasAny(state.assignments)
      ? SA.summaryFa(state.assignments) + ' — سطح فعال: ' + SA.LABEL_FA[state.activeSurface]
      : 'سطح را انتخاب کن، بعد از کاتالوگ یا عکس کاشی بده.';
    refreshRoomViewer();
  }
  let roomViewer = null, roomViewerTimer = 0;
  function refreshRoomViewer() {
    if (!roomViewer || !document.body.classList.contains('kc-3d-open')) return;
    clearTimeout(roomViewerTimer);
    roomViewerTimer = setTimeout(() => roomViewer.refresh(), 30);
  }
  function initRoomViewer() {
    if (roomViewer || !window.kcRoomViewer) return;
    roomViewer = window.kcRoomViewer.init({
      canvas: $('#roomViewerCanvas'), bar: $('#roomViewerBar'),
      getState: () => state,
      catalogFind: id => CAT ? CAT.find(id) : null,
      onSelect: surface => { state.activeSurface = surface; save(); syncSurfaces(); openSurfaceFlow(surface); },
    });
    window.kcEnvRoomViewer = roomViewer;
  }
  /* v2.77: سه‌بعدی ابزار فرعی است؛ فقط با دکمهٔ «چرخیدن در فضا» باز می‌شود. */
  function open3d() {
    document.body.classList.add('kc-3d-open');
    document.body.classList.remove('kc-result');
    initRoomViewer(); refreshRoomViewer();
    const bar = $('#roomViewerBar'); if (bar) bar.scrollIntoView({ block: 'nearest' });
  }
  function close3d() { document.body.classList.remove('kc-3d-open'); }
  function syncHomeSelected() {
    const el = $('#homeSelected'); if (!el) return;
    const envName = CE && CE.env(state.envId) ? CE.env(state.envId).name : '';
    el.innerHTML = state.tileData
      ? `<img src="${state.tileData}" alt=""><span><b>${escHome(state.tileName || 'کاشی شما')}</b><small>${envName} · سایز ${fa(state.tileW + '×' + state.tileH)} · آمادهٔ ساخت عکس واقعی</small></span>`
      : `<span><b>هنوز عکس کاشی ندادی</b><small>از گالری، دوربین یا کاتالوگ شرکت انتخاب کن؛ محیط پیش‌فرض ${envName} است.</small></span>`;
  }
  const escHome = t => String(t || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  /* ---------- v2.76 مسیر دقیق هر سطح + عکس کامل ---------- */
  let guided = null, finalState = null;
  function surfaceLabel(surface) {
    const spec = window.kcRoomViewer && window.kcRoomViewer.specFor(state.envId);
    return (spec && spec.labels[surface]) || (SA && SA.LABEL_FA[surface]) || surface;
  }
  function defaultSurfaceDims(surface) {
    const saved = state.surfaceDims && state.surfaceDims[state.envId + ':' + surface];
    if (saved) return { w: saved.w, h: saved.h };
    const spec = window.kcRoomViewer && window.kcRoomViewer.specFor(state.envId);
    const d = spec ? window.kcRoomViewer.surfaceDims(spec, surface, state) : [3, 2.7];
    return { w: Math.round(d[0] * 10) / 10, h: Math.round(d[1] * 10) / 10 };
  }
  function tileCalc(g) {
    const cols = Math.ceil((g.surfW * 100 + g.grout) / (g.tileW + g.grout));
    const rows = Math.ceil((g.surfH * 100 + g.grout) / (g.tileH + g.grout));
    const fullCols = Math.floor((g.surfW * 100 + g.grout) / (g.tileW + g.grout));
    const fullRows = Math.floor((g.surfH * 100 + g.grout) / (g.tileH + g.grout));
    const total = cols * rows, full = fullCols * fullRows;
    return { cols, rows, total, full, cuts: Math.max(0, total - full),
      area: g.surfW * g.surfH, withWaste: Math.ceil(total * 1.1) };
  }
  function guidedEl() {
    let el = $('#surfaceFlow');
    if (!el) {
      el = document.createElement('section');
      el.id = 'surfaceFlow'; el.className = 'surface-flow'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      $('.env-scene').appendChild(el);
    }
    return el;
  }
  function openSurfaceFlow(surface) {
    const a = state.assignments[surface] || {};
    const d = defaultSurfaceDims(surface);
    guided = { surface, step: 0, surfW: d.w, surfH: d.h,
      tileW: a.w || state.tileW || 60, tileH: a.h || state.tileH || 60,
      grout: a.groutMm || state.grout || 2, layout: a.layout || state.layout || 'brick',
      rot: a.rot || 0, snap: a.name ? { ...a } : null };
    state.activeSurface = surface; save(); syncSurfaces();
    if (roomViewer) roomViewer.preset(surface);
    document.body.classList.add('kc-surface-flow'); renderSurfaceFlow();
  }
  function closeSurfaceFlow() { guided = null; guidedEl().hidden = true; document.body.classList.remove('kc-surface-flow'); }
  function guidedSummary() {
    const c = tileCalc(guided);
    return surfaceLabel(guided.surface) + ' ' + fa(guided.surfW) + '×' + fa(guided.surfH) + ' متر · کاشی ' +
      fa(guided.tileW) + '×' + fa(guided.tileH) + ' · ' + (R.LAYOUT_FA[guided.layout] || guided.layout) +
      ' · بند ' + fa(guided.grout) + ' میلی‌متر · حدود ' + fa(c.total) + ' کاشی (' + fa(c.cuts) +
      ' برش) · با ۱۰٪ پرت ' + fa(c.withWaste) + ' عدد · مساحت ' + fa(c.area.toFixed(1)) + ' مترمربع';
  }
  function renderSurfaceFlow() {
    if (!guided) return;
    const el = guidedEl(), g = guided, c = tileCalc(g);
    const titles = ['ابعاد این سطح چقدر است؟', 'سایز کاشی چقدر است؟', 'چیدمان را انتخاب کن', 'عکس کاشی را بده', 'نشست روی سطح'];
    let body = '';
    if (g.step === 0) body = `
      <div class="sf-presets">${[[3,2.7],[4,2.7],[3,4],[4,5],[2,2.4]].map(d =>
        `<button type="button" data-sf-dim="${d[0]}x${d[1]}" class="${g.surfW===d[0]&&g.surfH===d[1]?'active':''}">${fa(d[0])}×${fa(d[1])} متر</button>`).join('')}</div>
      <div class="sf-fields"><label>عرض (متر)<input id="sfSurfW" type="number" inputmode="decimal" min="0.4" max="30" step="0.1" value="${g.surfW}"></label>
      <label>${g.surface==='floor'?'طول':'ارتفاع'} (متر)<input id="sfSurfH" type="number" inputmode="decimal" min="0.4" max="30" step="0.1" value="${g.surfH}"></label></div>
      <p class="sf-calc">مساحت: ${fa(c.area.toFixed(1))} مترمربع</p>`;
    else if (g.step === 1) body = `
      <div class="sf-presets">${[[30,30],[40,40],[60,60],[60,120],[80,80],[100,100],[30,60],[40,120]].map(d =>
        `<button type="button" data-sf-tile="${d[0]}x${d[1]}" class="${g.tileW===d[0]&&g.tileH===d[1]?'active':''}">${fa(d[0])}×${fa(d[1])}</button>`).join('')}</div>
      <div class="sf-fields"><label>عرض کاشی (سانتی‌متر)<input id="sfTileW" type="number" inputmode="numeric" min="5" max="240" value="${g.tileW}"></label>
      <label>ارتفاع کاشی (سانتی‌متر)<input id="sfTileH" type="number" inputmode="numeric" min="5" max="240" value="${g.tileH}"></label>
      <label>بندکشی (میلی‌متر)<input id="sfGrout" type="number" inputmode="decimal" min="0" max="12" step="0.5" value="${g.grout}"></label>
      <label>جهت طرح<select id="sfRot">${[0,90,180,270].map(r=>`<option value="${r}" ${g.rot===r?'selected':''}>${fa(r)} درجه</option>`).join('')}</select></label></div>
      <p class="sf-calc">حدود ${fa(c.total)} کاشی · ${fa(c.cuts)} برش · با پرت ${fa(c.withWaste)} عدد</p>`;
    else if (g.step === 2) body = `<div class="sf-layouts">${Object.entries(R.LAYOUT_FA).map(([v,label]) =>
        `<button type="button" data-sf-layout="${v}" class="${g.layout===v?'active':''}"><span class="sf-pattern sf-${v}"></span>${label}</button>`).join('')}</div>
      <p class="sf-calc">${guidedSummary()}</p>`;
    else if (g.step === 3) {
      const items = CAT && CAT.ITEMS ? CAT.ITEMS.filter(x => x.img) : [];
      const same = items.filter(x => x.w === g.tileW && x.h === g.tileH);
      const list = (same.length ? same : items).slice(0, 18);
      body = `<div class="sf-sources">
        <label class="sf-source">از گالری عکس بده<input id="sfGallery" type="file" accept="image/*" hidden></label>
        <label class="sf-source">با دوربین عکس بگیر<input id="sfCamera" type="file" accept="image/*" capture="environment" hidden></label>
        ${state.tileData ? '<button type="button" class="sf-source" id="sfCurrent">همین کاشی فعلی</button>' : ''}
        <button type="button" class="sf-source" id="sfNoPhoto">بدون عکس، فقط سایز و چیدمان</button></div>
        <p class="sf-calc">یا از کاتالوگ شرکت انتخاب کن${same.length ? ' — اول سایزهای هم‌اندازه' : ''}:</p>
        <div class="sf-catalog">${list.map(x => `<button type="button" data-sf-cat="${x.id}"><img src="${x.img}" alt=""><span>${x.name}</span><small>${fa(x.size)} سانتی‌متر</small></button>`).join('')}</div>`;
    } else body = `<p class="sf-done">${guidedSummary()}</p>
      <div class="sf-next-actions">
        <button type="button" id="sfAnother">یک دیوار یا کف دیگر</button>
        <button type="button" id="sfFinal">عکس کامل بده</button>
        <button type="button" id="sfAi">عکس واقعی بساز</button>
      </div>`;
    el.innerHTML = `<div class="sf-head"><button type="button" id="sfBack">${g.step ? 'برگشت' : 'بستن'}</button>
      <div><small>${surfaceLabel(g.surface)} · قدم ${fa(g.step + 1)} از ۵</small><h3>${titles[g.step]}</h3></div></div>
      <div class="sf-progress">${[0,1,2,3,4].map(i=>`<i class="${i<=g.step?'on':''}"></i>`).join('')}</div>
      <div class="sf-body">${body}</div>
      ${g.step < 3 ? '<button type="button" class="sf-next" id="sfNext">ادامه</button>' : ''}`;
    el.hidden = false;
    el.querySelector('#sfBack').onclick = () => { if (g.step) { readGuidedInputs(); g.step--; renderSurfaceFlow(); } else closeSurfaceFlow(); };
    const next = el.querySelector('#sfNext');
    if (next) next.onclick = () => { readGuidedInputs(); g.step++; renderSurfaceFlow(); };
    el.querySelectorAll('[data-sf-dim]').forEach(b => b.onclick = () => { const d=b.dataset.sfDim.split('x'); g.surfW=+d[0]; g.surfH=+d[1]; renderSurfaceFlow(); });
    el.querySelectorAll('[data-sf-tile]').forEach(b => b.onclick = () => { const d=b.dataset.sfTile.split('x'); g.tileW=+d[0]; g.tileH=+d[1]; renderSurfaceFlow(); });
    el.querySelectorAll('[data-sf-layout]').forEach(b => b.onclick = () => { g.layout=b.dataset.sfLayout; renderSurfaceFlow(); });
    el.querySelectorAll('[data-sf-cat]').forEach(b => b.onclick = async () => {
      const item = CAT.find(b.dataset.sfCat); if (!item) return;
      g.tileW=item.w; g.tileH=item.h;
      g.snap={catalogId:item.id,companyId:item.company,companyName:item.companyFa||'ستاره',name:item.name,size:item.size,w:item.w,h:item.h,base:item.base,vein:item.vein,tileData:'',rot:g.rot};
      applyGuided(); g.step=4; renderSurfaceFlow();
    });
    const gal=el.querySelector('#sfGallery'),cam=el.querySelector('#sfCamera');
    if(gal)gal.onchange=()=>guidedPhoto(gal.files[0]);
    if(cam)cam.onchange=()=>guidedPhoto(cam.files[0]);
    const cur=el.querySelector('#sfCurrent'); if(cur)cur.onclick=()=>{g.snap=currentSnapshot();applyGuided();g.step=4;renderSurfaceFlow();};
    const no=el.querySelector('#sfNoPhoto'); if(no)no.onclick=()=>{g.snap={name:'کاشی انتخابی',size:g.tileW+'×'+g.tileH,w:g.tileW,h:g.tileH,base:'#e7ddcb',vein:'#c9b995',tileData:'',rot:g.rot};applyGuided();g.step=4;renderSurfaceFlow();};
    const another=el.querySelector('#sfAnother'); if(another)another.onclick=closeSurfaceFlow;
    const fin=el.querySelector('#sfFinal'); if(fin)fin.onclick=()=>{closeSurfaceFlow();showFinalPhoto();};
    const ai=el.querySelector('#sfAi'); if(ai)ai.onclick=()=>{closeSurfaceFlow();askSampleCount();};
  }
  function readGuidedInputs() {
    if (!guided) return;
    const v=id=>{const e=$(id);return e?+e.value:null;};
    if (v('#sfSurfW')) guided.surfW=Math.min(30,Math.max(.4,v('#sfSurfW')));
    if (v('#sfSurfH')) guided.surfH=Math.min(30,Math.max(.4,v('#sfSurfH')));
    if (v('#sfTileW')) guided.tileW=Math.min(240,Math.max(5,v('#sfTileW')));
    if (v('#sfTileH')) guided.tileH=Math.min(240,Math.max(5,v('#sfTileH')));
    if (v('#sfGrout')!=null && $('#sfGrout')) guided.grout=Math.min(12,Math.max(0,v('#sfGrout')));
    if ($('#sfRot')) guided.rot=+$('#sfRot').value||0;
  }
  async function guidedPhoto(file) {
    if (!file || !guided) return;
    try {
      const url=URL.createObjectURL(file),img=await loadImg(url);URL.revokeObjectURL(url);
      const aspect=guided.tileW/guided.tileH,c=document.createElement('canvas');
      c.width=aspect>=1?768:Math.round(768*aspect);c.height=aspect>=1?Math.round(768/aspect):768;
      const sa=img.naturalWidth/img.naturalHeight,sw=sa>aspect?img.naturalHeight*aspect:img.naturalWidth,sh=sa>aspect?img.naturalHeight:img.naturalWidth/aspect;
      c.getContext('2d').drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,0,0,c.width,c.height);
      guided.snap={name:'کاشی شما',size:guided.tileW+'×'+guided.tileH,w:guided.tileW,h:guided.tileH,base:'#e7ddcb',vein:'#c9b995',tileData:c.toDataURL('image/jpeg',.9),rot:guided.rot};
      state.tileData=guided.snap.tileData;state.tileName='کاشی شما';state.catalogId='';
      applyGuided();guided.step=4;renderSurfaceFlow();
    } catch(e){toastSafe('عکس خوانده نشد؛ یک عکس دیگر بده');}
  }
  function applyGuided() {
    if (!guided || !guided.snap) return;
    if (!state.surfaceDims) state.surfaceDims={};
    state.surfaceDims[state.envId+':'+guided.surface]={w:guided.surfW,h:guided.surfH};
    const snap={...guided.snap,w:guided.tileW,h:guided.tileH,size:guided.tileW+'×'+guided.tileH,rot:guided.rot,
      layout:guided.layout,groutMm:guided.grout,surfW:guided.surfW,surfH:guided.surfH};
    state.layout=guided.layout;state.grout=guided.grout;state.tileW=guided.tileW;state.tileH=guided.tileH;
    assignSurface(guided.surface,snap,{quiet:true});save();syncChips();syncSurfaces();refreshRoomViewer();
    toastSafe(surfaceLabel(guided.surface)+' با سایز و چیدمان دقیق نشست');
  }
  async function stampFinal(image) {
    const img=await loadImg(image),c=document.createElement('canvas');
    c.width=img.naturalWidth;c.height=img.naturalHeight;
    const x=c.getContext('2d');x.drawImage(img,0,0);
    if(window.kcWatermark)kcWatermark.drawCorner(x,c.width,c.height,await kcWatermark.loadLogo());
    return c.toDataURL('image/png');
  }
  function finalEl() {
    let el=$('#finalPreview');
    if(!el){el=document.createElement('section');el.id='finalPreview';el.className='final-preview';el.hidden=true;
      el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el);}
    return el;
  }
  async function openFinalPreview(image,label,source,variants) {
    finalState={rawImage:image,image:await stampFinal(image),label:label||'عکس کامل EMPARS',source:source||'3d',variants:variants||[]};
    renderFinalPreview();
  }
  function renderFinalPreview() {
    if(!finalState)return;const el=finalEl(),f=finalState;
    el.innerHTML=`<div class="fp-head"><button type="button" id="fpBack">برگشت و ویرایش</button><b>عکس کامل</b><span>${f.source==='ai'?'عکس واقعی AI':f.source==='offline'?'چیدمان آفلاین — AI نیست':'نمای سه‌بعدی'}</span></div>
      <div class="fp-stage"><img src="${f.image}" alt="${f.label}"></div>
      ${f.variants.length>1?`<div class="fp-variants">${f.variants.map((v,i)=>`<button type="button" data-fp-var="${i}" class="${v.image===f.rawImage?'active':''}"><img src="${v.image}" alt=""><span>${v.short||v.label||('نمونه '+fa(i+1))}</span></button>`).join('')}</div>`:''}
      <p class="fp-label">${f.label}</p>
      <div class="fp-actions"><button type="button" id="fpSave">ذخیره</button><button type="button" id="fpShare">اشتراک</button>
      <button type="button" id="fpRegen">${f.source==='ai'?'یک نمونه متفاوت دیگر':'عکس واقعی بساز'}</button>
      <button type="button" id="fpEnv">محیط دیگر</button></div>`;
    el.hidden=false;
    el.querySelector('#fpBack').onclick=()=>{el.hidden=true;};
    el.querySelector('#fpSave').onclick=()=>saveFinal(false);
    el.querySelector('#fpEnv').onclick=()=>{el.hidden=true;openAiFlow(1);};
    el.querySelector('#fpShare').onclick=()=>saveFinal(true);
    el.querySelector('#fpRegen').onclick=async()=>{el.hidden=true;
      if(f.source==='ai'){const list=await generateSamples(1,{wizard:true,quality:'standard',preview:false});
        if(list&&list[0])openFinalPreview(list[0].image,list[0].label,'ai',list);}
      else askSampleCount();};
    el.querySelectorAll('[data-fp-var]').forEach(b=>b.onclick=async()=>{const v=f.variants[+b.dataset.fpVar];
      f.rawImage=v.image;f.image=await stampFinal(v.image);f.label=v.label||f.label;renderFinalPreview();});
  }
  async function saveFinal(share) {
    if(!finalState)return;
    try{
      const blob=await (await fetch(finalState.image)).blob();
      const file=new File([blob],'empars-final.png',{type:'image/png'});
      if(share&&navigator.canShare&&navigator.canShare({files:[file]})){
        await navigator.share({files:[file],title:'عکس کامل EMPARS',text:finalState.label});return;
      }
      const a=document.createElement('a');a.download='empars-final.png';a.href=finalState.image;a.click();
      toastSafe(share?'اشتراک فایل روی این مرورگر نیست؛ عکس ذخیره شد':'عکس کامل ذخیره شد');
    }catch(e){/* کاربر اشتراک را بست */}
  }
  async function showFinalPhoto() {
    if(!roomViewer){toastSafe('نمای سه‌بعدی آماده نیست');return;}
    roomViewer.preset('overview');
    await new Promise(r=>setTimeout(r,560));
    const envName=CE&&CE.env(state.envId)?CE.env(state.envId).name:'محیط';
    await openFinalPreview(roomViewer.snapshot({clean:true}),envName+' · '+SA.summaryFa(state.assignments),'3d',[]);
  }

  async function assignCatalogTo(surface, item, opts) {
    if (!item) return null;
    state.catalogId = item.id; state.companyId = item.company || 'setareh'; state.tileName = item.name + ' · ' + item.size;
    state.tileW = item.w; state.tileH = item.h; state.tileScale = 1; state.groutColor = '#d8d2c4';
    if (item.img) {
      try { const im = await loadImg(item.img); const c = document.createElement('canvas');
        c.width = 768; c.height = Math.round(768 * item.h / item.w);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); texture = c;
      } catch (e) { texture = catalogTexture(item); }
    } else texture = catalogTexture(item);
    surfTex[item.id] = texture;
    state.tileData = item.img || texture.toDataURL('image/jpeg', .92); /* مرجع اصلی دوباره فشرده نمی‌شود */
    assignSurface(surface, { catalogId: item.id, companyId: item.company || 'setareh', companyName: item.companyFa || 'ستاره', name: item.name, size: item.size,
      w: item.w, h: item.h, base: item.base, vein: item.vein, tileData: '' }, opts);
    syncCatalog();
    if (assignReturnPicker) { assignReturnPicker = false; setMore(false); enterPicker(); }
    return item;
  }

  /* ---------- عکس کاشی / شرکت ---------- */
  async function processTile(file) {
    const url = URL.createObjectURL(file);
    const img = await loadImg(url); URL.revokeObjectURL(url);
    const aspect = Math.max(.2, Math.min(5, (state.tileW || 60) / (state.tileH || 60)));
    const c = document.createElement('canvas');
    c.width = aspect >= 1 ? 768 : Math.round(768 * aspect);
    c.height = aspect >= 1 ? Math.round(768 / aspect) : 768;
    const srcAspect = img.naturalWidth / img.naturalHeight;
    const sw = srcAspect > aspect ? img.naturalHeight * aspect : img.naturalWidth;
    const sh = srcAspect > aspect ? img.naturalHeight : img.naturalWidth / aspect;
    const x = c.getContext('2d');
    x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    texture = c; aiImg = null;
    const dataUrl = c.toDataURL('image/jpeg', .86);
    const wzOther = wizardOpen && wzUploadSurface && wzUploadSurface !== 'main';
    if (!wzOther) {
      state.tileData = dataUrl;
      document.body.classList.add('kc-tile-ready');
      if (!state.tileName || state.tileName === 'کاشی شما') state.tileName = 'کاشی شما';
      state.catalogId = '';
      surfTex[state.tileName] = c;
    }
    const upCo = companyInfo();
    assignSurface(state.activeSurface, { catalogId: '',
      companyId: upCo ? upCo.id : '', companyName: upCo ? upCo.name : '',
      name: wzOther ? 'طرح ' + SA.LABEL_FA[state.activeSurface] : (state.tileName || 'کاشی شما').split(' · ')[0],
      size: state.tileW + '×' + state.tileH,
      w: state.tileW, h: state.tileH, base: '#e7ddcb', vein: '#c9b995', tileData: dataUrl }, { quiet: true });
    wzUploadSurface = '';
    save();
    if (wizardOpen) renderWizard();
    else if (assignReturnPicker) { assignReturnPicker = false; setMore(false); enterPicker(); }
    else { exitPicker(); draw(); }
    syncHomeSelected(); toastSafe('عکس کاشی نشست ✅ محیط را انتخاب کن و «عکس واقعی بساز» را بزن');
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
  const tileInput = $('#envTileFile'), logoInput = $('#envLogoFile'), tileCamera = $('#envTileCamera');
  tileInput.addEventListener('change', () => { if (tileInput.files[0]) processTile(tileInput.files[0]).catch(() => toastSafe('عکس خوانده نشد')); tileInput.value = ''; });
  if (tileCamera) tileCamera.addEventListener('change', () => { if (tileCamera.files[0]) processTile(tileCamera.files[0]).catch(() => toastSafe('عکس خوانده نشد')); tileCamera.value = ''; });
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
    /* بدون عکس واقعی، طرح جعلی شبیه بقیه ساخته نمی‌شود؛ جای خالی ساده و صادقانه است. */
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * item.h / item.w);
    const x = c.getContext('2d'); x.fillStyle = item.base || '#e7ddcb'; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = 'rgba(90,75,50,.35)'; x.lineWidth = 6; x.strokeRect(3, 3, c.width - 6, c.height - 6);
    x.fillStyle = 'rgba(70,58,38,.72)'; x.font = '700 34px Vazirmatn, sans-serif'; x.textAlign = 'center';
    x.fillText('عکس ندارد', c.width / 2, c.height / 2);
    return c;
  }
  async function applyCatalog(item) {
    return assignCatalogTo(state.activeSurface, item);
  }
  function syncCatalog() {
    if (!CAT) return;
    const sz = $('#envSizes'), box = $('#envCatalog'); if (!sz || !box) return;
    const coBox = $('#envCatalogCompanies');
    if (coBox) { coBox.innerHTML = [{id:'all',name:'همه شرکت‌ها'}, ...CAT.companies()].map(c =>
      `<button type="button" class="env-chip${(state.catalogCompany||'all') === c.id ? ' active' : ''}" data-company="${c.id}">${c.name}</button>`).join('');
      coBox.querySelectorAll('[data-company]').forEach(b => b.addEventListener('click', () => { state.catalogCompany = b.dataset.company; state.catalogSize = 'all'; save(); syncCatalog(); })); }
    sz.innerHTML = ['all', ...CAT.sizes(state.catalogCompany)].map(v =>
      `<button type="button" class="env-chip${state.catalogSize === v ? ' active' : ''}" data-size="${v}">${v === 'all' ? 'همه سایزها' : v.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d])}</button>`).join('');
    sz.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => { state.catalogSize = b.dataset.size; save(); syncCatalog(); }));
    const catItems = CAT.bySize(state.catalogSize, state.catalogCompany).slice().sort((a, b) =>
      (a.w * a.h) - (b.w * b.h) || a.w - b.w || a.name.localeCompare(b.name, 'fa'));
    let lastSize = '';
    box.innerHTML = catItems.map(it => {
      const head = (state.catalogSize === 'all' && it.size !== lastSize)
        ? `<div class="env-cat-size">سایز ${fa(it.size)} سانتی‌متر</div>` : '';
      lastSize = it.size;
      return head +
      `<button type="button" class="env-cat${state.catalogId === it.id ? ' active' : ''}" data-id="${it.id}">
        ${it.img ? `<img src="${it.img}" alt="${it.name}" loading="lazy">` : `<span class="env-cat-sw" style="background:linear-gradient(135deg,${it.base} 55%,${it.vein})"></span>`}
        <b>${it.name}</b><small>${it.companyFa || ''} · ${it.size.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d])}${it.faces && it.faces.length > 1 ? ' · ' + fa(it.faces.length) + ' فیس' : ''}${it.finish ? ' · ' + it.finish : ''}${it.img ? '' : ' · عکس ندارد'}</small></button>`; }).join('');
    box.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => applyCatalog(CAT.find(b.dataset.id))));
  }

  /* ---------- خلق طرح زیبا روی عکس واقعی ---------- */
  function applyDesign(d) { exitHero();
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
    const st = $('#envStatus'); if (st) st.textContent = '' + d.title + ' — ' + d.reason;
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
  if (designBtn) designBtn.addEventListener('click', () => { createDesigns(); if (!state.decor.length) stageDecor(); toastSafe('ست آماده ساختم: طرح زیبا + دکور هماهنگ '); });

  /* ---------- پارامترهای طراحی v2.36 ---------- */
  let gallery = [];
  try { gallery = JSON.parse(localStorage.getItem('kcGallery235') || '[]'); if (!Array.isArray(gallery)) gallery = []; } catch (e) {}
  function saveGallery() {
    try { localStorage.setItem('kcGallery235', JSON.stringify(gallery.slice(0, 12))); }
    catch (e) { try { localStorage.setItem('kcGallery235', JSON.stringify(gallery.slice(0, 4))); } catch (_) {} }
  }
  /* v2.59 ذخیرهٔ عکس ساخته‌شده در آلبوم عکس گوشی.
     مرورگر اجازهٔ نوشتن مستقیم در آلبوم نمی‌دهد؛ با اشتراک فایل، خود کاربر
     «ذخیره در آلبوم/Photos» را انتخاب می‌کند. بدون اشتراک، دانلود می‌شود و
     در گالری گوشی می‌نشیند. لوگوی MFS مشکی شفاف گوشهٔ پایین می‌ماند. */
  /* v2.63 گزارش فعالیت مدیر اصلی: ذخیره/اشتراک طرح با شرکت/محیط/سایز */
  function logActivity(type, detail) {
    try {
      if (!window.kcLogActivity) return;
      const t = tileSpec();
      const envInfo = CE && CE.env ? CE.env(state.envId) : null;
      window.kcLogActivity(type, { company: t.companyName || '', environment: envInfo ? envInfo.name : state.envId,
        size: t.size, detail: detail || t.name || '' });
    } catch (e) {}
  }
  async function saveToAlbum(image, label) {
    try {
      const im = await loadImg(image);
      const c = document.createElement('canvas');
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      if (window.kcWatermark) kcWatermark.drawCorner(x, c.width, c.height, await kcWatermark.loadLogo());
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
      const name = 'kashichin-' + new Date().toISOString().slice(0, 10) + '-' + Date.now() % 100000 + '.jpg';
      const file = new File([blob], name, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: label || 'طرح کاشی EMPARS' });
        logActivity('design_saved', label || '');
        toastSafe('از منو «ذخیره در آلبوم عکس» را بزن عزیزم');
        return true;
      }
      const a = document.createElement('a');
      a.download = name; a.href = URL.createObjectURL(blob); a.click();
      logActivity('design_saved', label || '');
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toastSafe('عکس ذخیره شد؛ در آلبوم/دانلودهای گوشی پیداش می‌کنی');
      return true;
    } catch (e) { return false; /* کاربر منو را بست */ }
  }
  /* v2.57 نتیجه: تمام‌صفحه، قبل/بعد، دانلود، علاقه‌مندی */
  function openResultPreview(g) {
    let m = document.getElementById('kcResultModal');
    if (!m) {
      m = document.createElement('div'); m.id = 'kcResultModal'; m.className = 'kc-result-modal';
      m.innerHTML = '<button type="button" class="kc-rm-close kc-back-text">برگشت</button>' +
        '<div class="kc-rm-stage"><img class="kc-rm-after" alt="طرح ساخته‌شده"><img class="kc-rm-before" alt="کاشی اصلی">' +
        '<input type="range" class="kc-rm-range" min="0" max="100" value="100" aria-label="قبل و بعد"></div>' +
        '<p class="kc-rm-label"></p><div class="kc-rm-actions">' +
        '<button type="button" class="kc-rm-fav">☆ علاقه‌مندی</button>' +
        '<button type="button" class="kc-rm-album">ذخیره در آلبوم عکس</button>' +
        '<a class="kc-rm-download" download="kashichin-design.jpg">دانلود عکس</a></div>';
      document.body.appendChild(m);
      m.querySelector('.kc-rm-close').addEventListener('click', () => { m.hidden = true; });
      m.querySelector('.kc-rm-range').addEventListener('input', e => {
        m.querySelector('.kc-rm-before').style.clipPath = 'inset(0 ' + (100 - e.target.value) + '% 0 0)';
      });
    }
    m.hidden = false;
    m.querySelector('.kc-rm-after').src = g.img;
    const before = (state.tile && (state.tile.imgData || state.tile.img)) || g.img;
    const bImg = m.querySelector('.kc-rm-before'); bImg.src = before; bImg.style.clipPath = 'inset(0 0 0 0)';
    m.querySelector('.kc-rm-range').value = 100;
    m.querySelector('.kc-rm-label').textContent = g.label || 'طرح ساخته‌شده';
    m.querySelector('.kc-rm-download').href = g.img;
    m.querySelector('.kc-rm-album').onclick = () => saveToAlbum(g.img, g.label);
    const favBtn = m.querySelector('.kc-rm-fav');
    favBtn.textContent = g.fav ? '★ علاقه‌مندی' : '☆ علاقه‌مندی';
    favBtn.onclick = () => { g.fav = !g.fav; saveGallery(); syncGallery(); favBtn.textContent = g.fav ? '★ علاقه‌مندی' : '☆ علاقه‌مندی'; };
  }
  function syncGallery() {
    const box = $('#envGallery'); if (!box) return;
    box.innerHTML = gallery.length ? gallery.map((g, i) =>
      `<span class="env-thumb-wrap"><button type="button" class="env-thumb" data-g="${i}" title="${g.label || 'طرح ساخته‌شده'}">
         <img src="${g.img}" alt="${g.label || ''}"><span>${g.label || 'طرح AI'}</span></button>
       <button type="button" class="env-fav${g.fav ? ' on' : ''}" data-fav="${i}" aria-label="علاقه‌مندی">${g.fav ? '★' : '☆'}</button></span>`).join('')
      : '<p class="env-hint">هنوز طرحی ساخته نشده؛ پارامترها را بچین و «بسازش» را بزن </p>';
    syncTools();
    box.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', async () => {
      const g = gallery[+b.dataset.g];
      aiImg = await loadImg(g.img); fadeScene(); draw(); openResultPreview(g);
    }));
    box.querySelectorAll('[data-fav]').forEach(b => b.addEventListener('click', () => {
      const g = gallery[+b.dataset.fav]; g.fav = !g.fav; saveGallery(); syncGallery();
      toastSafe(g.fav ? 'به علاقه‌مندی‌ها اضافه شد ★' : 'از علاقه‌مندی‌ها برداشته شد');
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
    if (sum) sum.textContent = '' + DP.summaryFa(state.design) +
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
    toastSafe('' + (p ? p.fa : 'پیش‌تنظیم') + ' نشست؛ «بسازش» را بزن تا واقعی شود');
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
        el.textContent = '⚠کلید هوش مصنوعی هنوز نیست؛ در Vercel EMPARS این‌ها را خودت بگذار: ' +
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
  async function processRoomPhoto(file) { exitHero();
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
    roomDetected = null; roomOverlay = null; roomOverlayOn = false;
    state.customImg = c.toDataURL('image/jpeg', .82);
    state.customQuad = quad; state.sceneId = 'custom-room'; state.surface = 'floor';
    state.cornerEdit = true; sceneImg = null; aiImg = null;
    save(); syncChips(); syncSurface(); syncTools(); draw();
    toastSafe('اتاق مشتری نشست کف خودکار پیشنهاد شد' +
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
    if (out && calc && DT) out.textContent = '' + DT.calcTextFa(calc, state.tileName);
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
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.drawImage(cv, 0, 0);
    if (window.kcWatermark) kcWatermark.drawCorner(x, W, H, await kcWatermark.loadLogo());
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
      const file = new File([blob], 'empars-design.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: state.company || 'طرح کاشی', text });
        logActivity('design_shared', state.tileName || '');
        toastSafe('از منوی اشتراک، واتساپ را انتخاب کن ');
        return;
      }
      const a = document.createElement('a');
      a.download = 'empars-design.png'; a.href = c.toDataURL('image/png'); a.click();
      window.open(DT ? DT.whatsappUrl(text) : 'https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      logActivity('design_shared', state.tileName || '');
      toastSafe('عکس ذخیره شد و واتساپ باز شد؛ عکس را همان‌جا پیوست کن ');
    } catch (e) { /* کاربر اشتراک را بست؛ چیزی ارسال نشد */ }
  }
  async function bgRemove() {
    const hint = $('#envBgHint');
    if (!state.tileData) { toastSafe('اول عکس کاشی را بده، بعد پس‌زمینه‌اش را برمی‌دارم '); return; }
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
        save(); draw(); toastSafe('پس‌زمینهٔ عکس کاشی برداشته شد ✅');
      } else if (j.mode === 'rate-limited') toastSafe('کمی صبر کن عزیزم؛ سقف حذف پس‌زمینه پر شده.');
      else {
        toastSafe('حذف پس‌زمینه هنوز روشن نیست؛ کلید Poof رایگان را در Vercel بگذار: POOF_API_KEY');
        if (hint) hint.textContent = 'برای روشن‌شدن: در poof.bg حساب رایگان بساز و POOF_API_KEY را خودت در Vercel EMPARS (Production) بگذار؛ ماهی ۱۰۰ عکس رایگان.';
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
    if (state.sceneId !== 'custom-room') { toastSafe('اول عکس اتاق مشتری را بده '); return; }
    state.cornerEdit = !state.cornerEdit; save(); syncTools(); draw();
  });
  /* ---------- v2.73 تشخیص کف و دیوار روی گوشی (دانلود فقط با لمس) ---------- */
  async function syncRoomDetect() {
    const dl = $('#roomDetectDownload'), run = $('#roomDetectRun'), del = $('#roomDetectDelete'),
      hint = $('#roomDetectHint'), ov = $('#roomDetectOverlay');
    if (!RD || !dl) return;
    const ready = await RD.isDownloaded().catch(() => false);
    dl.hidden = ready; run.hidden = !ready; del.hidden = !ready;
    if (ov) ov.hidden = !roomDetected;
    if (hint && !roomDetected) hint.textContent = ready
      ? 'تشخیص روی گوشی آماده است و آفلاین کار می‌کند؛ عکس اتاق مشتری را بده و دکمهٔ تشخیص را بزن.'
      : 'اختیاری است و فقط با لمس تو حدود ۴۳ مگابایت دانلود می‌شود؛ بعدش آفلاین کار می‌کند و عکس اتاق از گوشی بیرون نمی‌رود.';
  }
  function roomDetectLegend() {
    const box = $('#roomDetectLegend'); if (!box || !RD || !roomDetected) return;
    box.hidden = false;
    box.innerHTML = RD.CLASSES.filter(c => c !== 'other' && roomDetected.summary[c].pct >= 1)
      .map(c => { const col = RD.COLORS[c];
        return '<span style="background:rgba(' + col.join(',') + ',.35)">' + RD.LABEL_FA[c] + ' ' +
          fa(roomDetected.summary[c].pct) + '٪</span>'; }).join('') +
      '<span>روی کف یا دیوار عکس بزن تا همان سطح انتخاب شود</span>';
  }
  const rdDl = $('#roomDetectDownload'), rdRun = $('#roomDetectRun'), rdDel = $('#roomDetectDelete'),
    rdCancel = $('#roomDetectCancel'), rdOv = $('#roomDetectOverlay'), rdProg = $('#roomDetectProgress');
  if (rdDl && RD) rdDl.addEventListener('click', async () => {
    roomDetectAbort = new AbortController();
    rdDl.hidden = true; if (rdCancel) rdCancel.hidden = false; if (rdProg) { rdProg.hidden = false; rdProg.value = 0; }
    try {
      await RD.download((done, total) => { if (rdProg) rdProg.value = Math.round(done / total * 100); },
        roomDetectAbort.signal);
      toastSafe('تشخیص کف و دیوار روی گوشی آماده شد');
    } catch (e) {
      toastSafe(e && e.name === 'AbortError' ? 'دانلود لغو شد؛ هر وقت خواستی دوباره بزن'
        : 'دانلود کامل نشد؛ اینترنت را چک کن و دوباره بزن');
    } finally {
      roomDetectAbort = null;
      if (rdCancel) rdCancel.hidden = true; if (rdProg) rdProg.hidden = true;
      syncRoomDetect();
    }
  });
  if (rdCancel) rdCancel.addEventListener('click', () => { if (roomDetectAbort) roomDetectAbort.abort(); });
  if (rdDel && RD) rdDel.addEventListener('click', async () => {
    await RD.removeDownload(); roomDetected = null; roomOverlay = null; roomOverlayOn = false;
    const box = $('#roomDetectLegend'); if (box) box.hidden = true;
    toastSafe('دانلود تشخیص حذف شد'); syncRoomDetect(); draw();
  });
  if (rdOv) rdOv.addEventListener('click', () => {
    roomOverlayOn = !roomOverlayOn;
    rdOv.textContent = roomOverlayOn ? 'پنهان کردن رنگ‌ها' : 'نشان دادن رنگ‌ها';
    draw();
  });
  if (rdRun && RD) rdRun.addEventListener('click', async () => {
    if (state.sceneId !== 'custom-room' || !state.customImg) {
      toastSafe('اول عکس اتاق مشتری را بده'); return;
    }
    rdRun.disabled = true; rdRun.textContent = 'دارد کف و دیوار را می‌بیند…';
    try {
      const img = await ensureSceneImg();
      roomDetected = await RD.detect(img);
      roomOverlay = RD.overlayCanvas(roomDetected);
      roomOverlayOn = true;
      if (roomDetected.floorQuad) { state.customQuad = roomDetected.floorQuad; state.cornerEdit = false; }
      aiImg = null; save(); syncTools(); roomDetectLegend(); syncRoomDetect(); draw();
      const f = roomDetected.summary.floor.pct, w = roomDetected.summary.wall.pct;
      toastSafe('کف ' + fa(f) + '٪ و دیوار ' + fa(w) + '٪ دیده شد؛ روی سطح بزن');
    } catch (e) {
      roomDetected = null; roomOverlay = null; roomOverlayOn = false;
      toastSafe('تشخیص روی این گوشی نشد؛ انتخاب دستی سطح و گوشه‌ها سر جایش است');
    } finally { rdRun.disabled = false; rdRun.textContent = 'کف و دیوار را تشخیص بده'; }
  });
  syncRoomDetect();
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
    if (box) { box.hidden = false; box.textContent = 'هوش مصنوعی دارد اتاق را می‌بیند… (اول OpenRouter رایگان)'; }
    try {
      const r = await fetch('api/room-analyze', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.analysis) {
        if (j.neurons > 0) recordQuota('moondream', j.neurons);
        lastHints = j.hints || null;
        const who = j.provider === 'openrouter-vision' ? 'OpenRouter رایگان — بدون مصرف سهمیهٔ طراحی' : 'Moondream';
        if (box) box.textContent = 'تحلیل اتاق (' + who + '):\n' + j.analysis +
          (j.warningFa ? '\n' + j.warningFa : '');
        if (applyBtn) applyBtn.hidden = !(lastHints && (lastHints.room || lastHints.style));
      } else {
        const messages = {
          quota: j.messageFa || 'سقف سهمیهٔ امروز پر شد؛ فردا دوباره تلاش کن یا کیفیت معمولی را انتخاب کن.',
          'rate-limited': 'کمی صبر کن عزیزم؛ سقف ساخت عکس در دقیقه پر شده، یک دقیقه دیگر دوباره بزن.',
          offline: 'هوش مصنوعی روی سرور تنظیم نشده یا در دسترس نیست؛ اینترنت و ورودت را چک کن و دوباره تلاش کن.',
          upstream: 'مدل هوش مصنوعی این بار عکس را برنگرداند؛ با یک محیط و زاویهٔ متفاوت دوباره می‌سازم.',
        };
        const messageFa = j.messageFa || messages[j.mode] || messages.upstream;
        if (j.mode === 'quota') renderQuota();
        checkAiState();
        return { ok: false, mode: j.mode || 'upstream', messageFa };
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
    toastSafe('پیشنهاد تحلیل روی صحنه نشست ');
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
      ? 'نتیجهٔ معنایی bge-m3 — روی هر طرح بزن تا روی کف بنشیند.'
      : 'نتیجهٔ آفلاین کلیدواژه‌ای — روی هر طرح بزن تا روی کف بنشیند.';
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

  /* ---------- v2.47 شرکت و محیط ---------- */
  function syncPicker() {
    if (!CE) return;
    const box = $('#envCompanies'), grid = $('#envEnvironments');
    if (box) {
      box.innerHTML = [{id:'all',name:'همه شرکت‌ها'}].concat(CE.COMPANIES).map(c =>
        `<button type="button" class="env-chip${state.companyId===c.id?' active':''}" data-company="${c.id}">${c.name}</button>`).join('');
      box.querySelectorAll('[data-company]').forEach(b => b.addEventListener('click', () => {
        state.companyId = b.dataset.company;
        const list = CE.envsFor(state.companyId);
        if (!list.some(e => e.id === state.envId) && list[0]) selectEnv(list[0].id, false);
        save(); syncPicker();
      }));
    }
    const c = CE.company(state.companyId);
    const note = $('#envCompanyNote');
    if (note) note.textContent = c ? c.name + ' — ' + c.note : 'ستاره، امین و حافظ اصلی‌اند؛ نانو سرامیک تزئینی است.';
    if (grid) {
      grid.innerHTML = CE.envsFor(state.companyId).map(e =>
        `<button type="button" class="env-envcard${state.envId===e.id?' active':''}" data-env="${e.id}">
          ${e.photo ? `<img src="${e.photo}" alt="${e.name}" loading="lazy">` : '<span class="env-envwait">عکس در راه</span>'}
          <b>${e.name}</b><small>${CE.companiesFor(e.id).map(x=>x.name).join(' · ')}</small></button>`).join('');
      grid.querySelectorAll('[data-env]').forEach(b => b.addEventListener('click', () => selectEnv(b.dataset.env, true)));
    }
    const e = CE.env(state.envId), en = $('#envEnvNote');
    if (en && e) en.textContent = e.photo
      ? e.name + ' با عکس واقعی آماده است؛ سطح خودش انتخاب شد.'
      : e.name + ' — عکس واقعی در راه است؛ فعلاً عکس مشتری را بده یا با «بسازش» AI بساز.';
  }
  function selectEnv(id, announce) {
    if (!CE) return;
    const e = CE.env(id); if (!e) return;
    exitHero();
    state.envId = e.id; state.room = e.room; state.surface = e.surface; if (SA) state.activeSurface = e.surface === 'wall' ? 'facing' : 'floor'; aiImg = null;
    if (e.sceneId) { state.sceneId = e.sceneId; sceneImg = null; }
    save(); syncSurface(); syncPicker(); syncChips(); syncSurfaces(); if (typeof syncHomeEnv === 'function') syncHomeEnv(); draw(); refreshRoomViewer();
    if (announce) toastSafe(e.name + ' سه‌بعدی آماده شد؛ بچرخان و هر سطح را جدا انتخاب کن');
  }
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
        state.layout = b.dataset.v; aiImg = null; save(); syncChips(); draw(); refreshRoomViewer();
      }));
    }
  }
  function setSceneId(id) { exitHero();
    state.sceneId = id;
    const sp = LIVE_SPACES.find(s => s.id === id);
    if (sp) state.room = sp.room;
    sceneImg = null; aiImg = null; save(); syncChips(); draw();
  }
  function bindRange(id, key, fmt) {
    const el = $(id); if (!el) return;
    el.value = state[key];
    const out = $(id + 'Val'); if (out) out.textContent = fmt(state[key]);
    el.addEventListener('input', () => { state[key] = +el.value; if (out) out.textContent = fmt(state[key]); aiImg = null; save(); draw(); if (key === 'grout') refreshRoomViewer(); });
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
    if (!state.compare) {
      /* لمس سطح روی عکس واقعی = انتخاب همان سطح و باز شدن کاتالوگ (الگوی Roomvo) */
      const sx = e.clientX, sy = e.clientY;
      const upTap = ev => {
        removeEventListener('pointerup', upTap);
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 12 || pickerMode || !SA || !lastRect) return;
        const r = cv.getBoundingClientRect();
        const bx = (ev.clientX - r.left) / r.width * cv.width;
        const by = (ev.clientY - r.top) / r.height * cv.height;
        const u = (bx - lastRect.x) / lastRect.w, v = (by - lastRect.y) / lastRect.h;
        const hit = (roomDetected && RD && state.sceneId === 'custom-room')
          ? (RD.surfaceAt(roomDetected.mask, roomDetected.w, roomDetected.h, u, v) || SA.hitSurface(scene(), u, v))
          : SA.hitSurface(scene(), u, v);
        if (hit) { setActiveSurface(hit, true); toastSafe(SA.LABEL_FA[hit] + ' انتخاب شد؛ کاشی‌اش را بزن'); }
      };
      addEventListener('pointerup', upTap);
      return;
    }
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
    if (h) h.textContent = 'هلدینگ سامان'; /* سربرگ ثابت است؛ نام شرکت برای خروجی است */
  }
  $('#envTileBtn').addEventListener('click', () => { assignReturnPicker = true; tileInput.click(); });
  const sheet = $('#envSheet'), handle = $('#envHandle');
  function setMore(open) {
    document.body.classList.toggle('kc-more', !!open);
    if (sheet) sheet.classList.toggle('open', !!open);
    const lb = $('#envHandleLabel'); if (lb) lb.textContent = open ? 'برگشت' : 'سطح‌ها و کاشی';
    const bm = $('#btnMore'); if (bm) bm.textContent = open ? 'برگشت' : 'سطح‌ها و کاشی';
    if (open) syncSurfaces();
    if (typeof moveTabBubble === 'function') requestAnimationFrame(moveTabBubble);
  }
  if (handle && sheet) handle.addEventListener('click', () => setMore(!document.body.classList.contains('kc-more')));
  const btnMore = $('#btnMore');
  if (btnMore) btnMore.addEventListener('click', () => setMore(!document.body.classList.contains('kc-more')));
  document.querySelectorAll('[data-surface-pick]').forEach(b =>
    b.addEventListener('click', () => setActiveSurface(b.dataset.surfacePick, true)));
  const surfAi = $('#surfAiBtn');
  if (surfAi) surfAi.addEventListener('click', () => askSampleCount());
  const backBtn = $('#surfBackBtn');
  if (backBtn) backBtn.addEventListener('click', () => { setMore(false); enterPicker(); });
  const allBtn = $('#surfAllBtn');
  if (allBtn) allBtn.addEventListener('click', () => {
    const snap = state.assignments[state.activeSurface] || currentSnapshot();
    for (const surf of SA.SURFACES) state.assignments = SA.assign(state.assignments, surf, snap);
    aiImg = null; save(); syncSurfaces(); if (!pickerMode) draw();
    toastSafe('همین کاشی برای همهٔ سطح‌ها نشست');
  });
  const clearSurfBtn = $('#surfClearBtn');
  if (clearSurfBtn) clearSurfBtn.addEventListener('click', () => {
    state.assignments = SA.empty(); aiImg = null; save(); syncSurfaces();
    if (!pickerMode) draw(); toastSafe('سطح‌ها پاک شدند');
  });
  const buildBtn = $('#envBuildBtn');
  if (buildBtn) buildBtn.addEventListener('click', () => askSampleCount());
  /* ---------- v2.59 ویزارد MOBO: طرح ← چیدمان ← سایز ← محیط ← دیوارها ← ساخت ----------
     MOBO قدم‌به‌قدم می‌پرسد؛ اطلاعات که کامل شد عکس ساخته می‌شود.
     هر دیوار/کف می‌تواند طرح خودش را داشته باشد (مثل سرویس سه‌دیواره). */
  const WZ_STEPS = ['عکس کاشی', 'کجا؟', 'سایز و چیدمان', 'ساخت عکس واقعی'];
  const WZ_SIZES = [[30,60],[40,40],[40,100],[40,120],[60,60],[60,120],[80,80],[100,100],[120,120]];
  const WZ_DEFAULT_SURFACES = {
    'living-floor': ['floor'], 'room-wall': ['facing'],
    'bath-wall': ['facing','left','right'], 'bath-floor': ['floor'],
    'kitchen': ['facing','floor'], 'yard-outdoor': ['floor'],
    'pool-inside': ['facing','left','right','floor'], 'pool-around': ['floor','facing'],
    'facade': ['facing'], 'traditional': ['facing','floor'],
  };
  let wizardOpen = false, wzStep = 0, wzUploadSurface = '', wzSampleCount = Math.max(1, Math.min(3, +state.sampleCount || 1)), wzQuality = 'standard';
  let wzSurfaces = { facing: true, left: true, right: true, floor: false };
  let wzSurfW = 3, wzSurfH = 2.7, wzViewMode = 'varied';
  const escHtml = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function wzSetDefaultSurfaces() {
    const list = WZ_DEFAULT_SURFACES[state.envId] || ['floor'];
    wzSurfaces = { facing: false, left: false, right: false, floor: false };
    list.forEach(s => { wzSurfaces[s] = true; });
  }
  /* عکس‌های کاتالوگ شرکت بر اساس سایز دسته‌بندی می‌شوند */
  function wzCatalogOptions(selectedId) {
    if (!CAT) return '';
    const bySize = {};
    for (const it of CAT.ITEMS.filter(i => !state.companyId || state.companyId === 'all' || i.company === state.companyId)) (bySize[it.size] = bySize[it.size] || []).push(it);
    const sizes = Object.keys(bySize).sort((a, b) => {
      const pa = a.split('×').map(Number), pb = b.split('×').map(Number);
      return (pa[0] * pa[1]) - (pb[0] * pb[1]) || pa[0] - pb[0];
    });
    return '<option value="">از کاتالوگ شرکت، بر اساس سایز انتخاب کن…</option>' + sizes.map(size =>
      `<optgroup label="سایز ${fa(size)} — ${fa(bySize[size].length)} طرح">` +
      bySize[size].map(it =>
        `<option value="${it.id}"${it.id === selectedId ? ' selected' : ''}>${escHtml(it.name)} · ${fa(it.size)}${it.finish ? ' · ' + escHtml(it.finish) : ''}</option>`).join('') +
      '</optgroup>').join('');
  }
  function wzSurfaceThumb(a) {
    if (!a) return '<span class="wz-thumb wz-thumb-empty">بدون طرح</span>';
    const item = a.catalogId && CAT ? CAT.find(a.catalogId) : null;
    if (item && item.img) return `<img class="wz-thumb" src="${item.img}" alt="">`;
    if (a.tileData) return `<img class="wz-thumb" src="${a.tileData}" alt="">`;
    return `<span class="wz-thumb" style="background:linear-gradient(135deg,${a.base || '#e7ddcb'} 55%,${a.vein || '#c9b995'})"></span>`;
  }
  function wzBody() {
    if (wzStep === 0) { const co = companyInfo(); return `
      <h3>عکس کاشی بده</h3>
      <p class="wz-q">از گالری، دوربین یا کاتالوگ شرکت. همین عکس، طرح دقیق فضای واقعی می‌شود.</p>
      ${state.tileData ? `<div class="wz-selected"><img src="${state.tileData}" alt="طرح کاشی"><span><b>${escHtml(state.tileName || 'کاشی شما')}</b><small>سایز فعلی ${fa(state.tileW + '×' + state.tileH)} سانتی‌متر</small></span></div>` : ''}
      <div class="wz-source-grid">
        <button type="button" class="wz-source" id="wzGallery"><b>از گالری</b><span>عکس کاشی را انتخاب کن</span></button>
        <button type="button" class="wz-source" id="wzCamera"><b>با دوربین</b><span>همین حالا عکس بگیر</span></button>
        <button type="button" class="wz-source" id="wzCatalogBtn"><b>کاتالوگ شرکت</b><span>طرح آماده انتخاب کن</span></button>
      </div>
      <div id="wzCatalogWrap" ${state.catalogId ? '' : 'hidden'}>
        <select class="wz-select" id="wzCatalogMain" aria-label="انتخاب طرح از کاتالوگ">${wzCatalogOptions(state.catalogId)}</select>
      </div>
      <details class="wz-company"><summary>شرکت کاشی (اختیاری)</summary>
        <div class="wz-grid">${(CE ? CE.COMPANIES : []).map(c =>
          `<button type="button" class="wz-chip${state.companyId === c.id ? ' active' : ''}" data-wz-company="${c.id}">${c.name}</button>`).join('')}</div>
        ${co ? `<p class="wz-q">MOBO می‌داند: ${escHtml(co.infoFa)}</p>` : ''}
      </details>
      <input class="wz-input" id="wzTileName" type="text" placeholder="اسم طرح، اگر می‌دانی؛ مثلاً پرادو ۲۰۱" value="${escHtml((state.tileName || '').split(' · ')[0] === 'کاشی شما' ? '' : (state.tileName || '').split(' · ')[0])}">`; }
    if (wzStep === 1) return `
      <h3>کجا ببینیمش؟</h3>
      <p class="wz-q">محیط را انتخاب کن؛ سطح و ابعاد پیش‌فرض آماده است، اگر خواستی عوضش کن.</p>
      <div class="wz-grid wz-grid-env">${(CE ? CE.ENVS : []).map(e =>
        `<button type="button" class="wz-chip${state.envId === e.id ? ' active' : ''}" data-wz-env="${e.id}">${e.name}</button>`).join('')}</div>
      <p class="wz-q"><b>کدام سطح‌ها کاشی شوند؟</b> هر سطح می‌تواند بعداً طرح جدا بگیرد.</p>
      <div class="wz-grid">${SA.SURFACES.map(s =>
        `<button type="button" class="wz-chip${wzSurfaces[s] ? ' active' : ''}" data-wz-surface="${s}">${SA.LABEL_FA[s]}</button>`).join('')}</div>
      <div class="wz-size-row">
        <label>عرض سطح اصلی (متر)<input class="wz-input" id="wzSurfW" type="number" min="0.5" max="30" step="0.1" inputmode="decimal" value="${wzSurfW}"></label>
        <label>ارتفاع/عمق سطح (متر)<input class="wz-input" id="wzSurfH" type="number" min="0.5" max="30" step="0.1" inputmode="decimal" value="${wzSurfH}"></label>
      </div>
      <p class="wz-q">مثلاً دیوار ۳×۴ متر. این ابعاد برای مقیاس واقعی کاشی به هوش مصنوعی داده می‌شود.</p>`;
    if (wzStep === 2) return `
      <h3>سایز و چیدمان</h3>
      <p class="wz-q">سایز واقعی کاشی و نوع نشستنش؛ پیش‌فرض‌ها آماده‌اند.</p>
      <div class="wz-grid">${WZ_SIZES.map(([w, h]) =>
        `<button type="button" class="wz-chip${state.tileW === w && state.tileH === h ? ' active' : ''}" data-wz-size="${w}x${h}">${fa(w + '×' + h)}</button>`).join('')}</div>
      <div class="wz-size-row">
        <label>عرض کاشی (سم)<input class="wz-input" id="wzSizeW" type="number" min="10" max="240" inputmode="numeric" value="${state.tileW}"></label>
        <label>طول کاشی (سم)<input class="wz-input" id="wzSizeH" type="number" min="10" max="240" inputmode="numeric" value="${state.tileH}"></label>
      </div>
      <p class="wz-q"><b>چیدمان</b></p>
      <div class="wz-grid">${Object.entries(R.LAYOUT_FA).map(([v, label]) =>
        `<button type="button" class="wz-chip${state.layout === v ? ' active' : ''}" data-wz-layout="${v}">${label}</button>`).join('')}</div>
      <p class="wz-q"><b>بندکشی</b></p>
      <div class="wz-grid wz-grout-grid">${[1,2,3,5].map(g =>
        `<button type="button" class="wz-chip${state.grout === g ? ' active' : ''}" data-wz-grout="${g}">${fa(g)} میلی‌متر</button>`).join('')}</div>`;
    const envName = CE && CE.env(state.envId) ? CE.env(state.envId).name : state.envId;
    const surfLines = SA.SURFACES.filter(s => wzSurfaces[s]).map(s => {
      const a = state.assignments[s];
      return `<li><b>${SA.LABEL_FA[s]}:</b> ${a ? escHtml(a.name) + (a.size ? ' · ' + fa(a.size) : '') : escHtml((state.tileName || 'طرح اصلی').split(' · ')[0])}</li>`;
    }).join('');
    return `
      <h3>عکس واقعی بسازم؟</h3>
      <ul class="wz-summary">
        <li><b>طرح:</b> ${escHtml((state.tileName || 'کاشی شما').split(' · ')[0])} · ${fa(state.tileW + '×' + state.tileH)} سانتی‌متر</li>
        <li><b>محیط:</b> ${envName} · سطح اصلی ${fa(wzSurfW)}×${fa(wzSurfH)} متر</li>
        <li><b>چیدمان:</b> ${R.LAYOUT_FA[state.layout] || state.layout} · بند ${fa(state.grout)} میلی‌متر</li>
        ${surfLines}
      </ul>
      <p class="wz-q">هر نمونه محیط، زاویه و نور متفاوت دارد؛ فقط خود کاشی و مقیاسش ثابت می‌ماند. بدون فرش و دکور شلوغ.</p>
      <h3>چه جور عکس‌هایی؟</h3>
      <div class="wz-grid wz-quality-grid" role="group" aria-label="نوع نمونه">
        <button type="button" class="wz-chip${wzViewMode === 'varied' ? ' active' : ''}" data-wz-viewmode="varied"><b>محیط‌های متفاوت</b><small>هر عکس یک فضای تازه</small></button>
        <button type="button" class="wz-chip${wzViewMode === 'same-room' ? ' active' : ''}" data-wz-viewmode="same-room"><b>چند نمای یک فضا</b><small>نمای کلی، روبه‌رو و چپِ همان اتاق</small></button>
      </div>
      <p class="wz-q">هوش مصنوعی فضای سه‌بعدیِ عکس‌مانند می‌سازد؛ چرخش زنده نیست، چند عکس هماهنگ از یک فضاست تا حس چرخیدن بگیری.</p>
      <h3>چند عکس بسازم؟</h3>
      <div class="wz-grid wz-count-grid" role="group" aria-label="تعداد عکس">${[1,2,3].map(n =>
        `<button type="button" class="wz-chip${wzSampleCount === n ? ' active' : ''}" data-wz-count="${n}" aria-pressed="${wzSampleCount === n}"${wzQuality === 'final' && n === 3 ? ' disabled aria-disabled="true"' : ''}>${fa(n)} عکس</button>`).join('')}</div>
      <h3>کیفیت عکس؟</h3>
      <div class="wz-grid wz-quality-grid" role="group" aria-label="کیفیت عکس">
        <button type="button" class="wz-chip${wzQuality === 'standard' ? ' active' : ''}" data-wz-quality="standard" aria-pressed="${wzQuality === 'standard'}"><b>معمولی</b><small>پیش‌فرض، سهمیهٔ کمتر</small></button>
        <button type="button" class="wz-chip${wzQuality === 'final' ? ' active' : ''}" data-wz-quality="final" aria-pressed="${wzQuality === 'final'}"><b>کیفیت نهایی</b><small>حداکثر ۲ عکس در روز</small></button>
      </div>`;
  }
  function renderWizard() {
    const box = $('#kcWizard'); if (!box) return;
    box.hidden = !wizardOpen;
    if (!wizardOpen) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <div class="wz-card">
        <div class="wz-head"><span class="wz-eyebrow">MOBO می‌پرسد · قدم ${fa(wzStep + 1)} از ${fa(WZ_STEPS.length)} — ${WZ_STEPS[wzStep]}</span>
        <button type="button" class="wz-close" id="wzClose">بستن</button></div>
        <div class="wz-progress">${WZ_STEPS.map((_, i) => `<i class="${i <= wzStep ? 'on' : ''}"></i>`).join('')}</div>
        <div class="wz-body">${wzBody()}</div>
        <div class="wz-nav">
          <button type="button" class="wz-back" id="wzBack">برگشت</button>
          <button type="button" class="wz-next" id="wzNext">${wzStep === WZ_STEPS.length - 1 ? fa(wzSampleCount) + ' عکس واقعی بساز' : 'بعدی'}</button>
        </div>
      </div>`;
    const on = (sel, fn) => { const el = box.querySelector(sel); if (el) el.addEventListener('click', fn); };
    on('#wzClose', closeWizard);
    on('#wzBack', () => { if (wzStep > 0) { wzStep--; renderWizard(); } else closeWizard(); });
    on('#wzNext', wzNext);
    on('#wzGallery', () => { wzUploadSurface = 'main'; assignReturnPicker = false; tileInput.click(); });
    on('#wzCamera', () => { wzUploadSurface = 'main'; assignReturnPicker = false; if (tileCamera) tileCamera.click(); else tileInput.click(); });
    on('#wzCatalogBtn', () => { const w = box.querySelector('#wzCatalogWrap'); if (w) { w.hidden = false; const sel = w.querySelector('select'); if (sel) sel.focus(); } });
    box.querySelectorAll('[data-wz-count]').forEach(b => b.addEventListener('click', () => {
      wzSampleCount = Math.max(1, Math.min(wzQuality === 'final' ? 2 : 3, +b.dataset.wzCount || 1));
      state.sampleCount = wzSampleCount; save(); renderWizard();
    }));
    box.querySelectorAll('[data-wz-quality]').forEach(b => b.addEventListener('click', () => {
      wzQuality = b.dataset.wzQuality === 'final' ? 'final' : 'standard';
      if (wzQuality === 'final' && wzSampleCount > 2) { wzSampleCount = 2; state.sampleCount = 2; save(); }
      renderWizard();
    }));
    box.querySelectorAll('[data-wz-company]').forEach(b => b.addEventListener('click', () => {
      state.companyId = b.dataset.wzCompany;
      const selectedCatalog = state.catalogId && CAT ? CAT.find(state.catalogId) : null;
      if (selectedCatalog && selectedCatalog.company !== state.companyId) state.catalogId = '';
      const list = CE ? CE.envsFor(state.companyId) : [];
      if (list.length && !list.some(e => e.id === state.envId)) selectEnv(list[0].id, false);
      save(); syncPicker(); renderWizard();
    }));
    const catMain = box.querySelector('#wzCatalogMain');
    if (catMain) catMain.addEventListener('change', async () => {
      if (!catMain.value || !CAT) return;
      assignReturnPicker = false;
      await assignCatalogTo(state.activeSurface, CAT.find(catMain.value), { quiet: true });
      renderWizard();
    });
    const nameIn = box.querySelector('#wzTileName');
    if (nameIn) nameIn.addEventListener('input', () => { state.tileName = nameIn.value.trim() || 'کاشی شما'; save(); });
    box.querySelectorAll('[data-wz-layout]').forEach(b => b.addEventListener('click', () => {
      state.layout = b.dataset.wzLayout; aiImg = null; save(); syncChips(); draw(); refreshRoomViewer(); renderWizard();
    }));
    box.querySelectorAll('[data-wz-size]').forEach(b => b.addEventListener('click', () => {
      const [w, h] = b.dataset.wzSize.split('x').map(Number);
      state.tileW = w; state.tileH = h; aiImg = null; save(); draw(); renderWizard();
    }));
    const sw = box.querySelector('#wzSizeW'), sh = box.querySelector('#wzSizeH');
    const sizeInput = () => {
      const w = Math.min(240, Math.max(10, +sw.value || state.tileW));
      const h = Math.min(240, Math.max(10, +sh.value || state.tileH));
      state.tileW = w; state.tileH = h; aiImg = null; save(); draw();
    };
    if (sw && sh) { sw.addEventListener('change', () => { sizeInput(); renderWizard(); }); sh.addEventListener('change', () => { sizeInput(); renderWizard(); }); }
    box.querySelectorAll('[data-wz-env]').forEach(b => b.addEventListener('click', () => {
      selectEnv(b.dataset.wzEnv, false); wzSetDefaultSurfaces();
      const d = defaultSurfaceDims(state.activeSurface); wzSurfW = d.w; wzSurfH = d.h;
      syncHomeEnv(); syncHomeSelected(); renderWizard();
    }));
    box.querySelectorAll('[data-wz-grout]').forEach(b => b.addEventListener('click', () => {
      state.grout = +b.dataset.wzGrout || 2; aiImg = null; save(); renderWizard();
    }));
    box.querySelectorAll('[data-wz-viewmode]').forEach(b => b.addEventListener('click', () => {
      wzViewMode = b.dataset.wzViewmode === 'same-room' ? 'same-room' : 'varied';
      if (wzViewMode === 'same-room' && wzSampleCount < 3 && wzQuality !== 'final') wzSampleCount = 3;
      renderWizard();
    }));
    const surfWIn = box.querySelector('#wzSurfW'), surfHIn = box.querySelector('#wzSurfH');
    const surfInput = () => {
      wzSurfW = Math.min(30, Math.max(.5, +surfWIn.value || wzSurfW));
      wzSurfH = Math.min(30, Math.max(.5, +surfHIn.value || wzSurfH));
    };
    if (surfWIn && surfHIn) { surfWIn.addEventListener('change', surfInput); surfHIn.addEventListener('change', surfInput); }
    box.querySelectorAll('[data-wz-surface]').forEach(b => b.addEventListener('click', () => {
      wzSurfaces[b.dataset.wzSurface] = !wzSurfaces[b.dataset.wzSurface]; renderWizard();
    }));
    box.querySelectorAll('[data-wz-same]').forEach(b => b.addEventListener('click', () => {
      assignSurface(b.dataset.wzSame, currentSnapshot(), { quiet: true }); renderWizard();
    }));
    box.querySelectorAll('[data-wz-rot]').forEach(b => b.addEventListener('click', () => {
      rotateSurface(b.dataset.wzRot); renderWizard();
    }));
    box.querySelectorAll('[data-wz-upload]').forEach(b => b.addEventListener('click', () => {
      wzUploadSurface = b.dataset.wzUpload; state.activeSurface = wzUploadSurface;
      assignReturnPicker = false; tileInput.click();
    }));
    box.querySelectorAll('[data-wz-catalog]').forEach(sel => sel.addEventListener('change', async () => {
      if (!sel.value || !CAT) return;
      assignReturnPicker = false;
      const mainKeep = { tileName: state.tileName, tileW: state.tileW, tileH: state.tileH,
        tileData: state.tileData, catalogId: state.catalogId, companyId: state.companyId };
      await assignCatalogTo(sel.dataset.wzCatalog, CAT.find(sel.value), { quiet: true });
      Object.assign(state, mainKeep); save();
      renderWizard();
    }));
  }
  /* v2.61 هر وجه قابل تنظیم است: چرخش طرح هر دیوار/کف جدا، ۹۰ درجه‌ای */
  function rotateSurface(surface) {
    if (!SA || !SA.SURFACES.includes(surface)) return 0;
    const a = state.assignments[surface] || currentSnapshot();
    const rot = (((a.rot || 0) + 90) % 360);
    assignSurface(surface, { ...a, rot }, { quiet: true });
    toastSafe(SA.LABEL_FA[surface] + ' چرخید: ' + fa(rot) + ' درجه');
    return rot;
  }
  function openAiFlow(step) {
    close3d();
    wizardOpen = true; wzQuality = 'standard';
    wzSampleCount = Math.max(1, Math.min(3, +state.sampleCount || 1));
    wzStep = step != null ? Math.max(0, Math.min(WZ_STEPS.length - 1, step)) : (state.tileData ? 1 : 0);
    wzSetDefaultSurfaces();
    const d = defaultSurfaceDims(state.activeSurface); wzSurfW = d.w; wzSurfH = d.h;
    document.body.classList.add('kc-wizard-open'); renderWizard();
    if (typeof moveTabBubble === 'function') requestAnimationFrame(moveTabBubble);
  }
  function openWizard() { openAiFlow(0); }
  function askSampleCount() { openAiFlow(state.tileData ? WZ_STEPS.length - 1 : 0); }
  function closeWizard() {
    wizardOpen = false; document.body.classList.remove('kc-wizard-open'); renderWizard();
  }
  function wzNext() {
    if (wzStep === 0 && !state.tileData) { toastSafe('اول عکس طرح کاشی را بده عزیزم'); return; }
    if (wzStep === 1 && !SA.SURFACES.some(s => wzSurfaces[s])) { toastSafe('دست‌کم یک دیوار یا کف را انتخاب کن'); return; }
    if (wzStep < WZ_STEPS.length - 1) { wzStep++; renderWizard(); return; }
    /* ساخت: وجه‌های انتخاب‌نشده پاک، وجه بدون طرح = طرح اصلی با سایز گفته‌شده */
    for (const s of SA.SURFACES) {
      if (!wzSurfaces[s]) state.assignments = SA.assign(state.assignments, s, null);
      else if (!state.assignments[s]) assignSurface(s, currentSnapshot(), { quiet: true });
      else if (!state.assignments[s].catalogId) {
        const a = { ...state.assignments[s], w: state.tileW, h: state.tileH, size: state.tileW + '×' + state.tileH };
        state.assignments = SA.assign(state.assignments, s, a);
      }
    }
    if (!state.surfaceDims) state.surfaceDims = {};
    state.surfaceDims[state.envId + ':' + state.activeSurface] = { w: wzSurfW, h: wzSurfH };
    state.wizardStrict = true;
    save(); syncSurfaces(); closeWizard();
    document.body.classList.add('kc-result');
    state.sampleCount = wzSampleCount; save();
    generateSamples(wzSampleCount, { wizard: true, quality: wzQuality, viewMode: wzViewMode });
  }
  /* v2.56 صفحه اول ساده: عکس کاشی ← محیط ← چند نمونه */
  const homeGallery = $('#homeGalleryBtn');
  if (homeGallery) homeGallery.addEventListener('click', () => { wzUploadSurface = 'main'; assignReturnPicker = false; tileInput.click(); });
  const homeCamera = $('#homeCameraBtn');
  if (homeCamera) homeCamera.addEventListener('click', () => { wzUploadSurface = 'main'; if (tileCamera) tileCamera.click(); else tileInput.click(); });
  const homeCatalog = $('#homeCatalogBtn');
  if (homeCatalog) homeCatalog.addEventListener('click', () => openAiFlow(0));
  const home3d = $('#home3dBtn');
  if (home3d) home3d.addEventListener('click', open3d);
  document.querySelectorAll('[data-home-env]').forEach(b => b.addEventListener('click', () => {
    selectEnv(b.dataset.homeEnv, false); syncHomeEnv();
    const a = BRAIN ? BRAIN.analyze({ tile: tileSpec(), envId: state.envId, surface: state.surface, companyId: state.companyId, company: companyInfo() }) : null;
    const hn = $('#homeNote'); if (hn && a) hn.textContent = a.understoodFa;
  }));
  const tileBtn2 = $('#envTileBtn2'); if (tileBtn2) tileBtn2.addEventListener('click', () => tileInput.click());
  const buildBtn2 = $('#envBuildBtn2'); if (buildBtn2) buildBtn2.addEventListener('click', askSampleCount);
  const env3dBtn2 = $('#env3dBtn2'); if (env3dBtn2) env3dBtn2.addEventListener('click', () => document.body.classList.contains('kc-3d-open') ? close3d() : open3d());
  const sheetBtn2 = $('#envSheetBtn2'); if (sheetBtn2) sheetBtn2.addEventListener('click', () => setMore(true));
  const homeBuild = $('#homeBuildBtn');
  if (homeBuild) homeBuild.addEventListener('click', () => openAiFlow(state.tileData ? 1 : 0));
  function syncHomeEnv() {
    document.querySelectorAll('[data-home-env]').forEach(b => b.classList.toggle('active', b.dataset.homeEnv === state.envId));
  }
  syncHomeEnv(); syncHomeSelected();
  const shareBtn = $('#envShareBtn');
  if (shareBtn) shareBtn.addEventListener('click', shareWhatsApp);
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
  const expBtn = $('#envExport'); if (expBtn) expBtn.addEventListener('click', exportImage);
  const aiBtn = $('#envAi'); if (aiBtn) aiBtn.addEventListener('click', aiEnhance);

  async function exportImage() {
    const c = await compositeCanvas();
    const a = document.createElement('a');
    a.download = 'empars-real.png'; a.href = c.toDataURL('image/png'); a.click();
    toastSafe('عکس فضای واقعی با اسم شرکت ذخیره شد ✅');
  }


  function tileSpec() {
    const item = state.catalogId && CAT ? CAT.find(state.catalogId) : null;
    const a = state.assignments && state.assignments[state.activeSurface];
    const w = (item && item.w) || (a && a.w) || state.tileW || 60;
    const h = (item && item.h) || (a && a.h) || state.tileH || 60;
    const co = companyInfo();
    return { name: (item && item.name) || state.tileName || 'کاشی شما',
      companyId: co ? co.id : '', companyName: co ? co.name : '',
      companyNote: co ? co.note : '', companyUseEn: co ? co.useEn : '',
      size: w + '×' + h, w, h, finish: (item && item.finish) || '',
      groutMm: state.grout, layout: state.layout,
      layoutFa: (R.LAYOUT_FA && R.LAYOUT_FA[state.layout]) || state.layout };
  }
  function tileSpecFa() {
    const t = tileSpec();
    return t.name + ' · سایز ' + fa(t.size) + ' سانتی‌متر' +
      (t.finish ? ' · ' + t.finish : '') + ' · بندکشی ' + fa(t.groutMm) + ' میلی‌متر';
  }
  function setTileSize(w, h) {
    if (!(w > 0 && h > 0)) return;
    state.tileW = w; state.tileH = h; aiImg = null; save(); draw();
    toastSafe('سایز کاشی شد ' + fa(w + '×' + h) + ' سانتی‌متر');
  }

  /* v2.77 پیشرفت و خطای ساخت AI: شفاف، قابل لغو، بدون جایگزین آفلاینِ پنهان */
  let aiAbort = null, aiProgressTimer = 0;
  function aiOverlayEl() {
    let el = $('#aiProgress');
    if (!el) {
      el = document.createElement('section');
      el.id = 'aiProgress'; el.className = 'ai-progress'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      document.body.appendChild(el);
    }
    return el;
  }
  function showAiProgress(title, detail) {
    const el = aiOverlayEl(), started = Date.now();
    el.innerHTML = `<div class="ai-progress-card"><div class="ai-orb" aria-hidden="true"></div>
      <h3>${title}</h3><p id="aiProgressDetail">${detail || ''}</p>
      <div class="ai-progress-bar"><i></i></div>
      <small id="aiProgressTime">هوش مصنوعی دارد فضای واقعی را می‌سازد…</small>
      <button type="button" id="aiCancel">لغو ساخت</button></div>`;
    el.hidden = false;
    el.querySelector('#aiCancel').onclick = () => { if (aiAbort) aiAbort.abort(); };
    clearInterval(aiProgressTimer);
    aiProgressTimer = setInterval(() => {
      const t = $('#aiProgressTime');
      if (t) t.textContent = fa(Math.round((Date.now() - started) / 1000)) + ' ثانیه گذشت؛ ساخت عکس واقعی معمولاً کمی طول می‌کشد.';
    }, 1000);
  }
  function hideAiProgress() { clearInterval(aiProgressTimer); aiOverlayEl().hidden = true; }
  function showAiError(failure, retry) {
    const el = aiOverlayEl();
    const msg = (failure && failure.messageFa) || 'ساخت عکس واقعی انجام نشد.';
    el.innerHTML = `<div class="ai-progress-card ai-error-card"><h3>عکس واقعی ساخته نشد</h3>
      <p>${msg}</p>
      <p class="ai-error-note">چیدمان آفلاین را جای عکس AI نگذاشتم؛ اگر خواستی جداگانه ببینیش.</p>
      <div class="ai-error-actions">
        <button type="button" id="aiRetry">دوباره با محیط متفاوت</button>
        <button type="button" id="aiChangeEnv">محیط را عوض کن</button>
        <button type="button" id="aiOffline">چیدمان آفلاین ببین</button>
        <button type="button" id="aiErrorClose">برگشت</button>
      </div></div>`;
    el.hidden = false;
    el.querySelector('#aiRetry').onclick = () => { hideAiProgress(); retry(); };
    el.querySelector('#aiChangeEnv').onclick = () => { hideAiProgress(); openAiFlow(1); };
    el.querySelector('#aiOffline').onclick = async () => {
      hideAiProgress();
      const list = await offlineSamples([{ layout: state.layout, fa: 'چیدمان آفلاین' }],
        CE && CE.env(state.envId) ? CE.env(state.envId).name : 'فضا');
      if (list[0]) openFinalPreview(list[0].image, list[0].label + ' · این عکس AI نیست', 'offline', list);
    };
    el.querySelector('#aiErrorClose').onclick = hideAiProgress;
  }

  async function aiEnhance(quality, opts) {
    opts = opts || {};
    const variantIndex = opts.variantIndex != null ? Math.max(0, Math.floor(+opts.variantIndex || 0)) : (state.sceneRound || 0);
    if (opts.variantIndex == null) { state.sceneRound = variantIndex + 1; save(); }
    const seed = opts.seed || (1 + Math.floor(Math.random() * 2147483646));
    const variant = SV ? SV.variantFor(state.envId, variantIndex, seed) : null;
    const finalQ = quality === 'final';
    exitHero();
    const btn = $('#envAi'), top = $('#envAiTop'), fin = $('#envFinalBtn'), build = $('#envBuildBtn'), surfB = $('#surfAiBtn'), homeB = $('#homeBuildBtn'), build2 = $('#envBuildBtn2');
    const allBtns = [btn, top, fin, build, surfB, homeB, build2];
    allBtns.forEach(b => { if (b) { if (!b.disabled) b.dataset.old = b.textContent; b.disabled = true; b.textContent = 'در حال ساخت عکس واقعی…'; } });
    const overlayWasOn = roomOverlayOn; roomOverlayOn = false;
    aiAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
    showAiProgress(finalQ ? 'کیفیت نهایی در حال ساخت است' : 'عکس واقعی در حال ساخت است',
      opts.progress || ((variant ? variant.labelFa + ' · ' : '') + 'فضای سه‌بعدیِ عکس‌مانند با کاشی خودت'));
    try {
      aiImg = null; await draw();
      const body = {
        image: cv.toDataURL('image/jpeg', .82),
        tileImage: state.tileData || '',
        tileName: state.tileName, tileSpec: tileSpec(), scene: state.room, environmentId: state.envId,
        companyId: (companyInfo() || {}).id || state.companyId, layout: opts.layout || state.layout,
        groutMm: state.grout, groutColor: state.groutColor, gloss: .65,
        panels: SA ? SA.panels(state.assignments, state.wizardStrict ? 'plain surface, keep completely unchanged, no tile' : (state.tileName || 'ceramic tile'))
          : { floor: state.tileName || 'ceramic tile', back: state.tileName || 'ceramic tile' },
        surface: (SA && ['facing', 'left', 'right'].some(k => state.assignments[k])) ? 'both' : state.surface,
        decor: state.decor.map(d => d.type),
        decorItems: state.decor.map(d => ({ type: d.type, x: d.x, y: d.y })),
        design: opts.design || state.design, quality: finalQ ? 'final' : 'standard',
        room: { W: wzSurfW || (state.calc.roomW||350)/100, L: wzSurfH || (state.calc.roomL||400)/100, H: 2.7 },
        surfaceDims: { surface: state.activeSurface, w: wzSurfW, h: wzSurfH },
        selectedSurfaces: SA ? SA.SURFACES.filter(k => state.assignments[k]) : [state.activeSurface],
        view: opts.view || '', viewMode: opts.viewMode || 'varied',
        roomStructure: (roomDetected && RD) ? RD.promptInfo(roomDetected.summary, state.activeSurface) : '',
        variantIndex, seed, sceneMode: opts.sceneMode || (state.sceneId === 'custom-room' ? 'customer-room' : 'sample-environment'),
      };
      const r = await fetch('api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: aiAbort ? aiAbort.signal : undefined });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.image) {
        recordQuota(finalQ ? 'final' : 'design', j.neurons);
        aiImg = await loadImg(j.image); fadeScene(); draw();
        const label = opts.label || ((DP ? DP.summaryFa(state.design) : 'طرح AI') + (finalQ ? ' · کیفیت نهایی ' : ''));
        if (!opts.quiet) toastSafe('عکس واقعی آماده شد ✅ پیش‌نمایش را ببین؛ ذخیره فقط با زدن خودت است');
        return { ok: true, image: j.image, label, variant, seed };
      } else if (j.mode === 'quota') {
        const messageFa = j.messageFa || 'سقف سهمیهٔ امروز پر شد؛ چیدمان آفلاین کامل کار می‌کند.';
        if (!opts.quiet) toastSafe(messageFa);
        renderQuota();
        return { ok: false, mode: 'quota', messageFa };
      } else if (j.mode === 'rate-limited') {
        const messageFa = 'کمی صبر کن عزیزم؛ سقف ساخت عکس در دقیقه پر شده.';
        if (!opts.quiet) toastSafe(messageFa);
        return { ok: false, mode: 'rate-limited', messageFa };
      } else {
        toastSafe('AI هنوز روشن نیست؛ در Vercel EMPARS خودت بگذار: ' +
          ((j.missingEnv || ['GEMINI_API_KEY', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']).join(' و ')) +
          '. چیدمان روی عکس واقعی آفلاین کامل کار می‌کند.');
        checkAiState();
        return { ok: false, mode: j.mode || 'upstream', messageFa: finalQ ? 'کیفیت نهایی ساخته نشد؛ برای حفظ سهمیه، ساخت دیگری خودکار انجام نشد.' : '' };
      }
    } catch (e) {
      const cancelled = e && e.name === 'AbortError';
      return { ok: false, mode: cancelled ? 'cancelled' : 'offline',
        messageFa: cancelled ? 'ساخت را خودت لغو کردی.' : 'به سرور هوش مصنوعی وصل نشدم؛ اینترنت یا فیلترشکن را چک کن و دوباره تلاش کن.' };
    } finally {
      hideAiProgress(); aiAbort = null;
      roomOverlayOn = overlayWasOn;
      allBtns.forEach(b => { if (b) { b.disabled = false; b.textContent = b.dataset.old || 'واقعی‌تر با AI'; } });
    }
  }


  /* v2.54 جریان اصلی: عکس کاشی ← بگو محیط ← چند نمونهٔ چیدمان با AI */
  const SAMPLE_VARIANTS = [
    { layout: 'straight', fa: 'راسته', design: { style: 'modern', camera: 'wide' } },
    { layout: 'brick', fa: 'آجری', design: { style: 'luxury', camera: 'corner' } },
    { layout: 'herringbone', fa: 'جناغی', design: { style: 'classic', camera: 'eye' } },
  ];
  /* v2.55 دستیار هوشمند MOBO: فهم کاشی/محیط/مشخصات + سه پیشنهاد دلیل‌دار */
  function proposeDesigns() {
    if (!BRAIN) return null;
    const a = BRAIN.analyze({ tile: tileSpec(), envId: state.envId, surface: state.surface, companyId: state.companyId, company: companyInfo() });
    const box = $('#moboBrain'), txt = $('#moboBrainText'), cards = $('#moboBrainCards');
    if (box && txt && cards) {
      box.hidden = false;
      txt.textContent = a.understoodFa + (a.warnings.length ? ' ' + a.warnings.join(' ') : '');
      cards.innerHTML = a.proposals.map((pr, i) =>
        `<button type="button" class="env-prop${i === 0 ? ' active' : ''}" data-brain="${i}"><b>${pr.titleFa}</b><small>چیدمان ${pr.layoutFa} · ${pr.reasonFa}</small><small>${pr.qualityFa}</small></button>`).join('');
      cards.querySelectorAll('[data-brain]').forEach(b => b.addEventListener('click', () => {
        const pr = a.proposals[+b.dataset.brain];
        state.layout = pr.layout; state.grout = pr.groutMm; setDesign(pr.design); syncChips();
        cards.querySelectorAll('[data-brain]').forEach(x => x.classList.toggle('active', x === b));
        toastSafe(pr.titleFa + ' نشست؛ «عکس بساز» را بزن تا تعداد را انتخاب کنی');
      }));
    }
    const st = $('#envStatus'); if (st) st.textContent = a.understoodFa;
    const hn = $('#homeNote'); if (hn) hn.textContent = a.understoodFa;
    return a;
  }
  let sampleList = [];
  function renderSamples() {
    const strip = $('#sampleStrip'); if (!strip) return;
    strip.hidden = !sampleList.length;
    strip.innerHTML = sampleList.map((x, i) =>
      `<button type="button" class="sample-thumb${i === 0 ? ' active' : ''}" data-sample="${i}">
         <img src="${x.image}" alt="${x.label}"><span>${x.short || x.label}</span>${x.spec ? `<small>${x.spec}</small>` : ''}</button>`).join('');
    strip.querySelectorAll('[data-sample]').forEach(b => b.addEventListener('click', async () => {
      strip.querySelectorAll('.sample-thumb').forEach(el => el.classList.toggle('active', el === b));
      const item=sampleList[+b.dataset.sample];
      aiImg = await loadImg(item.image); fadeScene(); draw();
      openFinalPreview(item.image,item.label,'ai',sampleList);
    }));
    const realBtn = document.createElement('button');
    realBtn.type = 'button'; realBtn.className = 'sample-real'; realBtn.textContent = 'یک نمونه متفاوت دیگر';
    realBtn.addEventListener('click', () => generateSamples(1, { wizard: true, quality: 'standard' }));
    strip.appendChild(realBtn);
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button'; saveBtn.className = 'sample-album'; saveBtn.textContent = 'ذخیره در آلبوم عکس';
    saveBtn.addEventListener('click', () => {
      const active = strip.querySelector('.sample-thumb.active');
      const item = sampleList[active ? +active.dataset.sample : 0];
      if (item) saveToAlbum(item.image, item.label);
    });
    strip.appendChild(saveBtn);
  }
  async function offlineSamples(variants, envName) {
    const out = [], oldLayout = state.layout;
    for (const v of variants) {
      state.layout = v.layout; aiImg = null; await draw();
      out.push({ image: cv.toDataURL('image/jpeg', .82), label: v.fa, spec: fa(tileSpec().size) + ' · بند ' + fa(state.grout) + ' (آفلاین)' });
    }
    state.layout = oldLayout; syncChips();
    return out;
  }
  async function generateSamples(count, opts) {
    const brain = proposeDesigns();
    const quality = opts && opts.quality === 'final' ? 'final' : 'standard';
    const wanted = Math.max(1, Math.min(quality === 'final' ? 2 : 3, Math.round(+count || state.sampleCount || 1)));
    state.sampleCount = wanted; save();
    const viewMode = opts && opts.viewMode === 'same-room' ? 'same-room' : 'varied';
    const startVariant = state.sceneRound || 0;
    state.sceneRound = startVariant + (viewMode === 'same-room' ? 1 : wanted); save();
    const roomSeed = 1 + Math.floor(Math.random() * 2147483646);
    const roomViews = [
      { view: 'overview', fa: 'نمای کلی فضا' },
      { view: 'front', fa: 'دیوار روبه‌رو' },
      { view: 'left', fa: 'دیوار چپ و کف' },
    ];
    const wizardVariants = ['minimal', 'modern', 'classic'].map((style, i) => {
      const sv = SV ? SV.variantFor(state.envId, startVariant + i, 0) : null;
      return {
        layout: state.layout, fa: sv ? sv.labelFa : ('نمونه ' + fa(i + 1)),
        variantIndex: startVariant + i,
        design: { style, palette: i === 1 ? 'sage' : 'creamGold', camera: ['eye', 'wide', 'corner'][i], density: 'none' }, groutMm: state.grout,
      };
    });
    const variants = (viewMode === 'same-room'
      ? roomViews.slice(0, wanted).map((v, i) => ({
          layout: state.layout, fa: v.fa, view: v.view, variantIndex: startVariant, seed: roomSeed,
          design: { style: 'modern', palette: 'creamGold', camera: ['wide','eye','corner'][i], density: 'none' }, groutMm: state.grout,
        }))
      : (opts && opts.wizard) ? wizardVariants
      : brain ? brain.proposals.map(pr => ({ layout: pr.layout, fa: pr.titleFa, design: pr.design, groutMm: pr.groutMm, reasonFa: pr.reasonFa })) : SAMPLE_VARIANTS).slice(0, wanted);
    variants.forEach((v, i) => { if (v.variantIndex == null) { v.variantIndex = startVariant + i; const sv = SV ? SV.variantFor(state.envId, v.variantIndex, 0) : null; if (sv) v.fa = sv.labelFa; } });
    const envName = (CE && CE.env(state.envId) ? CE.env(state.envId).name : 'فضای واقعی');
    /* دکور دستی کاربر حفظ می‌شود؛ خودکار صحنه را شلوغ نمی‌کنیم. */
    toastSafe('دارم ' + fa(variants.length) + ' نمونهٔ ' + envName + (quality === 'final' ? ' با کیفیت نهایی' : '') + ' با هوش مصنوعی می‌سازم…');
    sampleList = []; renderSamples();
    const oldLayout = state.layout, oldDesign = state.design;
    let failure = null;
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      state.layout = v.layout; if (v.groutMm) state.grout = v.groutMm;
      const design = DP ? DP.normalize({ ...oldDesign, ...v.design, density: 'none' }) : oldDesign;
      const r = await aiEnhance(quality, {
        layout: v.layout, design, quiet: true, variantIndex: v.variantIndex,
        seed: v.seed || (1 + Math.floor(Math.random() * 2147483646)),
        view: v.view || '', viewMode, sceneMode: viewMode === 'same-room' ? 'multi-view' : undefined,
        label: envName + ' · ' + v.fa + (quality === 'final' ? ' · کیفیت نهایی' : ''), short: v.fa,
        progress: (viewMode === 'same-room' ? 'نمای ' : 'نمونهٔ ') + fa(i + 1) + ' از ' + fa(variants.length) + ' — ' + v.fa + '…',
      });
      if (!r || !r.ok) { failure = r || { mode: 'upstream' }; break; }
      sampleList.push({ ...r, spec: fa(tileSpec().size) + (tileSpec().finish ? ' · ' + tileSpec().finish : '') + ' · بند ' + fa(state.grout) }); renderSamples();
    }
    state.layout = oldLayout; state.design = oldDesign; save(); syncChips(); syncDesign();
    if (!sampleList.length) {
      if (failure && failure.mode === 'cancelled') toastSafe('ساخت لغو شد؛ هر وقت خواستی دوباره بزن.');
      else showAiError(failure, () => generateSamples(wanted, { ...opts, wizard: true, quality, viewMode }));
    } else if (failure && failure.messageFa) {
      toastSafe(fa(sampleList.length) + ' عکس آماده شد؛ ' + failure.messageFa);
    } else {
      toastSafe(fa(sampleList.length) + (viewMode === 'same-room' ? ' نمای هماهنگ از یک فضا' : ' عکس متفاوت') + ' آماده شد ✅');
    }
    renderSamples();
    if (sampleList[0]) { aiImg = await loadImg(sampleList[0].image); fadeScene(); draw(); if (!opts || opts.preview !== false) openFinalPreview(sampleList[0].image,sampleList[0].label,'ai',sampleList); }
    return sampleList;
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
    if (state.tileData) { try { const i = await loadImg(state.tileData); const c = document.createElement('canvas'); const aspect = Math.max(.2, Math.min(5, (state.tileW || 60) / (state.tileH || 60))); c.width = aspect >= 1 ? 768 : Math.round(768 * aspect); c.height = aspect >= 1 ? Math.round(768 / aspect) : 768; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); texture = c; } catch (e) {} }
    if (state.logoData) { try { logoImg = await loadImg(state.logoData); } catch (e) {} }
    if (cmpEl) cmpEl.checked = !!state.compare;
    if (splitEl) splitEl.value = Math.round(R.clampSplit(state.split) * 100);
    syncPicker(); syncChips(); syncCatalog(); syncBrand(); syncDesign(); syncGallery(); syncTools(); syncSurfaces(); checkAiState(); syncHomeSelected();
    document.addEventListener('empars:catalog-photos', () => { Object.keys(surfTex).forEach(k => delete surfTex[k]); syncCatalog(); syncSurfaces(); const cur = state.catalogId && CAT ? CAT.find(state.catalogId) : null; if (cur) assignCatalogTo(state.activeSurface, cur, { quiet: true }); else draw(); });
    // حالت نمایشی برای عکس/نمایش فروشگاه: ?demo=stage&scene=ls-bath-dark&cat=artiam-005
    try { const q = new URLSearchParams(location.search);
      if (q.get('scene')) setSceneId(q.get('scene'));
      if (q.get('cat') && CAT) await applyCatalog(CAT.find(q.get('cat')));
      if (q.get('company')) { state.companyId=q.get('company'); syncPicker(); }
      if (q.get('env')) selectEnv(q.get('env'), false);
      if (q.get('surface')) setSurface(q.get('surface'));
      if (q.get('preset')) applyPreset(q.get('preset'));
      if (q.get('assign') && CAT) {
        for (const pair of q.get('assign').split(',')) {
          const [surf, id] = pair.split(':');
          if (surf && id) await assignCatalogTo(surf, CAT.find(id), { quiet: true });
        }
        assignReturnPicker = false;
      }
      if (q.get('picker') === '0') exitPicker();
      if (q.get('demo') === 'stage') stageDecor();
      if (q.get('demo') === 'brain') { proposeDesigns(); setMore(true); }
      if (q.get('demo') === 'wizard') { openWizard(); wzStep = Math.min(WZ_STEPS.length - 1, Math.max(0, +q.get('step') || 0)); renderWizard(); }
      if (q.get('demo') === 'samples') { document.body.classList.add('kc-result'); stageDecor(); sampleList = await offlineSamples(SAMPLE_VARIANTS, (CE && CE.env(state.envId) ? CE.env(state.envId).name : 'فضا')); renderSamples(); if (sampleList[0]) aiImg = await loadImg(sampleList[0].image); }
      if (q.get('sheet') === 'design') setMore(true);
      if (q.get('theme') === 'light') document.documentElement.classList.remove('dark');
      if (q.get('sheet') === 'open') setMore(true);
      if (q.get('demo') === 'quota') { setMore(true);
        recordQuota('design', 390); recordQuota('final', 1450); recordQuota('whisper', 24);
        recordQuota('chat', 20); recordQuota('search', 3); recordQuota('moondream', 100);
        const si = $('#envSearchInput'); if (si) si.value = 'روشن و لوکس برای حمام کوچک';
        await semanticSearch();
        const tb = q.get('view') === 'tools' ? document.querySelector('.env-tools') : $('#envQuota');
        if (tb) tb.scrollIntoView(); }
      if (q.get('demo') === 'tools') { setMore(true);
        if (gallery.length < 2) { gallery = [
          { img: 'tiles/img/ali/spaces/g01.jpg', label: 'طرح اول — هتل لوکس' },
          { img: 'tiles/img/ali/spaces/g02.jpg', label: 'طرح دوم — مدرن مینیمال' }]; }
        state.cmpA = 0; state.cmpB = 1; syncGallery(); syncTools();
        const tb = document.querySelector('.env-tools'); if (tb) tb.scrollIntoView(); }
    } catch (e) {}
    draw();
  })();

  window.kcEnv = {
    state, draw, companyInfo, rotateSurface,
    /* «موبو کاشی فلان شرکت» — شرکت نشست، MOBO اطلاعاتش را به طراح می‌دهد */
    setCompany(id) {
      if (!CE || !CE.company(id)) return null;
      state.companyId = id;
      if (id !== 'setareh') state.catalogId = '';
      const list = CE.envsFor(id);
      if (list.length && !list.some(e => e.id === state.envId)) selectEnv(list[0].id, false);
      save(); syncPicker();
      if (wizardOpen) renderWizard();
      return companyInfo();
    },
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
    exportImage, aiEnhance, generateSamples, openAiFlow, open3d, close3d, openSurfaceFlow, closeSurfaceFlow, showFinalPhoto, openFinalPreview, tileCalc, proposeDesigns, openWizard, askSampleCount, closeWizard, saveToAlbum, tileSpec, tileSpecFa, setTileSize, shareWhatsApp, bgRemove, roomAnalyze, semanticSearch, renderQuota, processRoomPhoto, currentCalc, syncTools, createDesigns, nextDesign, applyDesign, applyCatalog, assignCatalogTo, assignSurface, setActiveSurface, enterPicker, exitPicker, syncSurfaces, catalog: CAT, addDecor, stageDecor, clearDecor, setSurface, selectEnv, syncPicker, setDesign, applyPreset, syncDesign,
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
