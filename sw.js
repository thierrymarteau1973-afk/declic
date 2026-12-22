/**
 * Service Worker PWA hors ligne — DÉCLIC (Estime de soi • Audio & Coaching)
 * Stratégie :
 * - App Shell & icônes : Cache First avec mise à jour en arrière-plan
 * - Données JSON (citations.json, crisis_numbers.json) : Network First avec repli Cache garanti hors ligne
 */

const CACHE_NAME = 'declic-pwa-v3';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './logo-declic.jpg',
  './css/styles.css',
  './js/app.js',
  './js/voice.js',
  './js/speech-input.js',
  './js/crisis-detector.js',
  './js/matcher.js',
  './js/breathing.js',
  './js/storage.js',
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Données vérifiées : privilégier la version en ligne fraîche, repli cache instantané hors ligne
  if (url.pathname.endsWith('.json')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // App Shell : Cache First + rafraîchissement discret en arrière-plan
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
