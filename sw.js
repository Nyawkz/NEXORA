const CACHE_VERSION = "nexora-web-v12";
const APP_SHELL = [
  "./",
  "./index.html",
  "./about/",
  "./about/index.html",
  "./download/",
  "./download/index.html",
  "./account/",
  "./account/index.html",
  "./library/",
  "./library/index.html",
  "./developers/",
  "./developers/index.html",
  "./developers/add/index.html",
  "./game/index.html",
  "./library.js",
  "./developers.js",
  "./creator.js",
  "./game.js",
  "./github-api-config.js",
  "./auth.js",
  "./firebase-client.js",
  "./site-i18n.js",
  "./site-session.js",
  "./styles.css",
  "./app.js",
  "./manifest.json",
  "./assets/nexora-mark.svg",
  "./assets/github-mark.svg",
  "./assets/nexora-app-icon.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_VERSION).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_VERSION).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match("./index.html")))
  );
});
