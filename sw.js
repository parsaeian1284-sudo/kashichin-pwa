/* ===== هلدینگ سامان v2.12 — کش آفلاین ===== */
const CACHE = 'saman-v2.12-r2';
const ASSETS = [
  './',
  './index.html',
  './app.js',
  './liveSpace.js',
  './designer.js',
  './plan.js',
  './assist.js',
  './three.min.js',
  './vendor/GLTFLoader.js',
  './vendor/RGBELoader.js',
  './styles.css',
  './manifest.json',
  './tiles/catalog.json',
  './fonts/Vazirmatn-Regular.ttf',
  './fonts/Vazirmatn-Medium.ttf',
  './fonts/Vazirmatn-Bold.ttf',
  './assets/saman-logo.png',
  './icon-192.png',
  './icon-512.png',
  './maskable-512.png',
  './assets/models/architecture.glb',
  './assets/models/furniture_living_room.glb',
  './assets/pbr/marble_nor_gl.jpg',
  './assets/pbr/plastered_wall_nor_gl.jpg',
  './assets/pbr/studio_small_08_1k.hdr',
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
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/api/')) return;
  // صفحهٔ اصلی، اسکریپت‌های اصلی و کاتالوگ: اول شبکه (برای جلوگیری از قفل شدن روی نسخهٔ قدیمی)، در حالت آفلاین کش
  const netFirst = e.request.mode === 'navigate' ||
    p.endsWith('/tiles/catalog.json') ||
    p.endsWith('/index.html') || p.endsWith('/') ||
    p.endsWith('/app.js') || p.endsWith('/liveSpace.js') ||
    p.endsWith('/designer.js') || p.endsWith('/plan.js') || p.endsWith('/styles.css');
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