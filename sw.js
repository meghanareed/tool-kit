// Serves the saved copy right away (so it works offline) and fetches updates
// in the background for the next time the app is opened.
const CACHE = 'toolkit-v1';
// vendor/pdfjs is large and only needed to add a PDF, so it is saved on first use.
const FILES = [
  './', 'index.html', 'styles.css', 'ui.js', 'app.js', 'backup.js', 'version.js', 'tools/counter.js',
  'tools/last.js', 'tools/pattern.js', 'tools/pattern-parse.js', 'tools/picker.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const cached = caches.open(CACHE).then((cache) => cache.match(request, { ignoreSearch: true }));
  const fresh = fetch(request.url, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith(cached.then((hit) => hit || fresh));
});
