// ═══════════════════════════════════════════════════════════════════════════════
//  Servio Kitchen Line — Service Worker (PWA Offline Support)
// ═══════════════════════════════════════════════════════════════════════════════

const CACHE_NAME = "servio-kitchen-line-v10-native";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/native.css",
  "/recipe-utils.js",
  "/app.js",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
];

// ─── Install: cache static shell ────────────────────────────────────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(
          STATIC_ASSETS.map((url) => {
            // Handle both absolute and relative paths
            return url.startsWith("/") ? url : "/" + url;
          }),
        );
      })
      .then(() => self.skipWaiting()),
  );
});

// ─── Activate: clean old caches ─────────────────────────────────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        return Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        );
      })
      .then(() => self.clients.claim()),
  );
});

// ─── Fetch: network-first for API, cache-first for static ──────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and chrome-extension requests
  if (request.method !== "GET" || url.protocol === "chrome-extension:") return;

  // API calls — always try network, fall back to cache if offline
  if (
    url.pathname.startsWith("/api") ||
    url.hostname === "servio-backend-zexb.onrender.com"
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Clone and cache successful API responses
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request)),
    );
    return;
  }

  // Static assets — cache first, then network
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    }),
  );
});

// ─── Push notifications (future-ready) ────────────────────────────────────────
self.addEventListener("push", (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title || "Servio Kitchen", {
      body: data.body || "New order received",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "servio-notification",
      data: data.url || "/",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data || "/"));
});
