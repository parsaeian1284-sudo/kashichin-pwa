/* ===== EMPARS v2.14 — کش آفلاین =====
 * سیاست v2.14: آلبوم هر شرکت جداگانه کش می‌شود (brands.json + album.json)؛
 * عکس‌های محصول فقط در زمان دیدنِ آلبوم کش می‌شوند، نه همه در نصب.
 * سیاست v2.13: فقط «پوستهٔ اصلی» از قبل کش می‌شود. موتور سه‌بعدی
 * (three.min.js + لودرها)، مدل‌های GLB و بافت‌های PBR/HDR عمداً precache
 * نمی‌شوند تا نصب سرویس‌ورکر چند صد کیلوبایت ترافیک مصرف نکند؛ بعد از
 * اولین استفاده، همان fetch handler معمولی آن‌ها را کش می‌کند (آفلاینِ
 * بعد از اولین استفاده). */
const CACHE = 'empars-v2.78-r1';
const ASSETS = [
  './',
  './index.html',
  './app.js',
  './liveSpace.js',
  './lib/spaces.js',
  './spaces.js',
  './lib/render3d.js',
  './room3d.js',
  './designer.js',
  './plan.js',
  './mobo.js',
  './env.js',
  './env.css',
  './studio.css',
  './lib/env-core.js',
  './lib/real-core.js',
  './lib/setareh-catalog.js',
  './lib/design-gen.js',
  './lib/design-params.js',
  './lib/design-tools.js',
  './lib/company-env.js',
  './lib/scene-variants.js',
  './room-viewer.js',
  './lib/cf-quota.js',
  './lib/semantic.js',
  './mobo.css',
  './auth.js',
  './lib/phone-catalog.js',
  './catalog-admin.js',
  './extras.css',
  './design.css',
  './phone-pics.js',
  './effects.js',
  './sales.js',
  './menu.js',
  './hub.css',
  './hub.js',
  './lib/nav-core.js',
  './navigation.js',
  './auth.css',
  './mobo-face.svg',
  './lib/mobo-brain.js',
  './lib/mobo-parse.js',
  './lib/mobo-companion.js',
  './lib/backup.js',
  './lib/albums.js',
  './lib/relief.js',
  './lib/roomupload.js',
  './lib/objectmask.js',
  './lib/tilefilter.js',
  './lib/sharelink.js',
  './lib/quote.js',
  './lib/csv.js',
  './lib/deflate.js',
  './lib/zip.js',
  './styles.css',
  './manifest.json',
  './fonts/Vazirmatn-Regular.woff2',
  './fonts/Vazirmatn-Medium.woff2',
  './fonts/Vazirmatn-Bold.woff2',
  './assets/empars-logo.svg',
  './assets/saman-logo.png',
  './lib/mfs-logo-data.js',
  './lib/surface-assign.js',
  './lib/room-detect.js',
  './lib/watermark.js',
  './icon-192.png',
  './icon-512.png',
  './maskable-512.png',
  './tiles/brands.json',
  './tiles/img/hafez/albums/default/album.json',
  './tiles/img/setareh/albums/default/album.json',
  './tiles/img/ali/albums/default/album.json',
  './tiles/img/amin/albums/default/album.json',
  './tiles/img/ali/spaces/g01.jpg',
  './tiles/img/ali/spaces/g02.jpg',
  './tiles/img/ali/spaces/g06.jpg',
  './tiles/img/ali/spaces/g07.jpg',
  './tiles/img/ali/spaces/g11.jpg',
  './tiles/img/ali/spaces/g12.jpg',
  './tiles/img/ali/spaces/g14.jpg',
  './tiles/img/ali/spaces/g16.jpg',
  './tiles/img/ali/spaces/g17.jpg',
  './tiles/img/ali/spaces/g18.jpg',
  './tiles/img/ali/spaces/g03.jpg',
  './tiles/img/ali/spaces/g04.jpg',
  './tiles/img/ali/spaces/g08.jpg',
  './tiles/img/ali/spaces/g15.jpg',
  './tiles/img/ali/spaces/g25.jpg',
  './tiles/img/ali/spaces/g20.jpg',
  './tiles/img/ali/spaces/g05.jpg',
  './tiles/img/ali/spaces/g23.jpg',
  './tiles/img/ali/spaces/g13.jpg',
  './tiles/img/ali/spaces/g19.jpg',
  './tiles/img/ali/spaces/g21.jpg',
  './tiles/img/ali/spaces/g22.jpg',
  './tiles/img/ali/spaces/g24.jpg',
  './tiles/img/ali/spaces/g26.jpg',
  './tiles/img/ali/spaces/g09.jpg',
  './tiles/img/ali/spaces/g10.jpg',
  './tiles/img/ali/spaces/ls-bath-dark-w.png',
];

