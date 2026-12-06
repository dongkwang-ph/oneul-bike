// 서비스 워커: 앱 파일은 "네트워크 우선"(업데이트 즉시 반영), 외부 라이브러리·모델은 "캐시 우선"
const VERSION = 'oneul-bike-v7';
const SHELL = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/app.js', './js/analysis.js', './js/references.js', './js/sim.js', './js/store.js',
  './js/media.js', './js/draw.js', './js/pose.js', './js/capture.js', './js/ride.js', './js/ridecore.js', './js/cleat.js', './js/help.js', './js/coach.js', './js/fields.js', './js/bikeui.js', './js/version.js',
  './icons/icon-192.png', './icons/icon-512.png',
];
const CDN = ['cdn.jsdelivr.net', 'esm.sh', 'storage.googleapis.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'oneul-bike-cdn').map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'api.anthropic.com') return;

  if (CDN.includes(url.hostname)) {
    e.respondWith(
      caches.open('oneul-bike-cdn').then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) c.put(e.request, res.clone());
        return res;
      }),
    );
    return;
  }

  if (url.origin === location.origin) {
    e.respondWith(
      // cache:'no-cache' → 폰 브라우저 임시 저장소(10분)를 건너뛰고 서버에 새 버전 확인
      fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          if (res.ok) caches.open(VERSION).then((c) => c.put(e.request, res.clone()));
          return res;
        })
        .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))),
    );
  }
});
