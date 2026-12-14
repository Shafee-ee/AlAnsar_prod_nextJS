const CACHE_NAME = "sc002-offline-entry-shell-v1";
const LEGACY_POC_CACHE = "sc002-offline-poc-shell-v1";
const APP_PREFIX = "/app";
const POC_PREFIX = "/app/offline-poc";
const OFFLINE_ENTRY = "/sc002-offline-entry.html";
const STATIC_ASSETS = [
  OFFLINE_ENTRY,
  POC_PREFIX,
  "/fonts/NotoSansKannada-Regular.ttf",
  "/sc002-offline-poc/dataset-v1.json",
];

function isExactAppPath(pathname) {
  return pathname === APP_PREFIX;
}

function isPocPath(pathname) {
  return pathname === POC_PREFIX || pathname.startsWith(`${POC_PREFIX}/`);
}

function isReaderAsset(pathname) {
  return pathname.startsWith("/_next/static/")
    || pathname.startsWith("/fonts/")
    || pathname.startsWith("/sc002-offline-poc/");
}

async function clientPath(event) {
  if (!event.clientId) return "";
  const client = await self.clients.get(event.clientId);
  return client?.url ? new URL(client.url).pathname : "";
}

async function cacheStaticAssets() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(STATIC_ASSETS);
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheStaticAssets());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("sc002-offline-entry-shell-") && key !== CACHE_NAME || key === LEGACY_POC_CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.headers.has("authorization") || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate" && isExactAppPath(url.pathname)) {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        return (await caches.match(OFFLINE_ENTRY)) || new Response("Offline entry unavailable", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    })());
    return;
  }

  if (request.mode === "navigate" && isPocPath(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || new Response("Offline reader unavailable", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    })());
    return;
  }

  if (isReaderAsset(url.pathname)) {
    event.respondWith((async () => {
      const path = await clientPath(event);
      if (!isPocPath(path) && path !== OFFLINE_ENTRY) return fetch(request);
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return cached || new Response("Offline reader asset unavailable", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    })());
  }
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (event.data?.type !== "SC002_ENTRY_STATUS") return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    event.ports[0]?.postMessage({
      cacheName: CACHE_NAME,
      cacheReady: STATIC_ASSETS.every((asset) => keys.some((request) => new URL(request.url).pathname === asset)),
      cachedPaths: keys.map((request) => new URL(request.url).pathname),
    });
  })());
});
