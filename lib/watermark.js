/* lib/watermark.js — لوگوی مشکی MFS (سازنده) با پس‌زمینه شفاف روی خود عکس، گوشه پایین؛ کوچک و واضح */
(function (root) {
  'use strict';
  var LOGO_SRC = (typeof window!=='undefined' && window.MFS_LOGO_BLACK) || 'assets/mfs-logo-black.png';
  var RATIO = 179 / 460;
  var logoPromise = null;

  try{var _el=document.getElementById('mfsSettingsLogo'); if(_el) _el.src=LOGO_SRC;}catch(e){}
  function layout(w) {
    var logoW = Math.round(Math.max(110, Math.min(260, w * 0.16)));
    if (w < 700) logoW = Math.round(w * 0.19);
    return { logoW: logoW, logoH: Math.round(logoW * RATIO), pad: Math.max(14, Math.round(w * 0.018)) };
  }
  function barHeight(w) { return layout(w).logoH + 28; }
  function loadLogo() {
    if (typeof Image === 'undefined') return Promise.resolve(null);
    if (!logoPromise) {
      logoPromise = new Promise(function (res) {
        var im = new Image();
        im.onload = function () { res(im); };
        im.onerror = function () { res(null); };
        im.src = LOGO_SRC;
      });
    }
    return logoPromise;
  }
  /* لوگوی مشکی با پس‌زمینه شفاف، چسبیده به گوشه پایینِ چپِ عکس (x=چپ، bottom=پایین) */
  function drawAt(g, x, bottom, logo, refW) {
    if (!logo) return;
    var L = layout(refW || 1080);
    g.save();
    g.globalAlpha = 1;
    try { g.drawImage(logo, x, bottom - L.logoH, L.logoW, L.logoH); } catch (e) {}
    g.restore();
  }
  function drawCorner(g, w, h, logo) {
    var L = layout(w);
    drawAt(g, L.pad, h - L.pad, logo, w);
  }
  /* سازگاری با فراخوانی‌های قبلی: گوشه پایینِ همان ناحیه */
  function drawBar(g, w, y, bh, logo) { drawCorner(g, w, y + bh, logo); }
  /* همان اندازه عکس؛ لوگو روی خود عکس می‌نشیند، نوار اضافه نمی‌شود */
  function stampCanvas(canvas) {
    return loadLogo().then(function (logo) {
      var c = document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      var g = c.getContext('2d');
      g.drawImage(canvas, 0, 0);
      drawCorner(g, c.width, c.height, logo);
      return c;
    });
  }
  function stampBlob(blob) {
    if (!blob || typeof document === 'undefined') return Promise.resolve(blob);
    return new Promise(function (res) {
      var url = URL.createObjectURL(blob);
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas');
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        c.getContext('2d').drawImage(im, 0, 0);
        URL.revokeObjectURL(url);
        stampCanvas(c).then(function (out) {
          out.toBlob(function (b) { res(b || blob); }, 'image/png');
        }).catch(function () { res(blob); });
      };
      im.onerror = function () { URL.revokeObjectURL(url); res(blob); };
      im.src = url;
    });
  }
  var api = { LOGO_SRC: LOGO_SRC, barHeight: barHeight, layout: layout, loadLogo: loadLogo, drawAt: drawAt, drawCorner: drawCorner, drawBar: drawBar, stampCanvas: stampCanvas, stampBlob: stampBlob };
  root.kcWatermark = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
