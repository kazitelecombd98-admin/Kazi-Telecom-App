/* ============================================================
   Kazi Telecom — Service Worker
   Cache-first for static assets, network-first for Firebase.
   ============================================================ */

const CACHE_NAME = "kazi-telecom-v5";

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/icon-192x192.png",
  "/icon-512x512.png",
  "/icon-maskable-192x192.png",
  "/icon-maskable-512x512.png"
];

/* ── Install: precache shell ── */
self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS))
  );
});

/* ── Activate: delete old caches ── */
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

/* ── Fetch: cache-first for same-origin, passthrough for Firebase/CDN ── */
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  // Skip non-GET, Chrome extensions, Firebase, Google APIs, fonts
  if (
    event.request.method !== "GET" ||
    url.protocol === "chrome-extension:" ||
    url.hostname.includes("firebaseio.com") ||
    url.hostname.includes("firestore.googleapis.com") ||
    url.hostname.includes("identitytoolkit.googleapis.com") ||
    url.hostname.includes("securetoken.googleapis.com") ||
    url.hostname.includes("googleapis.com") ||
    url.hostname.includes("fonts.gstatic.com") ||
    url.hostname.includes("fonts.googleapis.com") ||
    url.hostname.includes("cdnjs.cloudflare.com")
  ) {
    return; // let browser handle normally
  }

  // Cache-first for same-origin requests
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(response => {
          if (response && response.status === 200 && response.type === "basic") {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => {
          // Offline fallback — return cached index.html for navigation requests
          if (event.request.mode === "navigate") {
            return caches.match("/index.html");
          }
        });
      })
    );
    return;
  }
});

/* ── Push Notifications (from admin notice board) ── */
self.addEventListener("message", event => {
  if (!event.data || event.data.type !== "SHOW_NOTICE_NOTIFICATION") return;
  const { title, body, tag, url } = event.data;
  self.registration.showNotification(title || "Kazi Telecom", {
    body: body || "",
    tag: tag || "kt-notice",
    icon: "/icon-192x192.png",
    badge: "/icon-192x192.png",
    data: { url: url || "/" }
  });
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url === targetUrl && "focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
