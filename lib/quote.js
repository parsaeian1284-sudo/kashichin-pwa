/* lib/quote.js — محاسبات «پیشنهاد فروش» برای مشتری (v2.19)
 *
 * تفاوت با نقشهٔ اجرایی موجود: آن یکی برای بنا و مجری است (نقشه برش،
 * دیوار). این یکی برای مشتری است: چه کاشی‌ای، چند کارتن، چند متر مربع،
 * چقدر می‌شود. کاغذی که فروشنده دست مشتری می‌دهد.
 *
 * همه‌چیز خالص و بدون DOM تا در Node قابل تست باشد. عدد پولی است؛
 * گرد کردن اشتباه بدترین نوع باگ است چون مشتری آن را دستش می‌گیرد.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcQuote = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function num(v, dflt) {
    const n = Number(v);
    return isFinite(n) ? n : (dflt === undefined ? 0 : dflt);
  }

  /* ردیف یک کاشی در پیشنهاد.
   * areaM2 = متر مربع خالص سطح، wastePct = درصد پرت (۵..۲۵ معمول)
   * قیمت بر اساس کارتن است یا متر؟ فروشنده معمولاً می‌گوید «متری چند»
   * — پس هر دو را نگه می‌داریم و جمع را از کارتن حساب می‌کنیم (دقیق‌تر،
   * چون کارتن واحد فروش است). */
  function row(tile, areaM2, opts) {
    const o = opts || {};
    const t = tile || {};
    const area = Math.max(0, num(areaM2));
    const wastePct = clamp(num(o.wastePct, 10), 0, 60);
    if (!area) {
      return {
        id: t.id || '', name: t.name || '', brand: t.brand || '',
        w: num(t.w), h: num(t.h), areaM2: 0, wastePct,
        withWasteM2: 0, boxes: 0, tiles: 0,
        pricePerM2: Math.max(0, num(t.priceM2)), pricePerBox: 0,
        total: 0, m2PerBox: Math.max(0, num(t.boxM2)),
      };
    }
    const withWaste = area * (1 + wastePct / 100);
    const m2PerBox = Math.max(0.0001, num(t.boxM2));      // صفر → تقسیم بر صفر
    /* Math.ceil اجباری است: نمی‌شود نصف کارتن فروخت. ولی اگر کاربر
     * تعداد کارتن را دستی داده، همان را احترام می‌گذاریم. */
    const boxes = num(o.boxesOverride) > 0
      ? Math.round(num(o.boxesOverride))
      : Math.ceil(withWaste / m2PerBox);
    const perBox = Math.max(0, num(t.perBox));
    const tiles = perBox ? boxes * perBox : 0;
    const pricePerM2 = Math.max(0, num(t.priceM2));
    const pricePerBox = pricePerM2 > 0 ? Math.round(pricePerM2 * m2PerBox) : 0;
    const total = pricePerBox > 0 ? boxes * pricePerBox : 0;
    return {
      id: t.id || '', name: t.name || '', brand: t.brand || '',
      w: num(t.w), h: num(t.h),
      areaM2: round2(area), wastePct,
      withWasteM2: round2(withWaste),
      boxes, tiles,
      pricePerM2, pricePerBox,
      total,
      m2PerBox: round2(m2PerBox),
    };
  }

  function round2(v) { return Math.round(num(v) * 100) / 100; }

  /* جمع کل پیشنهاد. discountPct اختیاری است (تخفیف فروشنده). */
  function totals(rows, opts) {
    const o = opts || {};
    const list = Array.isArray(rows) ? rows : [];
    let areaM2 = 0, withWasteM2 = 0, boxes = 0, tiles = 0, subtotal = 0;
    for (const r of list) {
      if (!r) continue;
      areaM2 += num(r.areaM2);
      withWasteM2 += num(r.withWasteM2);
      boxes += num(r.boxes);
      tiles += num(r.tiles);
      subtotal += num(r.total);
    }
    const discountPct = clamp(num(o.discountPct, 0), 0, 100);
    const discount = Math.round(subtotal * discountPct / 100);
    const total = Math.max(0, subtotal - discount);
    /* مالیات فقط اگر فروشنده فعال کرده باشد؛ پیش‌فرض صفر، چون در
     * بازار کاشی معمولاً قیمت‌ها نهایی اعلام می‌شوند. */
    const vatPct = clamp(num(o.vatPct, 0), 0, 50);
    const vat = Math.round(total * vatPct / 100);
    return {
      rows: list.length,
      areaM2: round2(areaM2), withWasteM2: round2(withWasteM2),
      boxes, tiles,
      subtotal, discountPct, discount, vatPct, vat,
      grand: total + vat,
    };
  }

  /* قالب‌بندی پول فارسی با جداکنندهٔ هزارگان.
   * عمداً «تومان» نمی‌گذارد — واحد را UI می‌گذارد تا ارز عوض شود. */
  function money(v) {
    const n = Math.round(num(v));
    const sign = n < 0 ? '-' : '';
    const s = Math.abs(n).toString();
    let out = '';
    for (let i = 0; i < s.length; i++) {
      if (i && (s.length - i) % 3 === 0) out += '٬';
      out += s[i];
    }
    return sign + out;
  }

  /* عدد را به ارقام فارسی تبدیل کن، با حفظ جداکننده‌ها */
  function faNum(v) {
    return String(v == null ? '' : v).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
  }

  /* اعتبارسنجی پیش از صدور: کاغذی که دست مشتری می‌رود نباید
   * «۰ تومان» یا «NaN» داشته باشد. */
  function validate(rows, tot) {
    const problems = [];
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) problems.push('هیچ کاشی‌ای در پیشنهاد نیست');
    for (const r of list) {
      if (!r || !r.name) problems.push('ردیفی بدون نام کاشی');
      else if (!(r.boxes > 0)) problems.push(r.name + ': تعداد کارتن صفر است');
      else if (!isFinite(r.total)) problems.push(r.name + ': مبلغ نامعتبر');
    }
    if (tot && !isFinite(tot.grand)) problems.push('جمع کل نامعتبر است');
    return { ok: problems.length === 0, problems };
  }

  /* شمارهٔ پیشنهاد بر اساس تاریخ — فروشنده باید بتواند ارجاع بدهد.
   * فرمت: Q-YYYYMMDD-HHMM (بدون خط تیره در بخش تاریخ تا در URL نشکند) */
  function quoteNumber(date) {
    const d = date instanceof Date && isFinite(date.getTime()) ? date : new Date();
    const p = n => String(n).padStart(2, '0');
    return 'Q-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  /* تاریخ شمسی تقریبی — برای خوانایی روی کاغذ.
   * الگوریتم استاندارد تبدیل میلادی به جلالی. */
  function toJalali(date) {
    const d = date instanceof Date && isFinite(date.getTime()) ? date : new Date();
    const gy = d.getFullYear(), gm = d.getMonth() + 1, gd = d.getDate();
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy = gy <= 1600 ? 0 : 979;
    let gy2 = gy <= 1600 ? gy - 621 : gy - 1600;
    const gd2 = gm > 2 ? gd + 1 : gd;
    let days = 365 * gy2 + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100)
      + Math.floor((gy2 + 399) / 400) - 80 + gd2 + g_d_m[gm - 1];
    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
    const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
    return { y: jy, m: jm, d: jd, text: jy + '/' + String(jm).padStart(2, '0') + '/' + String(jd).padStart(2, '0') };
  }

  return { row, totals, money, faNum, validate, quoteNumber, toJalali, round2 };
});
