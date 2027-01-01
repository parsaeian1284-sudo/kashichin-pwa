/* lib/surface-assign.js — هر سطح، کاشی خودش (v2.50، خالص و تست‌پذیر)
 * دیوار روبه‌رو / دیوار چپ / دیوار راست / کف؛ هر کدام کاشی جدا می‌گیرند.
 * هندسهٔ چهارگوش‌ها از کفِ صحنه مشتق می‌شود تا روی عکس واقعی با همان
 * پرسپکتیو بنشینند؛ صحنه‌ای که دیوارِ برچسب‌دار دارد (حمام) همان را می‌گیرد. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcSurfaceAssign = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SURFACES = ['facing', 'left', 'right', 'back', 'floor'];
  const LABEL_FA = { facing: 'دیوار روبه‌رو', left: 'دیوار چپ', right: 'دیوار راست', back: 'دیوار پشت', floor: 'کف' };
  const clamp01 = v => Math.min(1, Math.max(0, +v || 0));

  function empty() { return { facing: null, left: null, right: null, back: null, floor: null }; }
  function cleanTile(t) {
    if (!t || typeof t !== 'object') return null;
    const name = String(t.name || '').slice(0, 80).trim();
    if (!name && !t.catalogId && !t.tileData) return null;
    return {
      catalogId: String(t.catalogId || '').slice(0, 60),
      companyId: String(t.companyId || '').slice(0, 30),
      companyName: String(t.companyName || '').slice(0, 40),
      rot: [0, 90, 180, 270].includes(((+t.rot || 0) % 360 + 360) % 360)
        ? ((+t.rot || 0) % 360 + 360) % 360 : 0,
      name: name || 'کاشی شما',
      size: String(t.size || '').slice(0, 20),
      w: Math.min(240, Math.max(10, +t.w || 60)),
      h: Math.min(240, Math.max(10, +t.h || 60)),
      base: /^#[0-9a-f]{6}$/i.test(t.base || '') ? t.base : '#e7ddcb',
      vein: /^#[0-9a-f]{6}$/i.test(t.vein || '') ? t.vein : '#c9b995',
      tileData: typeof t.tileData === 'string' && t.tileData.startsWith('data:image/') ? t.tileData : '',
      layout: ['straight','brick','herringbone','diagonal','bookmatch'].includes(t.layout) ? t.layout : '',
      groutMm: Math.min(12, Math.max(0, +t.groutMm || 0)),
      surfW: Math.min(30, Math.max(0, +t.surfW || 0)),
      surfH: Math.min(30, Math.max(0, +t.surfH || 0)),
    };
  }
  function normalize(a) {
    const out = empty();
    if (a && typeof a === 'object') for (const s of SURFACES) out[s] = cleanTile(a[s]);
    return out;
  }
  function assign(a, surface, tile) {
    const out = normalize(a);
    if (SURFACES.includes(surface)) out[surface] = cleanTile(tile);
    return out;
  }
  function hasAny(a) { const n = normalize(a); return SURFACES.some(s => n[s]); }
  function assignedCount(a) { const n = normalize(a); return SURFACES.filter(s => n[s]).length; }

  /* چهارگوش‌های صحنه: خروجی {facing:[quad],left:[],right:[],floor:[]} در مختصات ۰..۱ عکس */
  function quadsOf(q) {
    if (!q) return [];
    return (Array.isArray(q[0]) && Array.isArray(q[0][0])) ? q : [q];
  }
  function quadsForScene(sp) {
    const floor = quadsOf(sp && sp.floor);
    const wall = quadsOf(sp && sp.wall);
    if (wall.length >= 2) {
      /* دیوار برچسب‌دار (حمام): چپ‌ترین = چپ، راست‌ترین = راست، وسط = روبه‌رو */
      const cx = q => q.reduce((s, p) => s + p[0], 0) / q.length;
      const sorted = wall.slice().sort((a, b) => cx(a) - cx(b));
      return { facing: sorted.slice(1, -1).length ? sorted.slice(1, -1) : [sorted[0]],
        left: [sorted[0]], right: [sorted[sorted.length - 1]], back: [], floor };
    }
    if (wall.length === 1) return { facing: wall, left: [], right: [], back: [], floor };
    /* مشتق از لبهٔ پشتی کف: جعبهٔ اتاق کلاسیک دور همان لبه */
    const f = floor[0] || [[0, .6], [1, .6], [1, 1], [0, 1]];
    const backY = clamp01((f[0][1] + f[1][1]) / 2);
    const top = Math.max(.02, backY - .54);
    const ix = .235; /* گوشهٔ عمودی دیوار روبه‌رو */
    return {
      facing: [[[ix, top], [1 - ix, top], [1 - ix, backY], [ix, backY]]],
      left: [[[0, Math.max(0, top - .03)], [ix, top], [ix, backY], [0, clamp01(f[0][1])]]],
      right: [[[1 - ix, top], [1, Math.max(0, top - .03)], [1, clamp01(f[1][1])], [1 - ix, backY]]],
      back: [], floor,
    };
  }
  function pointInQuad(px, py, q) {
    let sign = 0;
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length];
      const cr = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
      if (cr !== 0) { if (!sign) sign = cr > 0 ? 1 : -1; else if ((cr > 0) !== (sign > 0)) return false; }
    }
    return true;
  }
  /* لمس روی عکس: کدام سطح؟ کف اول (جلوتر است)، بعد دیوارها */
  function hitSurface(sp, u, v) {
    const qs = quadsForScene(sp);
    for (const s of ['floor', 'facing', 'left', 'right'])
      if (qs[s].some(q => pointInQuad(u, v, q))) return s;
    return null;
  }
  /* برچسب‌های پنل برای پرامپت AI — فقط نام‌های تمیزِ کاشی، بدون متن آزاد کاربر */
  function panels(a, fallback) {
    const n = normalize(a), fb = String(fallback || 'ceramic tile').slice(0, 80);
    const name = s => (n[s] ? n[s].name + (n[s].size ? ' ' + n[s].size + ' cm' : '') +
      (n[s].companyName ? ' by ' + n[s].companyName + ' company' : '') +
      (n[s].rot ? ', tile pattern rotated ' + n[s].rot + ' degrees on this surface' : '') : fb);
    return { floor: name('floor'), back: name('facing'), left: name('left'), right: name('right'), rear: name('back') };
  }
  function summaryFa(a) {
    const n = normalize(a);
    const parts = SURFACES.filter(s => n[s]).map(s => LABEL_FA[s] + ': ' + n[s].name +
      (n[s].rot ? ' (چرخش ' + String(n[s].rot).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]) + ' درجه)' : ''));
    return parts.length ? parts.join('، ') : 'هنوز سطحی کاشی ندارد';
  }
  return { SURFACES, LABEL_FA, empty, normalize, assign, hasAny, assignedCount,
    quadsForScene, pointInQuad, hitSurface, panels, summaryFa };
});
