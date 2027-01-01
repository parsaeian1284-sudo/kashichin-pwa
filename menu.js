/* EMPARS v2.71 — منوی سه‌خط: ابزارهای فرعی اینجاست؛
   ناوبری پایین فقط جریان اصلی طراحی و فقط متن است. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var menu = $('kcMenu'), backdrop = $('kcMenuBackdrop'), btn = $('btnMenu');
  if (!menu || !backdrop || !btn) return;
  function isAdmin() { return document.body.dataset.kcRole === 'admin'; }
  function gate() {
    menu.querySelectorAll('[data-admin-only]').forEach(function (el) { el.hidden = !isAdmin(); });
  }
  function open() {
    gate();
    menu.hidden = false; backdrop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    var first = menu.querySelector('.kc-menu-item:not([hidden])');
    if (first) first.focus();
  }
  function close() {
    menu.hidden = true; backdrop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    btn.focus();
  }
  btn.addEventListener('click', function () { menu.hidden ? open() : close(); });
  backdrop.addEventListener('click', close);
  $('kcMenuClose').addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) close();
  });
  new MutationObserver(gate).observe(document.body, { attributes: true, attributeFilter: ['data-kc-role'] });
  gate();

  function go(tab) { if (typeof switchTab === 'function') switchTab(tab); }
  menu.querySelectorAll('[data-menu-tab]').forEach(function (el) {
    el.addEventListener('click', function () { close(); go(el.dataset.menuTab); });
  });
  $('kcMenuPhoneAdd').addEventListener('click', function () {
    close(); go('tiles');
    var panel = $('kcPhoneAdd');
    if (panel && isAdmin()) {
      panel.dataset.open = '1'; panel.hidden = false;
      setTimeout(function () { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    }
  });
  $('kcMenuCatalog').addEventListener('click', function () {
    close();
    var settings = $('btnSettings'); if (settings) settings.click();
    setTimeout(function () {
      var box = $('kcCatalogPhotos');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  });
  var ai = $('kcMenuAi');
  if (ai) ai.addEventListener('click', function () {
    close(); go('env');
    setTimeout(function () { if (window.kcEnv && kcEnv.openAiFlow) kcEnv.openAiFlow(); }, 30);
  });
  var room3d = $('kcMenu3d');
  if (room3d) room3d.addEventListener('click', function () {
    close(); go('env');
    setTimeout(function () { if (window.kcEnv && kcEnv.open3d) kcEnv.open3d(); }, 30);
  });
  $('kcMenuSurfaces').addEventListener('click', function () {
    close(); go('env');
    var more = $('btnMore'); if (more) more.click();
  });
  $('kcMenuSettings').addEventListener('click', function () {
    close();
    var settings = $('btnSettings'); if (settings) settings.click();
  });
  $('kcMenuLock').addEventListener('click', function () {
    close();
    var lock = $('btnLock'); if (lock) lock.click();
    else if (typeof window.kcLogout === 'function') window.kcLogout();
  });
})();
