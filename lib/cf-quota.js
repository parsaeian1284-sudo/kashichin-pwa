/* lib/cf-quota.js — نگهبان سهمیهٔ Cloudflare Workers AI (v2.38)
 * سهمیهٔ رایگان: ۱۰٬۰۰۰ نورون در روز برای کل حساب، ریست ۰۰:۰۰ UTC.
 * اولویت پارسا: طراحی هلدینگ سامان. پس سقف‌های سختِ غیرطراحی جمعاً فقط
 * ۱٬۱۰۰ نورون‌اند و دست‌کم ۸٬۹۰۰ نورون همیشه برای طراحی می‌ماند؛
 * Whisper/چت/جست‌وجو/Moondream هرگز نمی‌توانند Flux را گرسنه کنند.
 * کیفیت نهایی klein-9b گران است (~۱٬۴۵۰ نورون) و داخل همان بودجهٔ
 * طراحی، حداکثر ۲ بار در روز.
 * شمارندهٔ سرور در حافظهٔ هر نمونهٔ سرورلس است (best-effort) و شمارندهٔ
 * گوشی در localStorage؛ عدد قطعی فقط داشبورد Cloudflare است. برآوردها
 * عمداً محافظه‌کارانه‌اند (قیمت‌های صفحهٔ Pricing کلادفلر، دسامبر ۲۰۲۶):
 *   klein-4b: ‏۱۰۴٫۲ نورون/MP خروجی + ۲۱٫۵/MP ورودی ≈ ۱۳۰
 *   klein-9b: ‏۱٬۳۶۳٫۶/MP اول + ۱۸۱٫۸/MP ورودی ≈ ۱٬۴۵۰
 *   whisper-large-v3-turbo: ‏۴۶٫۶۳/دقیقهٔ صدا
 *   bge-m3: ‏۱٬۰۷۵/میلیون توکن ورودی
 *   moondream3.1: ‏۲۷٬۲۷۳/M ورودی + ۹۰٬۹۰۹/M خروجی ≈ ۱۰۰/تحلیل
 *   glm-4.7-flash (چت): ‏۵٬۵۰۰/M ورودی + ۳۶٬۴۰۰/M خروجی ≈ ۲۰/پاسخ */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcCfQuota = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DAILY_NEURONS = 10000;
  /* سقف نورونی روزانهٔ هر قابلیت؛ جمع غیرطراحی = ۱۱۰۰ */
  const CAPS = { design: 8900, final: 8800, whisper: 300, chat: 300, search: 100, moondream: 400 };
  const COUNT_CAPS = { design: 60, final: 2, whisper: 12, chat: 15, search: 40, moondream: 4 };
  const DESIGN_RESERVE = DAILY_NEURONS - (CAPS.whisper + CAPS.chat + CAPS.search + CAPS.moondream);
  const FEATURE_FA = { design: 'طراحی Flux', final: 'کیفیت نهایی FLUX.2 dev', whisper: 'دیکته Whisper',
    chat: 'چت Cloudflare', search: 'جست‌وجوی معنایی', moondream: 'تحلیل اتاق Moondream' };

  function dayKey(now) {
    const d = new Date(now == null ? Date.now() : now);
    return d.toISOString().slice(0, 10); /* روز UTC — همان ریست Cloudflare */
  }
  function createState(now) {
    return { day: dayKey(now), used: {}, counts: {} };
  }
  function roll(state, now) {
    if (!state || state.day !== dayKey(now)) {
      state.day = dayKey(now); state.used = {}; state.counts = {};
    }
    return state;
  }
  function usedOf(state, feature) { return Math.round(Number(state.used[feature]) || 0); }
  function totalUsed(state) {
    return Object.keys(CAPS).reduce((s, f) => s + (f === 'final' ? 0 : usedOf(state, f)), 0);
    /* final داخل design حساب می‌شود تا دوبار شمرده نشود */
  }
  function snapshot(state, now) {
    roll(state, now);
    const features = {};
    for (const f of Object.keys(CAPS)) {
      features[f] = { fa: FEATURE_FA[f], used: usedOf(state, f), cap: CAPS[f],
        count: Number(state.counts[f]) || 0, countCap: COUNT_CAPS[f],
        remaining: Math.max(0, CAPS[f] - usedOf(state, f)) };
    }
    const used = totalUsed(state);
    return { day: state.day, dailyNeurons: DAILY_NEURONS, designReserve: DESIGN_RESERVE,
      usedToday: used, remainingToday: Math.max(0, DAILY_NEURONS - used), features };
  }
  /* رزرو پیش از صدا زدن مدل؛ اگر سقف پر است هیچ درخواستی نمی‌رود.
   * final هم از سقف خودش و هم از بودجهٔ طراحی کم می‌کند. */
  function reserve(state, feature, neurons, now) {
    roll(state, now);
    const est = Math.max(1, Math.ceil(Number(neurons) || 0));
    if (!CAPS[feature]) return { ok: false, reason: 'unknown-feature', quota: snapshot(state, now) };
    const count = Number(state.counts[feature]) || 0;
    if (count >= COUNT_CAPS[feature]) {
      return { ok: false, reason: 'count-cap', feature, estimate: est, quota: snapshot(state, now) };
    }
    if (usedOf(state, feature) + est > CAPS[feature]) {
      return { ok: false, reason: 'feature-cap', feature, estimate: est, quota: snapshot(state, now) };
    }
    if (feature === 'final' && usedOf(state, 'design') + est > CAPS.design) {
      return { ok: false, reason: 'design-cap', feature, estimate: est, quota: snapshot(state, now) };
    }
    if (totalUsed(state) + est > DAILY_NEURONS) {
      return { ok: false, reason: 'daily-cap', feature, estimate: est, quota: snapshot(state, now) };
    }
    state.used[feature] = usedOf(state, feature) + est;
    if (feature === 'final') state.used.design = usedOf(state, 'design') + est;
    state.counts[feature] = count + 1;
    return { ok: true, feature, estimate: est, quota: snapshot(state, now) };
  }
  /* خطای بالادستی معمولاً نورون مصرف نمی‌کند؛ رزرو برگردد تا سهمیهٔ
   * طراحی بی‌خودی قفل نشود. شمارش دفعات هم برمی‌گردد. */
  function refund(state, feature, neurons, now) {
    roll(state, now);
    const est = Math.max(0, Math.ceil(Number(neurons) || 0));
    state.used[feature] = Math.max(0, usedOf(state, feature) - est);
    if (feature === 'final') state.used.design = Math.max(0, usedOf(state, 'design') - est);
    state.counts[feature] = Math.max(0, (Number(state.counts[feature]) || 0) - 1);
    return snapshot(state, now);
  }

  /* برآورد محافظه‌کارانهٔ هر درخواست */
  const estimate = {
    design: () => 130,
    final: () => 4400, /* FLUX.2 dev: دو ورودی + خروجی 1024²، ۲۵ گام */
    whisper: seconds => Math.max(8, Math.ceil(Math.min(30, Math.max(1, Number(seconds) || 10)) / 60 * 46.63)),
    chat: () => 20,
    search: chars => Math.max(2, Math.ceil((Number(chars) || 0) / 2 / 1e6 * 1075) + 1),
    moondream: () => 100,
  };

  /* شمارندهٔ گوشی (localStorage): همان شکل state، با افزودن مصرف موفق */
  function addUsage(counter, feature, neurons, now) {
    const c = counter && counter.day === dayKey(now) ? counter : createState(now);
    const est = Math.max(0, Math.ceil(Number(neurons) || 0));
    c.used[feature] = (Number(c.used[feature]) || 0) + est;
    if (feature === 'final') c.used.design = (Number(c.used.design) || 0) + est;
    c.counts[feature] = (Number(c.counts[feature]) || 0) + 1;
    return c;
  }
  function counterTextFa(counter, now) {
    const q = snapshot(counter && counter.day === dayKey(now) ? counter : createState(now), now);
    const fa = n => String(Math.round(n)).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d])
      .replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
    const lines = Object.keys(CAPS).map(f => {
      const x = q.features[f];
      return x.fa + ': ' + fa(x.used) + '/' + fa(x.cap) + ' نورون (' + fa(x.count) + '/' + fa(x.countCap) + ' بار)';
    });
    return '☁️ سهمیهٔ Cloudflare امروز (برآورد این گوشی): مصرف ' + fa(q.usedToday) +
      ' از ' + fa(q.dailyNeurons) + ' نورون، مانده ' + fa(q.remainingToday) +
      ' — دست‌کم ' + fa(q.designReserve) + ' نورون برای طراحی رزرو است.\n' + lines.join(' · ') +
      '\nعدد قطعی در داشبورد Cloudflare است؛ ریست روزانه ۰۰:۰۰ UTC.';
  }

  return { DAILY_NEURONS, CAPS, COUNT_CAPS, DESIGN_RESERVE, FEATURE_FA,
    dayKey, createState, roll, snapshot, reserve, refund, estimate, addUsage, counterTextFa };
});
