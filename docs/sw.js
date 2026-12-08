const CACHE_NAME = "asikon-phase2-shell-2";
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css?v=phase1-5",
  "./phase1.css?v=17",
  "./phase1.js?v=15",
  "./bootstrap.js?v=2",
  "./manifest.webmanifest",
  "./icon.svg",
  "./assets/study.jpg",
  "./assets/icons.css",
  "./assets/phosphor.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => Promise.all(APP_SHELL.map(path =>
      fetchWithDeadline(path).then(response => response.ok ? cache.put(path, response) : undefined).catch(() => undefined)
    ))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("asikon-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
      // Navigation requests can wait for activation to finish. Awaiting a
      // client navigation here creates a cycle and can leave a blank page.
    })(),
  );
});

// A pending mobile connection must not hold navigation or scripts indefinitely.
function fetchWithDeadline(request) {
  const controller = typeof AbortController === "undefined" ? null : new AbortController();
  let timer;
  return Promise.race([
    fetch(request, controller ? { signal: controller.signal } : {}),
    new Promise((_, reject) => { timer = setTimeout(() => {
      if (controller) controller.abort();
      reject(new Error("Network deadline exceeded"));
    }, 8000); })
  ]).finally(() => clearTimeout(timer));
}
function unavailableShell() {
  return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Open Asikon</title><body style="background:#080808;color:#fff;font:18px/1.6 system-ui;padding:32px"><h1>Let’s reopen Asikon</h1><p>The connection did not finish. Reconnect and try again.</p><a style="color:#ffbd81" href="/recover.html">Refresh Asikon</a></body>', {
    status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || event.request.headers.has("Authorization")) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetchWithDeadline(event.request).then(response => {
      if (response.status >= 500) throw new Error("Server unavailable");
      return response;
    }).catch(async () => (await caches.match("./index.html")) || unavailableShell()));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetchWithDeadline(event.request).then(response => {
    return response;
  }).catch(() => new Response("Resource unavailable. Reconnect and refresh Asikon.", {status:503}))));
});
