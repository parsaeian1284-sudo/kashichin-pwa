/* ===== هلدینگ سامان v2.26 — رابط «فضاهای من» =====
 *
 * خواستهٔ کاربر: شش محیط بساز، عکس را کدگذاری کن که مال کدام محیط است،
 * بعد در آن محیط عکس بیاید و بشود روی هر بخش کشید و آن را پر کرد.
 *
 * چه می‌کند:
 *   - شبکهٔ شش محیط (استخر، حمام، پذیرایی، آشپزخانه، حیاط، پارکینگ)
 *     هر کدام با تعداد عکس و پیش‌نمایش
 *   - کشیدن عکس روی هر محیط (drag & drop) یا انتخاب فایل
 *   - اگر نام فایل معلوم کند مال کدام محیط است، همان را پیشنهاد می‌دهد
 *   - مودال کدگذاری: انتخاب محیط، انتخاب بخش (کف/دیوار/بدنهٔ استخر…)،
 *     و زدن چهار گوشهٔ ناحیه روی عکس — چند ناحیه مجاز است
 *   - ذخیره: عکس در IndexedDB (جا دارد)، هندسه در localStorage (سبک)
 *
 * چرا عکس در localStorage نیست: هر عکس بعد از فشرده‌سازی ~۴۰۰ کیلوبایت
 * است و localStorage حدود ۵ مگابایت. سه عکس و پر می‌شود. IndexedDB
 * صدها مگابایت جا دارد و همان جایی است که عکس اتاق‌ها از قبل می‌رفت.
 */
