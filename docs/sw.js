const CACHE_NAME = "asikon-phase1-shell-18";
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css?v=phase1-5",
  "./phase1.css?v=15",
  "./phase1.js?v=13",
  "./bootstrap.js?v=1",
  "./manifest.webmanifest",
  "./icon.svg",
  "./assets/study.jpg",
  "./assets/icons.css",
  "./assets/phosphor.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)),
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

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // Never cache authenticated API traffic or requests carrying credentials.
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    event.request.headers.has("Authorization")
  ) return;

  event.respondWith(
    event.request.mode === "navigate"
      ? fetch(event.request).catch(() => caches.match("./index.html"))
      : caches.match(event.request).then(
          (cached) =>
            cached ||
            fetch(event.request)
              .then((response) => {
                if (response.ok && response.type === "basic") {
                  const copy = response.clone();
                  caches.open(CACHE_NAME).then((cache) =>
                    cache.put(event.request, copy),
                  );
                }
                return response;
              })
              .catch(
                () =>
                  new Response("", {
                    status: 503,
                    statusText: "Offline",
                  }),
              ),
        ),
  );
});
