const cache = "agrogrid-v3";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(cache),
        html = await fetch("/");
      const source = await html.clone().text();
      await c.put("/", html);
      await c.addAll(
        [...source.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map(
          (m) => m[1],
        ),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    e.request.method !== "GET" ||
    u.pathname.startsWith("/api/")
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then(async (r) => {
        if (
          r.ok &&
          (e.request.mode === "navigate" || u.pathname.startsWith("/assets/"))
        ) {
          const c = await caches.open(cache);
          await c.put(
            e.request.mode === "navigate" ? "/" : e.request,
            r.clone(),
          );
        }
        return r;
      })
      .catch(() =>
        caches.match(e.request.mode === "navigate" ? "/" : e.request),
      ),
  );
});
