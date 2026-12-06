// Offline support: serve the app from cache, refresh it in the background.
const CACHE = "football-brain-v3";
const FILES = ["./", "index.html", "style.css", "core.js", "games.js", "online.js", "config.js", "flags.js", "manifest.webmanifest",
  "data/players.json", "data/top10.json", "data/lineups.json", "data/hotcold.json", "data/grids.json", "icons/icon-192.png", "fonts/barlow-condensed-latin-800-normal.woff2", "fonts/barlow-condensed-latin-600-normal.woff2", "fonts/barlow-latin-400-normal.woff2", "fonts/barlow-latin-600-normal.woff2"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      if (new URL(e.request.url).origin !== location.origin) return fetch(e.request);
      const hit = await c.match(e.request);
      const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })
  );
});
