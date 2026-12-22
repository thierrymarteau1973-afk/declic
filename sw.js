/**
 * Service Worker PWA hors ligne — DÉCLIC (Estime de soi • Audio & Coaching)
 * Stratégie fiable anti-désynchronisation (v4) :
 * - Documents HTML, feuilles CSS, modules JS et données JSON : Network First (revalidation no-cache)
 *   avec repli instantané sur le cache hors ligne. Garantit qu'HTML, CSS et JS sont toujours synchronisés.
 * - Images & icônes statiques : Cache First avec rafraîchissement discret.
 */

const CACHE_NAME = 'declic-pwa-v4';
const ASSET_VERSION = '4';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './logo-declic.jpg',
  `./css/styles.css?v=${ASSET_VERSION}`,
  `./js/app.js?v=${ASSET_VERSION}`,
  `./js/voice.js?v=${ASSET_VERSION}`,
  `./js/speech-input.js?v=${ASSET_VERSION}`,
  `./js/crisis-detector.js?v=${ASSET_VERSION}`,
  `./js/matcher.js?v=${ASSET_VERSION}`,
  `./js/breathing.js?v=${ASSET_VERSION}`,
  `./js/storage.js?v=${ASSET_VERSION}`,
  './data/citations.json',
  './data/crisis_numbers.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isCodeOrDocumentRequest(req, url) {
  if (req.mode === 'navigate') return true;
  const p = url.pathname;
  return (
    p.endsWith('/') ||
    p.endsWith('.html') ||
    p.endsWith('.css') ||
    p.endsWith('.js') ||
    p.endsWith('.json') ||
    p.endsWith('.webmanifest')
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML, CSS, JS, JSON : Network First pour garantir la cohérence absolue entre HTML/CSS/JS
  if (isCodeOrDocumentRequest(req, url)) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const exact = await caches.match(req);
          if (exact) return exact;
          if (req.mode === 'navigate') {
            return (await caches.match('./index.html')) || (await caches.match('./'));
          }
          return Response.error();
        })
    );
    return;
  }

  // Icônes & médias statiques : Cache First avec mise à jour discrète
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
