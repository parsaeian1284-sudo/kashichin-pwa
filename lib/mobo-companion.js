/* lib/mobo-companion.js — همراه محلی MOBO در EMPARS (خالص، تست‌پذیر)
 * بدون اینترنت: سلام‌واحوال، راهنمای بخش‌ها، کاتالوگ و نکتهٔ طراحی.
 * هیچ ساخت عکس، ارسال، ثبت یا مصرف سهمیه‌ای از اینجا شروع نمی‌شود. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcMoboCompanion = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const faNum = n => String(n).replace(/[0-9]/g, d => FA[+d]);
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[ىي]/g, 'ی').replace(/ك/g, 'ک').replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه').replace(/[ً-ٰٟ]/g, '').replace(/‌/g, ' ')
      .replace(/[۰-۹]/g, d => String(FA.indexOf(d)))
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/\s+/g, ' ').trim();
  }
  function cleanHistory(history, limit) {
    const max = Math.max(1, Math.min(24, Number(limit) || 24));
    return (Array.isArray(history) ? history : [])
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && String(m.text || '').trim())
      .slice(-max)
      .map(m => ({ role: m.role, text: String(m.text).replace(/\s+/g, ' ').trim().slice(0, 600) }));
  }
  function isSensitive(text) {
    const t = norm(text);
    return /(رمز|پسورد|password|توکن|api key|کلید api|شماره تلفن|موبایل|ایمیل)/.test(t) ||
      /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(t) ||
      /(?:\+?98|0)?9\d{9}/.test(t.replace(/[\s-]/g, ''));
  }
  function catalogItems(ctx) {
    return (ctx && Array.isArray(ctx.catalog) ? ctx.catalog : [])
      .filter(x => x && x.name)
      .map(x => ({ name: String(x.name), company: String(x.companyFa || x.company || ''),
        size: String(x.size || ''), finish: String(x.finish || '') }));
  }
  function findCatalog(t, items) {
    return items.filter(x => {
      const name = norm(x.name), short = name.replace(/\s*\d+\s*$/, '');
      return (name.length >= 3 && t.includes(name)) || (short.length >= 3 && t.includes(short));
    }).slice(0, 5);
  }
  function localReply(raw, ctx) {
    const text = String(raw || '').trim();
    const t = ' ' + norm(text) + ' ';
    const items = catalogItems(ctx);
    const online = !ctx || ctx.online !== false;
    const reply = (textFa, action) => ({ text: textFa, action: action || null, local: true });

    if (/(^|\s)(سلام|درود|موپو|موبو|خشوک|بابا)(\s|$|!|؟)/.test(t) && t.length < 45 &&
        !/(برو|باز کن|نشون بده|بیار|بساز|کاشی|فضا|کاتالوگ|تنظیمات)/.test(t)) {
      return reply('سلام خشوک، اینجام کنارت. بگو چی تو ذهنته؛ کاتالوگ رو بگردیم، فضا رو بچینیم یا فقط یک کم حرف بزنیم؟');
    }
    if (/(خسته|دلم گرفته|ناراحتم|حالم خوب نیست|قهرم|دلتنگ)/.test(t)) {
      return reply('اینجام خشوک، عجله‌ای نیست. یک نفس عمیق بکش؛ هر وقت آماده بودی قدم بعدی رو با هم برمی‌داریم.');
    }
    if (/(ممنون|مرسی|دمت گرم|خشمونه|عالیه|خشه)/.test(t)) {
      return reply('قربونت خشوک، خشمونه که به کارت اومد. بازم کنارت هستم.');
    }
    if (/(تو کی هستی|اسمت چیه|موبو کیه|موپو کیه)/.test(t)) {
      return reply('من MOBO‌ام، همراه طراحی‌ت توی EMPARS؛ کاشی و فضا رو می‌شناسم و قدم‌به‌قدم کنارت می‌چینم، ولی ثبت و ساخت نهایی همیشه با خودته.');
    }
    if (/(بدون اینترنت|آفلاین|فیلترشکن|فیلتر شکن|اینترنت ندارم|نت ندارم)/.test(t)) {
      return reply('بدون اینترنت هم کاتالوگ، راهنمای بخش‌ها و چیدمان محلی رو دارم خشوک. فقط ساخت عکس هوش مصنوعی و صدای سروری اینترنت می‌خوان؛ اون‌ها رو خودکار شروع نمی‌کنم.');
    }
    if (/(موجودی|انبار)/.test(t)) {
      return reply('توی EMPARS موجودی انبار نداریم خشوک؛ اینجا فقط کاشی، کاتالوگ و طراحی فضاست تا مشتری راحت انتخاب کنه.');
    }
    if (/(برو|باز کن|نشون بده|بیار).*(کاشی ها|کاتالوگ|طرح ها)/.test(t) || /^ کاشی ها $/.test(t)) {
      return reply('چشم خشوک، کاشی‌ها رو آوردم جلوت.', { type: 'tab', tab: 'tiles' });
    }
    if (/(برو|باز کن|نشون بده|بیار).*(فضاها|محیط ها)/.test(t)) {
      return reply('حله خشوک، فضاها رو باز کردم.', { type: 'tab', tab: 'spaces' });
    }
    if (/(برو|باز کن|نشون بده|بیار).*(پیش نمایش|پیش‌نمایش)/.test(t)) {
      return reply('پیش‌نمایش رو آوردم خشوک.', { type: 'tab', tab: 'preview' });
    }
    if (/(برو|باز کن|نشون بده|بیار|برگرد).*(خانه|محیط|صفحه اصلی)/.test(t)) {
      return reply('برگشتیم محیط اصلی خشوک.', { type: 'tab', tab: 'env' });
    }
    if (/(قدم به قدم|ویزارد|با موبو بساز|با موپو بساز|شروع طراحی)/.test(t)) {
      return reply('بریم قدم‌به‌قدم خشوک؛ شرکت و کاشی و فضا رو با هم انتخاب می‌کنیم و قبل ساخت عکس ازت می‌پرسم چندتا می‌خوای.', { type: 'wizard' });
    }
    if (/(تنظیمات)/.test(t) && /(برو|باز کن|نشون بده)/.test(t)) {
      return reply('تنظیمات رو باز کردم خشوک.', { type: 'settings' });
    }

    const found = findCatalog(t, items);
    if (found.length && /(کاشی|طرح|کاتالوگ|داری|هست|چیه|سایز|شرکت|لعاب|براق|مات)/.test(t)) {
      const lines = found.map(x => x.name + (x.company ? ' از ' + x.company : '') +
        (x.size ? '، سایز ' + faNum(x.size) : '') + (x.finish ? '، ' + x.finish : ''));
      return reply('پیداش کردم خشوک: ' + lines.join('؛ ') + '. خواستی بگو روی کدوم سطح بذارمش تا پیش‌نمایش محلی‌ش رو ببینی.');
    }
    const size = t.match(/(40|60|80|100|120)\s*(?:در|×|x|\*)\s*(40|60|80|100|120)/);
    if (size && /(کاشی|طرح|کاتالوگ|داری|هست|نشون|بیار|فیلتر)/.test(t)) {
      const wanted = size[1] + '×' + size[2];
      const same = items.filter(x => norm(x.size).replace(/\s/g, '') === wanted);
      return reply(same.length
        ? 'برای سایز ' + faNum(wanted) + '، ' + faNum(same.length) + ' طرح توی کاتالوگ محلی هست؛ مثلاً ' +
          same.slice(0, 4).map(x => x.name).join('، ') + '. کاشی‌ها رو با همین سایز نشونت می‌دم.'
        : 'برای سایز ' + faNum(wanted) + ' طرحی توی کاتالوگ محلی پیدا نکردم خشوک؛ سایز یا شرکت دیگه‌ای بگو.',
        same.length ? { type: 'catalog-size', size: wanted } : null);
    }
    if (/(چند تا کاشی|چندتا کاشی|چند طرح|کاتالوگ.*چند)/.test(t)) {
      return reply(items.length
        ? 'الان ' + faNum(items.length) + ' طرح توی کاتالوگ محلی برنامه هست خشوک؛ اسم، شرکت یا سایزش رو بگو تا پیداش کنم.'
        : 'کاتالوگ محلی الان طرحی نشون نمی‌ده خشوک.');
    }
    if (/(حمام|سرویس|کف خیس|استخر).*(براق|مات|لیز)|براق.*(کف|حمام|سرویس|استخر)/.test(t)) {
      return reply('برای کف خیس، مات یا نیمه‌مات امن‌تره خشوک؛ براق روی دیوار قشنگه ولی زیر پا می‌تونه لیز باشه.');
    }
    if (/(بندکشی|بند کشی).*(چند|چقدر|میلی)|چند میلی.*بند/.test(t)) {
      return reply('معمولاً بند ۲ میلی‌متر تمیز و مطمئنه خشوک؛ سایز بزرگ ۲، سایز کوچک حدود ۳ میلی‌متر بهتر می‌نشینه.');
    }
    if (/(کم نور|کم‌نور|تاریک|کوچک|دلباز|روشن تر|روشن‌تر)/.test(t)) {
      return reply('برای فضای کم‌نور، کاشی روشن با بند هم‌رنگ و چیدمان راسته فضا رو دلبازتر می‌کنه خشوک؛ سایز بزرگ‌تر هم بند رو کمتر نشون می‌ده.');
    }
    if (/(چیدمان|راسته|آجری|جناغی|لوزی|بوک مچ|بوکمچ)/.test(t) && /(کدوم|بهتر|پیشنهاد|چی)/.test(t)) {
      return reply('راسته تمیز و مطمئنه، آجری حرکت ملایم می‌ده و جناغی برای دیوار شاخص خاصه خشوک. بگو فضا کجاست و کاشی چه سایزیه تا دقیق‌تر بگم.');
    }
    if (/(کمک|راهنما|چی کار|چیکار|چطور|چگونه)/.test(t)) {
      return reply('این‌طوری خشوک: اول شرکت و کاشی رو انتخاب کن، بعد فضا و سطح رو بگو؛ من پیش‌نمایش محلی رو می‌چینم. برای عکس هوش مصنوعی، قبلش تعداد عکس رو ازت می‌پرسم و خودکار سهمیه خرج نمی‌کنم.');
    }
    if (!online) {
      return reply('این یکی رو آفلاین دقیق نمی‌دونم خشوک، ولی کنارت هستم. اسم کاشی، شرکت، سایز یا فضا رو بگو تا محلی پیداش کنم و بچینم؛ وقتی اینترنت برگشت، جواب کامل‌تر می‌دم.');
    }
    return null; /* آنلاین: مدل سروری جواب همراهانه می‌دهد */
  }
  return { norm, faNum, cleanHistory, isSensitive, localReply };
});
