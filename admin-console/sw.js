/* 통합 운영자 콘솔 서비스 워커 — 항상 네트워크 우선, 실패 시에만 캐시 폴백 (구버전 고착 방지) */
const CACHE = 'admin-console-v1';
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

/* Firebase / Google API 등 외부 도메인은 가로채지 않고 그대로 통과 */
const BYPASS_HOSTS = [
  'firebaseio.com',
  'firebase.google.com',
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'googleapis.com',
  'gstatic.com',
  'google.com'
];
function isBypassHost(host) {
  return BYPASS_HOSTS.some(function (h) {
    return host === h || host.endsWith('.' + h);
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(CORE).catch(function () {}); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.filter(function (k) { return k.indexOf('admin-console-') === 0 && k !== CACHE; })
              .map(function (k) { return caches.delete(k); })
        );
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; /* 외부 API 는 그대로 통과 */
  if (isBypassHost(url.hostname)) return;

  /* 네트워크 우선: 항상 최신 배포본을 받아오고, 성공한 응답만 캐시에 갱신 */
  e.respondWith(
    fetch(req)
      .then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(function (c) { return c.put(req, copy); }).catch(function () {});
        }
        return res;
      })
      .catch(function () {
        return caches.match(req).then(function (hit) {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        });
      })
  );
});
