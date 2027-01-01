/* lib/design-params.js — پارامترهای طراحی هلدینگ سامان v2.35 (خالص، تست‌پذیر)
 * سبک/نور/پالت/زاویه دوربین/تراکم دکور + پیش‌تنظیم‌های یک‌لمسی.
 * همین مقادیر هم در رابط کاربر دیده می‌شوند، هم MOBO با صدا تنظیمشان
 * می‌کند، هم سرور (api/render.js) از روی فهرست سفید آن‌ها پرامپت می‌سازد؛
 * متن آزاد کاربر هرگز خام به مدل تصویری نمی‌رود. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcDesignParams = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STYLES = {
    modern:    { fa: 'مدرن', icon: '', en: 'modern interior design, clean lines, matte black and warm wood accents, uncluttered' },
    classic:   { fa: 'کلاسیک', icon: '', en: 'classic elegant interior, mouldings, brass details, timeless symmetry' },
    minimal:   { fa: 'مینیمال', icon: '', en: 'minimalist interior, lots of negative space, few carefully chosen objects, calm neutrals' },
    luxury:    { fa: 'لوکس', icon: '', en: 'simple luxury interior, marble and brushed gold accents, uncluttered, tile as the hero' },
    iranian:   { fa: 'سنتی ایرانی', icon: '', en: 'simple traditional Persian interior, turquoise and lapis accents, carved wood detail, uncluttered' },
  };
  const LIGHTING = {
    day:    { fa: 'روز', icon: '', en: 'bright natural daylight from large windows, soft shadows, true colours',
              tint: 'rgba(255,250,235,0.05)', vignette: 0.10 },
    sunset: { fa: 'غروب', icon: '', en: 'golden-hour sunset light raking across the floor, long warm shadows, amber glow',
              tint: 'rgba(255,150,60,0.16)', vignette: 0.22 },
    night:  { fa: 'شب', icon: '', en: 'evening scene, warm lamps on, deep blue window light, cosy pools of light, glossy tile reflections',
              tint: 'rgba(20,30,80,0.20)', vignette: 0.34 },
    warm:   { fa: 'نور گرم', icon: '', en: 'warm 2700K interior lighting, soft diffused glow, inviting atmosphere',
              tint: 'rgba(255,190,110,0.13)', vignette: 0.18 },
  };
  const PALETTES = {
    creamGold: { fa: 'مرمر کرم و طلا', sw: ['#ece2cf', '#c9a227'], en: 'cream marble with gold accents' },
    lapis:     { fa: 'لاجورد و زعفران', sw: ['#1d44b8', '#f2c94c'], en: 'deep lapis blue with saffron yellow accents' },
    turquoise: { fa: 'فیروزه میبد', sw: ['#1f8a8a', '#e8dcc2'], en: 'Meybod turquoise with warm sand neutrals' },
    blackSilver:{ fa: 'مشکی براق و نقره', sw: ['#141416', '#c9ccd4'], en: 'glossy black with silver and chrome accents' },
    sage:      { fa: 'سبز مریم‌گلی و چوب', sw: ['#8ba888', '#a97c50'], en: 'sage green with natural oak wood' },
    terracotta:{ fa: 'سفالی و شن', sw: ['#b3613f', '#e4d3b2'], en: 'terracotta clay with sandy beige' },
  };
  const CAMERAS = {
    wide:  { fa: 'نمای باز', icon: '', en: 'wide establishing shot showing the whole room' },
    eye:   { fa: 'هم‌قد چشم', icon: '', en: 'eye-level shot, standing in the doorway' },
    corner:{ fa: 'از گوشه', icon: '', en: 'three-quarter corner view with strong depth' },
    close: { fa: 'نمای نزدیک کاشی', icon: '', en: 'closer view emphasising tile texture, grout and reflections' },
  };
  const DENSITY = {
    none:  { fa: 'بدون دکور', decor: [] },
    light: { fa: 'خلوت', decor: [] },
    cozy:  { fa: 'دنج', decor: ['sofa', 'plant'] },
    full:  { fa: 'کامل', decor: ['sofa', 'table', 'plant', 'lamp'] },
  };
  const PRESETS = [
    { id: 'luxuryHotel', fa: 'هتل لوکس', icon: '',
      design: { style: 'luxury', lighting: 'warm', palette: 'creamGold', camera: 'wide', density: 'light' } },
    { id: 'modernMinimal', fa: 'مدرن مینیمال', icon: '',
      design: { style: 'minimal', lighting: 'day', palette: 'sage', camera: 'eye', density: 'light' } },
    { id: 'persianHome', fa: 'خانه ایرانی', icon: '',
      design: { style: 'iranian', lighting: 'sunset', palette: 'turquoise', camera: 'corner', density: 'light' } },
    { id: 'blackGoldNight', fa: 'مشکی طلایی شب', icon: '',
      design: { style: 'luxury', lighting: 'night', palette: 'blackSilver', camera: 'corner', density: 'light' } },
    { id: 'classicDay', fa: 'کلاسیک روشن', icon: '',
      design: { style: 'classic', lighting: 'day', palette: 'terracotta', camera: 'wide', density: 'light' } },
  ];

  const DEFAULTS = { style: 'modern', lighting: 'day', palette: 'creamGold',
    camera: 'wide', density: 'light', preset: '', engine: 'auto' };
  const ENGINES = ['auto', 'gemini', 'flux', 'openai'];

  function pick(table, v, fallback) {
    return Object.prototype.hasOwnProperty.call(table, v) ? v : fallback;
  }
  /* ورودی هرچه باشد، خروجی فقط مقادیر فهرست سفید است */
  function normalize(d) {
    const src = d && typeof d === 'object' ? d : {};
    const out = {
      style: pick(STYLES, src.style, DEFAULTS.style),
      lighting: pick(LIGHTING, src.lighting, DEFAULTS.lighting),
      palette: pick(PALETTES, src.palette, DEFAULTS.palette),
      camera: pick(CAMERAS, src.camera, DEFAULTS.camera),
      density: pick(DENSITY, src.density, DEFAULTS.density),
      preset: PRESETS.some(p => p.id === src.preset) ? src.preset : '',
      engine: ENGINES.includes(src.engine) ? src.engine : 'auto',
    };
    return out;
  }
  function applyPreset(id) {
    const p = PRESETS.find(x => x.id === id);
    return p ? normalize({ ...p.design, preset: p.id }) : normalize(null);
  }
  function decorFor(design) {
    return DENSITY[normalize(design).density].decor.slice();
  }
  /* تکهٔ پرامپت انگلیسی از پارامترها — برای Gemini و Flux یکی است */
  function promptFragment(design, opts) {
    const d = normalize(design);
    /* v2.78: با عکس واقعی کاشی، واژه‌های پالت/مرمر/طلا حذف می‌شوند؛
     * همان‌ها مدل را به سفید-طلایی کردن طرح می‌کشاندند. */
    if (opts && opts.tileFidelity) return [
      'Surroundings only: quiet neutral walls and minimal fixtures that do not compete with the tile.',
      'Lighting: ' + LIGHTING[d.lighting].en + ', true colours, no colour cast on the tile.',
      'Camera: ' + CAMERAS[d.camera].en + ', architectural photography, 35mm lens, sharp focus.',
      'Calm, quiet, simple uncluttered layout: the chosen tile is the hero, clearly visible and mostly uncovered, grout and pattern readable. Minimal decor only at the edges. Absolutely NO rug, NO carpet, NO mat.',
    ].join(' ');
    return [
      'Design direction: ' + STYLES[d.style].en + '.',
      'Colour palette: ' + PALETTES[d.palette].en + ' (the chosen tile itself must stay exactly as in the reference).',
      'Lighting: ' + LIGHTING[d.lighting].en + '.',
      'Camera: ' + CAMERAS[d.camera].en + ', architectural photography, 35mm lens, sharp focus.',
      'Calm, quiet, simple uncluttered layout with soft daylight and generous negative space: the chosen tile is the hero and must stay clearly visible and mostly uncovered across the floor/wall, grout and pattern readable. Minimal decor only, small and pushed to the edges. Absolutely NO rug, NO carpet, NO mat, nothing covering the tile.',
    ].join(' ');
  }
  function summaryFa(design) {
    const d = normalize(design);
    const preset = PRESETS.find(p => p.id === d.preset);
    return (preset ? preset.fa + ' · ' : '') +
      [STYLES[d.style].fa, LIGHTING[d.lighting].fa, PALETTES[d.palette].fa,
       CAMERAS[d.camera].fa, 'دکور ' + DENSITY[d.density].fa].join(' · ');
  }

  return { STYLES, LIGHTING, PALETTES, CAMERAS, DENSITY, PRESETS, DEFAULTS, ENGINES,
    normalize, applyPreset, decorFor, promptFragment, summaryFa };
});
