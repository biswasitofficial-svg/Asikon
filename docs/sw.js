const CACHE_NAME = 'asikon-student-shell-v6';
const APP_SHELL = [
  './', './index.html', './style.css?v=6', './app.js?v=6', './demo.js', './parameters.js',
  './manifest.webmanifest', './icon.svg', './assets/study.jpg', './assets/library.jpg',
  './assets/icons.css', './assets/phosphor.woff2'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('asikon-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
    const windows = await self.clients.matchAll({type:'window'});
    await Promise.all(windows.map(client => client.navigate(client.url)));
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((event.request.mode === 'navigate' ? fetch(event.request).catch(() => caches.match('./index.html')) : caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => new Response('', {status: 503, statusText: 'Offline'})))));
});
