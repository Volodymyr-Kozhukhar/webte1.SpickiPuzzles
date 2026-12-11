// The build prepends the content version and local asset list.
const scope = self.registration.scope;
const shell = new URL("index.html", scope).href;
const assets = new Set(precache.map(path => new URL(path, scope).href));
const cachePrefix = `spickipuzzles:${scope}:`;
const cacheName = cachePrefix + version;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: "reload" })))
  ));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(cachePrefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  url.search = "";
  const isEntry = request.mode === "navigate" && (url.href === scope || url.href === shell);
  const cacheUrl = isEntry ? shell : url.href;
  if (!assets.has(cacheUrl)) return;

  // Keep the installed HTML and its versioned assets together, including offline.
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(cacheUrl)) ?? fetch(request)
  ));
});
