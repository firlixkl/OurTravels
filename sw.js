// Permite abrir la aplicación sin conexión (el mapa y las fotos sí la necesitan).
const CACHE = 'viajes-v4';
const SHELL = [
  './', 'manifest.webmanifest', 'css/app.css', 'icons/icon.svg', 'icons/icon-192.png',
  'js/app.js', 'js/model.js', 'js/share.js', 'js/store.js', 'js/places-info.js', 'js/map.js', 'js/sheet.js', 'js/discover.js', 'js/search.js', 'js/demo.js',
  'vendor/maplibre/maplibre-gl.css', 'vendor/maplibre/maplibre-gl.mjs',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('viajes-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Primero la red, para tener siempre la última versión; si falla, la copia guardada.
async function load(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (e.request.method === 'GET') e.respondWith(load(e.request));
});
