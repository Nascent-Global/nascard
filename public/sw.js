// The build fills this in: see scripts/precache.ts
const BUILD = { version: "dev", pages: [], assets: [] };
const CACHE_NAME = `nascard-offline-${BUILD.version}`;

/** Names of pages and assets never depend on the query, such as /study?deckId=… */
const MATCH = { ignoreSearch: true };

async function precache() {
  const cache = await caches.open(CACHE_NAME);
  // All or nothing: if a file is missing, the browser keeps the old version and tries again later
  await cache.addAll(BUILD.assets.map((url) => new Request(url, { cache: "no-cache" })));
  // Pages are optional, because not every host serves /browse for browse.html
  await Promise.allSettled(
    BUILD.pages.map(async (url) =>
      savePage(cache, url, await fetch(new Request(url, { cache: "no-cache" })))
    )
  );
}

/** Browsers refuse a redirected response for a page load, so never keep one. */
async function savePage(cache, url, res) {
  if (res.ok && !res.redirected) await cache.put(url, res);
}

// No skipWaiting: an open tab still needs the files of its own version
self.addEventListener("install", (event) => {
  event.waitUntil(precache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: network first, with the saved copy when offline
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => savePage(cache, url.pathname, copy))
          );
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(url.pathname, MATCH)) ??
            (await cache.match("/", MATCH)) ??
            Response.error()
          );
        })
    );
    return;
  }

  // Everything else: saved copy first
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, MATCH);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) event.waitUntil(cache.put(req, res.clone()));
      return res;
    })
  );
});
