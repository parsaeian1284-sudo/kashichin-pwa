/* EMPARS v2.70 — طرح تازه از گوشی (منطق خالص، تست‌پذیر).
   عکس‌ها داخل برنامه انباشته نمی‌شوند؛ مدیر اصلی از گوشی عکس می‌گیرد یا
   از فایل گوشی اضافه می‌کند و طرح روی همان گوشی (IndexedDB) می‌نشیند. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcPhoneCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const COMPANIES = [
    { id: 'setareh', name: 'ستاره' },
    { id: 'amin', name: 'امین' },
    { id: 'hafez', name: 'حافظ' },
    { id: 'nano', name: 'نانو سرامیک' },
  ];
  const MAX_FACES = 6;
  function companyName(id) {
    const c = COMPANIES.find(x => x.id === id);
    return c ? c.name : '';
  }
  function cleanDim(v) {
    const n = Math.round(Number(String(v == null ? '' : v).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776)));
    return n >= 5 && n <= 300 ? n : 0;
  }
  /* شناسهٔ امن برای سرور/IndexedDB: فقط حروف کوچک، عدد و خط تیره */
  function makeDesignId(name, now) {
    const slug = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    const stamp = Math.floor(now || Date.now()).toString(36);
    return ('phone-' + (slug ? slug + '-' : '') + stamp).slice(0, 80);
  }
  function validFaces(faces) {
    return Array.isArray(faces) && faces.length >= 1 && faces.length <= MAX_FACES &&
      faces.every(f => /^data:image\/(jpeg|png|webp);base64,/.test(String(f)) && String(f).length <= 1800000);
  }
  /* ساخت رکورد طرح تازه؛ اگر ورودی ناقص باشد null برمی‌گردد و چیزی ذخیره نمی‌شود */
  function makeDesign(input) {
    const e = input || {};
    const name = String(e.name || '').trim().slice(0, 60);
    const companyFa = companyName(e.company);
    const w = cleanDim(e.w), h = cleanDim(e.h);
    if (!name || !companyFa || !w || !h || !validFaces(e.faces)) return null;
    return {
      id: /^[a-z0-9][a-z0-9-]{0,79}$/.test(String(e.id || '')) ? e.id : makeDesignId(name, e.now),
      name, company: e.company, companyFa,
      size: w + '×' + h, w, h,
      img: e.faces[0], faces: e.faces.slice(),
      base: '#e7ddcb', vein: '#c9b995', finish: '',
      source: 'phone', updated_at: new Date(e.now || Date.now()).toISOString(),
    };
  }
  /* ادغام طرح‌های گوشی در کاتالوگ بدون دوباره‌سازی؛ طرح موجود دست نمی‌خورد */
  function mergeDesigns(items, designs) {
    const seen = new Set((items || []).map(i => i.id));
    let added = 0;
    (designs || []).forEach(d => {
      const clean = d && d.source === 'phone' ? makeDesign(Object.assign({}, d, { faces: d.faces && d.faces.length ? d.faces : [d.img] })) : null;
      if (!clean || seen.has(clean.id)) return;
      seen.add(clean.id); items.push(clean); added++;
    });
    return added;
  }
  return { COMPANIES, MAX_FACES, companyName, cleanDim, makeDesignId, validFaces, makeDesign, mergeDesigns };
});
