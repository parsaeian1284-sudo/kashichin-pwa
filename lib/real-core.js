/* lib/real-core.js — منطق خالص محیط عکس واقعی هلدینگ سامان v2.32 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRealCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LAYOUT_OFF = { straight: '0', brick: '50', herringbone: 'herr', diagonal: 'diag', bookmatch: 'book' };
  const LAYOUT_FA = { straight: 'راسته', brick: 'آجری', herringbone: 'جناغی', diagonal: 'لوزی', bookmatch: 'بوک‌مچ' };
  // صحنهٔ صوتی → اتاق عکس واقعی؛ آشپزخانه/استخر عکس برچسب‌دار ندارند، نزدیک‌ترین واقعی
  const SCENE_ROOM = { bath: 'bath', living: 'living', kitchen: 'living', pool: 'bath' };
  function layoutOff(layout) { return LAYOUT_OFF[layout] || '50'; }
  function tileCm(dimsW, cols) {
    const c = Math.max(3, Math.min(10, cols || 5));
    return Math.max(20, Math.min(160, Math.round((dimsW || 420) / c)));
  }
  function pickScene(scenes, room, currentId) {
    const list = (scenes || []).filter(s => s && s.img && s.floor);
    if (!list.length) return null;
    const inRoom = list.filter(s => s.room === room);
    const pool = inRoom.length ? inRoom : list;
    const cur = pool.findIndex(s => s.id === currentId);
    return pool[cur >= 0 ? (cur + 1) % pool.length : 0];
  }
  function clampSplit(v) { return Math.min(.95, Math.max(.05, isFinite(v) ? v : .5)); }
  /* قاب تمام‌صفحه: عکس مربعی روی گوشی عمودی با برش cover پر می‌شود،
     نه اینکه نصف صفحه بگیرد. rect همان مختصات عکس در بوم است تا
     چهارگوش کف/دیوار و ماسک دقیق روی همان پیکسل‌ها بنشینند. */
  function coverRect(iw, ih, W, H, focusX) {
    iw = iw || 1; ih = ih || 1;
    const scale = Math.max(W / iw, H / ih);
    const w = iw * scale, h = ih * scale;
    const fx = focusX == null ? .5 : Math.min(1, Math.max(0, focusX));
    return { x: (W - w) * fx, y: (H - h) / 2, w, h, scale };
  }
  /* قاب صحنه: پس‌زمینهٔ محو کل صفحه را پر می‌کند، عکس اصلی کمتر زوم
     می‌شود تا کف و مبلمان بالای برگهٔ کنترل دیده شوند (نه نوار باریک). */
  function stageRect(iw, ih, W, H) {
    iw = iw || 1; ih = ih || 1;
    const scale = Math.max(W / iw, (H * .76) / ih);
    const w = iw * scale, h = ih * scale;
    return { x: (W - w) / 2, y: Math.min(H * .02, H - h), w, h, scale };
  }
  /* اندازهٔ واقعی کاشی (سانتی‌متر) — نه «تعداد در عرض» حدسی */
  function tileRealCm(w, h, scale) {
    const k = Math.min(1.6, Math.max(.55, scale || 1));
    return { w: Math.max(10, Math.round((w || 60) * k)), h: Math.max(10, Math.round((h || 60) * k)) };
  }
  const DECOR = {
    sofa:  { fa: 'مبل',    w: .64, x: .50, y: .735 },
    rug:   { fa: 'فرش',    w: .74, x: .50, y: .795 },
    plant: { fa: 'گلدون',  w: .23, x: .14, y: .765 },
    lamp:  { fa: 'چراغ',   w: .19, x: .88, y: .755 },
    table: { fa: 'میز',    w: .38, x: .50, y: .785 },
    chair: { fa: 'صندلی',  w: .30, x: .82, y: .78 },
  };
  function decorItem(type, n) {
    const d = DECOR[type]; if (!d) return null;
    const off = ((n || 0) % 3 - 1) * .07;
    return { type, x: Math.min(.92, Math.max(.08, d.x + off)), y: d.y, s: 1 };
  }
  /* «خودت بچین»: چیدمان کامل و متعادل روی کفِ تازه */
  function stagePlan(room) {
    if (room === 'bath') { const r = decorItem('rug', 1); r.s = .62; r.y = .79; return [r, decorItem('plant', 1)]; }
    return ['rug', 'sofa', 'table', 'plant', 'lamp'].map(t => decorItem(t, 1));
  }
  function clampDecor(it) {
    it.x = Math.min(.95, Math.max(.05, it.x));
    it.y = Math.min(.99, Math.max(.45, it.y));
    it.s = Math.min(1.7, Math.max(.5, it.s || 1));
    return it;
  }
  return { LAYOUT_OFF, LAYOUT_FA, SCENE_ROOM, layoutOff, tileCm, pickScene, clampSplit, coverRect, stageRect, tileRealCm, DECOR, decorItem, stagePlan, clampDecor };
});
