/* VistoBueno · service worker mínimo: permite instalar la app (y empaquetarla para Google Play).
   Siempre va primero a la red, para que nadie vea una versión vieja; solo si no hay internet muestra lo último guardado.
   Nunca guarda llamadas a Supabase (datos, pagos, documentos). */
const CACHE = 'vb-app-v1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./'))));
});
