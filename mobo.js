/* MOBO EMPARS — یک لمس، میکروفن پیوسته و ساکت؛ فرم استودیو جلوی چشم پر می‌شود.
 * صدا: سروری (Gemini/OpenAI با کلید Vercel) ← آفلاین داخل اپ (eSpeak NG فارسی).
 * MOBO هیچ‌وقت خودش چیزی ارسال/ثبت نمی‌کند؛ تأیید نهایی با کاربر است. */
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const P = window.kcMoboParse;
  if (!P) return;
  const state = {};
  let listening = false, rec = null, restartTimer = null, backoff = 300, audioEl = null, audioUrl = '', lastFinal = '', lastFinalAt = 0;

  const btn = document.createElement('button');
  btn.id = 'moboBtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'باز کردن MOBO');
  btn.innerHTML = '<img src="mobo-face.svg" alt=""><span>MOBO</span>';
  const bar = document.createElement('div');
  bar.id = 'moboBar'; bar.hidden = true;
  bar.innerHTML = '<span id="moboStatus">● گوش می‌دم… بگو: «دیوار سرویس، یک عکس بساز»</span>' +
    '<button type="button" id="moboDone">تمام شد</button><button type="button" id="moboStop">توقف</button>';
  document.body.append(btn, bar);

  function setStatus(t) { const el = $('#moboStatus'); if (el) el.textContent = t; }
  function flash(el) { if (!el) return; el.classList.remove('mobo-flash'); void el.offsetWidth; el.classList.add('mobo-flash'); }
  function fire(el) { if (!el) return; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); flash(el); }

  function applyParsed(p) {
    if (p.room) {
      const chip = document.querySelector('#roomTypes [data-t="' + p.room + '"]');
      if (chip) { chip.click(); state.roomName = chip.textContent.trim(); flash(chip); }
    }
    if (p.widthCm) { const el = $('#rmW'); el.value = p.widthCm; state.widthCm = p.widthCm; fire(el); }
    if (p.lengthCm) { const el = $('#rmL'); el.value = p.lengthCm; state.lengthCm = p.lengthCm; fire(el); }
    if (p.tileId) {
      const el = $('#rmTile');
      if ([...el.options].some(o => o.value === p.tileId)) { el.value = p.tileId; state.tileName = p.tileName; fire(el); }
    }
    if (p.layout) {
      const el = $('#rmOffset'); el.value = p.layout;
      state.layoutName = el.options[el.selectedIndex] ? el.options[el.selectedIndex].textContent.trim() : '';
      fire(el);
    }
    if (p.groutMm != null) { const el = $('#rmGrout'); el.value = p.groutMm; fire(el); }
    if (p.wastePct != null) { const el = $('#rmWaste'); el.value = p.wastePct; fire(el); }
  }
  function tiles() {
    const el = $('#rmTile');
    const studio = el ? [...el.options].map(o => ({ id: o.value, name: o.textContent.split('—')[0].trim() })) : [];
    const cat = (window.kcSetarehCatalog ? window.kcSetarehCatalog.ITEMS : [])
      .map(i => ({ id: 'cat:' + i.id, name: i.name.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)) }));
    return cat.concat(studio);
  }
  function handle(text) {
    const p = P.parse(text, tiles());
    if (p.stop) { stopListening(); return; }
    const env = window.kcEnv;
    if (env) {
      if (p.scene) { env.setScene(p.scene); state.roomName = { bath: 'حمام', living: 'پذیرایی', kitchen: 'آشپزخانه', pool: 'استخر' }[p.scene]; }
      if (p.layout) env.setLayout(p.layout);
      if (p.createDesign) { const a2 = env.proposeDesigns ? env.proposeDesigns() : null; if (a2) { state.tileName = a2.proposals[0].titleFa; setStatus(a2.understoodFa); speak(a2.understoodFa); } else { const ds = env.createDesigns(); state.tileName = ds[0].title; } }
      if (p.nextDesign) { const d = env.nextDesign(); if (d && d.title) state.tileName = d.title; }
      if (p.uploadTile) env.openTileUpload();
      if (p.uploadCompany) env.openCompanyUpload();
      if (p.preset && env.applyPreset) { env.applyPreset(p.preset); setStatus('پیش‌تنظیم نشست؛ بگو «بسازش» تا با Gemini و Flux واقعی شود.'); }
      if (p.design && env.setDesign) { env.setDesign(p.design); setStatus('پارامترهای طراحی نشستند؛ بگو «بسازش» تا واقعی شود.'); }
      if (p.companyId && env.setCompany) {
        const co = env.setCompany(p.companyId);
        state.companyName = p.companyName;
        if (co) setStatus('شرکت ' + co.name + ' نشست عزیزم؛ ' + co.infoFa + ' اطلاعاتش را به طراح می‌دهم.');
      }
      if (p.environmentId && env.selectEnv) { env.selectEnv(p.environmentId, true); state.environmentId = p.environmentId; }
      if ((p.environmentId || p.tileId || p.catalogSize || p.companyId) && env.proposeDesigns && !p.samples) { const a3 = env.proposeDesigns(); if (a3) setStatus(a3.understoodFa); }
      if (p.samples && env.generateSamples) {
        const faNum = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
        env.generateSamples(p.samples);
        setStatus('دارم ' + faNum(p.samples) + ' عکس با هوش مصنوعی می‌سازم عزیزم…');
      } else if (p.samplesAsk && env.askSampleCount) {
        env.askSampleCount();
        setStatus('چند عکس بسازم عزیزم؟ یکی، دوتا یا سه‌تا را انتخاب کن؛ پیش‌فرض یکی است.');
      } else if (p.aiEnhance && env.askSampleCount) env.askSampleCount();
      else if (p.aiEnhance) env.aiEnhance();
      if (p.exportImage) env.exportImage();
      if (p.catalogSize) { env.setCatalogSize(p.catalogSize); const m = p.catalogSize.split('×').map(Number); if (env.setTileSize && m[0] && m[1]) env.setTileSize(m[0], m[1]); }
      if (p.surfaceTiles && env.assignCatalogTo && env.catalog) {
        (async () => {
          for (const st of p.surfaceTiles) {
            if (st.tileId && st.tileId.startsWith('cat:'))
              await env.assignCatalogTo(st.surface, env.catalog.find(st.tileId.slice(4)), { quiet: true });
          }
          const names = { facing: 'دیوار روبه‌رو', left: 'دیوار چپ', right: 'دیوار راست', floor: 'کف' };
          state.surfaceSummary = p.surfaceTiles.map(st => names[st.surface] + ': ' + st.tileName).join('، ');
          setStatus('نشست عزیزم؛ ' + state.surfaceSummary + ' — بگو «بسازش» تا طبیعی‌اش کنم.');
        })();
      } else if (p.activeSurface && env.setActiveSurface) {
        env.setActiveSurface(p.activeSurface, false);
        setStatus('سطح انتخاب شد؛ حالا اسم کاشی را بگو یا از کاتالوگ بزن.');
      }
      if (p.rotateSurface && env.rotateSurface) {
        const rot = env.rotateSurface(p.rotateSurface);
        const names2 = { facing: 'دیوار روبه‌رو', left: 'دیوار چپ', right: 'دیوار راست', floor: 'کف' };
        setStatus(names2[p.rotateSurface] + ' چرخید عزیزم؛ حالا ' + rot + ' درجه است.');
      }
      if (p.surface) env.setSurface(p.surface);
      if (p.stageDecor) { env.stageDecor(); setStatus('خودم چیدم؛ مبل و گلدون روی کف نشستن.'); }
      if (p.clearDecor) env.clearDecor();
      if (p.decor && !p.stageDecor) p.decor.forEach(t => env.addDecor(t));
      if (p.tileId && !p.surfaceTiles && p.tileId.startsWith('cat:') && env.catalog) {
        env.applyCatalog(env.catalog.find(p.tileId.slice(4)));
        state.tileName = p.tileName;
      }
    }
    applyParsed(p);
    if (p.finish) finish();
  }
  function finish() {
    stopListening();
    const summary = P.summarize(state);
    setStatus(summary); bar.hidden = false;
    speak(summary);
  }

  /* ---------- صدا ---------- */
  function playBlob(blob) {
    if (!audioEl) { audioEl = new Audio(); audioEl.preload = 'auto'; }
    try { audioEl.pause(); } catch (_) {}
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(blob);
    audioEl.src = audioUrl;
    audioEl.playbackRate = 0.96;
    return new Promise((resolve, reject) => {
      const done = () => { cleanup(); resolve(); };
      const fail = e => { cleanup(); reject(e || new Error('audio_play_failed')); };
      const cleanup = () => {
        audioEl.removeEventListener('ended', done);
        audioEl.removeEventListener('error', fail);
      };
      audioEl.addEventListener('ended', done, { once: true });
      audioEl.addEventListener('error', fail, { once: true });
      audioEl.play().catch(fail);
    });
  }
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { const ctx = unlockAudio.ctx || (unlockAudio.ctx = new AC()); if (ctx.state === 'suspended') ctx.resume(); }
      if (!audioEl) { audioEl = new Audio(); audioEl.preload = 'auto'; }
    } catch (_) {}
  }
  let offlineTts = null, offlinePromise = null;
  function fetchB64(url) {
    return fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(txt => {
      const bin = atob(txt.replace(/\s+/g, '')); const b = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      return b;
    });
  }
  function loadOffline() {
    if (offlineTts) return Promise.resolve(offlineTts);
    if (offlinePromise) return offlinePromise;
    const base = window.location.href;
    const dataFetch = url => /\.gz$/.test(String(url))
      ? fetchB64(String(url) + '.b64.txt').then(b => new Response(b, { status: 200, headers: { 'Content-Type': 'application/gzip' } }))
      : fetch(url);
    offlinePromise = Promise.all([
      import(new URL('vendor/spellophone/dist/browser.js', base).href),
      fetchB64(new URL('vendor/spellophone/wasm/espeak-ng.wasm.b64.txt', base).href),
    ]).then(([mod, wasm]) => mod.createEspeak({
      dataUrl: new URL('vendor/spellophone/espeak-ng-data/', base).href,
      languages: ['fa'],
      wasmUrl: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
      fetch: dataFetch,
    }).then(es => es.loadVoice('fa').then(() => (offlineTts = { es, encodeWav: mod.encodeWav }))))
      .catch(e => { offlinePromise = null; throw e; });
    return offlinePromise;
  }
  async function speakOffline(text) {
    try {
      const t = await loadOffline();
      const r = t.es.synthesize(text, { voice: 'fa', rate: 145, pitch: 45 });
      if (r && r.samples && r.samples.length) await playBlob(new Blob([t.encodeWav(r.samples, r.sampleRate)], { type: 'audio/wav' }));
    } catch (e) {
      try {
        const u = new SpeechSynthesisUtterance(text); u.lang = 'fa-IR';
        speechSynthesis.speak(u);
      } catch (_) {}
    }
  }
  async function speak(text) {
    const clean = String(text || '').slice(0, 240);
    if (!clean) return;
    if (navigator.onLine !== false) {
      try {
        const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12000);
        const res = await fetch('/api/mobo-tts', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean }), signal: ctl.signal,
        }).finally(() => clearTimeout(timer));
        const type = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && type.startsWith('audio/')) {
          const blob = await res.blob();
          if (blob.size > 1000) { await playBlob(blob); return; }
        }
      } catch (e) {}
    }
    speakOffline(clean);
  }

  /* ---------- میکروفن پیوسته ----------
   * اول SpeechRecognition مرورگر (رایگان، بدون سهمیه)؛ اگر نبود یا شبکه‌اش
   * خطا داد، ضبط تکه‌ای و رونویسی Whisper رایگان Cloudflare از api/transcribe
   * با سقف سخت سهمیه تا طراحی گرسنه نشود. */
  let whisperStream = null, whisperRec = null, whisperTimer = null, whisperStarting = false, whisperFailures = 0;
  async function sendWhisperChunk(blob, seconds) {
    try {
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej;
        fr.readAsDataURL(blob);
      });
      const r = await fetch('/api/transcribe', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio: dataUrl, durationSec: Math.max(1, Math.round(seconds)) }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.text) {
        whisperFailures = 0;
        if (window.kcRecordQuota) window.kcRecordQuota('whisper', j.neurons);
        setStatus('● شنیدم: «' + j.text + '» — ادامه بده، آخرش «تمام شد»');
        handle(j.text);
      } else if (j.mode === 'quota') {
        stopListening();
        setStatus(j.messageFa || 'سقف دیکتهٔ امروز پر شد؛ با تایپ ادامه بده عزیزم.');
        bar.hidden = false;
      } else if (j.mode === 'offline') {
        stopListening();
        setStatus('دیکتهٔ Whisper هنوز روشن نیست؛ کلیدهای Cloudflare در Vercel لازم است. دستی ادامه بده عزیزم.');
        bar.hidden = false;
      } else {
        whisperFailures++;
        if (whisperFailures >= 3) {
          stopListening();
          setStatus('صدا چند بار نرسید عزیزم؛ دستی ادامه بده یا دوباره روی MOBO بزن.');
          bar.hidden = false;
        } else setStatus('● صدا نرسید؛ دوباره بگو عزیزم…');
      }
    } catch (e) {
      whisperFailures++;
      if (whisperFailures >= 3) {
        stopListening();
        setStatus('اتصال صدا قطع شد عزیزم؛ دستی ادامه بده یا دوباره روی MOBO بزن.');
        bar.hidden = false;
      }
    }
  }
  async function startWhisper() {
    if (whisperStarting || whisperStream) return;
    whisperStarting = true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia ||
        typeof MediaRecorder === 'undefined') {
      whisperStarting = false;
      setStatus('میکروفن این مرورگر پشتیبانی نمی‌شود؛ دستی ادامه بده عزیزم.');
      return;
    }
    try {
      whisperStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      whisperStarting = false;
      listening = false; setStatus('اجازهٔ میکروفن داده نشد عزیزم؛ دستی ادامه بده.'); return;
    }
    whisperStarting = false;
    listening = true;
    setStatus('● با Whisper گوش می‌دم… بگو: «حمام سه در چهار، کاشی پرادو» و آخرش «تمام شد»');
    const recordChunk = () => {
      if (!listening || !whisperStream) return;
      const chunks = [], started = Date.now();
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find(m => !MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(m));
      try { whisperRec = new MediaRecorder(whisperStream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined); }
      catch (e) { setStatus('ضبط صدا در این مرورگر نشد؛ دستی ادامه بده عزیزم.'); return; }
      whisperRec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      whisperRec.onstop = () => {
        const seconds = (Date.now() - started) / 1000;
        if (chunks.length && seconds > 0.7) {
          sendWhisperChunk(new Blob(chunks, { type: whisperRec.mimeType || 'audio/webm' }), seconds);
        }
        if (listening) recordChunk();
      };
      whisperRec.start();
      whisperTimer = setTimeout(() => {
        if (whisperRec && whisperRec.state === 'recording') whisperRec.stop();
      }, 6000);
    };
    recordChunk();
  }
  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    bar.hidden = false;
    document.querySelector('[data-tab="env"]')?.click();
    if (!SR) { startWhisper(); return; }
    listening = true; backoff = 300;
    setStatus('● سلام عزیزم، MOBO EMPARS گوش می‌دم… بگو: «دیوار سرویس، یک عکس بساز» و آخرش «تمام شد»');
    const open = () => {
      if (!listening) return;
      rec = new SR();
      rec.lang = 'fa-IR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onresult = e => {
        backoff = 300;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const text = String(e.results[i][0].transcript || '').trim();
          if (!text) continue;
          if (!e.results[i].isFinal) { setStatus('● دارم می‌شنوم: «' + text + '»'); continue; }
          const now = Date.now();
          if (text === lastFinal && now - lastFinalAt < 2500) continue;
          lastFinal = text; lastFinalAt = now;
          setStatus('● شنیدم: «' + text + '» — ادامه بده، آخرش «تمام شد»');
          handle(text);
        }
      };
      rec.onerror = e => {
        if (e.error === 'not-allowed' || e.error === 'permission-denied') {
          listening = false; setStatus('اجازهٔ میکروفن داده نشد عزیزم؛ دستی ادامه بده.');
        } else if (e.error === 'no-speech' || e.error === 'aborted') {
          /* سکوت طبیعی است؛ شنیدن پیوسته ادامه دارد. */
        } else if (e.error === 'network' || e.error === 'service-not-allowed' ||
                   e.error === 'audio-capture' || e.error === 'language-not-supported') {
          /* موتور مرورگر نشد؛ Whisper پشتیبان، بدون قطع‌کردن گفت‌وگو */
          try { rec.stop(); } catch (_) {}
          rec = null;
          if (listening) startWhisper();
        }
      };
      rec.onend = () => {
        if (!listening) return;
        restartTimer = setTimeout(open, backoff);
        backoff = Math.min(backoff * 2, 3000);
      };
      try { rec.start(); } catch (e) { restartTimer = setTimeout(open, backoff); }
    };
    open();
  }
  function stopListening() {
    listening = false;
    clearTimeout(restartTimer);
    clearTimeout(whisperTimer);
    if (rec) { try { rec.stop(); } catch (e) {} rec = null; }
    if (whisperRec && whisperRec.state === 'recording') {
      try { whisperRec.stop(); } catch (e) {} /* تکهٔ آخر هم رونویسی می‌شود */
    }
    whisperRec = null;
    if (whisperStream) {
      const stream = whisperStream; whisperStream = null;
      setTimeout(() => stream.getTracks().forEach(t => t.stop()), 1200);
    }
  }
  btn.addEventListener('click', () => { unlockAudio(); if (listening) finish(); else startListening(); });
  $('#moboDone').addEventListener('click', finish);
  $('#moboStop').addEventListener('click', () => { stopListening(); bar.hidden = true; });
  window.kcMobo = { handle, state, speak };
})();
