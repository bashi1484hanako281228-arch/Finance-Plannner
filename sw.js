const PREFIX = 'finance-planner:' + self.registration.scope + ':';
const CACHE = PREFIX + '1.2.0-1';
const ASSETS = ['./', './index.html', './style.css', './js/app.js', './js/modal.js', './js/scenarios.js', './js/shifts.js','./js/cloud.js','./js/firebase-config.js','./js/merge.js', './js/model.js', './js/engine.js', './js/storage.js', './js/views.js', './js/forms.js', './js/icons.js', './js/png.js', './js/drafts.js', './js/format.js', './manifest.webmanifest', './icons/apple-touch.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', event => event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' })));
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
    for (const key of await caches.keys())
        if (key.startsWith(PREFIX) && key !== CACHE)
            await caches.delete(key);
    await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'ACTIVATE')
    e.waitUntil(self.skipWaiting()); });
const urls = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
self.addEventListener('fetch', event => {
    const r = event.request, url = new URL(r.url);
    if (r.method !== 'GET' || url.origin !== location.origin)
        return;
    const file = url.origin + url.pathname;
    if (!urls.has(file))
        return;
    event.respondWith((async () => { const c = await caches.open(CACHE); return await c.match(file) || fetch(r); })());
});
