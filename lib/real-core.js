/* lib/real-core.js — منطق خالص محیط عکس واقعی کاشی‌چین v2.32 */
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
  return { LAYOUT_OFF, LAYOUT_FA, SCENE_ROOM, layoutOff, tileCm, pickScene, clampSplit };
});
