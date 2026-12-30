/* lib/mobo-parse.js — فهم گفتهٔ فارسی MOBO هلدینگ سامان (خالص، تست‌پذیر)
 * ورودی: متن گفته + فهرست کاشی‌ها؛ خروجی: فیلدهایی که باید در استودیو بنشینند.
 * هیچ DOM و هیچ ارسالی — ثبت/ارسال همیشه با خود کاربر است. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcMoboParse = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[ىي]/g, 'ی').replace(/ك/g, 'ک').replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه').replace(/[ً-ٰٟ]/g, '')
      .replace(/‌/g, ' ')
      .replace(/[۰-۹]/g, d => String(FA.indexOf(d)))
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/٫/g, '.').replace(/\s+/g, ' ').trim();
  }
  const WORDS = { 'یک': 1, 'دو': 2, 'سه': 3, 'چهار': 4, 'پنج': 5, 'شش': 6, 'هفت': 7, 'هشت': 8, 'نه': 9, 'ده': 10,
    'یازده': 11, 'دوازده': 12, 'سیزده': 13, 'چهارده': 14, 'پانزده': 15, 'شانزده': 16, 'هفده': 17, 'هجده': 18, 'نوزده': 19, 'بیست': 20,
    'نیم': 0.5, 'یک و نیم': 1.5, 'دو و نیم': 2.5, 'سه و نیم': 3.5, 'چهار و نیم': 4.5 };
  function numToken(tok) {
    if (tok == null) return null;
    tok = norm(tok);
    if (WORDS[tok] != null) return WORDS[tok];
    const n = parseFloat(tok);
    return isFinite(n) ? n : null;
  }
  // عددِ چسبیده به واحد یا تنها: «۳٫۵» «سه و نیم» «۳۵۰»
  const NUMRE = '(\\d+(?:\\.\\d+)?|یک و نیم|دو و نیم|سه و نیم|چهار و نیم|یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده|یازده|دوازده|سیزده|چهارده|پانزده|شانزده|هفده|هجده|نوزده|بیست|نیم)';

  const ROOMS = [
    ['wc', ['سرویس بهداشتی', 'توالت', 'دستشویی']],
    ['bath', ['حمام']],
    ['kitchen', ['اشپزخانه', 'آشپزخانه']],
    ['living', ['پذیرایی', 'نشیمن', 'سالن']],
    ['living', ['اتاق خواب', 'خواب']],
    ['yard', ['استخر']],
    ['yard', ['حیاط']],
    ['yard', ['پارکینگ']],
    ['yard', ['بالکن', 'تراس']],
    ['living', ['دفتر', 'اداری']],
    ['living', ['مغازه', 'فروشگاه']],
  ];
  const LAYOUTS = [
    ['herr', ['جناغی', 'هفت و هشت', 'هفت‌وهشت']],
    ['book', ['بوک مچ', 'بوکمچ', 'اینه ای', 'آینه ای']],
    ['rot', ['لوزی', 'چرخیده', 'مورب']],
    ['369', ['سه مرحله ای', '369', '۳۶۹']],
    ['50', ['اجری', 'آجری', 'نیم بند', 'نیم‌بند']],
    ['33', ['یک سوم']],
    ['25', ['یک چهارم']],
    ['rand', ['تصادفی', 'پارکتی']],
    ['0', ['راسته', 'ستونی']],
  ];

  function toCm(v, unit) {
    if (v == null) return null;
    if (unit && /سانتی|سانت/.test(unit)) return Math.round(v);
    if (v >= 50) return Math.round(v);          // ۳۵۰ یعنی سانتی‌متر
    return Math.round(v * 100);                  // ۳٫۵ یعنی متر
  }

  function parse(text, tiles) {
    const t = ' ' + norm(text) + ' ';
    const out = {};
    if (/(تمام شد|تموم شد|تمامش کن|خلاصه کن)/.test(t)) out.finish = true;
    if (/(طرح زیبا|طرح قشنگ|یه طرح بساز|یک طرح بساز|خودت طراحی کن|پیشنهاد بده|خلق کن)/.test(t)) out.createDesign = true;
    if (/(طرح بعدی|بعدی رو|یکی دیگه بساز|عوضش کن)/.test(t)) out.nextDesign = true;
    if (/(عکس کاشی|عکسشو بگیر|عکسش را بگیر|دوربین کاشی)/.test(t)) out.uploadTile = true;
    if (/(عکس شرکت|لوگوی شرکت|لوگو رو بذار|لوگو را بگذار)/.test(t)) out.uploadCompany = true;
    if (/(واقعی تر|عکس واقعی|فوتورئال|بسازش|تولید کن|با هوش مصنوعی بساز)/.test(t)) out.aiEnhance = true;
    /* پارامترهای طراحی v2.35: سبک/نور/پالت/زاویه/تراکم/پیش‌تنظیم/موتور */
    const design = {};
    const STYLE_WORDS = [['luxury', /(لوکس|هتل)/], ['iranian', /(سنتی|ایرانی)/],
      ['minimal', /مینیمال/], ['classic', /کلاسیک/], ['modern', /مدرن/]];
    for (const [id, re] of STYLE_WORDS) if (re.test(t)) { design.style = id; break; }
    if (/غروب/.test(t)) design.lighting = 'sunset';
    else if (/(نور شب|شبش کن|شبانه)/.test(t)) design.lighting = 'night';
    else if (/نور گرم/.test(t)) design.lighting = 'warm';
    else if (/(نور روز|روز روشن)/.test(t)) design.lighting = 'day';
    const PAL_WORDS = [['lapis', /لاجورد/], ['turquoise', /فیروزه/],
      ['blackSilver', /(مشکی.*نقره|مشکی طلایی)/], ['sage', /(مریم گلی|سبز)/],
      ['terracotta', /سفالی/], ['creamGold', /(مرمر کرم|کرم و طلا)/]];
    for (const [id, re] of PAL_WORDS) if (re.test(t)) { design.palette = id; break; }
    if (/(نمای نزدیک|نزدیک کاشی)/.test(t)) design.camera = 'close';
    else if (/از گوشه/.test(t)) design.camera = 'corner';
    else if (/هم قد|هم‌قد/.test(t)) design.camera = 'eye';
    else if (/نمای باز/.test(t)) design.camera = 'wide';
    if (/(دکور کامل|پر دکور)/.test(t)) design.density = 'full';
    else if (/(دکور خلوت|کم دکور)/.test(t)) design.density = 'light';
    else if (/دنج/.test(t)) design.density = 'cozy';
    else if (/بدون دکور/.test(t)) design.density = 'none';
    if (/هتل لوکس/.test(t)) out.preset = 'luxuryHotel';
    else if (/خانه ایرانی/.test(t)) out.preset = 'persianHome';
    else if (/مشکی طلایی شب/.test(t)) out.preset = 'blackGoldNight';
    else if (/مدرن مینیمال/.test(t)) out.preset = 'modernMinimal';
    else if (/کلاسیک روشن/.test(t)) out.preset = 'classicDay';
    if (/(فقط جمینی|با جمینی|gemini)/i.test(t)) design.engine = 'gemini';
    else if (/(فقط فلاکس|با فلاکس|flux)/i.test(t)) design.engine = 'flux';
    if (Object.keys(design).length) out.design = design;
    if (/(ذخیره کن|عکس محیط|دانلود کن)/.test(t)) out.exportImage = true;
    // دکور روی کفِ تازه: «مبل بذار» «گلدون بذار» «خودت بچین»
    if (/(خودت بچین|خودت دکور|دکورش کن|مبلمان بذار|مبلمان بچین)/.test(t)) out.stageDecor = true;
    if (/(دکور.*(بردار|حذف|پاک)|بردار.*دکور|خالیش کن)/.test(t)) out.clearDecor = true;
    const DECOR_WORDS = [['sofa', /مبل(?!مان)/], ['plant', /(گلدون|گلدان|گل بذار|گیاه)/],
      ['lamp', /(چراغ|اباژور|آباژور)/],
      ['table', /میز/], ['chair', /(صندلی|مبل تک)/]];
    for (const [id, re] of DECOR_WORDS) if (re.test(t)) { (out.decor = out.decor || []).push(id); }
    /* v2.50 هر سطح کاشی خودش: «دیوار روبه‌رو آرتیام، کف لانسی، دیوار چپ ساتراپ» */
    const SURF_WORDS = [
      ['facing', /(دیوار روبه رو|دیوار روبرو|دیوار مقابل|دیوار اصلی|دیوار انتهایی)/g],
      ['left', /(دیوار چپ|سمت چپ|دیوار سمت چپ)/g],
      ['right', /(دیوار راست|سمت راست|دیوار سمت راست)/g],
      ['floor', /(کف ساختمان|کف اتاق|کف پذیرایی|روی کف|کف رو|کف را|کاشی کف|فقط کف|\sکف\s)/g],
    ];
    const mentions = [];
    for (const [surf, re] of SURF_WORDS) {
      let mm; re.lastIndex = 0;
      while ((mm = re.exec(t))) mentions.push({ surf, at: mm.index, end: mm.index + mm[0].length });
    }
    mentions.sort((a, b) => a.at - b.at);
    const findTileIn = seg => {
      let bb = null, bl = 0;
      for (const tile of (tiles || [])) {
        for (const cand of [tile.name, tile.code]) {
          const c = norm(cand);
          if (c.length >= 3 && seg.includes(c) && c.length > bl) { bb = tile; bl = c.length; }
        }
        const short = norm(tile.name).replace(/\s*\d+\s*$/, '');
        if (short.length >= 3 && seg.includes(short) && short.length > bl) { bb = tile; bl = short.length; }
      }
      return bb;
    };
    if (mentions.length) {
      out.activeSurface = mentions[mentions.length - 1].surf;
      const list = [];
      mentions.forEach((men, i) => {
        const segEnd = i + 1 < mentions.length ? mentions[i + 1].at : t.length;
        let tile = findTileIn(t.slice(men.end, segEnd));
        if (!tile) { /* «آرتیام رو دیوار روبه‌رو بزن» کاشی قبل از سطح آمده */
          const prevEnd = i > 0 ? mentions[i - 1].end : 0;
          tile = findTileIn(t.slice(prevEnd, men.at));
        }
        if (tile) list.push({ surface: men.surf, tileId: tile.id, tileName: tile.name });
      });
      if (list.length) out.surfaceTiles = list;
    }
    /* v2.61 چرخش هر وجه: «کف رو بچرخون» «دیوار چپ رو بچرخون» */
    if (/(بچرخون|بچرخان|چرخش)/.test(t)) {
      if (/(دیوار روبه رو|دیوار روبرو|دیوار مقابل)/.test(t)) out.rotateSurface = 'facing';
      else if (/دیوار چپ/.test(t)) out.rotateSurface = 'left';
      else if (/دیوار راست/.test(t)) out.rotateSurface = 'right';
      else out.rotateSurface = 'floor';
    }
    if (/(همه سطح|همه دیوارها و کف|کل فضا)/.test(t)) {
      const tile = findTileIn(t);
      if (tile) out.surfaceTiles = ['facing', 'left', 'right', 'floor']
        .map(surface => ({ surface, tileId: tile.id, tileName: tile.name }));
    }
    if (/(روی دیوار|دیوار رو|دیوار را|کاشی دیوار)/.test(t) && !mentions.length) out.surface = 'wall';
    else if (/(روی کف|کف رو|کف را|کاشی کف|فقط کف)/.test(t)) out.surface = 'floor';
    else if (/(هر دو|کف و دیوار)/.test(t)) out.surface = 'both';
    /* v2.54 جریان اصلی: محیط را بگو، چند نمونه بگیر */
    const ENV_WORDS = [
      ['pool-inside', /(داخل استخر|کف استخر|دیوار استخر)/],
      ['pool-around', /(اطراف استخر|دور استخر|محوطه استخر)/],
      ['bath-wall', /(دیوار سرویس|دیوار حمام|بدنه سرویس|سرویس بهداشتی|دیوار دستشویی)/],
      ['bath-floor', /(کف سرویس|کف حمام|کف دستشویی)/],
      ['kitchen', /(اشپزخانه|آشپزخانه)/],
      ['traditional', /(خانه سنتی|سنتی.*اجر|سنتی.*آجر)/],
      ['facade', /(نمای ساختمان|نما|دیوار حیاط)/],
      ['yard-outdoor', /(روف گاردن|روفگاردن|حیاط|ویلا|محیط باز)/],
      ['room-wall', /(دیوار اتاق|دیوار خواب)/],
      ['living-floor', /(کف پذیرایی|کف لابی|کف اتاق|کف سالن|کف نشیمن)/],
    ];
    for (const [id, re] of ENV_WORDS) if (re.test(t)) { out.environmentId = id; break; }
    const sampleCount = t.match(/(?:^|\s)(یک|یه|1|دو|دوتا|2|سه|سه تا|3)\s*(?:تا\s*)?(?:عکس|نمونه|طرح|چیدمان)?\s*(?:بساز|بده|درست کن|تولید کن)/);
    if (sampleCount) out.samples = /^(یک|یه|1)$/.test(sampleCount[1]) ? 1 : /^(دو|دوتا|2)$/.test(sampleCount[1]) ? 2 : 3;
    else if (/(چند نمونه|نمونه بده|نمونه بساز|چند طرح|چند چیدمان|نمونه ها|نمونه‌ها|عکس بساز|بسازش)/.test(t)) out.samplesAsk = true;
    /* v2.60 «موبو کاشی فلان شرکت» — MOBO شرکت را می‌شناسد و اطلاعاتش را به طراح می‌دهد */
    const COMPANY_WORDS = [
      ['nano', 'نانو سرامیک', /(نانو ?سرامیک)/],
      ['setareh', 'ستاره', /(کاشی ستاره|شرکت ستاره|ستاره میبد)/],
      ['amin', 'امین', /(کاشی امین|شرکت امین|امین میبد)/],
      ['hafez', 'حافظ', /(کاشی حافظ|شرکت حافظ|حافظ شیراز)/],
    ];
    for (const [id, name, re] of COMPANY_WORDS) if (re.test(t)) { out.companyId = id; out.companyName = name; break; }
    if (/استخر/.test(t)) out.scene = 'pool';
    else if (/حمام/.test(t)) out.scene = 'bath';
    else if (/(اشپزخانه|آشپزخانه)/.test(t)) out.scene = 'kitchen';
    else if (/(پذیرایی|نشیمن|سالن)/.test(t)) out.scene = 'living';
    if (/(توقف|وایسا|بس کن|قطع کن)/.test(t)) out.stop = true;

    for (const [id, words] of ROOMS) {
      if (words.some(w => t.includes(' ' + norm(w)) || t.includes(norm(w) + ' '))) { out.room = id; break; }
    }
    for (const [id, words] of LAYOUTS) {
      if (words.some(w => t.includes(norm(w)))) { out.layout = id; break; }
    }
    // ابعاد: «۳ در ۴» «۳٫۵×۴» «عرض ۳۵۰ طول ۴۰۰» «سه و نیم در چهار متر»
    let m = t.match(new RegExp(NUMRE + '\\s*(?:در|×|x|\\*)\\s*' + NUMRE + '\\s*(متر|سانتی متر|سانت)?'));
    if (m) {
      const a = toCm(numToken(m[1]), m[3]), b = toCm(numToken(m[2]), m[3]);
      if (a >= 50 && a <= 3000) out.widthCm = a;
      if (b >= 50 && b <= 3000) out.lengthCm = b;
    } else {
      const wm = t.match(new RegExp('عرض\\s*' + NUMRE + '\\s*(متر|سانتی متر|سانت)?'));
      const lm = t.match(new RegExp('(?:طول|درازا)\\s*' + NUMRE + '\\s*(متر|سانتی متر|سانت)?'));
      if (wm) { const v = toCm(numToken(wm[1]), wm[2]); if (v >= 50 && v <= 3000) out.widthCm = v; }
      if (lm) { const v = toCm(numToken(lm[1]), lm[2]); if (v >= 50 && v <= 3000) out.lengthCm = v; }
    }
    const gm = t.match(new RegExp('بندکشی\\s*' + NUMRE));
    if (gm) { const v = numToken(gm[1]); if (v != null && v >= 0 && v <= 8) out.groutMm = v; }
    const pm = t.match(new RegExp('پرت\\s*' + NUMRE));
    if (pm) { const v = numToken(pm[1]); if (v != null && v >= 0 && v <= 30) out.wastePct = v; }

    // کاشی: بهترین تطابق نام/کد در گفته
    let best = null, bestLen = 0;
    for (const tile of (tiles || [])) {
      for (const cand of [tile.name, tile.code]) {
        const c = norm(cand);
        if (c.length >= 3 && t.includes(c) && c.length > bestLen) { best = tile; bestLen = c.length; }
      }
      // نام بدون کد عددی: «پرادو» برای «پرادو ۲۰۱»
      const short = norm(tile.name).replace(/\s*\d+\s*$/, '');
      if (short.length >= 3 && t.includes(short) && short.length > bestLen) { best = tile; bestLen = short.length; }
    }
    if (best) { out.tileId = best.id; out.tileName = best.name; }
    const sm = t.match(/(40|60|80|100|120)\s*(?:در|×|x|\*)\s*(40|60|80|100|120)/);
    if (sm) out.catalogSize = sm[1] + '×' + sm[2];
    else if (/شصت در صد و بیست|شصت در صدوبیست/.test(t)) out.catalogSize = '60×120';
    else if (/چهل در چهل/.test(t)) out.catalogSize = '40×40';
    else if (/شصت در شصت/.test(t)) out.catalogSize = '60×60';
    else if (/هشتاد در هشتاد/.test(t)) out.catalogSize = '80×80';
    else if (/چهل در صد و بیست|چهل در صدوبیست/.test(t)) out.catalogSize = '40×120';
    else if (/چهل در صد/.test(t)) out.catalogSize = '40×100';
    return out;
  }

  function summarize(state) {
    const fa = n => String(n).replace(/[0-9]/g, d => FA[+d]);
    const parts = [];
    if (state.roomName) parts.push(state.roomName);
    if (state.widthCm && state.lengthCm) parts.push(fa(state.widthCm) + ' در ' + fa(state.lengthCm) + ' سانتی‌متر');
    if (state.companyName) parts.push('شرکت ' + state.companyName);
    if (state.tileName) parts.push('کاشی ' + state.tileName);
    if (state.layoutName) parts.push('چیدمان ' + state.layoutName);
    if (!parts.length) return 'چیزی نشنیدم عزیزم؛ دوباره بگو.';
    return parts.join('، ') + '. آماده‌ست؛ خودت بررسی کن و هر وقت خواستی بفرست.';
  }

  return { parse, summarize, norm };
});