self.addEventListener('install', e => {
  // یک فایل ناموفق (مثلاً قطع VPN وسط دانلود) نباید کل نصب آفلاین را خراب کند.
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(ASSETS.map(a => c.add(a))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'empars-photos' && k !== 'empars-room-detect-v1').map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/api/')) return;
  if (p.includes('/tiles/img/') && /\.(jpe?g|png|webp)$/i.test(p)) {
    e.respondWith(caches.open('empars-photos').then(c => c.match(e.request).then(hit => hit ||
      fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()).catch(() => {}); return res; })
        .catch(() => new Response('', { status: 504, statusText: 'Offline' })))));
    return;
  }
  // صفحهٔ اصلی، اسکریپت‌های اصلی و کاتالوگ: اول شبکه (برای جلوگیری از قفل شدن روی نسخهٔ قدیمی)، در حالت آفلاین کش
  const netFirst = e.request.mode === 'navigate' ||
    p.endsWith('/tiles/brands.json') ||
    p.endsWith('/album.json') ||
    p.endsWith('/index.html') || p.endsWith('/') ||
    p.endsWith('/app.js') || p.endsWith('/liveSpace.js') ||
    p.endsWith('/designer.js') || p.endsWith('/plan.js') ||
    p.endsWith('/mobo.js') || p.endsWith('/env.js') || p.endsWith('/env.css') || p.endsWith('/studio.css') || p.endsWith('/lib/env-core.js') || p.endsWith('/lib/real-core.js') || p.endsWith('/lib/setareh-catalog.js') || p.endsWith('/lib/design-gen.js') || p.endsWith('/lib/design-params.js') || p.endsWith('/lib/cf-quota.js') || p.endsWith('/lib/semantic.js') || p.endsWith('/lib/design-tools.js') || p.endsWith('/lib/company-env.js') || p.endsWith('/lib/mobo-brain.js') || p.endsWith('/lib/mobo-parse.js') || p.endsWith('/lib/mobo-companion.js') || p.endsWith('/lib/surface-assign.js') || p.endsWith('/mobo.css') || p.endsWith('/auth.js') || p.endsWith('/catalog-admin.js') || p.endsWith('/auth.css') || p.endsWith('/lib/backup.js') ||
    p.endsWith('/styles.css') || p.endsWith('/navigation.js') || p.endsWith('/lib/nav-core.js') || p.endsWith('/design.css') || p.endsWith('/hub.js');
  if (netFirst) {
    e.respondWith(
      fetch(e.request).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      }).catch(async () => await caches.match(e.request, { ignoreSearch: true }) ||
        (e.request.mode === 'navigate'
          ? await caches.match('./index.html') || await caches.match('./')
          : new Response('', { status: 504, statusText: 'Offline' })))
    );
    return;
  }
  // بقیه (تصاویر کاشی، three.min.js، لودرها، مدل‌ها، PBR): cache-first + کش در حال اجرا
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => {
      const net = fetch(e.request).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit || new Response('', { status: 504, statusText: 'Offline' }));
      return hit || net;
    })
  );
});
