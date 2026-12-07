/* ===== هلدینگ سامان v2.14 — کش آفلاین =====
 * سیاست v2.14: آلبوم هر شرکت جداگانه کش می‌شود (brands.json + album.json)؛
 * عکس‌های محصول فقط در زمان دیدنِ آلبوم کش می‌شوند، نه همه در نصب.
 * سیاست v2.13: فقط «پوستهٔ اصلی» از قبل کش می‌شود. موتور سه‌بعدی
 * (three.min.js + لودرها)، مدل‌های GLB و بافت‌های PBR/HDR عمداً precache
 * نمی‌شوند تا نصب سرویس‌ورکر چند صد کیلوبایت ترافیک مصرف نکند؛ بعد از
 * اولین استفاده، همان fetch handler معمولی آن‌ها را کش می‌کند (آفلاینِ
 * بعد از اولین استفاده). */
const CACHE = 'saman-v2.20-r1';
const ASSETS = [
  './',
  './index.html',
  './app.js',
  './liveSpace.js',
  './designer.js',
  './plan.js',
  './assist.js',
  './lib/backup.js',
  './lib/albums.js',
  './lib/relief.js',
  './lib/roomupload.js',
  './lib/objectmask.js',
  './lib/tilefilter.js',
  './lib/sharelink.js',
  './lib/quote.js',
  './lib/csv.js',
  './styles.css',
  './manifest.json',
  './fonts/Vazirmatn-Regular.woff2',
  './fonts/Vazirmatn-Medium.woff2',
  './fonts/Vazirmatn-Bold.woff2',
  './assets/saman-logo.png',
  './icon-192.png',
  './icon-512.png',
  './maskable-512.png',
  './tiles/brands.json',
  './tiles/img/goharfam/albums/default/album.json',
  './tiles/img/hafez/albums/default/album.json',
  './tiles/img/setareh/albums/default/album.json',
  './tiles/img/ali/albums/default/album.json',
  './tiles/img/amin/albums/default/album.json',
  './tiles/img/ali/spaces/g01.jpg',
  './tiles/img/ali/spaces/g03.jpg',
  './tiles/img/ali/spaces/g04.jpg',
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
  './tiles/img/ali/spaces/ls-living-beige-f.png',
  './tiles/img/ali/spaces/ls-living-beige-w.png',
  './tiles/img/ali/spaces/ls-living-white-f.png',
  './tiles/img/ali/spaces/ls-bath-white-f.png',
  './tiles/img/ali/spaces/ls-bath-white-w.png',
  './tiles/img/ali/spaces/ls-living-black-f.png',
  './tiles/img/ali/spaces/ls-living-top-f.png',
  './tiles/img/ali/spaces/ls-bath-dark-w.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/api/')) return;
  // صفحهٔ اصلی، اسکریپت‌های اصلی و کاتالوگ: اول شبکه (برای جلوگیری از قفل شدن روی نسخهٔ قدیمی)، در حالت آفلاین کش
  const netFirst = e.request.mode === 'navigate' ||
    p.endsWith('/tiles/brands.json') ||
    p.endsWith('/album.json') ||
    p.endsWith('/index.html') || p.endsWith('/') ||
    p.endsWith('/app.js') || p.endsWith('/liveSpace.js') ||
    p.endsWith('/designer.js') || p.endsWith('/plan.js') ||
    p.endsWith('/assist.js') || p.endsWith('/lib/backup.js') ||
    p.endsWith('/styles.css');
  if (netFirst) {
    e.respondWith(
      fetch(e.request).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(e.request, { ignoreSearch: true }))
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
      }).catch(() => hit);
      return hit || net;
    })
  );
});
