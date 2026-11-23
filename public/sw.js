// BRIO — cache de recursos estáticos. Nunca armazenar requisições de autenticação/API.
const CACHE = "brio-shell-v1";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(["./", "./favicon.svg"])));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/auth/")) return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).then((response) => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(req, copy)); }
      return response;
    }).catch(async () => (await caches.match(req)) || (await caches.match("./"))));
    return;
  }
  event.respondWith(caches.match(req).then((cached) => cached || fetch(req).then((response) => {
    if (response.ok && (url.pathname.startsWith("/assets/") || /\.(?:js|css|svg|png|woff2)$/.test(url.pathname))) {
      const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(req, copy));
    }
    return response;
  })));
});
