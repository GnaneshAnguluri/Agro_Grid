const files = ["/", "/style.css", "/app.js", "/map.js"];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open("shell").then((c) => c.addAll(files))),
);
self.addEventListener("fetch", (e) => {
  if (files.includes(new URL(e.request.url).pathname))
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
