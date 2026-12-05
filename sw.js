const C = 'belote-v77';
const FILES = ['./', 'index.html', 'app.js', 'logic.js', 'strings.js', 'manifest.webmanifest', 'brand/tokens.css', 'brand/compass.js', 'brand/favicon.svg', 'brand/favicon-32.png', 'brand/icon-192.png', 'brand/icon-512.png', 'brand/icon-maskable-512.png', 'brand/mark-light.svg', 'brand/mark-dark.svg', 'brand/fonts/Marhey-Arabic-VF.woff2', 'brand/fonts/Marhey-Latin-VF.woff2', 'brand/fonts/Alexandria-Arabic-VF.woff2', 'brand/fonts/Alexandria-Latin-VF.woff2', 'brand/fonts/Cairo-Bold.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// network first so updates arrive at once; cache only when offline
self.addEventListener('fetch', (e) => e.respondWith(
  fetch(e.request).then((r) => { const copy = r.clone(); caches.open(C).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request))
));
