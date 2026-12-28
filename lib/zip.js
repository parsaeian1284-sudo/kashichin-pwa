/* ===== هلدینگ سامان v2.22 — ساخت فایل ZIP در مرورگر (بدون وابستگی) =====
 * چرا: عکسی که کاربر به آلبوم می‌فرستد فقط در localStorage می‌ماند.
 * برای اینکه عکس به مخزن برسد لازم است فایل واقعی بیرون بیاید.
 * ZIP بدون فشرده‌سازی (store) کافی است: عکس‌ها از قبل JPEG فشرده‌اند و
 * deflate چیزی به حجم اضافه نمی‌کند ولی کد و ریسک را چند برابر می‌کند.
 *
 * قرارداد: UMD مثل بقیهٔ lib — هم در مرورگر (window.kcZip) هم در Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.kcZip = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* جدول CRC32 (چندجمله‌ای 0xEDB88320) — همان چیزی که ZIP لازم دارد */
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /* UTF-8 بدون TextEncoder (که در محیط تست قدیمی نباشد) */
  function utf8(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xD800 && c <= 0xDBFF) {   // جفت جانشین (ایموجی/حروف نادر)
        const c2 = str.charCodeAt(++i);
        c = 0x10000 + ((c & 0x3FF) << 10) + (c2 & 0x3FF);
        out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      } else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }

  function base64ToBytes(b64) {
    const clean = String(b64).replace(/^data:[^,]*,/, '').replace(/\s/g, '');
    const bin = (typeof atob === 'function') ? atob(clean) : Buffer.from(clean, 'base64').toString('binary');
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* نام امن داخل ZIP: مسیر و کاراکترهای ممنوع ویندوز/اندروید */
  function safeName(name, fallback) {
    let n = String(name || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/^\.+/, '').trim();
    if (!n) n = fallback || 'file';
    return n.slice(0, 120);
  }

  function dosTime(d) {
    const dt = d || new Date();
    const time = ((dt.getHours() & 31) << 11) | ((dt.getMinutes() & 63) << 5) | ((dt.getSeconds() / 2) & 31);
    const date = (((dt.getFullYear() - 1980) & 127) << 9) | (((dt.getMonth() + 1) & 15) << 5) | (dt.getDate() & 31);
    return { time: time, date: date };
  }

  /* files: [{ name, data: Uint8Array | dataURL | string, packed?: Uint8Array }]
   * packed (اختیاری) = همان data بعد از deflate؛ اگر باشد روش ۸ نوشته می‌شود. */
  function build(files, opt) {
    const o = opt || {};
    const ts = dosTime(o.date ? new Date(o.date) : new Date());
    const entries = [];
    const chunks = [];
    let offset = 0;

    files.forEach(function (f, idx) {
      let data = f.data;
      if (typeof data === 'string') {
        data = /^data:/.test(data) ? base64ToBytes(data) : utf8(data);
      }
      if (!(data instanceof Uint8Array)) data = new Uint8Array(data || []);
      const nameBytes = utf8(safeName(f.name, 'file-' + (idx + 1)));
      const crc = crc32(data);
      // روش ۸ فقط وقتی که نتیجه واقعاً کوچک‌تر باشد
      const packed = (f.packed instanceof Uint8Array && f.packed.length && f.packed.length < data.length)
        ? f.packed : null;
      const method = packed ? 8 : 0;
      const body = packed || data;
      const local = new Uint8Array(30 + nameBytes.length);
      const dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);      // local file header
      dv.setUint16(4, 20, true);              // version needed
      dv.setUint16(6, 0x0800, true);          // flag: نام UTF-8
      dv.setUint16(8, method, true);           // 0 = store, 8 = deflate
      dv.setUint16(10, ts.time, true);
      dv.setUint16(12, ts.date, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, body.length, true);    // compressed size
      dv.setUint32(22, data.length, true);    // uncompressed size
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);              // extra len
      local.set(nameBytes, 30);
      chunks.push(local, body);
      entries.push({ nameBytes: nameBytes, crc: crc, size: data.length, packed: body.length, method: method, offset: offset });
      offset += local.length + body.length;
    });

    const cdStart = offset;
    let cdSize = 0;
    entries.forEach(function (e) {
      const h = new Uint8Array(46 + e.nameBytes.length);
      const dv = new DataView(h.buffer);
      dv.setUint32(0, 0x02014b50, true);      // central directory header
      dv.setUint16(4, 20, true);              // version made by
      dv.setUint16(6, 20, true);              // version needed
      dv.setUint16(8, 0x0800, true);
      dv.setUint16(10, e.method, true);
      dv.setUint16(12, ts.time, true);
      dv.setUint16(14, ts.date, true);
      dv.setUint32(16, e.crc, true);
      dv.setUint32(20, e.packed, true);
      dv.setUint32(24, e.size, true);
      dv.setUint16(28, e.nameBytes.length, true);
      dv.setUint32(42, e.offset, true);
      h.set(e.nameBytes, 46);
      chunks.push(h);
      cdSize += h.length;
    });

    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);        // end of central directory
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdStart, true);
    chunks.push(end);

    const total = chunks.reduce(function (n, c) { return n + c.length; }, 0);
    const out = new Uint8Array(total);
    let p = 0;
    chunks.forEach(function (c) { out.set(c, p); p += c.length; });
    return out;
  }

  /* نسخهٔ async: اگر kcDeflate در دسترس باشد فشرده می‌کند، وگرنه store.
   * در هر دو حالت خروجی یک ZIP معتبر است. */
  function buildAsync(files, opt) {
    let def = null;
    if (typeof kcDeflate !== 'undefined' && kcDeflate) def = kcDeflate;
    else if (typeof require === 'function') {
      // در Node (آزمون) ماژول کنار همین فایل است
      try { def = require('./deflate.js'); } catch (e) { def = null; }
    }
    const normalized = files.map(function (f) {
      let data = f.data;
      if (typeof data === 'string') data = /^data:/.test(data) ? base64ToBytes(data) : utf8(data);
      if (!(data instanceof Uint8Array)) data = new Uint8Array(data || []);
      return { name: f.name, data: data };
    });
    if (!def || !def.supported()) return Promise.resolve(build(normalized, opt));
    return def.rawAll(normalized.map(function (f) { return f.data; })).then(function (packed) {
      return build(normalized.map(function (f, i) {
        return { name: f.name, data: f.data, packed: packed[i] || null };
      }), opt);
    });
  }

  return { build: build, buildAsync: buildAsync, crc32: crc32, utf8: utf8, safeName: safeName, base64ToBytes: base64ToBytes };
});
