/* Tidewire offline support: pages and the calendar come from the network when possible and from the
   saved copy when offline; styles, scripts and fonts are kept once loaded. News requests are never cached here. */
var CACHE = 'tidewire-v__VERSION__';
var BASE = '__BASE__';
var START = [BASE, BASE + 'wire/', BASE + 'assets/calendar-week.json', BASE + 'assets/favicon.svg', BASE + 'manifest.webmanifest'];

self.addEventListener('install', function (e) {
  // Each file is cached on its own, so one missing file cannot stop the worker from installing.
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(START.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.hostname === 'api.gdeltproject.org') return;
  var isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !isFont) return;
  var staticAsset = isFont || (url.pathname.indexOf(BASE + 'assets/') === 0 && !/calendar-week\.json$/.test(url.pathname));
  if (staticAsset) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); return res; });
    }));
  } else {
    e.respondWith(fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match(BASE); }); }));
  }
});
