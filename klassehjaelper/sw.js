// Klassehjælper som app: gemmer programmet, så det åbner uden internet.
// Elevdata ligger IKKE her – de ligger i browserens lager på computeren, som i den almindelige fil.
// Nyeste udgave hentes, når der er net (ellers bruges den gemte).
const CACHE = "klassehjaelper-2.58.0";
const FILES = [
  "./",
  "./klassehjaelper.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/favicon-32.png",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("klassehjaelper-2.58.0") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // vejr, nyheder osv. går direkte
  if (u.pathname.endsWith("/version.json")) return; // opdateringstjek skal altid spørge nettet
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./klassehjaelper.html"))),
  );
});
