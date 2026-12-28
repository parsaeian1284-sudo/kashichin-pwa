/* lib/tilefilter.js — فیلتر و مرتب‌سازی آلبوم کاشی (v2.18)
 *
 * مشکل واقعی: ۳۰۷ کاشی و ۱۷ اندازهٔ مختلف. جست‌وجوی قبلی فقط «نام» و
 * «برند» را می‌گشت و هیچ فیلتر ساختاری نداشت. فروشنده باید بتواند بگوید
 * «کاشی ۶۰×۶۰ زیر ۴۰۰ هزار تومان» و فوراً ببیند.
 *
 * این فایل خالص است: ورودی فهرست + معیارها، خروجی فهرست فیلترشده.
 * هیچ DOM و هیچ ذخیره‌سازی‌ای — تا در Node قابل تست باشد.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcTileFilter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* نرمال‌سازی متن فارسی برای جست‌وجو.
   * چرا لازم است: کاربر «كاشي» با ك عربی یا «کاشی» با ک فارسی می‌نویسد؛
   * همچنین اعراب و نیم‌فاصله نباید تطبیق را بشکنند. */
  function normalizeFa(str) {
    return String(str == null ? '' : str)
      .toLowerCase()
      .replace(/[ىي]/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[أإآ]/g, 'ا')
      .replace(/[ؤ]/g, 'و')
      .replace(/[ة]/g, 'ه')
      .replace(/[\u064B-\u0652]/g, '')   // اعراب
      .replace(/\u200c/g, ' ')            // نیم‌فاصله → فاصله
      .replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 0x06F0 + 48))  // ارقام فارسی
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* شکستن عبارت جست‌وجو به کلمه‌ها. هر کلمه باید پیدا شود (AND)،
   * نه هر یک از آن‌ها (OR) — وگرنه «مرمر سفید» نتیجه‌های بی‌ربط می‌دهد. */
  function tokenize(query) {
    const q = normalizeFa(query);
    return q ? q.split(' ').filter(Boolean) : [];
  }

  /* آیا کاشی با همهٔ کلمه‌ها می‌خواند؟ */
  function matchesQuery(tile, tokens) {
    if (!tokens || !tokens.length) return true;
    const hay = normalizeFa(
      [tile.name, tile.brand, tile.pattern, tile.albumTitle, tile.base, tile.code, tile.use, tile.finish].filter(Boolean).join(' ')
    );
    for (const t of tokens) if (hay.indexOf(t) < 0) return false;
    return true;
  }

  /* اندازه‌ها را از داده دربیاور، مرتب‌شده. برای پر کردن دراپ‌داون. */
  function listSizes(tiles) {
    const set = new Set();
    (tiles || []).forEach(t => {
      const w = Number(t && t.w), h = Number(t && t.h);
      if (isFinite(w) && isFinite(h) && w > 0 && h > 0) set.add(w + 'x' + h);
    });
    return [...set].sort((a, b) => {
      const pa = a.split('x').map(Number), pb = b.split('x').map(Number);
      // مرتب‌سازی طبیعی: کوچک به بزرگ، اول بر اساس مساحت
      return (pa[0] * pa[1]) - (pb[0] * pb[1]);
    });
  }

  /* معیارهای پذیرفته‌شده:
   *   query    — عبارت جست‌وجو
   *   brand    — '__fav' | 'همه' | نام برند
   *   size     — '60x60' | 'همه' | ''
   *   fav      — Set شناسه‌های نشان‌شده
   *   sort     — 'default' | 'name' | 'size' | 'new'
   * خروجی: فهرست فیلترشده و مرتب. ورودی دست‌نخورده می‌ماند. */
  function filterTiles(tiles, opts) {
    const o = opts || {};
    const list = Array.isArray(tiles) ? tiles : [];
    const tokens = tokenize(o.query);
    const brand = o.brand || 'همه';
    const size = o.size && o.size !== 'همه' ? o.size : '';
    const fav = o.fav instanceof Set ? o.fav : new Set(Array.isArray(o.fav) ? o.fav : []);

    let out = list.filter(t => {
      if (!t) return false;
      if (brand === '__fav') { if (!fav.has(t.id)) return false; }
      else if (brand !== 'همه' && (t.brand || 'سایر') !== brand) return false;
      if (size && (Number(t.w) + 'x' + Number(t.h)) !== size) return false;
      if (!matchesQuery(t, tokens)) return false;
      return true;
    });

    const sort = o.sort || 'default';
    if (sort === 'name') {
      out = out.slice().sort((a, b) => normalizeFa(a.name).localeCompare(normalizeFa(b.name), 'fa'));
    } else if (sort === 'size') {
      // بزرگ به کوچک: مشتری معمولاً سایز بزرگ را می‌خواهد
      out = out.slice().sort((a, b) => (Number(b.w) * Number(b.h)) - (Number(a.w) * Number(a.h)));
    } else if (sort === 'new') {
      out = out.slice().sort((a, b) => (Number(b.added) || 0) - (Number(a.added) || 0));
    }
    return out;
  }

  /* شمارش برای نمایش «۱۲ از ۳۰۷» — به کاربر حس کنترل می‌دهد */
  function describe(total, shown) {
    const t = Number(total) || 0, s = Number(shown) || 0;
    if (!t) return '';
    if (s === t) return t === 1 ? 'یک کاشی' : (t + ' کاشی');
    return s + ' از ' + t + ' کاشی';
  }

  const SORTS = [
    { id: 'default', label: 'پیش‌فرض' },
    { id: 'size', label: 'بزرگ‌ترین اول' },
    { id: 'name', label: 'الفبا' },
    { id: 'new', label: 'تازه‌ترین' },
  ];

  return { normalizeFa, tokenize, matchesQuery, listSizes, filterTiles, describe, SORTS };
});
