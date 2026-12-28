/* lib/env-core.js — منطق خالص «محیط واقعی» هلدینگ سامان v2.31 (تست‌پذیر، بدون DOM)
 * جای کاشی‌ها در فضای UV یک سطح (۰..۱)، برش خودکار عکس کاشی، صحنه‌ها. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcEnvCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SCENES = {
    bath: { name: 'حمام', room: 'bath' },
    living: { name: 'پذیرایی', room: 'living' },
    kitchen: { name: 'آشپزخانه', room: 'kitchen' },
    pool: { name: 'استخر', room: 'yard' },
  };
  const LAYOUTS = ['straight', 'brick', 'herringbone', 'diagonal', 'bookmatch'];
  /* نگاشت کد چیدمان استودیو ↔ محیط */
  const LAYOUT_FROM_STUDIO = { '0': 'straight', '50': 'brick', '33': 'brick', '25': 'brick', '369': 'brick', herr: 'herringbone', rot: 'diagonal', book: 'bookmatch', rand: 'straight' };
  const LAYOUT_TO_STUDIO = { straight: '0', brick: '50', herringbone: 'herr', diagonal: 'rot', bookmatch: 'book' };

  /* برش مرکزیِ کاشی از عکس: مربعِ وسط با حاشیهٔ قابل‌تنظیم (لبه‌های عکسِ گرفته‌شده
   * معمولاً پس‌زمینه/سایه‌اند). inset درصد از هر طرف. */
  function cropRect(w, h, insetPct) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const inset = Math.min(45, Math.max(0, Number(insetPct) || 0)) / 100;
    const side = Math.floor(Math.min(w, h) * (1 - inset * 2));
    return { x: Math.floor((w - side) / 2), y: Math.floor((h - side) / 2), w: side, h: side };
  }

  /* جای کاشی‌ها روی یک سطح: cols×rows شبکه با الگو.
   * خروجی: [{u,v,w,h,rot,flipX,flipY}] در UV؛ rot درجه، flip برای بوک‌مچ/جناغی.
   * بندکشی در رسم کم می‌شود، اینجا فقط جای کامل کاشی است. */
  function placements(layout, cols, rows) {
    cols = Math.max(1, Math.min(24, cols | 0 || 4));
    rows = Math.max(1, Math.min(24, rows | 0 || 4));
    const out = [];
    const tw = 1 / cols, th = 1 / rows;
    if (layout === 'herringbone') {
      /* جناغی: کاشی مستطیلی ۲:۱ با چرخش ±۴۵ در شبکهٔ چرخیده */
      const s = Math.min(tw, th) * 0.92;
      for (let r = -1; r < rows * 2 + 1; r++) {
        for (let c = -1; c < cols * 2 + 1; c++) {
          const u = c * s * 0.7071, v = r * s * 0.7071;
          out.push({ u, v, w: s * 2, h: s, rot: ((r + c) % 2 === 0) ? 45 : -45, flipX: false, flipY: false });
        }
      }
      return out;
    }
    if (layout === 'diagonal') {
      const s = Math.min(tw, th) * 1.3;
      for (let r = -rows * 2; r < rows * 3; r++) {
        for (let c = -cols * 2; c < cols * 3; c++) {
          out.push({ u: c * s * 0.7071 + (r % 2 ? s * 0.3536 : 0), v: r * s * 0.7071, w: s, h: s, rot: 45, flipX: false, flipY: false });
        }
      }
      return out;
    }
    for (let r = 0; r < rows; r++) {
      const off = layout === 'brick' && r % 2 ? tw / 2 : 0;
      for (let c = -1; c < cols + 1; c++) {
        const u = c * tw + off;
        if (u + tw <= 0 || u >= 1) continue;
        out.push({
          u, v: r * th, w: tw, h: th, rot: 0,
          flipX: layout === 'bookmatch' && c % 2 !== 0,
          flipY: layout === 'bookmatch' && r % 2 !== 0,
        });
      }
    }
    return out;
  }

  /* تبدیل UV سطح به نقطهٔ روی چهارضلعی پرسپکتیو (درون‌یابی دوخطی) */
  function quadPoint(quad, u, v) {
    const [tl, tr, br, bl] = quad;
    const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
    const bot = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
    return { x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v };
  }

  return { SCENES, LAYOUTS, LAYOUT_FROM_STUDIO, LAYOUT_TO_STUDIO, cropRect, placements, quadPoint };
});
