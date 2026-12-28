/* ===== هلدینگ سامان v2.26 — فضاهای پروژه و کدگذاری عکس =====
 *
 * خواستهٔ کاربر: «چند فضا بساز — استخر، سرویس/حمام، پذیرایی، آشپزخانه،
 * حیاط و پارکینگ. عکس که وارد می‌کنم، کد بگذارم که کدام عکس برای کدام
 * محیط است؛ بعد وقتی آن محیط را باز کردم همان عکس بیاید و بتوانم
 * عکس را بکشم روی هر بخش و آن بخش را پر کنم.»
 *
 * چیست و چه نیست:
 *   - این ماژول «دسته‌بندی» می‌کند، نه نقاشی. نقاشیِ روی عکس همان
 *     چهارگوش/orientation قبلی (lib/roomupload.js) است که سر جایش است.
 *   - عکس‌ها خودشان در IndexedDB می‌مانند (کوتاه‌مدت و پرحجم)، ولی
 *     «کدِ محیط» و چهارگوش‌ها در localStorage سبک‌اند.
 *   - هیچ‌چیز به سرور نمی‌رود.
 *
 * قواعدی که تست‌ها قفل کرده‌اند:
 *   - شش محیط ثابت و شناسه‌های پایدار (اگر یکی عوض شود، عکس‌های
 *     قبلیِ کاربر یتیم می‌شوند).
 *   - هر عکس می‌تواند چند تکه (چند چهارگوش) در یک محیط داشته باشد.
 *   - حذف یک عکس، فقط همان عکس را می‌برد؛ بقیه دست‌نخورده می‌مانند.
 *   - ورودی نامعتبر (بدون کد، بدون داده) بی‌صدای دور ریخته می‌شود، نه
 *     اینکه داده‌های سالم را خراب کند.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcSpaces = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* شش محیط ثابت. id هرگز نباید عوض شود (کلید ذخیره‌سازی است). */
  const SPACES = [
    { id: 'pool',      fa: 'استخر',            en: 'Pool',        icon: '🏊', hint: 'بدنه، کف و لبهٔ استخر' },
    { id: 'bath',      fa: 'سرویس بهداشتی و حمام', en: 'Bathroom', icon: '🚿', hint: 'دیوار و کف حمام' },
    { id: 'living',    fa: 'پذیرایی',           en: 'Living room', icon: '🛋️', hint: 'کف و دیوار پذیرایی' },
    { id: 'kitchen',   fa: 'آشپزخانه',          en: 'Kitchen',     icon: '🍳', hint: 'کف، دیوار و پشت‌باکس' },
    { id: 'yard',      fa: 'حیاط',              en: 'Yard',        icon: '🌿', hint: 'محوطه و دیوار حیاط' },
    { id: 'parking',   fa: 'پارکینگ',           en: 'Parking',     icon: '🚗', hint: 'کف و رمپ پارکینگ' },
    { id: 'facade',    fa: 'نمای ساختمان',      en: 'Facade',      icon: '🏛️', hint: 'قاب دور در و پنجره، بقیهٔ نما' },
  ];

  const SPACE_MAP = SPACES.reduce(function (m, s) { m[s.id] = s; return m; }, {});

  /* بخش‌هایی که در هر محیط معنی دارند — برای پیش‌فرضِ «چه چیزی را
   * می‌خواهی رویش بگذاری». ترتیب مهم است: اولی پیش‌فرض است. */
  const PARTS = {
    pool: ['floor', 'wall', 'poolWall', 'poolFloor', 'coping', 'deck'],
    bath: ['floor', 'wall', 'niche'],
    living: ['floor', 'wall'],
    kitchen: ['floor', 'wall', 'backsplash'],
    yard: ['floor', 'wall'],
    parking: ['floor', 'wall', 'ramp'],
    facade: ['wall', 'frame', 'band'],
  };

  const PART_FA = {
    floor: 'کف', wall: 'دیوار', poolWall: 'بدنهٔ استخر', poolFloor: 'کف استخر',
    coping: 'لبهٔ استخر', deck: 'محوطه', niche: 'کاشی دیوار/تاقچه',
    backsplash: 'پشت اجاق (بک‌اسپلش)', ramp: 'رمپ',
    frame: 'قاب دور در و پنجره', band: 'نوار هر ردیف',
  };

  /* ---------- اعتبارسنجی ---------- */
  function isSpaceId(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SPACE_MAP, id);
  }

  function spaceById(id) {
    return isSpaceId(id) ? SPACE_MAP[id] : null;
  }

  function partsFor(spaceId) {
    return PARTS[spaceId] ? PARTS[spaceId].slice() : ['floor', 'wall'];
  }

  function partLabel(p) {
    return PART_FA[p] || p || '';
  }

  /* چهارگوش معتبر؟ (خود-بررسی مستقل؛ به roomupload وابسته نیست)
   * نکته: مختصاتِ کمی بیرون از کادر «برش» می‌خورد، نه «رد». اگر کاربر
   * گوشه را دو پیکسل بیرون‌تر بکشد، دور انداختن کل ناحیه غلط است.
   * فقط NaN/اینفینیت و شکلِ غلط رد می‌شوند. */
  function validQuad(q) {
    if (!Array.isArray(q) || q.length !== 4) return false;
    for (const p of q) {
      if (!Array.isArray(p) || p.length !== 2) return false;
      if (!isFinite(p[0]) || !isFinite(p[1])) return false;
    }
    return true;
  }

  function normQuad(q) {
    return q.map(function (p) {
      return [Math.min(1, Math.max(0, +p[0])), Math.min(1, Math.max(0, +p[1]))];
    });
  }

  /* ---------- یک رکورد ----------
   * { id, spaceId, title, part, quads: [[[x,y]×4], …], img?, added }
   * img فقط برای رندر در صفحه است؛ در ذخیره‌سازی مرورگر ممکن است نباشد.
   */
  function makeRecord(input) {
    const src = input || {};
    if (!isSpaceId(src.spaceId)) return null;
    const quads = Array.isArray(src.quads)
      ? src.quads.filter(validQuad).map(normQuad).slice(0, 12)
      : [];
    // عکس بدون ناحیه هم معنی دارد: «این عکس برای این محیط است»،
    // ولی برای رندر باید حداقل یک ناحیه داشته باشد.
    const rec = {
      id: src.id || ('sp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      spaceId: src.spaceId,
      part: partLabel(src.part) ? (src.part || 'floor') : 'floor',
      title: String(src.title || '').trim().slice(0, 60) || (spaceById(src.spaceId).fa),
      quads: quads,
      added: src.added || Date.now(),
    };
    if (typeof src.img === 'string' && src.img.slice(0, 5) === 'data:') rec.img = src.img;
    /* کاشیِ این محیط: از همین‌جا به رندر سه‌بعدی می‌رود تا «استخر با کاشی
     * همان محیط» یک کلیک باشد. */
    if (typeof src.tileId === 'string' && src.tileId) rec.tileId = src.tileId.slice(0, 80);
    if (src.wallQuads && Array.isArray(src.wallQuads)) {
      rec.wallQuads = src.wallQuads.filter(validQuad).map(normQuad).slice(0, 12);
    }
    return rec;
  }

  /* ---------- فهرست ----------
   * هر ورودی: { id, spaceId, part, title, quads, hasImg }
   */
  function list(spaces, spaceId) {
    const arr = Array.isArray(spaces) ? spaces : [];
    const out = arr.filter(function (r) {
      return r && isSpaceId(r.spaceId) && Array.isArray(r.quads);
    });
    if (spaceId) return out.filter(function (r) { return r.spaceId === spaceId; });
    return out;
  }

  function countBySpace(spaces) {
    const c = {};
    SPACES.forEach(function (s) { c[s.id] = 0; });
    list(spaces).forEach(function (r) { c[r.spaceId] = (c[r.spaceId] || 0) + 1; });
    return c;
  }

  /* ---------- افزودن / حذف --------- */
  function add(spaces, rec) {
    const arr = Array.isArray(spaces) ? spaces.slice() : [];
    const r = makeRecord(rec);
    if (!r) return arr;
    arr.push(r);
    return arr;
  }

  function remove(spaces, id) {
    const arr = Array.isArray(spaces) ? spaces : [];
    return arr.filter(function (r) { return r && r.id !== id; });
  }

  /* جایگزینیِ یک رکورد (مثلاً پس از کشیدن مرزهای بیشتر) */
  function replace(spaces, rec) {
    const arr = Array.isArray(spaces) ? spaces.slice() : [];
    const r = makeRecord(rec);
    if (!r) return arr;
    const i = arr.findIndex(function (x) { return x && x.id === r.id; });
    if (i < 0) { arr.push(r); return arr; }
    arr[i] = Object.assign({}, arr[i], r);
    return arr;
  }

  /* ---------- تبدیل به «فضای زنده» ----------
   * موتور فضاهای زنده (liveSpace.js) چهارگوش کف و دیوار را با
   * maskF/maskW و dims می‌خواهد. اینجا همان قالب ساخته می‌شود تا
   * عکسی که کاربر کدگذاری کرده، در تب «فضاهای زنده» قابل انتخاب شود.
   */
  function toLiveSpace(rec) {
    if (!rec || !isSpaceId(rec.spaceId)) return null;
    if (!rec.quads || !rec.quads.length) return null;
    const info = spaceById(rec.spaceId);
    const geo = rec.quads.length === 1 ? rec.quads[0] : rec.quads;
    const wgeo = (rec.wallQuads && rec.wallQuads.length)
      ? (rec.wallQuads.length === 1 ? rec.wallQuads[0] : rec.wallQuads)
      : null;
    const isWall = rec.part === 'wall';
    return {
      id: rec.id,
      img: rec.img,
      title: rec.title || info.fa,
      room: rec.spaceId,
      dims: { W: 350, L: 350, wallH: 270 },
      floor: isWall ? null : geo,
      wall: isWall ? geo : wgeo,
      maskF: null, maskW: null,
      user: true,
      spaceId: rec.spaceId,
      added: rec.added,
    };
  }

  /* ---------- کد امن برای نمایش ----------
   * کاربر «کد» می‌زند که کدام عکس برای کدام محیط است. این کد کوتاه
   * و خوانا است تا در یادداشت گوشی هم قابل نوشتن باشد: STR-4.
   */
  function codeFor(rec) {
    if (!rec || !isSpaceId(rec.spaceId)) return '';
    const prefix = rec.spaceId.slice(0, 3).toUpperCase();
    const n = ((rec.id || '').split('').reduce(function (a, c) { return (a * 31 + c.charCodeAt(0)) | 0; }, 7) >>> 0) % 999;
    return prefix + '-' + n;
  }

  /* کد نوشته‌شده را به شناسهٔ محیط برگردان (با تحمل غلط تایپی) */
  function parseCode(text) {
    const t = String(text || '').trim().toUpperCase();
    if (!t) return null;
    const head = (t.split(/[-\s_]/)[0] || '').slice(0, 3);
    const found = SPACES.find(function (s) { return s.id.slice(0, 3).toUpperCase() === head; });
    return found ? found.id : null;
  }

  /* ---------- ذخیره ---------- */
  const STORE_KEY = 'kc-spaces-v1';

  function serialize(spaces) {
    /* img را بیرون می‌گذاریم: عکس در IndexedDB است، نه در localStorage.
     * اگر عکس را در JSON بیاوریم، با سه عکس حافظه پر می‌شود. */
    return list(spaces).map(function (r) {
      return {
        id: r.id, spaceId: r.spaceId, part: r.part, title: r.title,
        quads: r.quads, wallQuads: r.wallQuads || null, tileId: r.tileId || null, added: r.added,
      };
    });
  }

  function deserialize(raw) {
    let arr = raw;
    if (typeof raw === 'string') {
      try { arr = JSON.parse(raw); } catch (e) { return []; }
    }
    if (!Array.isArray(arr)) return [];
    return arr.map(function (r) {
      return makeRecord(r);
    }).filter(Boolean);
  }

  /* ---------- شناسایی محیط از دادهٔ عکس ----------
   * اگر کاربر کد را وارد نکرد، سعی می‌کنیم از نام فایل حدس بزنیم:
   * «pool-1.jpg»، «حمام.png»، «IMG_2024_kitchen.jpg» و مانند این‌ها.
   * اگر مطمئن نیستیم null برمی‌گردد — حدسِ اشتباه بدتر از نبودِ حدس است.
   */
  const FILENAME_HINTS = {
    pool: ['pool', 'استخر', 'swim', 'berke'],
    bath: ['bath', 'حمام', 'سرویس', 'wc', 'toilet', 'shower'],
    living: ['living', 'پذیرایی', 'salon', 'lounge', 'sofa'],
    kitchen: ['kitchen', 'آشپزخانه', 'اشپزخانه', 'cook'],
    yard: ['yard', 'حیاط', 'garden', 'court', 'باغ'],
    parking: ['parking', 'پارکینگ', 'garage', 'پارک', 'car'],
    facade: ['facade', 'نما', 'نمای', 'front', 'elevation'],
  };

  function guessSpaceFromName(name) {
    const t = String(name || '').toLowerCase();
    if (!t) return null;
    for (const id of Object.keys(FILENAME_HINTS)) {
      for (const h of FILENAME_HINTS[id]) {
        if (t.indexOf(h) >= 0) return id;
      }
    }
    return null;
  }

  return {
    SPACES: SPACES, PARTS: PARTS,
    guessSpaceFromName: guessSpaceFromName, STORE_KEY: STORE_KEY,
    isSpaceId: isSpaceId, spaceById: spaceById, partsFor: partsFor, partLabel: partLabel,
    validQuad: validQuad, normQuad: normQuad, makeRecord: makeRecord,
    list: list, countBySpace: countBySpace,
    add: add, remove: remove, replace: replace,
    toLiveSpace: toLiveSpace,
    codeFor: codeFor, parseCode: parseCode,
    serialize: serialize, deserialize: deserialize,
  };
});
