/* lib/design-gen.js — موتور خلق طرح زیبای MOBO (آفلاین، خالص، تست‌پذیر)
 * از یک بذر، چند پیشنهاد کامل می‌سازد: پالت، بافت تولیدی، چیدمان، صحنه،
 * بندکشی، صیقل و دلیل فارسی. بدون کلید AI هم کار می‌کند؛ با کلید،
 * همان پیشنهاد به عکس واقعی AI تبدیل می‌شود (api/render). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcDesignGen = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  }
  const PALETTES = [
    { name: 'مرمر کرم و طلا', base: '#ece4d3', vein: '#b9974f', accent: '#8a6d2f', grout: '#d8cfb8', mood: 'لوکس و گرم' },
    { name: 'لاجورد و زعفران', base: '#24439e', vein: '#f2c94c', accent: '#16296b', grout: '#e8e2d2', mood: 'جسور و ایرانی' },
    { name: 'فیروزه میبد', base: '#2e8f86', vein: '#dff3ee', accent: '#17635c', grout: '#e6e0cf', mood: 'خنک و زنده' },
    { name: 'مشکی براق و نقره', base: '#17181c', vein: '#c9ccd4', accent: '#f2c94c', grout: '#3a3d45', mood: 'مدرن و پرابهت' },
    { name: 'سفید و چوب گردو', base: '#f0e9db', vein: '#8a5a38', accent: '#5d3d24', grout: '#ddd2bc', mood: 'آرام و طبیعی' },
    { name: 'ترازوی صورتی و مسی', base: '#e9d5cb', vein: '#b06a4a', accent: '#7d4630', grout: '#f0e6da', mood: 'لطیف و خاص' },
    { name: 'سبز زمرد و برنج', base: '#1e5c46', vein: '#d9b45b', accent: '#123c2d', grout: '#e2dcc8', mood: 'عمیق و اشرافی' },
    { name: 'شن و سفال', base: '#e3d3b8', vein: '#a86a42', accent: '#6e452a', grout: '#efe6d2', mood: 'گرم و خاکی' },
  ];
  const TEXTURES = [
    { id: 'marble', name: 'رگه مرمر', why: 'رگه‌های طبیعی، فضا را بزرگ‌تر و لوکس‌تر نشان می‌دهد' },
    { id: 'zellige', name: 'زلیج دست‌ساز', why: 'نوسان رنگ هر کاشی حس دست‌ساز و زنده می‌دهد' },
    { id: 'terrazzo', name: 'ترازو', why: 'دانه‌های رنگی با هر دکوراسیونی جور می‌شود' },
    { id: 'geometric', name: 'هندسی', why: 'نقش هندسی چشم را می‌گیرد و دیوار را تابلوی فضا می‌کند' },
    { id: 'wood', name: 'چوب طبیعی', why: 'گرمای چوب با دوام کاشی، برای کف بهترین است' },
  ];
  const LAYOUTS = [
    { id: 'brick', name: 'آجری', why: 'آجری حرکت ملایم می‌سازد و برش‌ها را پنهان می‌کند' },
    { id: 'herringbone', name: 'جناغی', why: 'جناغی کلاسیک و پرجزئیات است، برای فضای کوچک عالی' },
    { id: 'bookmatch', name: 'بوک‌مچ', why: 'آینه‌ای رگه‌ها را قرینه می‌کند و حس سنگ طبیعی می‌دهد' },
    { id: 'diagonal', name: 'لوزی', why: 'لوزی فضا را پهن‌تر از واقعیت نشان می‌دهد' },
    { id: 'straight', name: 'راسته', why: 'راسته تمیز و مینیمال است و بندها خط راهنما می‌سازند' },
  ];
  const SCENE_FIT = {
    bath: ['marble', 'zellige', 'terrazzo'],
    living: ['marble', 'wood', 'geometric'],
    kitchen: ['zellige', 'geometric', 'terrazzo'],
    pool: ['zellige', 'terrazzo', 'marble'],
  };

  function generate(seed, scene, count) {
    const rnd = rng(seed);
    const n = Math.max(1, Math.min(6, count || 3));
    const out = [], usedPal = new Set();
    for (let i = 0; i < n; i++) {
      let pal;
      do { pal = PALETTES[Math.floor(rnd() * PALETTES.length)]; } while (usedPal.has(pal.name) && usedPal.size < PALETTES.length);
      usedPal.add(pal.name);
      const fit = SCENE_FIT[scene] || TEXTURES.map(t => t.id);
      const tex = TEXTURES.find(t => t.id === fit[Math.floor(rnd() * fit.length)]) || TEXTURES[0];
      const lay = LAYOUTS[Math.floor(rnd() * LAYOUTS.length)];
      const gloss = [35, 55, 75, 90][Math.floor(rnd() * 4)];
      const cols = 4 + Math.floor(rnd() * 4);
      out.push({
        id: 'd' + seed + '-' + i,
        title: pal.name + ' · ' + tex.name,
        scene: scene || 'bath',
        palette: pal, texture: tex.id, textureName: tex.name,
        layout: lay.id, layoutName: lay.name,
        grout: tex.id === 'zellige' ? 3 : 2, gloss, cols,
        seed: Math.floor(rnd() * 1e9),
        reason: `${pal.mood}؛ ${tex.why}؛ ${lay.why}.`,
      });
    }
    return out;
  }
  return { generate, PALETTES, TEXTURES, LAYOUTS, rng };
});
