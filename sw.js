// Service worker eHygiène : garde l'application sur le téléphone pour qu'elle s'ouvre sans réseau.
// Les données (Firestore) et les photos ne passent PAS par ici : Firebase gère son propre cache.
const VERSION = '5273e3c7ce';
const CACHE = 'ehygiene-' + VERSION;
const ASSETS = ["./","./index.html","./assets/app.0dc4238812.js","./assets/app.295eba1e2b.css","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/apple-touch-icon.png","./icons/logo.png"];

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('ehygiene-') && k !== CACHE).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('message', (event) => { if (event.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return; // Firebase, photos : réseau direct
    if (req.mode === 'navigate') {
        // Page : version en cache tout de suite (ouverture instantanée, même sans réseau).
        event.respondWith(caches.open(CACHE).then(async (c) => (await c.match('./index.html')) || fetch(req)));
        return;
    }
    event.respondWith(caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req, { ignoreSearch: true });
        return hit || fetch(req);
    }));
});
