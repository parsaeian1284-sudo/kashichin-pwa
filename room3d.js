/* ===== هلدینگ سامان v2.23 — رابط رندر سه‌بعدی اتاق =====
 *
 * کاربر می‌گوید: «کف این طرح، دیوار چپ این، دیوار راست این».
 * این فایل آن خواسته را به موتور lib/render3d.js وصل می‌کند:
 *   - بافت هر سطح با lsPattern ساخته می‌شود (همان موتور خود برنامه)
 *   - canvas ← ImageData مستقیم؛ هیچ کتابخانهٔ جانبی لازم نیست
 *   - تغییر هر انتخاب فقط یک رندر می‌خواهد (~۰٫۲ ثانیه)
 *
 * اگر کلید AI روی سرور تنظیم شده باشد، دکمهٔ «تبدیل به عکس واقعی» ظاهر
 * می‌شود: همان رندر به‌عنوان راهنمای ترکیب‌بندی به api/render.js می‌رود
 * و یک عکس فوتورئال برمی‌گردد. بدون کلید، سایت کامل و آفلاین کار می‌کند.
 */
(function () {
  'use strict';

  const R3D = { open: false, tiles: {}, rays: {}, ai: null, busy: false };

  function $(id) { return document.getElementById(id); }
  /* fa در app.js با const تعریف شده و روی window نمی‌نشیند؛ ضمن اینکه
   * نسخهٔ قبلی این تابع به خودش برمی‌گشت و بی‌نهایت بازگشتی می‌شد.
   * اینجا یک نسخهٔ مستقل داریم تا هرگز به app.js وابسته نباشیم. */
  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  function fa(n) {
    return String(n == null ? '' : n).replace(/[0-9]/g, d => FA_DIGITS[+d]).replace(/\./g, '٫');
  }
  function cvEl() { return $('r3dCanvas'); }

  /* ابعاد اتاق از اسلایدرها (سانتی‌متر → متر) */
  function dims() {
    const d = {
      W: (+($('r3dW') || {}).value || 300) / 100,
      L: (+($('r3dL') || {}).value || 350) / 100,
      H: (+($('r3dH') || {}).value || 270) / 100,
    };
    /* نما: ارتفاع از تعداد طبقه حساب می‌شود، نه از اسلایدر اتاق.
     * کاربر یک عدد را عوض می‌کند (سه طبقه) و ارتفاع نما خودش
     * می‌رسد — اسلایدر ارتفاع اتاق همین‌جا معنی ندارد. */
    const kindNow = ($('r3dKind') || {}).value;
    if (kindNow === 'facade') {
      const fl = Math.max(1, Math.min(6, +($('r3dFloors') || {}).value || 3));
      const dh = (+($('r3dDoorH') || {}).value || 310) / 100;
      const wh = (+($('r3dWinH') || {}).value || 170) / 100;
      /* همکف باید در + پنجره + حاشیه را جا بدهد */
      const ground = Math.max(dh + wh + 0.9, 3.4);
      d.H = Math.round((ground + (fl - 1) * Math.max(2.6, wh + 1.5)) * 100) / 100;
      d.L = Math.max(d.L, d.H * 0.9);
    }
    /* اگر استخر روشن است، اتاق باید حداقل جایش را داشته باشد وگرنه
     * استخر از دیوارها بیرون می‌زند (مثلاً اتاق ۳ متری با استخر ۵ متری). */
    const chk = $('r3dPool');
    if (chk && chk.checked) {
      const pw = (+($('r3dPoolW') || {}).value || 360) / 100;
      const pl = (+($('r3dPoolL') || {}).value || 520) / 100;
      d.W = Math.max(d.W, pw + 1.4);
      d.L = Math.max(d.L, pl + 1.8);
      d.H = Math.max(d.H, 290 / 100);
    }
    return d;
  }

  /* tileById در app.js به‌صورت function (نه window.) تعریف شده. تابع
   * سطح بالای اسکریپت کلاسیک روی window می‌نشیند، ولی به آن تکیه نمی‌کنیم:
   * اول از خودمان می‌خوانیم. */
  function tileOf(id) {
    if (!id) return null;
    try {
      if (typeof window.tileById === 'function') return window.tileById(id);
      const list = (window.db && window.db.tiles) || [];
      return list.find(t => t.id === id) || null;
    } catch (e) { return null; }
  }

  /* ---- بافت هر سطح ----
   * lsPattern یک تکرار کامل از الگوی کاشی را روی canvas می‌کشد؛
   * همان را به RGBA تبدیل می‌کنیم و می‌دهیم به موتور.
   * spanU/spanV = اندازهٔ واقعی همان تکرار بر حسب متر.
   */
  function texFor(tile, groutMm, cacheKey) {
    if (!tile) return null;
    if (R3D.rays[cacheKey]) return R3D.rays[cacheKey];
    const img = (function () {
      try { return window.tileImage(tile) || null; } catch (e) { return null; }
    })();
    const outW = 420;
    if (!tile.w || !tile.h) { tile = Object.assign({}, tile, { w: tile.w || 60, h: tile.h || 60 }); }
    let pat = null;
    try {
      const patFn = (typeof window.lsPattern === 'function') ? window.lsPattern : null;
      pat = patFn ? patFn(tile, tile.w, tile.h, groutMm, '50', img, outW) : null;
    } catch (e) { pat = null; }
    if (!pat || !pat.cv) pat = localPattern(tile, groutMm, outW);
    if (!pat || !pat.cv) return null;
    const cv = pat.cv;
    const ctx = cv.getContext('2d');
    let data;
    try {
      data = ctx.getImageData(0, 0, cv.width, cv.height);
    } catch (e) {
      // canvas آلوده (عکس با منبع دیگر) — به رنگ پایه برمی‌گردیم
      return flatTex(tile.base || '#cfc8ba', cacheKey);
    }
    return {
      data: data.data, w: cv.width, h: cv.height,
      spanU: tile.w / 100, spanV: tile.h / 100,
    };
  }

  /* الگوی سادهٔ جایگزین: یک تکرار کاشی با درز بندکشی.
   * هنوز «کف این طرح» را نشان می‌دهد، فقط بدون بافت تصویری. */
  function localPattern(tile, groutMm, outW) {
    if (!tile) return null;
    const tw = Math.max(8, Math.round(outW * 0.5));
    const th = Math.max(8, Math.round(tw * (tile.h / tile.w || 1)));
    const gpH = Math.max(1, Math.round(groutMm / 100 * outW / (tile.w / 100) || 2));
    const cv = document.createElement('canvas');
    cv.width = tw + gpH; cv.height = th + gpH;
    const g = cv.getContext('2d');
    g.fillStyle = tile.groutColor || '#d8d2c4';
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = tile.base || '#cfc8ba';
    g.fillRect(0, 0, tw, th);
    return { cv: cv, scale: outW / Math.max(1, tile.w) };
  }

  function flatTex(hex, key) {
    const c = hexToRgb(hex);
    const n = 64;
    const d = new Uint8ClampedArray(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
    const t = { data: d, w: n, h: n, spanU: 0.6, spanV: 1.2 };
    if (key) R3D.rays[key] = t;
    return t;
  }

  function hexToRgb(hex) {
    const s = String(hex || '#cfc8ba').replace('#', '');
    const v = s.length === 3 ? s.split('').map(x => x + x).join('') : s;
    const n = parseInt(v || 'cfc8ba', 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /* ---- رندر ---- */
  let renderPending = false, renderTimer = 0;
  function renderSoon() {
    if (renderPending) return;
    renderPending = true;
    cancelAnimationFrame(renderTimer);
    renderTimer = requestAnimationFrame(() => {
      renderPending = false;
      render();
    });
  }

  function render() {
    const cv = cvEl();
    if (!cv || !window.kcRender3d) return;
    const D = dims();
    const groutMm = +($('r3dGrout') || {}).value || 0;
    const gloss = +($('r3dGloss') || {}).value || 0;
    const q = +($('r3dQ') || {}).value || 1.5;
    const W = Math.round(560 * q);
    const H = Math.round(W * 0.68);
    cv.width = W; cv.height = H;

    const yaw = (+($('r3dYaw') || {}).value || 0) * Math.PI / 180;
    const pitch = (+($('r3dPitch') || {}).value || 0) * Math.PI / 180;

    // بافت‌ها را با کلید شامل گرید و کاشی کش می‌کنیم تا بین رندرها مشترک باشد
    const mk = (id) => {
      const t = tileOf(id);
      if (!t) return null;
      return { tex: texFor(t, groutMm, id + '|' + groutMm), gloss: gloss, grout: groutMm / 1000 };
    };
    const pick = {
      floor: mk(($('r3dFloor') || {}).value),
      wallL: mk(($('r3dLeft') || {}).value),
      wallR: mk(($('r3dRight') || {}).value),
      back: mk(($('r3dBack') || {}).value),
    };
    /* اگر پریست انتخاب شده، انتخاب‌های دستی از قبل ست شده‌اند؛
     * اینجا فقط مطمئن می‌شویم همهٔ سطوح پریست پر باشند. */
    const presetSel = $('r3dPreset');
    if (presetSel && presetSel.value && window.kcRender3d.applyTilePreset) {
      const rec = presetRecords().find(x => x.id === presetSel.value);
      if (rec && rec.tileId) {
        const t = tileOf(rec.tileId);
        if (t) {
          const gg = groutMm / 1000;
          const made = { tex: texFor(t, groutMm, rec.tileId + '|' + groutMm), gloss: gloss, grout: gg };
          const all = {};
          PRESET_MAP.forEach(([part]) => { all[part] = made; });
          Object.assign(pick, window.kcRender3d.applyTilePreset(pick, all));
        }
      }
    }

    // براقیت فقط روی سطوح بافت‌دار معنی دارد
    Object.keys(pick).forEach(k => { if (!pick[k]) delete pick[k]; });

    const K = window.kcRender3d;
    const kindSel = ($('r3dKind') || {}).value || 'room';
    const propsOn = (($('r3dProps') || {}).value || 'on') === 'on';

    /* نوع فضا: نما geometry خودش را دارد؛ بقیه اتاق‌اند با اجسام. */
    if (kindSel === 'facade') {
      pick.kind = 'facade';
      const winOn = (($('r3dWin') || {}).value || 'on') === 'on';
      pick.facade = {
        door: !!($('r3dDoor') && $('r3dDoor').checked),
        doorW: (+($('r3dDoorW') || {}).value || 190) / 100,
        doorH: (+($('r3dDoorH') || {}).value || 310) / 100,
        doorX: 0,
        floors: +($('r3dFloors') || {}).value || 3,
        perFloor: winOn ? (+($('r3dPerFloor') || {}).value || 3) : 0,
        winW: (+($('r3dWinW') || {}).value || 145) / 100,
        winH: (+($('r3dWinH') || {}).value || 170) / 100,
        frame: ($('r3dFrame') || {}).value || 'half',
        frameStyle: ($('r3dFrameStyle') || {}).value || 'raised',
        rowMode: ($('r3dRowMode') || {}).value || 'single',
        steps: !!($('r3dSteps') && $('r3dSteps').checked),
        corners: !!($('r3dPiers') && $('r3dPiers').checked),
        cornice: !!($('r3dPiers') && $('r3dPiers').checked),
      };
    } else if (propsOn && kindSel !== 'room') {
      /* اجسام: پس از ساخت استخر، چون به کادر استخر نیاز دارند. */
      pick._wantObjects = kindSel;
    }

    /* استخر: هر بخش کاشی خودش. اگر فعال نباشد هیچ‌چیز اضافه نمی‌شود. */
    if ($('r3dPool') && $('r3dPool').checked) {
      const wc = String(($('r3dWaterColor') || {}).value || '96,178,190').split(',').map(Number);
      pick.pool = {
        cx: 0,
        cz: D.L * 0.62,
        w: (+($('r3dPoolW') || {}).value || 360) / 100,
        l: (+($('r3dPoolL') || {}).value || 520) / 100,
        depth: (+($('r3dPoolD') || {}).value || 160) / 100,
        waterY: (+($('r3dWaterY') || {}).value || -25) / 100,
        waterColor: wc,
        waterAlpha: (+($('r3dWaterA') || {}).value || 62) / 100,
      };
      const pw = mk(($('r3dPoolWall') || {}).value);
      const pf = mk(($('r3dPoolFloor') || {}).value);
      const cp = mk(($('r3dCoping') || {}).value);
      const dk = mk(($('r3dDeck') || {}).value);
      if (propsOn) pick._wantPoolProps = true;
      if (pw) pick.poolWall = pw;
      if (pf) pick.poolFloor = pf;
      if (cp) pick.coping = cp;
      if (dk) pick.deck = dk;
    }

    /* نمای ساختمان دوربین خودش را می‌خواهد: از داخل اتاق چیزی جز
     * دیوار دیده نمی‌شود. ارتفاع/تعداد طبقه که عوض شود، دوربین هم
     * عقب می‌رود تا نما کامل در کادر بماند. */
    let cam;
    if (pick.kind === 'facade') {
      cam = window.kcRender3d.facadeCam(D, pick.facade, W / H, 46);
    } else {
      cam = window.kcRender3d.defaultCam(D);
      cam.yaw = yaw;
      cam.pitch = pitch;
      // با چرخش دوربین، کمی عقب می‌رویم تا دیوارها از کادر بیرون نزنند
      const backOff = Math.abs(yaw) * 0.35;
      cam.pos[2] = Math.max(0.15, D.L * 0.06 + backOff);
    }

    const sc = window.kcRender3d.buildScene(pick, D, cam, { W, H });

    /* اجسام استخر: نردبان استیل + یک مبل و میز کنار استخر */
    if (pick._wantPoolProps && sc.poolRect) {
      const objs = K.sceneObjects('pool', D, sc.poolRect, {});
      if (objs.length) {
        sc.objects = (sc.objects || []).concat(objs);
        sc.shadow = K.buildShadow(objs, D);
        sc.shadowSoft = 2;
      }
    }

    /* اجسام: حالا که ابعاد و کادر استخر معلوم است */
    if (pick._wantObjects) {
      const objs = K.sceneObjects(pick._wantObjects, D, sc.poolRect, {});
      if (objs.length) {
        sc.objects = (sc.objects || []).concat(objs);
        /* سایه از خود اجسام — بدون این، مبلمان روی کف شناور دیده می‌شوند */
        sc.shadow = K.buildShadow(objs, D);
        sc.shadowSoft = 2;
      }
    }
    const t0 = performance.now();
    let img = window.kcRender3d.renderRGBA(sc);
    if (gloss > 0.25) img = window.kcRender3d.glossReflect(img, { strength: gloss * 0.28, horizon: 0.5 });
    window.kcRender3d.grade(img, { contrast: 1.05, warm: 5 });
    const ms = Math.round(performance.now() - t0);

    const ctx = cv.getContext('2d');
    const id = ctx.createImageData(W, H);
    id.data.set(img.data);
    ctx.putImageData(id, 0, 0);

    const st = $('r3dStatus');
    if (st) {
      st.textContent = 'رندر ' + fa(W) + '×' + fa(H) + ' در ' + fa(ms) + ' هزارم ثانیه — همه‌چیز روی دستگاه خودتان';
    }
    R3D.lastImg = img;
  }

  /* ---- انتخابگرها ---- */
  /* ---------- پریست از «فضاهای من» ----------
   * برای هر محیطی که عکس کدگذاری‌شده دارد، یک گزینه می‌سازیم. با انتخاب
   * آن، کاشیِ کف/دیوار/بدنهٔ استخر/کف استخر/لبه/محوطه از همان محیط
   * می‌آید و چهار انتخاب دستی هم‌زمان به‌روز می‌شوند، تا کاربر ببیند
   * واقعاً چه چیزی اعمال شده.
   */
  const PRESET_MAP = [
    ['floor', 'r3dFloor'],
    ['wall', 'r3dLeft'],
    ['poolWall', 'r3dPoolWall'],
    ['poolFloor', 'r3dPoolFloor'],
    ['coping', 'r3dCoping'],
    ['deck', 'r3dDeck'],
  ];

  function presetRecords() {
    try {
      if (!window.kcSpacesUi) return [];
      return window.kcSpacesUi.records() || [];
    } catch (e) { return []; }
  }

  function fillPresets() {
    const sel = $('r3dPreset');
    const hint = $('r3dPresetHint');
    if (!sel) return;
    const recs = presetRecords();
    sel.textContent = '';
    const none = document.createElement('option');
    none.value = '';
    none.textContent = recs.length ? '— دستی (انتخاب پایین) —' : '— هنوز عکسی در «فضاهای من» نیست —';
    sel.appendChild(none);

    recs.forEach(r => {
      const o = document.createElement('option');
      o.value = r.id;
      const spName = r.spaceId ? (window.kcSpaces.spaceById(r.spaceId) || {}).fa || r.spaceId : '';
      o.textContent = spName + ' — ' + (r.title || '') + (r.part ? ' (' + window.kcSpaces.partLabel(r.part) + ')' : '');
      sel.appendChild(o);
    });

    sel.onchange = () => {
      const id = sel.value;
      const rec = recs.find(x => x.id === id);
      if (!rec) {
        if (hint) hint.textContent = 'انتخاب دستی است — هر سطح را خودتان تعیین کنید';
        return;
      }
      applyPreset(rec, hint);
    };
    if (hint) {
      hint.textContent = recs.length
        ? fa(recs.length) + ' پریست آماده از فضاهای شما'
        : 'اول در «فضاهای من» عکس و محیط را کدگذاری کنید';
    }
  }

  function applyPreset(rec, hint) {
    const S = window.kcSpaces;
    if (!S) return;
    /* کدام انتخاب دستی با کدام بخش پر شود؟ */
    const partToSelect = {
      floor: 'r3dFloor',
      wall: 'r3dLeft',
      poolWall: 'r3dPoolWall',
      poolFloor: 'r3dPoolFloor',
      coping: 'r3dCoping',
      deck: 'r3dDeck',
      backsplash: 'r3dLeft',
      niche: 'r3dLeft',
      ramp: 'r3dDeck',
    };
    /* انتخاب یک کاشی برای آن بخش. اگر رکورد «کاشی» دارد، همان؛ وگرنه
     * کاشی انتخاب‌شدهٔ فعلی می‌ماند. */
    const pickTile = rec.tileId || null;
    if (pickTile) {
      const t = tileOf(pickTile);
      if (t) {
        const target = partToSelect[rec.part] || 'r3dFloor';
        const el = $(target);
        if (el) { el.value = pickTile; }
        // دیوارها را هم هم‌زمان ست می‌کنیم تا صحنه یک‌دست باشد
        if (rec.part === 'wall' || rec.part === 'niche' || rec.part === 'backsplash') {
          ['r3dLeft', 'r3dRight', 'r3dBack'].forEach(sid => { const s2 = $(sid); if (s2) s2.value = pickTile; });
        }
      }
    }
    /* استخر: اگر محیط رکورد «استخر» است، استخر را روشن کن */
    if (rec.spaceId === 'pool') {
      const chk = $('r3dPool');
      if (chk && !chk.checked) {
        chk.checked = true;
        const box = $('r3dPoolBox');
        if (box) box.hidden = false;
      }
    }
    R3D.rays = {};
    render();
    if (hint) {
      const spName = (S.spaceById(rec.spaceId) || {}).fa || '';
      hint.textContent = 'پریست «' + spName + '» اعمال شد — ' + (rec.title || '') + '. می‌توانید هر سطح را دستی عوض کنید.';
    }
  }

  function fillSelects() {
    const ids = ['r3dFloor', 'r3dLeft', 'r3dRight', 'r3dBack'];
    const tiles = (window.db && Array.isArray(db.tiles)) ? db.tiles : [];
    ids.forEach((sid, i) => {
      const sel = $(sid);
      if (!sel) return;
      sel.textContent = '';
      const none = document.createElement('option');
      none.value = '';
      none.textContent = i === 0 ? '— بدون کاشی (رنگ سیمانی) —' : '— همان دیوار روبه‌رو —';
      sel.appendChild(none);
      tiles.forEach(t => {
        const o = document.createElement('option');
        o.value = t.id;
        o.textContent = (t.brand ? t.brand + ' · ' : '') + (t.name || 'بی‌نام') + ' — ' + fa(t.w) + '×' + fa(t.h);
        sel.appendChild(o);
      });
    });
    /* سلکت‌های استخر هم همان فهرست را می‌گیرند */
    ['r3dPoolWall', 'r3dPoolFloor', 'r3dCoping', 'r3dDeck'].forEach((sid, i) => {
      const sel = $(sid);
      if (!sel) return;
      sel.textContent = '';
      const none = document.createElement('option');
      none.value = '';
      none.textContent = '— از کاشی کف استفاده شود —';
      sel.appendChild(none);
      tiles.forEach(t => {
        const o = document.createElement('option');
        o.value = t.id;
        o.textContent = (t.brand ? t.brand + ' · ' : '') + (t.name || 'بی‌نام') + ' — ' + fa(t.w) + '×' + fa(t.h);
        sel.appendChild(o);
      });
    });

    // پیش‌فرض: کاشی انتخاب‌شدهٔ برنامه روی کف
    const cur = (window.db && db.selRoom) || (tiles[0] && tiles[0].id) || '';
    const f = $('r3dFloor'); if (f && cur) f.value = cur;
    const l = $('r3dLeft'); if (l && tiles[1]) l.value = tiles[1].id;
    const r = $('r3dRight'); if (r && tiles[2]) r.value = tiles[2].id;
    const b = $('r3dBack'); if (b && tiles[3]) b.value = tiles[3].id;
  }

  function syncLabels() {
    const pairs = [['r3dW', 'r3dWV'], ['r3dL', 'r3dLV'], ['r3dH', 'r3dHV'], ['r3dGrout', 'r3dGroutV']];
    pairs.forEach(([i, o]) => {
      const a = $(i), b = $(o);
      if (a && b) b.textContent = fa(a.value);
    });
    const y = $('r3dYaw'), yv = $('r3dYawV');
    if (y && yv) yv.textContent = fa(y.value);
    const p = $('r3dPitch'), pv = $('r3dPitchV');
    if (p && pv) pv.textContent = (p.value < 0 ? '−' : '') + fa(Math.abs(p.value));
    const pairs2 = [['r3dPoolW', 'r3dPoolWV'], ['r3dPoolL', 'r3dPoolLV'], ['r3dPoolD', 'r3dPoolDV'],
                    ['r3dDoorW', 'r3dDoorWV'], ['r3dDoorH', 'r3dDoorHV'],
                    ['r3dWinW', 'r3dWinWV'], ['r3dWinH', 'r3dWinHV']];
    pairs2.forEach(([i, o]) => {
      const a = $(i), b = $(o);
      if (a && b) b.textContent = fa(a.value);
    });
    const wy = $('r3dWaterY'), wyv = $('r3dPoolWV2');
    if (wy && wyv) wyv.textContent = (wy.value < 0 ? '−' : '+') + fa(Math.abs(wy.value));
    const wa = $('r3dWaterA'), wav = $('r3dWaterAV');
    if (wa && wav) wav.textContent = fa(wa.value);
  }

  /* ---- بازکردن مودال ---- */
  function open() {
    const m = $('r3dModal');
    if (!m) return;
    R3D.open = true;
    R3D.rays = {};
    fillSelects();
    fillPresets();
    syncLabels();
    m.classList.add('show');
    render();
    probeAi();
  }

  function close() {
    R3D.open = false;
    const m = $('r3dModal');
    if (m) m.classList.remove('show');
  }

  /* ---- دانلود ---- */
  function exportPng() {
    const cv = cvEl();
    if (!cv) return;
    try {
      (window.kcWatermark ? kcWatermark.stampCanvas(cv) : Promise.resolve(cv)).then(out => out.toBlob(b => {
        if (!b) return;
        const url = URL.createObjectURL(b);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'render-3d-' + Date.now() + '.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        if (window.toast) toast('رندر ذخیره شد');
      }, 'image/png'));
    } catch (e) {
      if (window.toast) toast('ذخیره نشد — مرورگر اجازه نداد');
    }
  }

  /* ---- پل AI: فقط اگر سرور کلید داشته باشد ---- */
  function probeAi() {
    const btn = $('r3dAi'), hint = $('r3dHint');
    /* مرورگرهای خیلی قدیمی fetch ندارند؛ پنل باید بی‌خطا بماند */
    if (typeof fetch !== 'function') {
      if (btn) btn.hidden = true;
      if (hint) hint.textContent = 'مرورگر شما برای عکس واقعی قدیمی است — رندر سه‌بعدی کار می‌کند.';
      return;
    }
    if (navigator && navigator.onLine === false) {
      if (btn) btn.hidden = true;
      if (hint) hint.textContent = 'آفلاین هستید: رندر سه‌بعدی کامل کار می‌کند؛ تبدیل به عکس واقعی به اینترنت نیاز دارد.';
      return;
    }
    fetch('api/render', { method: 'GET', cache: 'no-store' })
      .then(r => r.ok ? r.json() : { configured: false })
      .then(j => {
        const ok = !!(j && j.configured);
        R3D.ai = ok;
        R3D.aiInfo = ok ? j : null;
        if (btn) {
          btn.hidden = !ok;
          if (ok) {
            const who = j.providerLabel || 'هوش مصنوعی';
            btn.textContent = 'تبدیل به عکس واقعی (' + who + (j.free ? ' — رایگان' : '') + ')';
          }
        }
        if (hint) {
          hint.textContent = ok
            ? 'همان چیدمان به مدل تصویر داده می‌شود و عکس فوتورئال برمی‌گردد. حدود ۱۵ تا ۳۰ ثانیه.'
            : 'برای «تبدیل به عکس واقعی» یکی از این کلیدها را در Vercel بگذارید: '
              + 'GEMINI_API_KEY (رایگان) یا OPENAI_API_KEY. رندر سه‌بعدی بدون آن هم کامل کار می‌کند.';
        }
      })
      .catch(() => {
        R3D.ai = false;
        if (btn) btn.hidden = true;
      });
  }

  function aiRender() {
    if (R3D.busy) return;
    const cv = cvEl();
    const btn = $('r3dAi');
    if (!cv || !R3D.ai || typeof fetch !== 'function') return;
    R3D.busy = true;
    const btnLabel = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'در حال ساخت عکس واقعی… (۱۵ تا ۳۰ ثانیه)'; }
    const st = $('r3dStatus');
    if (st) st.textContent = 'عکس واقعی در صف ساخت است — این پنجره را نبندید';

    // نسخهٔ کوچک‌شده برای فرستادن: ۵۱۲px، JPEG، حجم کم
    const send = document.createElement('canvas');
    const sw = 512, sh = Math.round(512 * cv.height / cv.width);
    send.width = sw; send.height = sh;
    send.getContext('2d').drawImage(cv, 0, 0, sw, sh);
    const dataUrl = send.toDataURL('image/jpeg', 0.82);

    const body = {
      image: dataUrl,
      room: dims(),
      panels: {
        floor: labelOf($('r3dFloor')),
        left: labelOf($('r3dLeft')),
        right: labelOf($('r3dRight')),
        back: labelOf($('r3dBack')),
      },
      groutMm: +($('r3dGrout') || {}).value || 0,
      gloss: +($('r3dGloss') || {}).value || 0,
    };

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 70000) : null;
    fetch('api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify(body),
    })
      .then(r => r.json())
      .then(j => {
        if (j && j.ok && j.image) {
          showResult(j.image);
          if (window.toast) toast('عکس واقعی آماده شد');
        } else if (j && j.mode === 'rate-limited') {
          const secs = Math.max(1, Math.round((+j.retryAfterSec || 60) / 60));
          if (st) st.textContent = 'به سقف درخواست رسیدید — حدود ' + fa(secs) + ' دقیقهٔ دیگر دوباره امتحان کنید';
        } else if (j && j.mode === 'upstream') {
          if (st) st.textContent = 'سرویس تصویر پاسخ نداد (کد ' + fa(j.status || 0) + ') — احتمالاً سهمیهٔ رایگان تمام شده یا کلید معتبر نیست';
        } else {
          if (st) st.textContent = 'ساخت عکس ممکن نشد — موتور سه‌بعدی رندر را نشان می‌دهد';
        }
      })
      .catch(() => {
        if (st) st.textContent = 'ساخت عکس طول کشید یا قطع شد — رندر سه‌بعدی سر جایش است';
      })
      .finally(() => {
        if (timer) clearTimeout(timer);
        R3D.busy = false;
        if (btn) { btn.disabled = false; btn.textContent = btnLabel || 'تبدیل به عکس واقعی (AI)'; }
      });
  }

  function labelOf(sel) {
    if (!sel || !sel.value) return 'بدون کاشی';
    const t = tileOf(sel.value);
    if (!t) return 'بدون کاشی';
    return [t.brand, t.name, t.w + '×' + t.h + 'cm'].filter(Boolean).join(' ');
  }

  /* نتیجه: عکس واقعی روی همان canvas + دکمهٔ دانلود آن */
  function showResult(dataUrl) {
    const cv = cvEl();
    if (!cv) return;
    const im = new Image();
    im.onload = () => {
      cv.width = im.naturalWidth;
      cv.height = im.naturalHeight;
      cv.getContext('2d').drawImage(im, 0, 0);
      R3D.realResult = dataUrl;
      const btn = $('r3dExport');
      if (btn) btn.textContent = 'دانلود عکس واقعی';
    };
    im.src = dataUrl;
  }

  /* ---- اتصال ---- */
  function bind() {
    const openBtn = $('r3dOpen');
    if (openBtn) openBtn.onclick = open;
    const cl = $('r3dClose');
    if (cl) cl.onclick = close;
    const m = $('r3dModal');
    if (m) m.addEventListener('click', e => { if (e.target.id === 'r3dModal') close(); });

    /* نکته: r3dKind عمداً در این حلقه نیست — هندلر خودش را دارد و
     * حلقه قبلاً آن را بازنویسی می‌کرد، نتیجه این بود که جعبهٔ کنترل
     * نما هرگز باز نمی‌شد. */
    ['r3dFloor', 'r3dLeft', 'r3dRight', 'r3dBack', 'r3dGloss', 'r3dQ',
     'r3dPoolWall', 'r3dPoolFloor', 'r3dCoping', 'r3dDeck', 'r3dWaterColor',
     'r3dProps', 'r3dFrame', 'r3dFrameStyle', 'r3dRowMode', 'r3dFloors',
     'r3dPerFloor', 'r3dWinW', 'r3dWinH'].forEach(id => {
      const el = $(id);
      if (el) el.onchange = () => { R3D.rays = {}; render(); };
    });
    const kindEl = $('r3dKind');
    if (kindEl) kindEl.onchange = () => {
      const box = $('r3dFacadeBox');
      if (box) box.hidden = kindEl.value !== 'facade';
      // نمای ساختمان ارتفاع بلندتر می‌خواهد
      if (kindEl.value === 'facade') {
        /* نما سه طبقه ارتفاع می‌خواهد؛ ابعاد هم افقی‌تر */
        /* این‌ها ابعاد خودِ بوم رندرانند، نه متر ساختمان (مترها از
         * اسلایدرهای در/پنجره می‌آید). نما سه طبقه ارتفاع می‌خواهد. */
        const h = $('r3dH'); if (h && +h.value < 640) { h.value = 700; }
        const w = $('r3dW'); if (w && +w.value < 780) { w.value = 900; }
        const l = $('r3dL'); if (l && +l.value < 780) { l.value = 800; }
      } else {
        const l = $('r3dL'); if (l && +l.value > 1000) { l.value = 350; }
      }
      R3D.rays = {};
      syncLabels();
      render();
    };
    ['r3dDoor', 'r3dWin'].forEach(id => {
      const el = $(id);
      if (el) el.onchange = () => { R3D.rays = {}; render(); };
    });

    const poolChk = $('r3dPool');
    if (poolChk) poolChk.onchange = () => {
      const box = $('r3dPoolBox');
      if (box) box.hidden = !poolChk.checked;
      R3D.rays = {};
      render();
    };

    ['r3dW', 'r3dL', 'r3dH', 'r3dGrout', 'r3dYaw', 'r3dPitch',
     'r3dPoolW', 'r3dPoolL', 'r3dPoolD', 'r3dWaterY', 'r3dWaterA',
     'r3dDoorW', 'r3dDoorH', 'r3dWinW', 'r3dWinH'].forEach(id => {
      const el = $(id);
      if (el) el.oninput = () => { syncLabels(); renderSoon(); };
    });

    const rs = $('r3dReset');
    if (rs) rs.onclick = () => {
      const y = $('r3dYaw'); if (y) y.value = 0;
      const p = $('r3dPitch'); if (p) p.value = -6;
      syncLabels();
      render();
    };

    const ex = $('r3dExport');
    if (ex) ex.onclick = () => {
      if (R3D.realResult) {
        const a = document.createElement('a');
        a.href = R3D.realResult;
        if (window.kcWatermark) {
          fetch(R3D.realResult).then(r => r.blob()).then(b => kcWatermark.stampBlob(b)).then(b => {
            a.href = URL.createObjectURL(b); a.download = 'render-real-' + Date.now() + '.png';
            document.body.appendChild(a); a.click(); a.remove();
          }).catch(() => { document.body.appendChild(a); a.click(); a.remove(); });
          R3D.realResult = null; ex.textContent = 'دانلود این رندر'; return;
        }
        a.download = 'render-real-' + Date.now() + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        R3D.realResult = null;
        ex.textContent = 'دانلود این رندر';
        return;
      }
      exportPng();
    };

    const ai = $('r3dAi');
    if (ai) ai.onclick = aiRender;

    // کلیک/کشیدن روی canvas = چرخاندن دوربین
    const cv = cvEl();
    if (cv && !cv.dataset.dragBound) {
      cv.dataset.dragBound = '1';
      let dragging = false, lastX = 0, lastY = 0;
      const start = (x, y) => { dragging = true; lastX = x; lastY = y; };
      const move = (x, y) => {
        if (!dragging) return;
        const yaw = $('r3dYaw'), pitch = $('r3dPitch');
        if (yaw) {
          const v = Math.max(-70, Math.min(70, (+yaw.value || 0) + (x - lastX) * 0.35));
          yaw.value = Math.round(v);
        }
        if (pitch) {
          const v = Math.max(-25, Math.min(20, (+pitch.value || 0) - (y - lastY) * 0.25));
          pitch.value = Math.round(v);
        }
        lastX = x; lastY = y;
        syncLabels();
        renderSoon();
      };
      const end = () => { dragging = false; };
      cv.addEventListener('mousedown', e => { e.preventDefault(); start(e.clientX, e.clientY); });
      window.addEventListener('mousemove', e => { if (dragging) move(e.clientX, e.clientY); });
      window.addEventListener('mouseup', end);
      cv.addEventListener('touchstart', e => {
        const t = e.touches && e.touches[0];
        if (t) { start(t.clientX, t.clientY); }
      }, { passive: true });
      cv.addEventListener('touchmove', e => {
        const t = e.touches && e.touches[0];
        if (t && dragging) { e.preventDefault(); move(t.clientX, t.clientY); }
      }, { passive: false });
      cv.addEventListener('touchend', end);
    }
  }

  window.kcRoom3d = {
    open: open, close: close, render: render, bind: bind,
    /* وقتی کاربر در «فضاهای من» عکس یا کاشیِ تازه اضافه کرد، این را
     * صدا می‌زنیم تا فهرست پریست‌ها بی‌درنگ تازه شود — بدون بستن پنل. */
    refreshPresets: function () { try { fillPresets(); } catch (e) {} },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
