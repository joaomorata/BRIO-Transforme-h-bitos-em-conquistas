
// BRIO - Service Worker
const CACHE = "brio-shell-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(["./", "./favicon.svg"])
    )
  );

  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith("brio-shell-") &&
              key !== CACHE
          )
          .map((key) => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

async function saveCache(request, response) {
  try {
    const cache = await caches.open(CACHE);
    await cache.put(request, response);
  } catch (error) {
    console.warn("[BRIO] Falha ao atualizar cache:", error);
  }
}

async function handleNavigation(request) {
  try {
    const response = await fetch(request);

    if (response.ok) {
      await saveCache(request, response.clone());
    }

    return response;
  } catch {
    const cache = await caches.open(CACHE);

    return (
      (await cache.match(request)) ||
      (await cache.match("./")) ||
      new Response("BRIO indisponível sem conexão.", {
        status: 503,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
        },
      })
    );
  }
}

async function handleStaticRequest(request) {
  try {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);

    if (cached) return cached;

    const response = await fetch(request);

    if (response.ok) {
      await saveCache(request, response.clone());
    }

    return response;
  } catch {
    return new Response("Recurso indisponível.", {
      status: 503,
    });
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (
    req.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.includes("/auth/")
  ) {
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(handleNavigation(req));
    return;
  }

  const isStatic =
    url.pathname.startsWith("/assets/") ||
    /\.(?:js|css|svg|png|jpg|jpeg|webp|ico|woff2?)$/i
      .test(url.pathname);

  if (isStatic) {
    event.respondWith(handleStaticRequest(req));
  }
});
