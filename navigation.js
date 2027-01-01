/* EMPARS v2.74 — برگشت صفحات و پرسش خروج
 * «برگشت» روی صفحه و دکمهٔ برگشت گوشی یک مسیر دارند:
 * پنجره/منو بسته می‌شود، ویزارد یک قدم برمی‌گردد، صفحه به قبلی می‌رود
 * و فقط در خانه پرسش «از EMPARS خارج می‌شوی؟» می‌آید. */
(function () {
  'use strict';
  var Core = window.kcNavCore;
  if (!Core) return;
  var state = Core.create();
  var knownOpen = new Set();
  var applying = false;
  var sentinel = false;
  var hubWasVisible = false;
  var wasLocked = document.body.classList.contains('kc-locked');
  var lastFocus = null;
  var syncQueued = false;

  function $(id) { return document.getElementById(id); }
  function hubEl() { return $('hub'); }
  function locked() { return document.body.classList.contains('kc-locked'); }
  function hubVisible() {
    var h = hubEl();
    return !!(h && !h.hidden && !locked());
  }
  function currentTab() {
    var t = document.querySelector('.tab.active');
    return t ? t.id.replace(/^tab-/, '') : 'env';
  }
  function setHidden(el, hidden) { if (el && el.hidden !== hidden) el.hidden = hidden; }

  /* ---------- نگهبان تاریخچه: دکمهٔ گوشی اول به برنامه می‌رسد ---------- */
  function pushSentinel() {
    if (sentinel || state.exiting) return;
    try {
      history.pushState({ kcNavSentinel: true }, '', location.href);
      sentinel = true;
    } catch (e) { /* بعضی مرورگرها/قاب‌ها اجازه نمی‌دهند؛ برگشت داخلی سر جایش است */ }
  }
  function armHistory() {
    try {
      var s = history.state && typeof history.state === 'object' ? history.state : {};
      history.replaceState(Object.assign({}, s, { kcNavBase: true }), '', location.href);
    } catch (e) {}
    pushSentinel();
  }

  /* ---------- لایه‌های روی صفحه ---------- */
  function modalDef(id, closeId) {
    return {
      entry: 'overlay:' + id, inPage: false,
      isOpen: function () { var el = $(id); return !!(el && el.classList.contains('show')); },
      close: function () {
        var b = closeId && $(closeId);
        if (b) b.click();
        var el = $(id); if (el) el.classList.remove('show');
      }
    };
  }
  var OVERLAYS = [
    { entry: 'overlay:envSheet', inPage: true,
      isOpen: function () { return document.body.classList.contains('kc-more'); },
      close: function () { var b = $('btnMore'); if (b && document.body.classList.contains('kc-more')) b.click(); } },
    { entry: 'overlay:albumPanel', inPage: true,
      isOpen: function () { var el = $('albumPanel'); return !!(el && !el.hidden); },
      close: function () {
        if (typeof window.closeAlbumPanel === 'function') window.closeAlbumPanel();
        var el = $('albumPanel'); if (el) el.hidden = true;
      } },
    { entry: 'overlay:kcPhoneAdd', inPage: true,
      isOpen: function () { var el = $('kcPhoneAdd'); return !!(el && !el.hidden && el.dataset.open === '1'); },
      close: function () { var el = $('kcPhoneAdd'); if (el) { el.dataset.open = '0'; el.hidden = true; } } },
    { entry: 'overlay:kcMenu', inPage: false,
      isOpen: function () { var el = $('kcMenu'); return !!(el && !el.hidden); },
      close: function () { var b = $('kcMenuClose'); if (b) b.click(); } },
    modalDef('roomUploadModal', 'ruClose'),
    modalDef('spzModal', 'spzClose'),
    modalDef('r3dModal', 'r3dClose'),
    { entry: 'overlay:liveModal', inPage: false,
      isOpen: function () { var el = $('liveModal'); return !!(el && el.classList.contains('show')); },
      close: function () {
        if (typeof window.lsClose === 'function') window.lsClose();
        var el = $('liveModal'); if (el) el.classList.remove('show');
      } },
    { entry: 'overlay:spaceLb', inPage: false,
      isOpen: function () { var el = $('spaceLb'); return !!(el && el.classList.contains('show')); },
      close: function () {
        if (typeof window.closeSpace === 'function') window.closeSpace();
        var el = $('spaceLb'); if (el) el.classList.remove('show');
      } },
    modalDef('tileModal', 'tmClose'),
    modalDef('aboutModal', 'abClose'),
    modalDef('pickModal', 'pickClose'),
    modalDef('assistModal', 'assistClose'),
    { entry: 'overlay:kcResultModal', inPage: false,
      isOpen: function () { var el = $('kcResultModal'); return !!(el && !el.hidden); },
      close: function () { var el = $('kcResultModal'); if (el) el.hidden = true; } },
    { entry: 'overlay:cmpBox', inPage: false,
      isOpen: function () { var el = $('cmpBox'); return !!(el && el.open); },
      close: function () { var el = $('cmpBox'); if (el && el.open) el.close(); } },
    { entry: 'overlay:cardBox', inPage: false,
      isOpen: function () { var el = $('cardBox'); return !!(el && el.open); },
      close: function () { var el = $('cardBox'); if (el && el.open) el.close(); } },
    { entry: 'overlay:moboBar', inPage: false,
      isOpen: function () { var el = $('moboBar'); return !!(el && !el.hidden); },
      close: function () { var b = $('moboStop'); if (b) b.click(); var el = $('moboBar'); if (el) el.hidden = true; } }
  ];
  function overlayDef(entry) {
    for (var i = 0; i < OVERLAYS.length; i++) if (OVERLAYS[i].entry === entry) return OVERLAYS[i];
    return null;
  }
  function wizardStep() {
    var box = $('kcWizard');
    if (!box || box.hidden) return null;
    var eyebrow = box.querySelector('.wz-eyebrow');
    var m = eyebrow && eyebrow.textContent.match(/قدم\s*([۰-۹0-9]+)/);
    if (!m) return 0;
    var n = Number(m[1].replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }));
    return Math.max(0, n - 1);
  }
  function ensurePageLayer() {
    if (Core.top(state) === Core.ROOT) Core.navigate(state, 'tab:' + currentTab());
  }
  function hideHub() {
    var h = hubEl();
    if (h && !h.hidden) {
      h.hidden = true;
      document.body.classList.remove('kc-hub-open');
    }
  }
  function syncOverlays() {
    var step = wizardStep();
    if (step !== null) {
      hideHub();
      ensurePageLayer();
      Core.syncWizard(state, step);
    } else {
      Core.syncWizard(state, null);
    }
    OVERLAYS.forEach(function (def) {
      var open = false;
      try { open = def.isOpen(); } catch (e) {}
      if (open && !knownOpen.has(def.entry)) {
        knownOpen.add(def.entry);
        if (def.inPage) { hideHub(); ensurePageLayer(); }
        Core.navigate(state, def.entry);
      } else if (!open && knownOpen.has(def.entry)) {
        knownOpen.delete(def.entry);
        Core.removeEntry(state, def.entry);
      }
    });
  }
  function syncHubAndLock() {
    var isLocked = locked();
    if (isLocked && !wasLocked) {
      Core.resetHome(state);
      knownOpen.clear();
      hideExitDialog();
    }
    wasLocked = isLocked;
    var visible = hubVisible();
    if (visible && !hubWasVisible) {
      /* آمدن به خانه ریشه است؛ مگر پنجره‌ای روی خانه باز باشد */
      var onlyPages = state.stack.every(function (e) { return e === Core.ROOT || e.startsWith('tab:'); });
      if (onlyPages) Core.resetHome(state);
    } else if (!visible && hubWasVisible && !isLocked) {
      /* خانه با Escape بسته شد و صفحهٔ زیرش دیده می‌شود */
      if (Core.top(state) === Core.ROOT) Core.navigate(state, 'tab:' + currentTab());
    }
    hubWasVisible = visible;
  }
  function syncHeader() {
    var backBtn = $('btnBack'), homeBtn = $('btnHome');
    setHidden(backBtn, !Core.canBack(state) || locked());
    setHidden(homeBtn, hubVisible() || Core.canBack(state) || locked());
  }
  function sync() {
    syncOverlays();
    syncHubAndLock();
    syncHeader();
    if (Core.canBack(state)) pushSentinel();
  }
  function queueSync() {
    if (syncQueued) return;
    syncQueued = true;
    queueMicrotask(function () { syncQueued = false; sync(); });
  }

  /* ---------- پرسش خروج ---------- */
  function showExitDialog() {
    var box = $('kcExitDialog');
    if (!box) return;
    lastFocus = document.activeElement;
    box.hidden = false;
    var stay = $('kcExitStay');
    if (stay) stay.focus();
  }
  function hideExitDialog() {
    var box = $('kcExitDialog');
    if (box) box.hidden = true;
  }
  function doStay() {
    Core.stay(state);
    hideExitDialog();
    syncHeader();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function doExit() {
    Core.confirmExit(state);
    hideExitDialog();
    syncHeader();
    /* اول بستن واقعی برنامه؛ اگر مرورگر نگذاشت، خروج از تاریخچه.
       هیچ قفلی نمی‌ماند: بعد از این تلاش، نگهبان دوباره گذاشته نمی‌شود. */
    try { window.close(); } catch (e) {}
    setTimeout(function () {
      if (document.visibilityState === 'hidden') return;
      sentinel = false;
      try { history.back(); } catch (e) {}
      setTimeout(function () {
        if (document.visibilityState !== 'hidden' && typeof window.toast === 'function')
          window.toast('اگر EMPARS بسته نشد، دکمهٔ برگشت گوشی را یک بار دیگر بزن.');
      }, 700);
    }, 300);
  }

  /* ---------- اجرای یک برگشت ---------- */
  var origSwitchTab = typeof window.switchTab === 'function' ? window.switchTab : null;
  function applyBack(result) {
    if (result.action === 'stay') { hideExitDialog(); return; }
    if (result.action === 'ask-exit') { showExitDialog(); return; }
    if (result.action !== 'apply') return;
    var popped = result.popped;
    applying = true;
    try {
      if (popped.startsWith('wizard:')) {
        var step = Number(popped.slice(7)) || 0;
        var btn = step > 0 ? $('wzBack') : $('wzClose');
        if (btn) btn.click();
      } else if (popped.startsWith('overlay:')) {
        var def = overlayDef(popped);
        if (def) def.close();
        knownOpen.delete(popped);
      } else if (popped.startsWith('tab:')) {
        if (result.page) {
          hideHub();
          if (origSwitchTab) origSwitchTab(result.page);
        } else if (typeof window.kcShowHub === 'function') {
          window.kcShowHub();
        }
      }
    } finally {
      applying = false;
    }
    queueSync();
  }
  function goBack() {
    sync();
    var result = Core.back(state);
    applyBack(result);
    syncHeader();
    return result;
  }

  /* رفتن به صفحه از هر راهی (ناوبری پایین، خانه، منو، MOBO) در پشته می‌نشیند */
  if (origSwitchTab) {
    window.switchTab = function (name) {
      syncOverlays();
      hideHub();
      var before = Core.top(state);
      var out = origSwitchTab(name);
      if (!applying) {
        var samePageLayer = before.startsWith('overlay:') || before.startsWith('wizard:');
        if (!(samePageLayer && Core.nearestPage(state) === name))
          Core.navigate(state, 'tab:' + name);
        pushSentinel();
      }
      hubWasVisible = false;
      queueSync();
      return out;
    };
  }

  var backBtn = $('btnBack');
  if (backBtn) backBtn.onclick = goBack;
  var phoneBack = $('kcPhoneBack');
  if (phoneBack) phoneBack.addEventListener('click', goBack);
  var stayBtn = $('kcExitStay'), exitBtn = $('kcExitGo'), exitBox = $('kcExitDialog');
  if (stayBtn) stayBtn.addEventListener('click', doStay);
  if (exitBtn) exitBtn.addEventListener('click', doExit);
  if (exitBox) {
    exitBox.addEventListener('click', function (e) { if (e.target === exitBox) doStay(); });
    exitBox.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); doStay(); }
      if (e.key === 'Tab') {
        var btns = [stayBtn, exitBtn].filter(Boolean);
        var i = btns.indexOf(document.activeElement);
        e.preventDefault();
        btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
      }
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || state.exitOpen) return;
    var top = Core.top(state);
    /* Escape بقیهٔ پنجره‌ها را خود برنامه می‌بندد؛ این‌ها را اینجا برمی‌گردانیم */
    if (top.startsWith('wizard:') || top === 'overlay:kcResultModal' ||
        top === 'overlay:albumPanel' || top === 'overlay:kcPhoneAdd' ||
        top === 'overlay:envSheet') goBack();
  });

  window.addEventListener('popstate', function (e) {
    if (state.exiting) {
      /* برگشت دوم یعنی خروج واقعی؛ جلو آمدن کاربر یعنی ماندن */
      if (e.state && e.state.kcNavSentinel) { state.exiting = false; sentinel = true; sync(); return; }
      try { history.back(); } catch (err) {}
      return;
    }
    sentinel = false;
    sync();
    var result = Core.popstate(state);
    applyBack(result);
    /* نگهبان دوباره می‌نشیند تا برگشت بعدی گوشی هم اول به برنامه برسد */
    pushSentinel();
    syncHeader();
  });

  new MutationObserver(queueSync).observe(document.body, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['class', 'hidden', 'open', 'data-open']
  });

  armHistory();
  sync();
  window.kcNav = {
    back: goBack,
    sync: sync,
    stack: function () { return state.stack.slice(); },
    exitOpen: function () { return state.exitOpen; }
  };
})();
