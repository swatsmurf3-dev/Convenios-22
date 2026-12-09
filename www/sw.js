const CACHE = 'convau-v554';
// OJO: cache.addAll() es ATÓMICO. Si UN solo recurso devuelve 404, rechaza toda la promesa,
// el service worker NO se instala y, sin service worker, Chrome no ofrece "Instalar aplicación"
// sino solo "Agregar a pantalla de inicio" (un acceso directo).
// El archivo principal ahora se llama index.html (lo exige el contenedor nativo).
// silencioso tumbaba la instalación completa.
// Se cachea uno por uno y tolerando fallos: un recurso caído ya no rompe el resto.
const ASSETS = [
  './',
  './index.html',
  './prefs-nativas.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './ia-shared.js',
  './servidor-funciones.js',
  './ia-mensajes.js',
  './ia-entrada.js',
  './ia-salida.js',
  './ia-memoria.js',
  './ia-nucleo.js',
  './ia-nucleo-neg.js',
  './ia-nucleo-dir.js',
  './ia-nucleo-legal.js',
  './ia-negociacion.js',
  './ia-legal.js',
  './ia-directos.js',
  './centro-envio.js',
  './ia-guardrail.js',
  './ia-campos.js',
  './ia-nucleo-escaneo.js',
  './ia-imagen.js',
  './native.css',
  './fotos-cliente.js',
  './zonas-grupos.js',
  './agrupar-zonas.js',
  './vendor/xlsx.full.min.js',
  './compromisos.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap'
];

// Install — cachea lo que pueda, sin que un fallo aislado tumbe la instalación
self.addEventListener('install', e=>{
  e.waitUntil(
    caches.open(CACHE)
      .then(c=>Promise.all(ASSETS.map(u=>c.add(u).catch(err=>{
        console.warn('[sw] no se pudo precachear', u, err);
      }))))
      .then(()=>self.skipWaiting())
  );
});

// Activate — clean old caches
self.addEventListener('activate', e=>{
  e.waitUntil(
    caches.keys().then(keys=>
      Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))
    ).then(()=>self.clients.claim())
  );
});

// Fetch — network first, fallback to cache
self.addEventListener('fetch', e=>{
  // Skip Firebase and non-GET requests
  if(e.request.method !== 'GET') return;
  if(e.request.url.includes('firebaseio.com')) return;
  if(e.request.url.includes('firebase')) return;

  e.respondWith(
    fetch(e.request)
      .then(res=>{
        // Cache successful responses for app shell
        if(res.ok && (e.request.url.includes(self.location.origin) || e.request.url.includes('fonts.googleapis') || e.request.url.includes('fonts.gstatic'))){
          const clone = res.clone();
          caches.open(CACHE).then(c=>c.put(e.request, clone));
        }
        return res;
      })
      .catch(()=>caches.match(e.request).then(r=>r || caches.match('./index.html')))
  );
});
