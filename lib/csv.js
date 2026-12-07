/* lib/csv.js — خروجی CSV قابل باز شدن در اکسل (v2.20)
 *
 * چرا CSV و نه xlsx: xlsx یک فرمت zip+XML است و کتابخانه می‌خواهد.
 * CSV با BOM یونیکد در اکسل فارسی درست باز می‌شود، حجمش چند کیلوبایت است
 * و هیچ وابستگی ندارد.
 *
 * چرا BOM لازم است: بدون آن، اکسل فایل را با انکودینگ سیستم باز می‌کند
 * و متن فارسی به «Ø´ÙƒØ³Øª» تبدیل می‌شود. این شایع‌ترین باگ خروجی فارسی است.
 *
 * چرا جداکنندهٔ , و نه ;: اکسل در ویندوز فارسی (locale خاورمیانه) انتظار
 * , دارد. اگر کاربر اکسل انگلیسی داشته باشد هم , درست است. برای localeهایی
 * که ; می‌خواهند، گزینهٔ delimiter را می‌دهیم.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcCsv = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

  /* BOM یونیکد (U+FEFF) — وجودش تعیین می‌کند اکسل فارسی درست بخواند */
  const BOM = '\uFEFF';

  /* فرار دادن یک مقدار.
   * قانون RFC 4180: اگر مقدار شامل جداکننده، نقل‌قول یا خط جدید بود،
   * در نقل‌قول گذاشته و هر نقل‌قول داخلی دو بار نوشته می‌شود. */
  function escapeCell(value, delimiter) {
    const sep = delimiter || ',';
    if (value === null || value === undefined) return '';
    let s = String(value);
    /* ⚠️ تزریق فرمول: اگر خانه با = + - @ شروع شود، اکسل آن را فرمول
     * می‌خواند. با یک آپاستروف در ابتدا خنثی می‌کنیم. */
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    const needsQuote = s.indexOf(sep) >= 0 || s.indexOf('"') >= 0 ||
      s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0;
    if (!needsQuote) return s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  /* آرایه‌ای از ردیف‌ها → رشتهٔ CSV. همه‌چیز در حافظه، بدون DOM. */
  function build(rows, opts) {
    const o = opts || {};
    const sep = o.delimiter === ';' ? ';' : ',';
    const eol = o.eol === '\r\n' ? '\r\n' : '\n';
    const list = Array.isArray(rows) ? rows : [];
    const lines = list.map(r => {
      const cells = Array.isArray(r) ? r : [];
      return cells.map(c => escapeCell(c, sep)).join(sep);
    });
    return (o.bom === false ? '' : BOM) + lines.join(eol) + (lines.length ? eol : '');
  }

  /* --- سازندهٔ جدول پیشنهاد کاشی ---
   * همان ستون‌هایی که در PDF هست، به‌علاوهٔ ستون‌هایی که در کاغذ جا نشد
   * (قیمت متری، پرت) — چون اکسل جای زیاد دارد. */
  function quoteRows(rows, tot, meta) {
    const m = meta || {};
    const out = [];
    // سرصفحهٔ اطلاعات
    out.push(['پیشنهاد فروش کاشی']);
    if (m.shop) out.push(['فروشگاه', m.shop]);
    if (m.client) out.push(['مشتری', m.client]);
    if (m.number) out.push(['شماره', m.number]);
    if (m.jalali) out.push(['تاریخ', m.jalali]);
    out.push([]);

    // سرستون‌ها
    out.push([
      'ردیف', 'نام کاشی', 'برند', 'ابعاد (سانتی‌متر)',
      'متر مربع خالص', 'درصد پرت', 'متر مربع با پرت',
      'کارتن', 'تعداد کاشی', 'قیمت متر مربع (تومان)',
      'قیمت کارتن (تومان)', 'مبلغ (تومان)',
    ]);

    const list = Array.isArray(rows) ? rows : [];
    list.forEach((r, i) => {
      if (!r) return;
      out.push([
        i + 1,
        r.name || '',
        r.brand || '',
        (Number(r.w) || 0) + '×' + (Number(r.h) || 0),
        Number(r.areaM2) || 0,
        Number(r.wastePct) || 0,
        Number(r.withWasteM2) || 0,
        Number(r.boxes) || 0,
        Number(r.tiles) || 0,
        Number(r.pricePerM2) || 0,
        Number(r.pricePerBox) || 0,
        Number(r.total) || 0,
      ]);
    });

    out.push([]);
    const t = tot || {};
    out.push(['', '', '', '', '', '', '', Number(t.boxes) || 0, Number(t.tiles) || 0, '', '', Number(t.subtotal) || 0]);
    if (Number(t.discount) > 0) {
      out.push(['', '', '', '', '', '', '', '', '', '', 'تخفیف ' + (Number(t.discountPct) || 0) + '٪', -Number(t.discount)]);
    }
    if (Number(t.vat) > 0) {
      out.push(['', '', '', '', '', '', '', '', '', '', 'مالیات ' + (Number(t.vatPct) || 0) + '٪', Number(t.vat)]);
    }
    out.push(['', '', '', '', '', '', '', '', '', '', 'مبلغ نهایی', Number(t.grand) || 0]);
    return out;
  }

  /* نام فایل امن: بدون کاراکترهایی که ویندوز/اندروید نمی‌پذیرند */
  function safeFileName(name, ext) {
    const base = String(name == null ? '' : name)
      .replace(/[\/\\:*?"<>|\u0000-\u001F]/g, '-')
      .replace(/\s+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'quote';
    return base + '.' + (ext || 'csv');
  }

  return { BOM, escapeCell, build, quoteRows, safeFileName };
});
