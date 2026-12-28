/* lib/semantic.js — جست‌وجوی معنایی طرح (v2.38، خالص)
 * آنلاین: بردارهای bge-m3 از api/search.js با کسینوس رتبه‌بندی می‌شوند.
 * آفلاین/بدون کلید: امتیاز کلیدواژه‌ای فارسی با مترادف‌ها، تا جست‌وجو
 * هیچ‌وقت نمیرد و سهمیهٔ طراحی هم مصرف نشود. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcSemantic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function cosine(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return 0;
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      const x = Number(a[i]) || 0, y = Number(b[i]) || 0;
      dot += x * y; na += x * x; nb += y * y;
    }
    return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }
  /* vectors[0] = پرس‌وجو، بقیه = نامزدها به همان ترتیب */
  function rankByVectors(candidates, vectors, limit) {
    const list = Array.isArray(candidates) ? candidates : [];
    if (!Array.isArray(vectors) || vectors.length !== list.length + 1) return [];
    return list.map((c, i) => ({ id: c.id, score: Math.round(cosine(vectors[0], vectors[i + 1]) * 1000) / 1000 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Number(limit) || 6));
  }

  const SYNONYMS = [
    ['روشن', 'سفید', 'کرم', 'عاج', 'شیری', 'بژ', 'دلباز', 'کم‌نور', 'کم نور'],
    ['تیره', 'مشکی', 'ذغالی', 'دودی', 'آنتراسیت', 'سیاه'],
    ['طوسی', 'خاکستری', 'بتن', 'سیمان', 'مدرن', 'مینیمال'],
    ['مرمر', 'ماربل', 'سنگ', 'کلکته', 'بوک‌مچ', 'بوکمچ', 'رگه'],
    ['چوب', 'پارکت', 'گردو', 'بلوط', 'گرم'],
    ['لوکس', 'هتل', 'طلایی', 'براق', 'ترانس', 'آینه'],
    ['مات', 'مات‌مات', 'بدون براق'],
    ['بزرگ', 'اسلب', '۶۰×۱۲۰', '60×120', '۱۲۰'],
    ['کوچک', 'حمام', 'سرویس'],
    ['آشپزخانه', 'بین کابینتی', 'بین‌کابینتی'],
    ['پذیرایی', 'نشیمن', 'سالن'],
    ['فیروزه', 'آبی', 'استخر'],
    ['سبز', 'زیتونی'],
    ['کلاسیک', 'سنتی'],
  ];
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
  }
  function offlineRank(query, candidates, limit) {
    const q = norm(query);
    if (!q) return [];
    const words = q.split(' ').filter(w => w.length > 1);
    const groups = SYNONYMS.filter(g => g.some(w => q.includes(norm(w))));
    return (Array.isArray(candidates) ? candidates : []).map(c => {
      const text = norm(c.text || c.name || '');
      let score = 0;
      for (const w of words) if (text.includes(w)) score += 3;
      for (const g of groups) for (const w of g) if (text.includes(norm(w))) score += 1;
      return { id: c.id, score };
    }).filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Number(limit) || 6));
  }
  /* متن نامزد از طرح کاتالوگ: نام + سایز + پرداخت + روشن/تیره از رنگ پایه */
  function candidateText(item) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String((item && item.base) || ''));
    let tone = '';
    if (m) {
      const n = parseInt(m[1], 16);
      const luma = 0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255);
      tone = luma > 205 ? 'روشن سفید کرم' : luma < 80 ? 'تیره مشکی' : luma < 150 ? 'طوسی خاکستری' : 'متوسط گرم';
    }
    return [item && item.name, item && item.size, item && item.finish, tone,
      item && item.w >= 60 && item && item.h >= 120 ? 'اسلب بزرگ لوکس' : '']
      .filter(Boolean).join(' ');
  }
  return { cosine, rankByVectors, offlineRank, candidateText, norm };
});
