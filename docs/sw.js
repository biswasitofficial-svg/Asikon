const CACHE_NAME = "asikon-shell-__BUILD_ID__";
const APP_SHELL = [
  "./index.html",
  "./recover.html",
  "./style.css?v=phase1-6",
  "./phase1.css?v=__BUILD_ID__",
  "./phase1.js?v=__BUILD_ID__",
  "./bootstrap.js?v=3",
  "./manifest.webmanifest",
  "./icon.svg",
  "./assets/icons.css",
  "./assets/home-outline.svg",
  "./assets/home-filled.svg",
  "./assets/learning-medal-outline.svg",
  "./assets/learning-medal-filled.svg",
  "./assets/profile.svg",
  "./assets/bell.svg",
  "./assets/like.svg",
  "./assets/library.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async (path) => {
      try {
        const response = await fetchWithDeadline(path);
        if (response.ok) await cache.put(path, response);
      } catch {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith("asikon-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

function fetchWithDeadline(request) {
  const controller = typeof AbortController === "undefined" ? null : new AbortController();
  let timer;
  return Promise.race([
    fetch(request, controller ? { signal: controller.signal } : {}),
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        if (controller) controller.abort();
        reject(new Error("Network deadline exceeded"));
      }, 8000);
    }),
  ]).finally(() => clearTimeout(timer));
}

function unavailableShell() {
  return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Open Asikon</title><body style="background:#000;color:#fff;font:18px/1.6 system-ui;padding:32px"><h1>Let’s reopen Asikon</h1><p>The connection did not finish. Reconnect and try again.</p><a style="color:#80e3a8" href="/recover.html">Refresh Asikon</a></body>', {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/sw.js" ||
    event.request.headers.has("Authorization")
  ) return;

  if (event.request.mode === "navigate") {
    event.respondWith(fetchWithDeadline(event.request).then((response) => {
      if (response.status >= 500) throw new Error("Server unavailable");
      return response;
    }).catch(async () => (await caches.match("./index.html")) || unavailableShell()));
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(event.request);
    if (cached) return cached;
    const response = await fetchWithDeadline(event.request);
    if (response.ok && response.type !== "opaque") {
      await cache.put(event.request, response.clone());
    }
    return response;
  })().catch(() => new Response("Resource unavailable. Reconnect and refresh Asikon.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  })));
});
