const BUILD_VERSION = "__BUILD_VERSION__";
const PHOTO_API_ORIGIN = "__PHOTO_API_ORIGIN__";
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

const BYPASS_HOSTS = [
  "firebaseapp.com",
  "firebaseio.com",
  "googleapis.com",
  "gstatic.com",
  "accounts.google.com",
  "google-analytics.com",
];

const MEDIA_HOSTS = [
  "cyberjapandata.gsi.go.jp",
  "openfreemap.org",
  "wikimedia.org",
];

function isAllowedHost(hostname, domains) {
  const host = String(hostname || "").toLowerCase();
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function getScopeRootUrl() {
  return new URL("./", self.registration.scope).href;
}

// Serialize trimCache calls per cacheName to prevent concurrent race conditions
const trimLocks = new Map();

function trimCache(cacheName, maxItems) {
  const prev = trimLocks.get(cacheName) || Promise.resolve();
  const next = prev
    .then(async () => {
      const cache = await caches.open(cacheName);
      const keys = await cache.keys();
      if (keys.length > maxItems) {
        const excess = keys.slice(0, keys.length - maxItems);
        await Promise.all(excess.map((k) => cache.delete(k)));
      }
    })
    .catch(() => {});
  trimLocks.set(cacheName, next);
  return next;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => {
      const urls = PRECACHE_PATHS.map((p) => new URL(p, self.registration.scope).href);
      return cache.addAll(urls).catch(() => {});
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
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

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle HTTP(S) requests; ignore chrome-extension://, data:, blob:, etc.
  if (url.protocol !== "https:" && url.protocol !== "http:") return;

  // Never intercept the service worker script itself or Firebase/Google Auth/Firestore APIs
  if (
    url.pathname.endsWith("/sw.js") ||
    isAllowedHost(url.hostname, BYPASS_HOSTS)
  ) {
    return;
  }

  // Navigation requests (same-origin only): Network-first bypassing HTTP cache
  if (request.mode === "navigate" && url.origin === self.location.origin) {
    const rootUrl = getScopeRootUrl();
    const isRootNav = url.pathname === new URL(rootUrl).pathname;
    event.respondWith(
      fetch(new Request(request, { cache: "no-store" }))
        .then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            event.waitUntil(
              caches
                .open(APP_CACHE)
                .then((c) => c.put(isRootNav ? rootUrl : request, copy))
                .then(() => trimCache(APP_CACHE, MAX_APP_ASSETS))
                .catch(() => {})
            );
          }
          return res;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match(rootUrl))
            .then(
              (res) =>
                res ||
                new Response("Offline", {
                  status: 503,
                  statusText: "Offline",
                })
            )
        )
    );
    return;
  }

  // Same-origin static assets
  if (url.origin === self.location.origin) {
    const isImmutableAsset =
      url.pathname.includes("/_next/static/") || url.pathname.includes("/icons/");

    if (isImmutableAsset) {
      // Cache-first for content-hashed bundles & static icons, with safe offline fallback
      event.respondWith(
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request)
            .then((res) => {
              if (res.ok && res.type === "basic") {
                const copy = res.clone();
                event.waitUntil(
                  caches
                    .open(APP_CACHE)
                    .then((c) => c.put(request, copy))
                    .then(() => trimCache(APP_CACHE, MAX_APP_ASSETS))
                    .catch(() => {})
                );
              }
              return res;
            })
            .catch(
              () =>
                new Response("", {
                  status: 503,
                  statusText: "Offline",
                })
            );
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
                const copy = res.clone();
                event.waitUntil(cache.put(request, copy).catch(() => {}));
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

  // Immutable user photos served from configured Cloudflare D1 photo Worker (Cache-First for offline PWA)
  if (
    PHOTO_API_ORIGIN.startsWith("https://") &&
    url.origin === PHOTO_API_ORIGIN &&
    url.pathname.startsWith("/api/photos/")
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request)
            .then((res) => {
              if (res.ok) {
                const copy = res.clone();
                event.waitUntil(
                  cache
                    .put(request, copy)
                    .then(() => trimCache(MEDIA_CACHE, MAX_MEDIA_ITEMS))
                    .catch(() => {})
                );
              }
              return res;
            })
            .catch(() => new Response("", { status: 504 }));
        })
      )
    );
    return;
  }

  // Map tiles & Wikimedia castle images: Strict HTTPS + exact domain allowlist
  if (url.protocol === "https:" && isAllowedHost(url.hostname, MEDIA_HOSTS)) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((res) => {
              if (res.ok || res.type === "opaque") {
                const copy = res.clone();
                event.waitUntil(
                  cache
                    .put(request, copy)
                    .then(() => trimCache(MEDIA_CACHE, MAX_MEDIA_ITEMS))
                    .catch(() => {})
                );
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
