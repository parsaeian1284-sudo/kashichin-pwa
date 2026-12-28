/* lib/design-tools.js — ابزارهای طراحی v2.37 (خالص، بدون DOM)
 * پیشنهاد خودکار کف از عکس اتاق مشتری، محاسبهٔ متراژ/کارتن طرح انتخابی،
 * مقایسهٔ دو طرح، و متن اشتراک واتساپ با نام شرکت. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcDesignTools = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, isFinite(v) ? v : lo));
  const r2 = n => Math.round(n * 100) / 100;

  /* پیشنهاد کف: rows = [{y:0..1, edge:قدرت لبهٔ افقی همان ردیف}]
   * قوی‌ترین لبهٔ افقی در نیمهٔ میانی عکس معمولاً خط دیوار/کف است.
   * خروجی چهارگوش نرمال + اطمینان؛ کاربر گوشه‌ها را دستی جابه‌جا می‌کند. */
  function suggestFloorQuad(rows) {
    const list = (rows || []).filter(r => r && isFinite(r.y) && isFinite(r.edge));
    let horizon = 0.62, best = 0;
    for (const r of list) {
      if (r.y < 0.34 || r.y > 0.78) continue;
      /* لبه‌های خیلی پایین عکس معمولاً لبهٔ مبل/فرش‌اند، نه خط کف */
      const score = r.edge * (1 - Math.abs(r.y - 0.6) * 0.7);
      if (score > best) { best = score; horizon = r.y; }
    }
    horizon = clamp(horizon, 0.4, 0.76);
    const inset = clamp((horizon - 0.4) * 0.35, 0.04, 0.16);
    return {
      quad: [[inset, horizon], [1 - inset, horizon], [1, 1], [0, 1]],
      horizon, confidence: best > 0.25 ? 'high' : best > 0.1 ? 'mid' : 'low',
    };
  }
  function normalizeQuad(q) {
    const d = [[0.1, 0.62], [0.9, 0.62], [1, 1], [0, 1]];
    if (!Array.isArray(q) || q.length !== 4) return d;
    return q.map((p, i) => [clamp(Number(p && p[0]), 0, 1), clamp(Number(p && p[1]), 0.05, 1)])
      .map((p, i) => (isFinite(p[0]) && isFinite(p[1]) ? p : d[i]));
  }
  function moveCorner(quad, idx, x, y) {
    const q = normalizeQuad(quad).map(p => p.slice());
    if (idx >= 0 && idx < 4) q[idx] = [clamp(x, 0, 1), clamp(y, 0.05, 1)];
    return q;
  }

  /* محاسبهٔ متراژ و کارتن از طرح انتخابی.
   * tilesPerCarton و m2PerCarton ورودی کاربرند (قابل ویرایش)؛ اگر متراژ
   * کارتن داده شود همان ملاک است، وگرنه از تعداد در کارتن حساب می‌شود. */
  function cartonCalc(o) {
    o = o || {};
    const W = clamp(Number(o.roomWcm) || 350, 50, 3000) / 100;
    const L = clamp(Number(o.roomLcm) || 400, 50, 3000) / 100;
    const H = clamp(Number(o.wallHcm) || 270, 100, 500) / 100;
    const surface = ['floor', 'wall', 'both'].includes(o.surface) ? o.surface : 'floor';
    const floorM2 = W * L;
    const wallM2 = 2 * (W + L) * H;
    const areaM2 = surface === 'floor' ? floorM2 : surface === 'wall' ? wallM2 : floorM2 + wallM2;
    const wastePct = clamp(Number(o.wastePct == null ? 10 : o.wastePct), 0, 40);
    const withWasteM2 = areaM2 * (1 + wastePct / 100);
    const tw = clamp(Number(o.tileWcm) || 60, 10, 300) / 100;
    const th = clamp(Number(o.tileHcm) || 60, 10, 300) / 100;
    const tileM2 = tw * th;
    const tiles = Math.ceil(withWasteM2 / tileM2);
    const perCarton = Math.max(1, Math.round(Number(o.tilesPerCarton) || defaultTilesPerCarton(tw * 100, th * 100)));
    const m2CartonIn = Number(o.m2PerCarton);
    const m2PerCarton = m2CartonIn > 0 ? m2CartonIn : r2(tileM2 * perCarton);
    const cartons = Math.max(1, Math.ceil(withWasteM2 / m2PerCarton));
    return {
      surface, floorM2: r2(floorM2), wallM2: r2(wallM2), areaM2: r2(areaM2),
      wastePct, withWasteM2: r2(withWasteM2), tileM2: r2(tileM2), tiles,
      tilesPerCarton: perCarton, m2PerCarton: r2(m2PerCarton), cartons,
      coveredM2: r2(cartons * m2PerCarton),
    };
  }
  /* تعداد تقریبی در کارتن برحسب سایز — فقط پیش‌فرض قابل ویرایش، نه مشخصات قطعی */
  function defaultTilesPerCarton(wCm, hCm) {
    const a = (wCm * hCm) / 10000;
    if (a >= 0.7) return 2;        // 60×120 و بزرگ‌تر
    if (a >= 0.45) return 3;       // 60×80 / 80×80 تقریبی
    if (a >= 0.3) return 4;        // 60×60
    if (a >= 0.2) return 5;        // 40×60 / 30×90
    if (a >= 0.14) return 6;       // 40×40
    return 8;
  }
  function calcTextFa(c, tileName) {
    if (!c) return '';
    const fa = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]).replace('.', '٫');
    const surf = { floor: 'کف', wall: 'دیوارها', both: 'کف و دیوار' }[c.surface] || 'کف';
    return (tileName ? tileName + ' — ' : '') + surf + ' ' + fa(c.areaM2) + ' مترمربع، با ' +
      fa(c.wastePct) + '٪ پرت ' + fa(c.withWasteM2) + ' متر، حدود ' + fa(c.tiles) +
      ' عدد کاشی و ' + fa(c.cartons) + ' کارتن (هر کارتن ' + fa(c.m2PerCarton) + ' متر).';
  }

  /* مقایسهٔ دو طرح از گالری: دو اندیس معتبر و متفاوت */
  function comparePair(gallery, a, b) {
    const g = Array.isArray(gallery) ? gallery : [];
    if (g.length < 2) return null;
    let i = clamp(Math.round(Number(a) || 0), 0, g.length - 1);
    let j = clamp(Math.round(Number(b) == null || isNaN(Number(b)) ? 1 : Number(b)), 0, g.length - 1);
    if (i === j) j = (i + 1) % g.length;
    return { a: g[i], b: g[j], ai: i, bi: j };
  }

  function whatsappText(o) {
    o = o || {};
    const lines = [
      'سلام، طرح کاشی شما آماده است ✨',
      o.company ? '🏢 ' + o.company : '',
      o.tileName ? '🧱 طرح: ' + o.tileName : '',
      o.designSummary ? '🎨 ' + o.designSummary : '',
      o.calcText ? '📐 ' + o.calcText : '',
      'رنگ روی صفحه تقریبی است؛ نمونهٔ واقعی را در فروشگاه ببینید.',
    ].filter(Boolean);
    return lines.join('\n');
  }
  function whatsappUrl(text, phone) {
    const p = String(phone || '').replace(/[^0-9]/g, '');
    return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text || '');
  }

  return { suggestFloorQuad, normalizeQuad, moveCorner, cartonCalc, defaultTilesPerCarton,
    calcTextFa, comparePair, whatsappText, whatsappUrl };
});
