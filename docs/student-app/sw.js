const IS_VERCEL_LANDING = Boolean(self.location && self.location.hostname && self.location.hostname.endsWith(".vercel.app"));
const IS_CLOUDFLARE_LANDING = Boolean(self.location && self.location.hostname && (self.location.hostname === "__WORKERS_LANDING_HOST__" || self.location.hostname === "__CUSTOM_LANDING_HOST__"));
const IS_LANDING_DEPLOYMENT = IS_VERCEL_LANDING || IS_CLOUDFLARE_LANDING;
const APP_ENTRY = IS_LANDING_DEPLOYMENT ? "/student.html" : "./index.html";
const CACHE_NAME = "asikon-shell-__BUILD_ID__";
const APP_SHELL = [
  APP_ENTRY,
  "./recover.html",
  "./style.css?v=__BUILD_ID__",
  "./phase1.css?v=__BUILD_ID__",
  "./phase1.js?v=__BUILD_ID__",
  "./bootstrap.js?v=4",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon.svg?v=blue1",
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
  return new Response('<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#000"><title>Asikon</title><style>html,body{margin:0;min-height:100%;background:#000;color:#f5f5f5;font:16px system-ui,sans-serif}main{max-width:520px;margin:12vh auto;padding:24px}a{color:#9bb4ff}</style></head><body><main><h1>Asikon is temporarily unavailable</h1><p>Please reconnect and refresh the page.</p><p><a href="/">Open the Asikon website</a></p></main></body></html>', {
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
    ["/download/android", "/about-static/Asikon.apk", "/release.json"].includes(url.pathname) ||
    event.request.headers.has("Authorization")
  ) return;

  if (event.request.mode === "navigate") {
    // Landing deployments serve the public site at /. Never replace it with a cached
    // student-app shell when an embedded browser has a slow or interrupted request.
    const isStudentNavigation = !IS_LANDING_DEPLOYMENT ||
      ["/student.html", "/student", "/student/"].includes(url.pathname);
    if (!isStudentNavigation) return;

    event.respondWith(fetchWithDeadline(event.request).then((response) => {
      if (response.status >= 500) throw new Error("Server unavailable");
      return response;
    }).catch(async () => (await caches.match(APP_ENTRY)) || unavailableShell()));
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
