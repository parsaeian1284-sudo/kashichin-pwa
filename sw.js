/* ===== کاشی‌چین v2.2 — کش آفلاین ===== */
const CACHE = 'kashichin-v2.10';
const ASSETS = [
  './',
  './index.html',
  './app.js',
  './liveSpace.js',
    './designer.js',
  './plan.js',
  './three.min.js',
  './styles.css',
  './manifest.json',
  './tiles/catalog.json',
  './fonts/Vazirmatn-Regular.ttf',
  './fonts/Vazirmatn-Medium.ttf',
  './fonts/Vazirmatn-Bold.ttf',
  './icon-192.png',
  './icon-512.png',
  './tiles/img/ali/g01.jpg',
  './tiles/img/ali/g03.jpg',
  './tiles/img/ali/g04.jpg',
  './tiles/img/ali/g05.jpg',
  './tiles/img/ali/g23.jpg',
  './tiles/img/ali/g13.jpg',
  './tiles/img/ali/g19.jpg',
  './tiles/img/ali/g21.jpg',
  './tiles/img/ali/g22.jpg',
  './tiles/img/ali/g24.jpg',
  './tiles/img/ali/g26.jpg',
  './tiles/img/ali/g09.jpg',
  './tiles/img/ali/g10.jpg',
  './tiles/img/ali/ls-living-beige-f.png',
  './tiles/img/ali/ls-living-beige-w.png',
  './tiles/img/ali/ls-living-white-f.png',
  './tiles/img/ali/ls-bath-white-f.png',
  './tiles/img/ali/ls-bath-white-w.png',
  './tiles/img/ali/ls-living-black-f.png',
  './tiles/img/ali/ls-living-top-f.png',
  './tiles/img/ali/ls-bath-dark-w.png',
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
  // کاتالوگ: اول شبکه (تا نسخهٔ جدید برسد)، بعد کش
  if (new URL(e.request.url).pathname.endsWith('/tiles/catalog.json')) {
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