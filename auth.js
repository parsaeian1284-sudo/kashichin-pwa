/* ===== EMPARS — قفل ورود v2.63 (مرورگر) =====
 * رمز هرگز اینجا نیست و بررسی فقط روی سرور (api/auth.js) انجام می‌شود.
 * حساب EMPARS با نام کاربری empars (holding هم پذیرفته می‌شود) برای گوشی شرکت است و حساب
 * مدیر اصلی پارسا جدا با ایمیل خودش وارد می‌شود. نشست سرور مدیر تا ۴۰۰ روز
 * لغزان تمدید می‌شود و حساب شرکت ۱۲ ساعت است؛ برای بازشدن محلی بدون VPN،
 * نقشِ آخرین ورود موفق بدون مهلت نگه داشته می‌شود (بدون رمز و بدون توکن)
 * و فقط با قفل‌کردن دستی یا پاک‌شدن دادهٔ مرورگر پاک می‌شود. */
(function () {
  'use strict';
  var CACHE_KEY = 'kcAuthCache';
  var LOCK_KEY = 'kcAuthManualLock';
  var gate, form, errorBox, setupBox, loginBox, submitBtn, accountChip;
  var state = { authenticated: false, role: '', displayName: '', expiresAt: 0, offlineOnly: false };

  function $(id) { return document.getElementById(id); }
  function faNum(n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }

  function readCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.role) return c;
    } catch (e) {}
    return null;
  }
  function writeCache() {
    try {
      if (state.authenticated) localStorage.setItem(CACHE_KEY, JSON.stringify({
        role: state.role, displayName: state.displayName, expiresAt: state.expiresAt }));
      else localStorage.removeItem(CACHE_KEY);
    } catch (e) {}
  }

  function manuallyLocked() {
    try { return localStorage.getItem(LOCK_KEY) === '1'; } catch (e) { return false; }
  }
  function setManualLock(on) {
    try {
      if (on) localStorage.setItem(LOCK_KEY, '1');
      else localStorage.removeItem(LOCK_KEY);
    } catch (e) {}
  }

  function applyRole() {
    document.body.dataset.kcRole = state.role || '';
    if (accountChip) accountChip.textContent = state.authenticated ? state.displayName : '';
    var act = $('kcActivity');
    if (act) act.hidden = state.role !== 'admin';
    var catPhotos = $('kcCatalogPhotos');
    if (catPhotos) catPhotos.hidden = state.role !== 'admin';
    if (window.kcCatalogPhotos && typeof window.kcCatalogPhotos.render === 'function') window.kcCatalogPhotos.render();
    var lockBtn = $('btnLock');
    if (lockBtn) lockBtn.hidden = !state.authenticated;
  }
  function unlock() {
    state.authenticated = true;
    document.body.classList.remove('kc-locked');
    if (gate) gate.hidden = true;
    applyRole(); writeCache();
  }
  function lock(message) {
    state.authenticated = false; state.role = ''; state.displayName = ''; state.expiresAt = 0; state.offlineOnly = false;
    document.body.classList.add('kc-locked');
    if (gate) gate.hidden = false;
    if (loginBox) loginBox.hidden = false;
    if (setupBox) setupBox.hidden = true;
    if (errorBox) errorBox.textContent = message || '';
    applyRole(); writeCache();
  }
  function showSetup(missing) {
    state.authenticated = false;
    document.body.classList.add('kc-locked');
    if (gate) gate.hidden = false;
    if (loginBox) loginBox.hidden = true;
    if (setupBox) {
      setupBox.hidden = false;
      var list = $('kcSetupMissing');
      if (list) {
        list.textContent = '';
        (missing || []).forEach(function (name) {
          var code = document.createElement('code');
          code.textContent = name;
          list.appendChild(code);
        });
      }
    }
    applyRole();
  }

  function handleStatus(j) {
    if (manuallyLocked()) { lock('قفل شد. برای ادامه وارد شو.'); return; }
    if (!j || !j.configured) { if (unlockFromCache()) { state.offlineOnly = true; return; } showSetup(j && j.missingEnv); return; }
    if (j.authenticated && j.account) {
      state.role = j.account.role; state.displayName = j.account.displayName;
      state.expiresAt = j.expiresAt || 0;
      state.offlineOnly = false;
      unlock();
      return;
    }
    if (unlockFromCache()) { state.offlineOnly = true; return; }
    lock('');
    var note = $('kcAuthNote');
    if (note) {
      note.textContent = 'نشست مدیر اصلی تا ۴۰۰ روز خودکار تمدید می‌شود؛ حساب شرکت ۱۲ ساعت می‌ماند.' +
        ((j.missingEnv && j.missingEnv.length)
          ? ' توجه: این متغیرها هنوز در Vercel تنظیم نشده‌اند: ' + j.missingEnv.join('، ') : '');
    }
  }

  function unlockFromCache() {
    if (manuallyLocked()) return false;
    var c = readCache();
    if (!c) return false;
    state.role = c.role; state.displayName = c.displayName;
    state.expiresAt = c.expiresAt || 0;
    state.offlineOnly = !(state.expiresAt > Date.now());
    unlock();
    return true;
  }
  function check() {
    if (manuallyLocked()) { lock('قفل شد. برای ادامه وارد شو.'); return Promise.resolve(); }
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 4000) : null;
    return fetch('api/auth', { credentials: 'same-origin', cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(handleStatus)
      .catch(function () {
        if (!unlockFromCache()) {
          lock('برای ورود اینترنت لازم است؛ وصل شو و دوباره تلاش کن.');
        }
      })
      .then(function () { if (timer) clearTimeout(timer); });
  }

  function logout() {
    setManualLock(true);
    lock('قفل شد. برای ادامه وارد شو.');
    rawFetch('api/auth', { method: 'DELETE', credentials: 'same-origin', cache: 'no-store' }).catch(function () {});
  }

  /* ثبت فعالیت داخل برنامه (فقط ذخیره/اشتراک طرح؛ نقش و زمان با سرور است) */
  window.kcLogActivity = function (type, meta) {
    if (!state.authenticated) return;
    var body = Object.assign({ type: type }, meta || {});
    fetch('api/activity', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(function () {});
  };
  window.kcAuthState = function () { return Object.assign({}, state); };

  /* اگر نشست وسط کار تمام شد، اولین پاسخ ۴۰۱ در را دوباره قفل می‌کند. */
  var rawFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    return rawFetch(input, init).then(function (res) {
      try {
        var url = String((input && input.url) || input || '');
        if ((res.status === 401 || res.status === 503) && /api\//.test(url) && !/api\/auth/.test(url)) {
          res.clone().json().then(function (j) {
            if (j && j.mode === 'auth-required' && state.authenticated) state.offlineOnly = true;
            if (j && j.mode === 'auth-not-configured' && !state.authenticated) showSetup(j.missingEnv);
          }).catch(function () {});
        }
      } catch (e) {}
      return res;
    });
  };

  var TYPE_FA = { login: 'ورود', login_failed: 'تلاش ورود ناموفق', logout: 'خروج و قفل',
    design_generated: 'طرح ساخته شد', design_saved: 'طرح ذخیره شد', design_shared: 'طرح اشتراک شد' };
  function loadActivity() {
    var box = $('kcActivityList'), note = $('kcActivityNote');
    if (!box || state.role !== 'admin') return;
    box.textContent = 'در حال خواندن گزارش…';
    rawFetch('api/activity', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (note) {
          note.textContent = j.persistent
            ? 'گزارش ماندگار روی Supabase ذخیره می‌شود.'
            : 'هنوز Supabase تنظیم نشده؛ گزارش فعلاً فقط در حافظهٔ موقت سرور است و با ری‌استارت پاک می‌شود.' +
              ((j.missingEnv && j.missingEnv.length) ? ' متغیرهای لازم: ' + j.missingEnv.join('، ') : '');
        }
        box.textContent = '';
        var events = (j && j.events) || [];
        if (!events.length) { box.textContent = 'هنوز فعالیتی ثبت نشده است.'; return; }
        events.forEach(function (e) {
          var item = document.createElement('div');
          item.className = 'kc-activity-item';
          var head = document.createElement('b');
          head.textContent = (TYPE_FA[e.type] || e.type) + ' — ' + (e.account || e.role || '');
          var meta = document.createElement('span');
          var when = '';
          try { when = new Date(e.ts).toLocaleString('fa-IR'); } catch (err) { when = e.ts; }
          meta.textContent = [when, e.company, e.environment, e.size ? 'سایز ' + e.size : '', e.detail]
            .filter(Boolean).join(' · ');
          item.appendChild(head); item.appendChild(meta);
          box.appendChild(item);
        });
      })
      .catch(function () { box.textContent = 'گزارش خوانده نشد؛ اینترنت را بررسی کن.'; });
  }

  function init() {
    gate = $('kcAuthGate'); form = $('kcAuthForm'); errorBox = $('kcAuthError');
    setupBox = $('kcSetupBox'); loginBox = $('kcLoginBox'); submitBtn = $('kcAuthSubmit');
    accountChip = $('kcAccountChip');
    if (!gate) return;
    document.body.classList.add('kc-locked');
    gate.hidden = false;

    var showBtn = $('kcAuthShow'), pass = $('kcAuthPassword');
    if (showBtn && pass) showBtn.addEventListener('click', function () {
      var show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      showBtn.textContent = show ? 'پنهان کن' : 'نشان بده';
    });
    if (form) form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var identifier = ($('kcAuthId').value || '').trim();
      var password = pass.value || '';
      if (!identifier || !password) { errorBox.textContent = 'نام کاربری و رمز را کامل وارد کن.'; return; }
      submitBtn.disabled = true; submitBtn.textContent = 'در حال ورود…'; errorBox.textContent = '';
      rawFetch('api/auth', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier, password: password }) })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, j: j }; }); })
        .then(function (out) {
          if (out.j && out.j.ok && out.j.authenticated) { setManualLock(false); location.reload(); return; }
          if (out.j && out.j.mode === 'auth-not-configured') { showSetup(out.j.missingEnv); return; }
          errorBox.textContent = (out.j && out.j.messageFa) || 'ورود انجام نشد؛ دوباره تلاش کن.';
        })
        .catch(function () { errorBox.textContent = 'اینترنت قطع است؛ وصل شو و دوباره وارد شو.'; })
        .then(function () { submitBtn.disabled = false; submitBtn.textContent = 'وارد شو'; });
    });
    var retry = $('kcSetupRetry');
    if (retry) retry.addEventListener('click', check);
    var lockBtn = $('btnLock');
    if (lockBtn) lockBtn.addEventListener('click', logout);
    var logoutBtn = $('kcLogoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);
    var actBtn = $('kcActivityRefresh');
    if (actBtn) actBtn.addEventListener('click', loadActivity);
    var settingsBtn = $('btnSettings');
    if (settingsBtn) settingsBtn.addEventListener('click', function () {
      setTimeout(loadActivity, 60);
    });

    unlockFromCache();
    check();
    setInterval(function () { if (state.authenticated) check(); }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.authenticated) check();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
