const BUILD_VERSION = "__BUILD_VERSION__";
const APP_CACHE = `meijo-techo-shell-${BUILD_VERSION}`;
const MEDIA_CACHE = "meijo-techo-media-v1";
const MAX_APP_ASSETS = 80;
const MAX_MEDIA_ITEMS = 180;

const PRECACHE_PATHS = [
  "./",
  "./manifest.webmanifest",
  "./maplibre-gl-worker.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

function getScopeRootUrl() {
  return new URL("./", self.registration.scope).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => {
        const urls = PRECACHE_PATHS.map((p) => new URL(p, self.registration.scope).href);
        return cache.addAll(urls).catch(() => {});
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== APP_CACHE && k !== MEDIA_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    const excess = keys.slice(0, keys.length - maxItems);
    await Promise.all(excess.map((k) => cache.delete(k)));
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept the service worker script itself or Firebase/Google Auth/Firestore APIs
  if (
    url.pathname.endsWith("/sw.js") ||
    url.hostname.includes("firebaseapp.com") ||
    url.hostname.includes("googleapis.com") ||
    url.hostname.includes("gstatic.com") ||
    url.hostname.includes("accounts.google.com") ||
    url.hostname.includes("google-analytics.com")
  ) {
    return;
  }

  // Navigation requests: Network-first bypassing HTTP cache so new releases apply immediately
  if (request.mode === "navigate") {
    const rootUrl = getScopeRootUrl();
    const isRootNav = url.pathname === new URL(rootUrl).pathname;
    event.respondWith(
      fetch(new Request(request, { cache: "no-store" }))
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(APP_CACHE).then((c) => {
              c.put(isRootNav ? rootUrl : request, copy);
              trimCache(APP_CACHE, MAX_APP_ASSETS);
            });
          }
          return res;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match(rootUrl))
            .then((res) => res || new Response("Offline", { status: 503, statusText: "Offline" }))
        )
    );
    return;
  }

  // Same-origin static assets
  if (url.origin === self.location.origin) {
    const isImmutableAsset =
      url.pathname.includes("/_next/static/") || url.pathname.includes("/icons/");

    if (isImmutableAsset) {
      // Cache-first for content-hashed bundles & static icons
      event.respondWith(
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((res) => {
            if (res.ok && res.type === "basic") {
              const copy = res.clone();
              caches.open(APP_CACHE).then((c) => {
                c.put(request, copy);
                trimCache(APP_CACHE, MAX_APP_ASSETS);
              });
            }
            return res;
          });
        })
      );
      return;
    }

    // Stale-while-revalidate for non-hashed same-origin assets (manifest, worker, etc.)
    event.respondWith(
      caches.open(APP_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((res) => {
              if (res.ok && res.type === "basic") {
                cache.put(request, res.clone());
              }
              return res;
            })
            .catch(() => cached || new Response("", { status: 504 }));
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // Map tiles & Wikimedia castle images: Stale-while-revalidate for offline mountain viewing
  if (
    url.hostname.includes("cyberjapandata.gsi.go.jp") ||
    url.hostname.includes("openfreemap.org") ||
    url.hostname.includes("wikimedia.org")
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((res) => {
              if (res.ok || res.type === "opaque") {
                cache.put(request, res.clone());
                trimCache(MEDIA_CACHE, MAX_MEDIA_ITEMS);
              }
              return res;
            })
            .catch(() => cached || new Response("", { status: 504 }));
          return cached || networkPromise;
        })
      )
    );
  }
});
