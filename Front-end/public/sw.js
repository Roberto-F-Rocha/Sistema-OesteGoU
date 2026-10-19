const BUILD_VERSION = "__BUILD_VERSION__";
const CACHE_NAME = `oestegou-static-${BUILD_VERSION}`;
const APP_SHELL = [...new Set([
  /* __PRECACHE__ */
  "/offline.html",
  "/appearance.js",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/badge-96.png"
])];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

// Updates wait until the person finishes their work and chooses to reload.
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // Retain the previous build's chunks for other open tabs with unsaved forms.
      const previous = keys.filter((key) => key.startsWith("oestegou-static-") && key !== CACHE_NAME && !key.endsWith("-v2")).pop();
      await Promise.all(keys.filter((key) => key.startsWith("oestegou-") && key !== CACHE_NAME && key !== previous).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // API responses and authenticated data must never enter an offline cache,
  // regardless of host, deployment URL or port. Old v1 caches are purged above.
  if (request.headers.has("Authorization") || url.origin !== self.location.origin || url.pathname.startsWith("/api")) {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() => new Response(JSON.stringify({ error: "Sem conexão com o servidor" }), {
      headers: { "Content-Type": "application/json" },
      status: 503,
    })));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
      } catch { /* A public fallback never exposes previously viewed user data. */ }
      return await caches.match("/offline.html") || new Response("Sem conexão. Tente novamente.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    })());
    return;
  }
  if (url.search) return;
  if (!APP_SHELL.includes(url.pathname)) {
    // An older open tab may still import its previous build's public chunks.
    // Reuse only files already precached by a build; never store new responses.
    if (/^\/assets\/[\w.-]+\.(js|css|woff2?)$/.test(url.pathname)) event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
    return;
  }
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && !response.headers.get("Cache-Control")?.includes("no-store")) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => new Response("Recurso indisponível offline", { status: 503 }));
    })
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try { data = event.data.json(); } catch { data = { body: event.data.text() }; }
  }
  if (!data || typeof data !== "object") data = {};
  const url = notificationUrl(data.url || data.link);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    windows.forEach((client) => client.postMessage({ type: "notification:push", notificationId: data.notificationId }));
    await self.registration.showNotification(data.title || "OesteGoU", {
      body: data.body || data.message || "Você recebeu uma nova notificação.",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.notificationId ? `notification-${data.notificationId}` : undefined,
      renotify: false,
      silent: windows.some((client) => client.focused),
      data: { url },
    });
  })());
});

function notificationUrl(value) {
  try {
    const url = new URL(typeof value === "string" ? value : "/", self.location.origin);
    return url.origin === self.location.origin ? url.href : `${self.location.origin}/`;
  } catch { return `${self.location.origin}/`; }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = notificationUrl(event.notification.data?.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      await existing.navigate(url);
      return existing.focus();
    }
    return self.clients.openWindow(url);
  })());
});
