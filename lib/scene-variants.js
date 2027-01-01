/* EMPARS v2.76 — تنوع واقعی محیط؛ خالص، مشترک مرورگر و سرور.
 * هر ساخت یک seed جدا و یک صحنهٔ ساخت‌یافته دارد: معماری، چیدمان،
 * دوربین، نور/زمان و جای تجهیزات. چرخش index باعث می‌شود درخواست
 * تکراری همان عکس قبلی را برنگرداند؛ کاشی و سطح انتخابی ثابت می‌مانند. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcSceneVariants = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CAMERAS = [
    ['wide corner view from the entrance, 24mm architectural lens', 'نمای کلی از ورودی'],
    ['eye-level three-quarter view from the opposite corner', 'نمای سه‌ربع هم‌قد'],
    ['low diagonal view close to the tiled surface, strong perspective', 'نمای نزدیک قطری'],
    ['straight-on elevation view with a slight side angle', 'نمای روبه‌رو'],
    ['high corner view looking gently down across the room', 'نمای گوشه از بالا'],
    ['view through an open doorway, foreground frame at one edge', 'نمای از چارچوب در'],
  ];
  const LIGHTS = [
    ['soft morning daylight from a tall side window', 'نور صبح'],
    ['bright neutral midday daylight, clean white balance', 'نور روز'],
    ['warm late-afternoon sun with long soft shadows', 'نور عصر'],
    ['calm evening light from concealed ceiling lights', 'نور شب آرام'],
    ['diffuse overcast daylight, very soft shadows', 'نور ابری نرم'],
    ['golden-hour side light with realistic reflections', 'نور طلایی'],
  ];
  const SCENES = {
    'living-floor': [
      ['open-plan living room with a long window wall on the left and one low sofa at the far edge', 'پذیرایی باز'],
      ['compact apartment living room, balcony door at the back, one armchair near the side wall', 'پذیرایی آپارتمانی'],
      ['hotel-style lobby with two columns, a slim console and a wide entrance opening', 'لابی هتل'],
      ['minimal family room with a low media bench against one wall and no central furniture', 'نشیمن مینیمال'],
      ['bright corner living room with windows on two sides and a single sofa along the back', 'پذیرایی گوشه‌ای'],
      ['long gallery-like hall opening into a living area, bench at the far end', 'هال کشیده'],
    ],
    'room-wall': [
      ['bedroom feature wall with a low plain headboard and two small bedside tables', 'دیوار خواب'],
      ['living-room media wall with a slim low bench and one wall light', 'دیوار تلویزیون'],
      ['hotel room wall with a narrow console and a framed doorway at the side', 'دیوار هتلی'],
      ['quiet reading room wall with one armchair and a floor lamp at the edge', 'اتاق مطالعه'],
      ['entry hall feature wall with a slim bench and tall mirror at one side', 'دیوار ورودی'],
      ['children-free guest room wall, plain bed at the bottom edge, calm and uncluttered', 'اتاق مهمان'],
    ],
    'bath-wall': [
      ['walk-in shower wall with one rainfall shower and a narrow recessed niche', 'دیوار دوش'],
      ['vanity wall with one floating basin, round mirror and two slim wall lights', 'دیوار روشویی'],
      ['freestanding tub against the tiled wall, floor tap at one side', 'دیوار وان'],
      ['compact guest bathroom wall with wall-hung toilet and small basin', 'سرویس مهمان'],
      ['large hotel bathroom with double basin and a glass shower partition at the edge', 'حمام هتلی'],
      ['wet-room wall with linear drain, handheld shower and one towel rail', 'حمام خیس'],
    ],
    'bath-floor': [
      ['walk-in shower floor with linear drain and glass partition at the side', 'کف دوش'],
      ['bathroom floor around a freestanding oval tub, basin at the back edge', 'کف کنار وان'],
      ['compact toilet-room floor with wall-hung toilet and small basin', 'کف سرویس'],
      ['hotel bathroom floor with double vanity along the back wall', 'کف حمام هتلی'],
      ['wet-room floor sloping gently to a square drain, shower at the far corner', 'کف خیس'],
      ['family bathroom floor with a low vanity and a bath along one side', 'حمام خانوادگی'],
    ],
    kitchen: [
      ['L-shaped kitchen, handleless cabinets on two sides, sink under a window', 'آشپزخانه L'],
      ['straight galley kitchen with tall units at the far end and a slim island edge', 'آشپزخانه خطی'],
      ['open kitchen with a stone island in the middle distance and stools tucked under it', 'آشپزخانه جزیره‌دار'],
      ['U-shaped family kitchen, oven and hob on the back run, fridge at the side', 'آشپزخانه U'],
      ['small apartment kitchen with one counter run and a breakfast ledge', 'آشپزخانه کوچک'],
      ['luxury kitchen with full-height cabinets, island and pendant lights above it', 'آشپزخانه لوکس'],
    ],
    'yard-outdoor': [
      ['villa terrace with a low planter edge and sliding glass doors at the back', 'تراس ویلا'],
      ['roof garden deck with a slim pergola at one side and city view beyond a low parapet', 'روف‌گاردن'],
      ['courtyard patio between plain walls, one bench and a small water channel at the edge', 'حیاط داخلی'],
      ['garden path terrace beside a lawn edge, outdoor table far at the side', 'پاسیو باغ'],
      ['balcony terrace with glass railing and two simple chairs at the edge', 'بالکن'],
      ['villa entrance court with steps and a plain boundary wall', 'ورودی ویلا'],
    ],
    'pool-inside': [
      ['rectangular indoor pool seen from the shallow-end steps, lane lines absent', 'استخر سرپوشیده'],
      ['outdoor villa pool with submerged bench along one side and steps in the corner', 'استخر ویلا'],
      ['hotel pool with a wide shallow shelf and ladder at the far side', 'استخر هتل'],
      ['narrow lap pool between plain walls, underwater lights on one side', 'استخر باریک'],
      ['curved-edge family pool with broad entry steps', 'استخر خانوادگی'],
      ['roof pool with a low parapet and skyline beyond the water edge', 'استخر بام'],
    ],
    'pool-around': [
      ['pool deck with two loungers at the far edge and a low planter', 'عرشه استخر'],
      ['villa pool surround with steps, outdoor shower at one side and plain boundary wall', 'دور استخر ویلا'],
      ['hotel pool terrace with a slim pergola and loungers kept to the edges', 'تراس استخر هتل'],
      ['roof pool deck with glass railing and one bench', 'دور استخر بام'],
      ['courtyard pool surround between calm walls, narrow planting strip at the edge', 'استخر حیاط'],
      ['garden pool deck beside a lawn edge and a small changing pavilion', 'استخر باغ'],
    ],
    facade: [
      ['two-storey modern house facade with tall windows and a recessed entrance', 'نمای مدرن'],
      ['single-storey villa yard wall and gate piers, house set back behind', 'دیوار حیاط ویلا'],
      ['apartment building entrance facade with balconies above and a plain canopy', 'ورودی آپارتمان'],
      ['commercial showroom facade with large glass panels between tiled piers', 'نمای فروشگاه'],
      ['narrow urban house facade with vertical window slots', 'نمای شهری باریک'],
      ['garden wall facade with a pedestrian gate and one small tree at the side', 'دیوار باغ'],
    ],
    traditional: [
      ['traditional Persian courtyard house with brick arches and a small central pool edge', 'حیاط سنتی'],
      ['brick iwan opening onto a calm courtyard, ceramic tile bands around the arch', 'ایوان سنتی'],
      ['traditional tea-house room with arched niches and low seating at the edges', 'چایخانه سنتی'],
      ['old house entrance corridor with brick vault and ceramic wainscot', 'ورودی خانه قدیمی'],
      ['courtyard facade with wooden windows, brickwork and tiled panels between arches', 'نمای حیاط سنتی'],
      ['traditional bathhouse-inspired hall with arches and a shallow stone basin', 'حمام سنتی'],
    ],
  };
  const FALLBACK = SCENES['living-floor'];
  function cleanIndex(v) { return Math.abs(Math.floor(+v || 0)) % 100000; }
  function cleanSeed(v) {
    const n = Math.floor(Math.abs(+v || 0));
    return n > 0 ? n % 2147483647 : 0;
  }
  function variantFor(envId, index, seed) {
    const scenes = SCENES[envId] || FALLBACK;
    const i = cleanIndex(index);
    const scene = scenes[i % scenes.length];
    const camera = CAMERAS[(i * 5 + Math.floor(i / scenes.length)) % CAMERAS.length];
    const light = LIGHTS[(i * 7 + Math.floor(i / 3)) % LIGHTS.length];
    return {
      envId: SCENES[envId] ? envId : 'living-floor', index: i, seed: cleanSeed(seed),
      architecture: scene[0], architectureFa: scene[1],
      camera: camera[0], cameraFa: camera[1], light: light[0], lightFa: light[1],
      labelFa: scene[1] + ' · ' + light[1],
      code: (SCENES[envId] ? envId : 'living-floor') + '-' + (i % scenes.length) +
        '-' + CAMERAS.indexOf(camera) + '-' + LIGHTS.indexOf(light),
    };
  }
  const VIEW_CAMERAS = {
    overview: 'wide corner overview showing floor and at least two walls with clear depth',
    front: 'eye-level view facing the main tiled wall, side wall and floor visible at the edges',
    left: 'three-quarter view from the right side looking toward the left wall and across the floor',
    right: 'three-quarter view from the left side looking toward the right wall and across the floor',
    floor: 'high diagonal view looking down across the tiled floor toward the far wall',
  };
  function promptFragment(envId, index, seed, mode, view) {
    const v = variantFor(envId, index, seed);
    const customer = mode === 'customer-room';
    if (mode === 'multi-view') {
      return [
        'MULTI-VIEW SAME ROOM ' + v.code + (v.seed ? ' (seed ' + v.seed + ')' : '') + ':',
        'Build ONE photorealistic immersive 3D-feeling environment: ' + v.architecture + '.',
        'Keep the SAME room architecture, window/door positions, fixture placement, materials, lighting/time (' + v.light + ') and tile surfaces in every view; only the camera moves.',
        'This view: ' + (VIEW_CAMERAS[view] || VIEW_CAMERAS.overview) + '.',
        'Strong real depth and perspective, multiple surfaces visible together, believable scale and contact shadows.',
        'Only the chosen tile design, exact tile dimensions/scale, grout, layout and assigned surfaces stay fixed.',
        'Minimal realistic fixtures only, kept at the edges; no rug, no carpet, no cartoon decor, no crowding, no people, no text.',
      ].join(' ');
    }
    return [
      'SCENE VARIATION ' + v.code + (v.seed ? ' (seed ' + v.seed + ')' : '') + ':',
      customer
        ? 'Keep the customer room architecture and openings, but use this lighting and viewpoint treatment: ' + v.light + '; ' + v.camera + '.'
        : 'Create a NEW environment, not a copy of the reference composition: ' + v.architecture + '.',
      customer ? '' : 'Camera: ' + v.camera + '. Lighting/time: ' + v.light + '.',
      'This image must be visibly different from other samples: different architecture/layout, fixture placement, camera angle and light.',
      'Only the chosen tile design, exact tile dimensions/scale, grout, layout and assigned surfaces stay fixed.',
      'Minimal realistic fixtures only, kept at the edges; no rug, no carpet, no cartoon decor, no crowding, no people, no text.',
    ].filter(Boolean).join(' ');
  }
  return { SCENES, CAMERAS, LIGHTS, VIEW_CAMERAS, variantFor, promptFragment, cleanSeed };
});
