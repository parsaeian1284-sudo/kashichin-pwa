/* lib/mobo-brain.js — مغز طراحی MOBO هلدینگ سامان v2.60 (خالص، تست‌پذیر)
 * کاشی + محیط + مشخصات را می‌فهمد، تناسب را می‌سنجد و سه طرح دلیل‌دار
 * پیشنهاد می‌دهد؛ همان پیشنهادها پارامتر ساخت AI و کنترل کیفیت خروجی‌اند.
 * بدون فرش، دکور خیلی کم، کاشی قهرمان — در همهٔ پیشنهادها. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcMoboBrain = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const fa = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
  const ENV_FA = {
    'living-floor': 'کف پذیرایی و لابی', 'room-wall': 'دیوار اتاق',
    'bath-wall': 'دیوار سرویس و حمام', 'bath-floor': 'کف سرویس و حمام',
    kitchen: 'آشپزخانه', 'yard-outdoor': 'حیاط و روف‌گاردن',
    'pool-inside': 'داخل استخر', 'pool-around': 'اطراف استخر',
    facade: 'نمای ساختمان', traditional: 'خانه سنتی',
  };
  const WET = ['bath-wall', 'bath-floor', 'pool-inside', 'pool-around', 'kitchen'];
  const OUTDOOR = ['yard-outdoor', 'pool-around', 'facade'];

  function finishKind(finish) {
    const f = String(finish || '').toLowerCase();
    if (/(براق|gloss|polished|لوکس)/.test(f)) return 'gloss';
    if (/(مات|matte|honed)/.test(f)) return 'matte';
    if (/(نیمه|ساتن|satin)/.test(f)) return 'satin';
    return 'unknown';
  }

  function analyze(input) {
    const src = input && typeof input === 'object' ? input : {};
    const tile = src.tile || {};
    const w = Math.max(10, Math.min(240, Number(tile.w) || 60));
    const h = Math.max(10, Math.min(240, Number(tile.h) || 60));
    const envId = ENV_FA[src.envId] ? src.envId : 'living-floor';
    const envFa = ENV_FA[envId];
    const name = String(tile.name || 'کاشی شما').slice(0, 60);
    const finish = finishKind(tile.finish);
    const co = (src.company && typeof src.company === 'object') ? src.company : {};
    const company = co.name ? { id: co.id || src.companyId || '', name: String(co.name).slice(0, 40),
      note: String(co.note || '').slice(0, 80), infoFa: String(co.infoFa || '').slice(0, 220),
      useEn: String(co.useEn || '').slice(0, 160) } : null;
    const large = Math.max(w, h) >= 100, small = Math.max(w, h) <= 40;
    const rect = w !== h, wet = WET.includes(envId), outdoor = OUTDOOR.includes(envId);
    const warnings = [];
    let score = 90;
    if (wet && finish === 'gloss' && /floor|pool/.test(envId)) {
      warnings.push('کاشی براق برای کف خیس لیز است؛ برای کف، مات یا نیمه‌مات امن‌تر است.');
      score -= 18;
    }
    if (envId === 'pool-inside' && large) {
      warnings.push('سایز بزرگ داخل استخر برش و بندکشی سخت‌تری دارد؛ موزاییک یا سایز کوچک تمیزتر می‌نشیند.');
      score -= 12;
    }
    if (envId === 'facade' && small) {
      warnings.push('سایز کوچک روی نما از دور شلوغ دیده می‌شود؛ سایز بزرگ‌تر نمای تمیزتری می‌دهد.');
      score -= 10;
    }
    if (outdoor && finish === 'gloss') {
      warnings.push('براق در فضای باز نور را تند برمی‌گرداند؛ مات، طبیعی‌تر و خواناتر است.');
      score -= 6;
    }
    if (!tile.finish) warnings.push('لعاب کاشی مشخص نیست؛ از عکس، براق یا مات بودنش را حدس می‌زنم.');
    if (company && company.id === 'goharfam' && envId === 'facade') {
      warnings.push('گهرفام استخری و سایز کوچک است؛ روی نمای بزرگ شلوغ می‌شود، برای استخر و سرویس بهتر است.');
      score -= 8;
    }
    if (company && company.id === 'nano' && envId === 'living-floor') {
      warnings.push('نانو سرامیک تزئینی و کوچک است؛ برای کف پذیرایی بزرگ، دیوار شاخص یا حاشیه بهتر می‌نشیند.');
      score -= 6;
    }
    if (company && company.id === 'hafez' && small) {
      warnings.push('حافظ سایز بزرگ‌تر هم دارد؛ اگر طرح سایز بزرگ دارد، بند کمتر و نمای تمیزتری می‌دهد.');
    }
    const grout = large ? 2 : small ? 3 : 2.5;
    const base = { density: 'light', lighting: 'day', engine: 'auto' };
    const byEnv = {
      'bath-wall': [
        ['دیوار شاخص لوکس', 'straight', 'luxury', 'creamGold', 'eye', 'راستهٔ عمودی دیوار را بلند و تمیز نشان می‌دهد و طرح کاشی خوانا می‌ماند.'],
        ['آجری آرام', 'brick', 'minimal', 'sage', 'corner', 'نیم‌بند، بندها را نرم می‌کند و سرویس کوچک را بزرگ‌تر حس می‌دهد.'],
        ['جناغی خاص', 'herringbone', 'modern', 'turquoise', 'close', 'جناغی روی یک دیوار، نقطهٔ کانونی می‌سازد؛ بقیه ساده می‌ماند.'],
      ],
      'bath-floor': [
        ['کف یکدست امن', 'straight', 'minimal', 'creamGold', 'wide', 'راسته و بند باریک، کف خیس را یکدست و تمیز نشان می‌دهد.'],
        ['آجری گرم', 'brick', 'classic', 'terracotta', 'corner', 'نیم‌بند گرما می‌دهد و لغزش بصری بندها کمتر دیده می‌شود.'],
        ['لوزی بازکننده', 'diagonal', 'modern', 'sage', 'wide', 'لوزی عرض سرویس را بیشتر حس می‌دهد.'],
      ],
      facade: [
        ['نمای تراز مدرن', 'straight', 'modern', 'creamGold', 'wide', 'ردیف‌های کاملاً تراز و سایز واقعی، نما را رسمی و تمیز می‌کند.'],
        ['نمای آجری گرم', 'brick', 'classic', 'terracotta', 'corner', 'نیم‌بند روی نما بافت می‌سازد و با آجر و سنگ خوب می‌نشیند.'],
        ['بوک‌مچ شاخص', 'bookmatch', 'luxury', 'blackSilver', 'wide', 'بوک‌مچ ورودی را شاخص می‌کند؛ فقط روی قاب اصلی نما.'],
      ],
      'pool-inside': [
        ['آبی یکدست', 'straight', 'minimal', 'turquoise', 'wide', 'راسته و بند روشن، رنگ آب را شفاف و یکدست نشان می‌دهد.'],
        ['موزاییک موج‌دار', 'brick', 'modern', 'lapis', 'corner', 'نیم‌بند موج آب را زنده‌تر می‌کند.'],
        ['جناغی کف استخر', 'herringbone', 'luxury', 'turquoise', 'eye', 'جناغی کف را از بالا خوانا و خاص می‌کند.'],
      ],
      traditional: [
        ['آجر و سرامیک', 'brick', 'iranian', 'turquoise', 'corner', 'نیم‌بند کنار آجر، حس خانهٔ سنتی را نگه می‌دارد.'],
        ['فیروزهٔ شاخص', 'straight', 'iranian', 'lapis', 'eye', 'راستهٔ فیروزه‌ای دیوار را شاخص می‌کند.'],
        ['جناغی حیاط', 'herringbone', 'classic', 'terracotta', 'wide', 'جناغی کف حیاط را گرم و اصیل می‌کند.'],
      ],
    };
    const generic = [
      ['تمیز و لوکس', 'straight', 'luxury', 'creamGold', 'wide', 'راسته، طرح و سایز واقعی کاشی را بی‌واسطه نشان می‌دهد.'],
      ['آجری متعادل', 'brick', 'modern', 'sage', 'corner', 'نیم‌بند حرکت می‌سازد ولی فضا شلوغ نمی‌شود.'],
      ['جناغی خاص', 'herringbone', 'classic', 'terracotta', 'eye', 'جناغی برای مشتری‌ای که طرح متفاوت می‌خواهد.'],
    ];
    const rows = byEnv[envId] || generic;
    const proposals = rows.map((r, i) => ({
      id: 'mobo-' + (i + 1), titleFa: r[0], layout: r[1],
      layoutFa: { straight: 'راسته', brick: 'آجری', herringbone: 'جناغی', diagonal: 'لوزی', bookmatch: 'بوک‌مچ' }[r[1]],
      design: { ...base, style: r[2], palette: r[3], camera: r[4] },
      groutMm: grout, reasonFa: r[5],
      qualityFa: 'خروجی: کاشی واضح و بیشترش بدون پوشش، بدون فرش، دکور خیلی کم، بندکشی ' + fa(grout) + ' میلی‌متر، مقیاس واقعی ' + fa(w + '×' + h) + '.',
      promptHintEn: 'MOBO design proposal "' + r[0] + '": ' + r[1] + ' layout for ' + envFa +
        (company ? ', company tile info from MOBO: ' + company.useEn : '') +
        ' environment, tile ' + w + 'x' + h + ' cm at true scale, ' + grout + ' mm even grout, ' +
        'tile pattern exact and readable, minimal decor at edges only, NO rug.',
    }));
    const understoodFa = 'فهمیدم عزیزم: ' + name +
      (company ? ' از شرکت ' + company.name + ' (' + company.note + ')' : '') +
      '، سایز ' + fa(w + '×' + h) +
      (tile.finish ? '، ' + tile.finish : '') + ' برای ' + envFa + '. سه طرح پیشنهاد می‌دم: ' +
      proposals.map(p => p.titleFa).join('، ') + '.';
    return { envId, envFa, company, tile: { name, w, h, finish: tile.finish || '', finishKind: finish },
      large, small, rect, wet, outdoor, score: Math.max(40, score), warnings, proposals, understoodFa };
  }

  /* کنترل کیفیت خروجی برای پرامپت مدل — از روی همان فهم، نه متن آزاد */
  function qualityFragment(input) {
    const a = analyze(input);
    return 'OUTPUT QUALITY (strict): photorealistic, exact tile pattern/colour/scale preserved, ' +
      'crisp even grout, correct perspective and contact shadows, tile hero clearly visible and mostly uncovered, ' +
      'minimal decor at edges only, absolutely NO rug/carpet/mat, no people, no text, no watermark, ' +
      'environment: ' + a.envFa + ', tile ' + a.tile.w + 'x' + a.tile.h + ' cm.' +
      (a.company ? ' Company tile info from MOBO for the designer: ' + a.company.useEn +
        '; respect this tile type and its intended use.' : '');
  }

  return { analyze, qualityFragment, ENV_FA };
});
