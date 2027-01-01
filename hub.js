/* EMPARS v2.72 — خانهٔ لوزی زرشکی از کد خود پارسا (زیپ photos)،
   سازگارشده: سربرگ هلدینگ سامان دیده می‌شود، موجودی ندارد،
   ابزار فرعی در منوی سه‌خط می‌ماند و ناوبری پایین متنی است. */
(function () {
  'use strict';
  var pages = [
    ['ai', 'عکس کاشی بده، عکس واقعی بگیر'],
    ['tiles', 'کاشی‌ها'],
    ['spaces', 'فضاها'],
    ['room', 'استودیو'],
    ['preview', 'پیش‌نمایش']
  ];
  /* نشانهٔ لوزی هر بخش — همان موتیف کد پارسا، بدون آیکن قدیمی */
  var d = function (x, y, r, f) {
    return '<path d="M' + x + ' ' + (y - r) + 'l' + r + ' ' + r + '-' + r + ' ' + r + '-' + r + '-' + r + 'z"' +
      (f ? ' fill="currentColor"' : '') + '/>';
  };
  var icons = {
    ai: d(16, 16, 13) + d(16, 16, 6, 1),
    tiles: d(16, 8, 6, 1) + d(8, 16, 6) + d(24, 16, 6) + d(16, 24, 6),
    spaces: d(16, 16, 13) + d(16, 21, 8),
    room: d(10, 10, 7) + d(22, 10, 7, 1) + d(16, 21, 8),
    preview: d(9, 16, 7) + d(19, 16, 9) + d(19, 16, 3, 1)
  };
  function icon(k) {
    return '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" ' +
      'stroke-width="1.5" stroke-linejoin="round">' + icons[k] + '</svg>';
  }

  var hub = document.createElement('div');
  hub.id = 'hub';
  hub.setAttribute('role', 'dialog');
  hub.setAttribute('aria-label', 'خانهٔ EMPARS');
  hub.innerHTML = '<div class="in"><h2>کاشی، پیش از نصب.</h2>' +
    '<p>طرح را انتخاب کن و جای خودش ببین.</p><div class="grid">' +
    pages.map(function (p, i) {
      return '<button type="button" data-go="' + p[0] + '"' + (i ? '' : ' class="main"') + '>' +
        icon(p[0]) + '<b>' + p[1] + '</b></button>';
    }).join('') + '</div></div>';
  document.body.appendChild(hub);
  document.body.classList.add('kc-hub-open');

  function show() {
    hub.hidden = false;
    hub.scrollTop = 0;
    document.body.classList.add('kc-hub-open');
  }
  function hide() {
    hub.hidden = true;
    document.body.classList.remove('kc-hub-open');
    if (typeof moveTabBubble === 'function') requestAnimationFrame(moveTabBubble);
  }
  hub.addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]');
    if (!b) return;
    hide();
    if (b.dataset.go === 'ai') {
      if (typeof switchTab === 'function') switchTab('env');
      setTimeout(function () { if (window.kcEnv && kcEnv.openAiFlow) kcEnv.openAiFlow(); }, 30);
    } else if (typeof switchTab === 'function') switchTab(b.dataset.go);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !hub.hidden) hide();
  });

  var homeBtn = document.getElementById('btnHome');
  if (homeBtn) homeBtn.addEventListener('click', show);
  window.kcShowHub = show;
})();
