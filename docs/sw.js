// Keeps the game (and the 20 MB hand model) on the device so later visits start fast and work offline.
const CACHE = 'jeebnew-v3', HEAVY = 'jeebnew-mediapipe-1.5.0';
self.addEventListener('install', () => self.skipWaiting());
// Bump CACHE with every release: pages still showing an older version then reload themselves.
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('jeebnew') && k !== CACHE && k !== HEAVY);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\/vendor\/|\/fonts\//.test(u.pathname)) {
    e.respondWith(caches.open(HEAVY).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  } else {
    e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
