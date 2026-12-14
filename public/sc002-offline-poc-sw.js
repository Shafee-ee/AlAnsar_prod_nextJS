const CACHE_NAME = "sc002-offline-poc-shell-v1";
const POC_PREFIX = "/app/offline-poc";
const POC_ASSETS = [
  "/app/offline-poc",
  "/fonts/NotoSansKannada-Regular.ttf",
  "/sc002-offline-poc/dataset-v1.json",
];

function isPocNavigation(request) {
  const url = new URL(request.url);
  return request.mode === "navigate" && (url.pathname === POC_PREFIX || url.pathname.startsWith(`${POC_PREFIX}/`));
}

function isPocAsset(request) {
  const url = new URL(request.url);
  return url.pathname.startsWith("/_next/static/")
    || url.pathname.startsWith("/fonts/")
    || url.pathname.startsWith("/sc002-offline-poc/");
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(POC_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || (!isPocNavigation(request) && !isPocAsset(request))) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (!isPocNavigation(request)) {
      const cached = await cache.match(request);
      if (cached) return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok && (isPocNavigation(request) || isPocAsset(request))) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      const fallback = await cache.match(request);
      if (fallback) return fallback;
      if (isPocNavigation(request)) return cache.match(POC_PREFIX);
      throw new Error("Offline POC asset unavailable");
    }
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (event.data?.type !== "SC002_POC_STATUS") return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    event.ports[0]?.postMessage({
      cacheName: CACHE_NAME,
      cacheReady: POC_ASSETS.every((asset) => keys.some((request) => new URL(request.url).pathname === asset)),
      cachedPaths: keys.map((request) => new URL(request.url).pathname),
    });
  })());
});
