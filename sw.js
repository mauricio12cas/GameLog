/* GameLog — service worker: funciona sin conexión y guarda las portadas */
const VERSION = 'gamelog-v4';
const CACHE_APP = VERSION + '-app';
const CACHE_PORTADAS = 'gamelog-portadas';
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_APP).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(
        claves.filter((k) => k !== CACHE_APP && k !== CACHE_PORTADAS).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Búsquedas en Wikipedia: siempre en línea
  if (url.hostname.endsWith('wikipedia.org') || url.hostname.endsWith('wikidata.org')) return;

  // Portadas (Wikimedia): primero la copia guardada
  if (url.hostname === 'upload.wikimedia.org') {
    e.respondWith(
      caches.open(CACHE_PORTADAS).then(async (cache) => {
        const guardada = await cache.match(req, { ignoreVary: true });
        if (guardada) return guardada;
        try {
          const resp = await fetch(req);
          if (resp.ok || resp.type === 'opaque') cache.put(req, resp.clone());
          return resp;
        } catch (err) {
          return Response.error();
        }
      })
    );
    return;
  }

  // Archivos de la app: copia guardada y se actualiza en segundo plano
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(CACHE_APP).then(async (cache) => {
        const guardada = await cache.match(req, { ignoreSearch: true });
        const red = fetch(req)
          .then((resp) => { if (resp.ok) cache.put(req, resp.clone()); return resp; })
          .catch(() => null);
        if (guardada) { e.waitUntil(red); return guardada; }
        const resp = await red;
        if (resp) return resp;
        if (req.mode === 'navigate') return cache.match('./index.html');
        return Response.error();
      })
    );
  }
});
