/* lib/nav-core.js — پشتهٔ ناوبری EMPARS v2.74
 * خانه ریشه است؛ صفحه، پنجره و قدم ویزارد هرکدام یک لایه‌اند.
 * دکمهٔ برگشت گوشی و «برگشت» روی صفحه از همین پشته می‌خوانند تا
 * همیشه به جای منطقی قبلی برگردند، نه همیشه به خانه. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcNavCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const ROOT = 'root';
  const MAX = 60;

  function create() {
    return { stack: [ROOT], exitOpen: false, exiting: false };
  }
  function top(state) { return state.stack[state.stack.length - 1]; }
  function canBack(state) { return state.stack.length > 1; }

  /* رفتن به لایهٔ تازه؛ تکرار پشت‌سرهم وارد پشته نمی‌شود */
  function navigate(state, entry) {
    if (!entry || entry === ROOT) return false;
    if (top(state) === entry) return false;
    state.stack.push(entry);
    if (state.stack.length > MAX) state.stack.splice(1, state.stack.length - MAX);
    state.exiting = false;
    return true;
  }
  /* خانه ریشه است: تاریخچهٔ داخلی از نو شروع می‌شود */
  function resetHome(state) {
    const changed = state.stack.length !== 1 || state.exitOpen;
    state.stack = [ROOT];
    state.exitOpen = false;
    return changed;
  }
  /* لایه‌ای که کاربر خودش بست (پنجره، آلبوم، منو…) از پشته برداشته می‌شود؛
     اگر همان لایه چند بار در مسیر باشد فقط بالاترین برداشته می‌شود. */
  function removeEntry(state, entry) {
    for (let i = state.stack.length - 1; i > 0; i--) {
      if (state.stack[i] === entry) { state.stack.splice(i, 1); return true; }
    }
    return false;
  }
  function removePrefix(state, prefix) {
    const before = state.stack.length;
    state.stack = state.stack.filter((e, i) => i === 0 || !e.startsWith(prefix));
    return state.stack.length !== before;
  }
  /* قدم ویزارد با صفحه هم‌گام می‌شود: جلو رفتن قدم‌ها را می‌چیند،
     برگشتن با دکمهٔ خود ویزارد قدم‌های بالاتر را برمی‌دارد،
     بستن ویزارد (step=null) همهٔ قدم‌ها را پاک می‌کند. */
  function syncWizard(state, step) {
    if (step === null || step === undefined || step < 0) return removePrefix(state, 'wizard:');
    const want = [];
    for (let s = 0; s <= step; s++) want.push('wizard:' + s);
    const first = state.stack.findIndex(e => e.startsWith('wizard:'));
    const at = first > 0 ? first : state.stack.length;
    const before = state.stack.join('|');
    state.stack = state.stack.filter(e => !e.startsWith('wizard:'));
    state.stack.splice(Math.min(at, state.stack.length), 0, ...want);
    if (state.stack.length > MAX) state.stack.splice(1, state.stack.length - MAX);
    state.exiting = false;
    return state.stack.join('|') !== before;
  }
  /* نزدیک‌ترین صفحهٔ زیر لایهٔ برداشته‌شده؛ برای برگشت از یک تب */
  function nearestPage(state) {
    for (let i = state.stack.length - 1; i > 0; i--) {
      if (state.stack[i].startsWith('tab:')) return state.stack[i].slice(4);
    }
    return null;
  }
  /* یک برگشت: یا لایهٔ بالا برداشته می‌شود، یا در خانه پرسش خروج می‌آید.
     اگر پرسش خروج باز باشد، برگشت یعنی «ماندن». */
  function back(state) {
    if (state.exitOpen) {
      state.exitOpen = false;
      return { action: 'stay', current: top(state) };
    }
    if (canBack(state)) {
      const popped = state.stack.pop();
      return { action: 'apply', popped, current: top(state), page: nearestPage(state) };
    }
    state.exitOpen = true;
    return { action: 'ask-exit', current: ROOT };
  }
  function stay(state) {
    const was = state.exitOpen;
    state.exitOpen = false;
    return was;
  }
  function confirmExit(state) {
    state.exitOpen = false;
    state.exiting = true;
    return { action: 'exit' };
  }
  /* رویداد تاریخچهٔ مرورگر (دکمهٔ گوشی): هنگام خروج تأییدشده،
     برگشت دوم یعنی خروج واقعی از تاریخچه؛ وگرنه برگشت داخلی. */
  function popstate(state) {
    if (state.exiting) return { action: 'history-back' };
    return back(state);
  }
  return { ROOT, MAX, create, top, canBack, navigate, resetHome, removeEntry,
    removePrefix, syncWizard, nearestPage, back, stay, confirmExit, popstate };
});
