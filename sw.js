const SHELL_CACHE = "fasal-panna-shell-v13.6";
const DATA_CACHE  = "fasal-panna-data-v13.6";

const CORE_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./css/main.css",
  "./js/weather.js",
  "./js/data-loader.js",
  "./js/qr-share.js",
  "./js/app.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(CORE_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== SHELL_CACHE && k !== DATA_CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  /* Live Open-Meteo: 3.2s fast timeout -> offline cache fallback */
  if (url.hostname.includes("open-meteo.com")) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async cache => {
        try {
          const ctrl = new AbortController();
          const tm = setTimeout(() => ctrl.abort(), 3200);
          const net = await fetch(req, { signal: ctrl.signal });
          clearTimeout(tm);
          if (net && net.ok) cache.put(req, net.clone());
          return net;
        } catch (err) {
          return (await cache.match(req)) || Response.error();
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  /* Instant Cache-First + Background Refresh for /data/*.json & ./assets/ */
  if (url.pathname.includes("/data/") || /\.(webp|jpe?g|png|svg)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async cache => {
        const cached = await cache.match(req, { ignoreSearch: true });
        const bgFetch = fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => cached || Response.error());
        return cached || bgFetch;
      })
    );
    return;
  }

  /* App Shell: Stale-While-Revalidate */
  event.respondWith(
    caches.open(SHELL_CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => cached || cache.match("./index.html"));
      return cached || fresh;
    })
  );
});
