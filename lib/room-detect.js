/* lib/room-detect.js — تشخیص کف/دیوار روی گوشی (v2.73، اختیاری)
 * مدل: ColorKeyLab/depth-anything-v2-small-room-structure (Apache-2.0)
 * پایه: Depth Anything V2 Small (Apache-2.0) + سرِ ساختار اتاق.
 * هیچ دانلودی هنگام نصب/شروع نیست؛ فقط با لمس کاربر، در کش جدا می‌نشیند
 * تا با به‌روزرسانی برنامه پاک نشود و بعد از دانلود آفلاین کار کند. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRoomDetect = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CACHE = 'empars-room-detect-v1';
  const MODEL_ID = 'ColorKeyLab/depth-anything-v2-small-room-structure';
  const LICENSE = 'Apache-2.0';
  const CLASSES = ['other', 'wall', 'floor', 'ceiling', 'window', 'door'];
  const LABEL_FA = { other: 'بقیه', wall: 'دیوار', floor: 'کف', ceiling: 'سقف', window: 'پنجره', door: 'در' };
  const COLORS = {
    other: [148, 140, 128], wall: [242, 165, 46], floor: [42, 157, 143],
    ceiling: [126, 87, 194], window: [66, 165, 245], door: [239, 83, 80],
  };
  /* اندازه‌های واقعی بررسی‌شده ۲۰۲۷-۰۱-۰۱: مدل 31,237,376 بایت؛
     ران‌تایم WASM سبک onnxruntime-web 1.23.2 (MIT) حدود ۱۲ مگابایت. */
  const FILES = [
    { key: 'ort', name: 'موتور اجرا', size: 49926,
      url: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/ort.wasm.min.js' },
    { key: 'ortMjs', name: 'موتور اجرا', size: 20321,
      url: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/ort-wasm-simd-threaded.mjs' },
    { key: 'ortWasm', name: 'موتور اجرا', size: 11905541,
      url: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/ort-wasm-simd-threaded.wasm' },
    { key: 'model', name: 'مدل تشخیص', size: 31237376,
      url: 'https://huggingface.co/' + MODEL_ID + '/resolve/main/onnx/model_quantized.onnx' },
  ];
  const TOTAL_BYTES = FILES.reduce((s, f) => s + f.size, 0);
  const clamp01 = v => Math.min(1, Math.max(0, +v || 0));

  /* ابعاد ورودی: ضلع بلند ۵۱۸ و هر ضلع مضرب ۱۴ (preprocessor مدل) */
  function inputDims(w, h) {
    w = Math.max(1, +w || 1); h = Math.max(1, +h || 1);
    const k = 518 / Math.max(w, h);
    const m14 = v => Math.max(14, Math.round(v * k / 14) * 14);
    return { w: m14(w), h: m14(h) };
  }
  /* ImageData -> تنسور NCHW نرمال‌شده با میانگین/انحراف ImageNet */
  function preprocess(data, w, h) {
    const mean = [.485, .456, .406], std = [.229, .224, .225];
    const out = new Float32Array(3 * w * h);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++)
      out[c * w * h + i] = (data[i * 4 + c] / 255 - mean[c]) / std[c];
    return out;
  }
  /* logits [1,6,gh,gw] -> ماسک برچسب در اندازهٔ عکس، آپ‌سمپل دوخطی نیم‌پیکسل */
  function logitsToMask(logits, gw, gh, w, h) {
    const mask = new Uint8Array(w * h), conf = new Float32Array(w * h);
    const plane = gw * gh;
    for (let y = 0; y < h; y++) {
      const sy = Math.min(gh - 1, Math.max(0, (y + .5) * gh / h - .5));
      const y0 = Math.floor(sy), y1 = Math.min(gh - 1, y0 + 1), fy = sy - y0;
      for (let x = 0; x < w; x++) {
        const sx = Math.min(gw - 1, Math.max(0, (x + .5) * gw / w - .5));
        const x0 = Math.floor(sx), x1 = Math.min(gw - 1, x0 + 1), fx = sx - x0;
        let best = 0, bestV = -Infinity, sum = 0;
        const vals = new Array(6);
        for (let c = 0; c < 6; c++) {
          const b = c * plane;
          const v = (logits[b + y0 * gw + x0] * (1 - fx) + logits[b + y0 * gw + x1] * fx) * (1 - fy) +
                    (logits[b + y1 * gw + x0] * (1 - fx) + logits[b + y1 * gw + x1] * fx) * fy;
          vals[c] = v; if (v > bestV) { bestV = v; best = c; }
        }
        for (let c = 0; c < 6; c++) sum += Math.exp(vals[c] - bestV);
        mask[y * w + x] = best; conf[y * w + x] = 1 / sum;
      }
    }
    return { mask, conf };
  }
  function summarize(mask, w, h) {
    const out = {};
    CLASSES.forEach((name, ci) => {
      let n = 0, sx = 0, sy = 0, x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (mask[y * w + x] !== ci) continue;
        n++; sx += x; sy += y;
        if (x / w < x0) x0 = x / w; if (y / h < y0) y0 = y / h;
        if (x / w > x1) x1 = x / w; if (y / h > y1) y1 = y / h;
      }
      out[name] = n ? { pct: Math.round(n / (w * h) * 1000) / 10, cx: sx / n / w, cy: sy / n / h,
        bounds: [x0, y0, x1, y1] } : { pct: 0, cx: 0, cy: 0, bounds: null };
    });
    return out;
  }
  /* چهارگوش کف از ماسک: لبهٔ پشتی = بالاترین ردیف با پهنای کافی کف */
  function floorQuad(mask, w, h) {
    const fi = CLASSES.indexOf('floor');
    const rowSpan = y => {
      let a = -1, b = -1, n = 0;
      for (let x = 0; x < w; x++) if (mask[y * w + x] === fi) { if (a < 0) a = x; b = x; n++; }
      return { a, b, n };
    };
    let top = -1, topSpan = null;
    for (let y = 0; y < h; y++) {
      const s = rowSpan(y);
      if (s.n >= w * .08) { top = y; topSpan = s; break; }
    }
    if (top < 0) return null;
    let bot = h - 1, botSpan = rowSpan(bot);
    while (bot > top && botSpan.n < w * .08) { bot--; botSpan = rowSpan(bot); }
    if (bot <= top || botSpan.n < w * .08) return null;
    /* مبلمان لبهٔ پشتی را تکه می‌کند؛ پهن‌ترین دهانهٔ چند ردیف اول ملاک است */
    const band = Math.max(1, Math.round(h * .06));
    for (let y = top; y < Math.min(bot, top + band); y++) {
      const s = rowSpan(y);
      if (s.n > topSpan.n) topSpan = s;
    }
    return [[clamp01(topSpan.a / w), clamp01(top / h)], [clamp01((topSpan.b + 1) / w), clamp01(top / h)],
            [clamp01((botSpan.b + 1) / w), clamp01((bot + 1) / h)], [clamp01(botSpan.a / w), clamp01((bot + 1) / h)]];
  }
  function classAt(mask, w, h, u, v) {
    const x = Math.min(w - 1, Math.max(0, Math.floor(clamp01(u) * w)));
    const y = Math.min(h - 1, Math.max(0, Math.floor(clamp01(v) * h)));
    return CLASSES[mask[y * w + x]] || 'other';
  }
  /* لمس کاربر روی ماسک -> سطح برنامه؛ دیوار با جای افقی‌اش چپ/روبه‌رو/راست */
  function surfaceAt(mask, w, h, u, v) {
    const c = classAt(mask, w, h, u, v);
    if (c === 'floor') return 'floor';
    if (c === 'wall') return u < .3 ? 'left' : u > .7 ? 'right' : 'facing';
    return null;
  }
  /* اطلاعات ساختاری برای پرامپت ساخت — فقط اعداد و برچسب ثابت، بدون متن آزاد */
  function promptInfo(summary, selected) {
    if (!summary) return '';
    const parts = CLASSES.filter(c => c !== 'other' && summary[c] && summary[c].pct >= 1)
      .map(c => c + ' ' + summary[c].pct + '% of frame');
    if (!parts.length) return '';
    return 'On-device room-structure detection: ' + parts.join(', ') +
      '. Keep floor, wall, ceiling, door and window boundaries exactly where detected' +
      (selected ? '; selected surface: ' + selected : '') +
      '; never tile over doors, windows or ceiling.';
  }

  /* ---------- بخش مرورگر: دانلود اختیاری + اجرا روی گوشی ---------- */
  const hasCache = () => typeof caches !== 'undefined';
  async function cached(key) {
    if (!hasCache()) return null;
    const f = FILES.find(x => x.key === key);
    const c = await caches.open(CACHE);
    return c.match(f.url);
  }
  async function isDownloaded() {
    if (!hasCache()) return false;
    for (const f of FILES) if (!(await cached(f.key))) return false;
    return true;
  }
  async function download(onProgress, signal) {
    if (!hasCache()) throw new Error('no-cache');
    const cache = await caches.open(CACHE);
    let done = 0;
    for (const f of FILES) {
      if (await cache.match(f.url)) { done += f.size; if (onProgress) onProgress(done, TOTAL_BYTES); continue; }
      const res = await fetch(f.url, { signal });
      if (!res.ok || !res.body) throw new Error('download-' + res.status);
      const reader = res.body.getReader(), chunks = [];
      let got = 0;
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        chunks.push(value); got += value.length;
        if (onProgress) onProgress(done + got, TOTAL_BYTES);
      }
      await cache.put(f.url, new Response(new Blob(chunks),
        { headers: { 'Content-Type': f.key === 'model' ? 'application/octet-stream' : 'text/javascript' } }));
      done += f.size;
      if (onProgress) onProgress(done, TOTAL_BYTES);
    }
    return true;
  }
  async function removeDownload() {
    if (hasCache()) await caches.delete(CACHE);
    sessionPromise = null;
  }
  let sessionPromise = null;
  async function blobUrl(key, type) {
    const res = await cached(key);
    if (!res) throw new Error('not-downloaded');
    return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type }));
  }
  async function loadSession() {
    if (sessionPromise) return sessionPromise;
    sessionPromise = (async () => {
      if (!(await isDownloaded())) throw new Error('not-downloaded');
      if (!root.ort) {
        const src = await blobUrl('ort', 'text/javascript');
        await new Promise((ok, bad) => {
          const s = document.createElement('script');
          s.src = src; s.onload = ok; s.onerror = () => bad(new Error('ort-load'));
          document.head.appendChild(s);
        });
      }
      const ort = root.ort;
      ort.env.wasm.numThreads = 1; /* بدون COOP/COEP روی Vercel */
      ort.env.wasm.wasmPaths = {
        mjs: await blobUrl('ortMjs', 'text/javascript'),
        wasm: await blobUrl('ortWasm', 'application/wasm'),
      };
      const modelRes = await cached('model');
      return ort.InferenceSession.create(await modelRes.arrayBuffer(),
        { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    })();
    sessionPromise.catch(() => { sessionPromise = null; });
    return sessionPromise;
  }
  /* عکس (canvas/img) -> {mask, conf, w, h, summary, floorQuad, ms} */
  async function detect(source) {
    const session = await loadSession();
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const dims = inputDims(sw, sh);
    const c = document.createElement('canvas'); c.width = dims.w; c.height = dims.h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(source, 0, 0, dims.w, dims.h);
    const data = x.getImageData(0, 0, dims.w, dims.h).data;
    const ort = root.ort;
    const input = new ort.Tensor('float32', preprocess(data, dims.w, dims.h), [1, 3, dims.h, dims.w]);
    const t0 = Date.now();
    const out = await session.run({ [session.inputNames[0]]: input });
    const ms = Date.now() - t0;
    const logits = out.structure_logits;
    if (!logits) throw new Error('no-structure-output');
    const gh = logits.dims[2], gw = logits.dims[3];
    const { mask, conf } = logitsToMask(logits.data, gw, gh, dims.w, dims.h);
    return { mask, conf, w: dims.w, h: dims.h, ms,
      summary: summarize(mask, dims.w, dims.h), floorQuad: floorQuad(mask, dims.w, dims.h) };
  }
  /* بوم پوششی رنگی ماسک برای پیش‌نمایش روی عکس */
  function overlayCanvas(result, selectedClass) {
    const { mask, w, h } = result;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    const img = x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const name = CLASSES[mask[i]], col = COLORS[name];
      const a = name === 'other' ? 0 : (selectedClass && name !== selectedClass ? 70 : 150);
      img.data[i * 4] = col[0]; img.data[i * 4 + 1] = col[1];
      img.data[i * 4 + 2] = col[2]; img.data[i * 4 + 3] = a;
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  return { CACHE, MODEL_ID, LICENSE, CLASSES, LABEL_FA, COLORS, FILES, TOTAL_BYTES,
    inputDims, preprocess, logitsToMask, summarize, floorQuad, classAt, surfaceAt,
    promptInfo, isDownloaded, download, removeDownload, detect, overlayCanvas };
});