(function () {
  'use strict';

  const S = window.kcSpaces;
  const SPZ = {
    records: [],            // رکوردهای سبک (بدون img)
    images: new Map(),      // id → dataURL (کش حافظه)
    pending: null,          // { img, dataUrl, spaceId, part, name, quads, wallQuads }
    editing: null,          // شناسهٔ رکورد در حال ویرایش
    dragSpace: null,
  };

  function $(id) { return document.getElementById(id); }

  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  function fa(n) {
    return String(n == null ? '' : n).replace(/[0-9]/g, d => FA_DIGITS[+d]).replace(/\./g, '٫');
  }
  function toastMsg(msg) {
    if (typeof window.toast === 'function') { window.toast(msg); return; }
    const el = $('spacesHint');
    if (el) el.textContent = msg;
  }

  /* ---------- IndexedDB: عکس‌های فضا ---------- */
  const DB_NAME = 'kc-spaces-db';
  const STORE = 'photos';
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return dbPromise;
  }

  async function dbPut(key, val) {
    const d = await openDb();
    if (!d) return false;
    return new Promise(resolve => {
      try {
        const tx = d.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }

  async function dbGet(key) {
    const d = await openDb();
    if (!d) return null;
    return new Promise(resolve => {
      try {
        const tx = d.transaction(STORE, 'readonly');
        const r = tx.objectStore(STORE).get(key);
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  }

  async function dbDel(key) {
    const d = await openDb();
    if (!d) return;
    return new Promise(resolve => {
      try {
        const tx = d.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }

  /* ---------- ذخیره و بارگذاری ---------- */
  function saveMeta() {
    try {
      localStorage.setItem(S.STORE_KEY, JSON.stringify(S.serialize(SPZ.records)));
      return true;
    } catch (e) {
      toastMsg('حافظهٔ مرورگر پر است — چند عکس قدیمی را حذف کنید');
      return false;
    }
  }

  async function loadAll() {
    try {
      const raw = localStorage.getItem(S.STORE_KEY);
      SPZ.records = S.deserialize(raw || '[]');
    } catch (e) { SPZ.records = []; }
    // عکس‌ها را تنبل و در پس‌زمینه بیاور
    for (const rec of SPZ.records) {
      dbGet(rec.id).then(img => {
        if (!img) return;
        SPZ.images.set(rec.id, img);
        render();
      });
    }
  }

  /* ---------- کوچک‌کردن عکس ----------
   * عکس گوشی ۴ مگابایت است. برای نمایش و کشیدن مرز، ۱۴۰۰ پیکسل کافی
   * است و حجم را به چند صد کیلوبایت می‌رساند. */
  function downscale(file, maxEdge) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth, h = img.naturalHeight;
          const s = Math.min(1, (maxEdge || 1400) / Math.max(w, h));
          const cv = document.createElement('canvas');
          cv.width = Math.max(2, Math.round(w * s));
          cv.height = Math.max(2, Math.round(h * s));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          let q = 0.85;
          let out = cv.toDataURL('image/jpeg', q);
          // اگر هنوز بزرگ است، کیفیت را کم کن (نه ابعاد؛ مرزها باید دقیق بمانند)
          while (out.length > 900 * 1024 && q > 0.45) {
            q -= 0.1;
            out = cv.toDataURL('image/jpeg', q);
          }
          resolve({ dataUrl: out, w: cv.width, h: cv.height });
        };
        img.onerror = () => reject(new Error('bad image'));
        img.src = fr.result;
      };
      fr.onerror = () => reject(new Error('read failed'));
      fr.readAsDataURL(file);
    });
  }

  /* ---------- شبکهٔ محیط‌ها ---------- */
  function render() {
    const grid = $('spacesGrid');
    if (!grid) return;
    const counts = S.countBySpace(SPZ.records);
    grid.textContent = '';
    S.SPACES.forEach(sp => {
      const box = document.createElement('div');
      box.className = 'spz-card';
      box.dataset.space = sp.id;
      box.setAttribute('role', 'button');
      box.setAttribute('tabindex', '0');

      const head = document.createElement('div');
      head.className = 'spz-head';
      head.innerHTML = '<span class="spz-ico">' + sp.icon + '</span>'
        + '<b>' + sp.fa + '</b>'
        + '<span class="spz-count">' + fa(counts[sp.id] || 0) + ' عکس</span>';
      box.appendChild(head);

      const thumbs = document.createElement('div');
      thumbs.className = 'spz-thumbs';
      const mine = S.list(SPZ.records, sp.id);
      if (!mine.length) {
        const empty = document.createElement('div');
        empty.className = 'spz-empty';
        empty.textContent = 'عکس را اینجا بکشید';
        thumbs.appendChild(empty);
      } else {
        mine.slice(0, 6).forEach(rec => {
          const t = document.createElement('button');
          t.type = 'button';
          t.className = 'spz-thumb';
          t.title = rec.title + ' — ' + S.partLabel(rec.part);
          const url = SPZ.images.get(rec.id);
          if (url) {
            const im = document.createElement('img');
            im.src = url;
            im.alt = rec.title;
            t.appendChild(im);
          } else {
            t.textContent = '…';
          }
          const del = document.createElement('span');
          del.className = 'spz-del';
          del.textContent = '×';
          del.title = 'حذف این عکس';
          del.onclick = (ev) => {
            ev.stopPropagation();
            removeRecord(rec.id);
          };
          t.appendChild(del);
          t.onclick = (ev) => { ev.stopPropagation(); openRecord(rec.id); };
          thumbs.appendChild(t);
        });
      }
      box.appendChild(thumbs);

      const hint = document.createElement('div');
      hint.className = 'spz-hint';
      hint.textContent = sp.hint;
      box.appendChild(hint);

      box.onclick = () => pickFile(sp.id);
      box.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickFile(sp.id); } };
      bindDrop(box, sp.id);
      grid.appendChild(box);
    });

    const hint = $('spacesHint');
    if (hint) {
      const total = SPZ.records.length;
      hint.textContent = total
        ? fa(total) + ' عکس کدگذاری شده — روی عکس بزنید تا مرزهایش را ببینید یا عوض کنید'
        : 'هنوز عکسی اضافه نشده. عکس را روی محیط خودش بکشید یا روی کارت بزنید.';
    }
  }

  function bindDrop(el, spaceId) {
    el.addEventListener('dragover', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      el.classList.add('is-over');
      SPZ.dragSpace = spaceId;
    });
    el.addEventListener('dragleave', () => {
      el.classList.remove('is-over');
      if (SPZ.dragSpace === spaceId) SPZ.dragSpace = null;
    });
    el.addEventListener('drop', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      el.classList.remove('is-over');
      const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (f) startEncode(f, spaceId);
    });
  }

  function pickFile(spaceId) {
    const inp = $('spzFile');
    if (!inp) return;
    inp.value = '';
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (f) startEncode(f, spaceId);
    };
    inp.click();
  }

  /* ---------- ورود عکس → مودال کدگذاری ---------- */
  async function startEncode(file, spaceIdHint) {
    if (!file || !/^image\//.test(file.type || '')) {
      toastMsg('فقط فایل تصویری پذیرفته می‌شود');
      return;
    }
    const guessed = S.guessSpaceFromName(file.name);
    const spaceId = spaceIdHint || guessed || 'living';
    if (!spaceIdHint && guessed) {
      toastMsg('از نام فایل حدس زدم: ' + S.spaceById(guessed).fa);
    }
    try {
      const scaled = await downscale(file, 1400);
      SPZ.pending = {
        imgData: scaled.dataUrl,
        w: scaled.w, h: scaled.h,
        spaceId: spaceId,
        part: S.partsFor(spaceId)[0],
        name: (file.name || '').replace(/\.[a-z0-9]+$/i, '').slice(0, 40),
        quads: [], cur: [],
        tileId: null,
        editing: null,
      };
      openEncode();
    } catch (e) {
      toastMsg('خواندن عکس ممکن نشد — فایل دیگری امتحان کنید');
    }
  }

  function openEncode() {
    const m = $('spzModal');
    if (!m || !SPZ.pending) return;
    fillSpaceSelect();
    fillPartSelect();
    $('spzName').value = SPZ.pending.name || '';
    fillTileSelect();
    $('spzSave').disabled = true;
    m.classList.add('show');
    drawEncode();
  }

  function closeEncode() {
    const m = $('spzModal');
    if (m) m.classList.remove('show');
    SPZ.pending = null;
    SPZ.editing = null;
  }

  function fillSpaceSelect() {
    const sel = $('spzSpace');
    if (!sel) return;
    sel.textContent = '';
    S.SPACES.forEach(sp => {
      const o = document.createElement('option');
      o.value = sp.id;
      o.textContent = sp.fa;
      sel.appendChild(o);
    });
    sel.value = SPZ.pending.spaceId;
    sel.onchange = () => {
      SPZ.pending.spaceId = sel.value;
      SPZ.pending.part = S.partsFor(sel.value)[0];
      fillPartSelect();
      updateCodeLine();
      // نواحیِ قبلی برای محیط دیگری هستند؛ نگه‌داشتنشان گمراه‌کننده است
      if (SPZ.pending.quads.length) {
        $('spzStatus').textContent = 'محیط عوض شد — نواحیِ قبلی پاک شدند. دوباره مرز را بکشید.';
        SPZ.pending.quads = [];
        SPZ.pending.cur = [];
        drawEncode();
        $('spzSave').disabled = true;
      }
    };
  }

  /* فهرست کاشی‌های سایت، برای وصل‌کردن محیط به یک کاشی مشخص.
   * همین است که «استخر با کاشی حیاط» را در رندر سه‌بعدی یک‌کلیک می‌کند. */
  function fillTileSelect() {
    const sel = $('spzTile');
    if (!sel) return;
    sel.textContent = '';
    const none = document.createElement('option');
    none.value = '';
    none.textContent = '— بدون کاشی —';
    sel.appendChild(none);
    const tiles = (window.db && Array.isArray(window.db.tiles)) ? window.db.tiles : [];
    tiles.forEach(t => {
      const o = document.createElement('option');
      o.value = t.id;
      o.textContent = (t.brand ? t.brand + ' · ' : '') + (t.name || 'بی‌نام') + ' — ' + fa(t.w) + '×' + fa(t.h);
      sel.appendChild(o);
    });
    sel.value = (SPZ.pending && SPZ.pending.tileId) || '';
    sel.onchange = () => { if (SPZ.pending) SPZ.pending.tileId = sel.value || null; };
  }

  function fillPartSelect() {
    const sel = $('spzPart');
    if (!sel) return;
    sel.textContent = '';
    S.partsFor(SPZ.pending.spaceId).forEach(p => {
      const o = document.createElement('option');
      o.value = p;
      o.textContent = S.partLabel(p);
      sel.appendChild(o);
    });
    sel.value = SPZ.pending.part;
    sel.onchange = () => { SPZ.pending.part = sel.value; };
  }

  /* ---------- کشیدن مرز روی عکس ---------- */
  function drawEncode() {
    const cv = $('spzCanvas');
    const P = SPZ.pending;
    if (!cv || !P) return;
    const im = new Image();
    im.onload = () => {
      const maxW = 900;
      const s = Math.min(1, maxW / im.naturalWidth);
      cv.width = Math.round(im.naturalWidth * s);
      cv.height = Math.round(im.naturalHeight * s);
      const g = cv.getContext('2d');
      g.drawImage(im, 0, 0, cv.width, cv.height);
      // نواحی ثبت‌شده
      const list = (P.part === 'wall' && P.wallQuads) ? P.wallQuads : P.quads;
      g.lineWidth = Math.max(2, cv.width / 400);
      list.forEach((q, i) => {
        g.beginPath();
        q.forEach((p, k) => {
          const x = p[0] * cv.width, y = p[1] * cv.height;
          if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
        });
        g.closePath();
        g.strokeStyle = 'rgba(255,196,64,.95)';
        g.stroke();
        g.fillStyle = 'rgba(255,196,64,.18)';
        g.fill();
        g.fillStyle = '#ffc440';
        g.font = Math.round(cv.width / 40) + 'px sans-serif';
        g.fillText(fa(i + 1), q[0][0] * cv.width + 6, q[0][1] * cv.height + 18);
      });
      // نقطه‌های در حال کشیدن
      P.cur.forEach(p => {
        g.beginPath();
        g.arc(p[0] * cv.width, p[1] * cv.height, Math.max(4, cv.width / 250), 0, Math.PI * 2);
        g.fillStyle = '#fff';
        g.fill();
        g.strokeStyle = '#ffc440';
        g.stroke();
      });
      bindCanvasOnce();
    };
    im.src = P.imgData;
  }

  function localPos(cv, ev) {
    const r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width;
    const y = (ev.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return [x, y];
  }

  function addCorner(cv, ev) {
    const P = SPZ.pending;
    if (!P) return;
    const p = localPos(cv, ev);
    if (!p) return;
    if (P.cur.length >= 4) P.cur = [];
    P.cur.push([Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]);
    if (P.cur.length === 4) {
      const quad = P.cur.slice();
      P.cur = [];
      const key = P.part === 'wall' ? 'wallQuads' : 'quads';
      if (!P[key]) P[key] = [];
      P[key].push(quad);
      $('spzStatus').textContent = 'ناحیه ثبت شد. اگر بخش دیگری هست، دوباره چهار گوشه بزنید یا ذخیره کنید.';
      $('spzSave').disabled = false;
    }
    drawEncode();
  }

  function bindCanvasOnce() {
    const cv = $('spzCanvas');
    if (!cv || cv.dataset.bound === '1') return;
    cv.dataset.bound = '1';
    cv.addEventListener('click', ev => addCorner(cv, ev));
    cv.addEventListener('touchend', ev => {
      const t = ev.changedTouches && ev.changedTouches[0];
      if (!t) return;
      ev.preventDefault();
      addCorner(cv, { clientX: t.clientX, clientY: t.clientY });
    }, { passive: false });
  }

  /* ---------- ذخیره ---------- */
  async function saveEncode() {
    const P = SPZ.pending;
    if (!P) return;
    const key = P.part === 'wall' ? 'wallQuads' : 'quads';
    const list = (P[key] || []).slice();
    // اگر ناحیهٔ در حال کشیدن نیمه‌کاره مانده، ذخیره را متوقف نکن؛
    // فقط بگو که نیمه‌کاره مانده.
    if (P.cur.length && P.cur.length < 4) {
      $('spzStatus').textContent = 'یک ناحیهٔ نیمه‌کاره داشتید (کمتر از چهار گوشه) — آن را نادیده گرفتم.';
    }
    if (!list.length) {
      $('spzStatus').textContent = 'حداقل یک ناحیهٔ چهارگوش لازم است تا کاشی روی عکس بنشیند';
      return;
    }
    const nameEl = $('spzName');
    const title = ((nameEl && nameEl.value) || '').trim() || S.spaceById(P.spaceId).fa;

    const id = P.editing || ('sp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const rec = {
      id: id,
      spaceId: P.spaceId,
      part: P.part,
      title: title,
      quads: P.part === 'wall' ? (P.quads && P.quads.length ? P.quads : []) : list,
      wallQuads: P.part === 'wall' ? list : (P.wallQuads || null),
      tileId: P.tileId || null,
      added: Date.now(),
    };
    const clean = S.makeRecord(rec);
    if (!clean) {
      $('spzStatus').textContent = 'ذخیره نشد — محیط نامعتبر است';
      return;
    }

    // عکس: اگر جدید است بنویس؛ اگر فقط مرزها عوض شده، عکس قبلی را نگه دار
    let imgData = P.imgData;
    if (!imgData && P.editing) imgData = SPZ.images.get(P.editing) || null;
    if (imgData) {
      const ok = await dbPut(clean.id, imgData);
      if (ok) SPZ.images.set(clean.id, imgData);
      else {
        // بدون IndexedDB: فوراً هشدار بده، ولی هندسه را نگه دار
        toastMsg('عکس در حافظهٔ پایدار ذخیره نشد — فهرست مرزها نگه داشته شد');
      }
    }

    SPZ.records = S.replace(SPZ.records, clean);
    if (!saveMeta()) { /* پیام داده شد */ }
    closeEncode();
    render();
    /* پنل رندر سه‌بعدی فهرست پریست‌هایش را تازه کند */
    if (window.kcRoom3d && window.kcRoom3d.refreshPresets) window.kcRoom3d.refreshPresets();
    toastMsg('در «' + S.spaceById(clean.spaceId).fa + '» ذخیره شد — کد ' + S.codeFor(clean));
  }

  async function removeRecord(id) {
    const rec = SPZ.records.find(r => r.id === id);
    if (!rec) return;
    SPZ.records = S.remove(SPZ.records, id);
    SPZ.images.delete(id);
    await dbDel(id);
    saveMeta();
    render();
    if (window.kcRoom3d && window.kcRoom3d.refreshPresets) window.kcRoom3d.refreshPresets();
    toastMsg('عکس حذف شد');
  }

  function openRecord(id) {
    const rec = SPZ.records.find(r => r.id === id);
    if (!rec) return;
    const img = SPZ.images.get(id) || null;
    SPZ.pending = {
      imgData: img, w: 0, h: 0,
      spaceId: rec.spaceId,
      part: rec.part,
      name: rec.title,
      quads: (rec.quads || []).slice(),
      wallQuads: (rec.wallQuads || []).slice(),
      tileId: rec.tileId || null,
      cur: [],
      editing: rec.id,
    };
    openEncode();
    if (!img) $('spzStatus').textContent = 'عکس این رکورد در حافظه پیدا نشد (ممکن است از دستگاه دیگری باشد) — مرزها سر جایشان هستند.';
  }

  function updateCodeLine() {
    const el = $('spzCode');
    if (!el || !SPZ.pending) return;
    el.textContent = 'کد این محیط: ' + S.spaceById(SPZ.pending.spaceId).fa;
  }

  /* ---------- اتصال ---------- */
  function bind() {
    const drop = $('spacesDrop');
    if (drop) {
      drop.addEventListener('dragover', ev => { ev.preventDefault(); drop.classList.add('is-over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
      drop.addEventListener('drop', async ev => {
        ev.preventDefault();
        drop.classList.remove('is-over');
        const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
        if (!f) return;
        // اینجا محیط معلوم نیست: از نام فایل حدس می‌زنیم، وگرنه می‌پرسیم
        const guessed = S.guessSpaceFromName(f.name) || 'living';
        startEncode(f, guessed);
      });
      drop.addEventListener('click', () => pickFile('living'));
    }

    const cl = $('spzClose');
    if (cl) cl.onclick = closeEncode;
    const m = $('spzModal');
    if (m) m.addEventListener('click', ev => { if (ev.target.id === 'spzModal') closeEncode(); });

    const save = $('spzSave');
    if (save) save.onclick = saveEncode;

    const undo = $('spzUndo');
    if (undo) undo.onclick = () => {
      const P = SPZ.pending;
      if (!P) return;
      if (P.cur.length) { P.cur.pop(); drawEncode(); return; }
      const key = P.part === 'wall' ? 'wallQuads' : 'quads';
      if (P[key] && P[key].length) {
        P[key].pop();
        $('spzSave').disabled = !(P.quads && P.quads.length) && !(P.wallQuads && P.wallQuads.length);
        drawEncode();
      }
    };

    const clr = $('spzClearAll');
    if (clr) clr.onclick = () => {
      const P = SPZ.pending;
      if (!P) return;
      P.quads = []; P.wallQuads = []; P.cur = [];
      $('spzSave').disabled = true;
      $('spzStatus').textContent = 'همهٔ نواحی پاک شد. دوباره چهار گوشه بزنید.';
      drawEncode();
    };

    // جلوگیری از بازکردن فایل در مرورگر وقتی بیرون کادر رها می‌شود
    window.addEventListener('dragover', ev => { ev.preventDefault(); });
    window.addEventListener('drop', ev => { ev.preventDefault(); });
  }

  /* عمومی برای بقیهٔ برنامه: تب «فضاهای زنده» می‌تواند این فهرست را بخواند */
  window.kcSpacesUi = {
    records: () => SPZ.records,
    liveSpaces: () => SPZ.records
      .map(r => S.toLiveSpace(Object.assign({ img: SPZ.images.get(r.id) }, r)))
      .filter(Boolean),
    refresh: () => { render(); },
    openFor: (id) => openRecord(id),
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { bind(); loadAll().then(render); });
  } else {
    bind();
    loadAll().then(render);
  }
})();
