const C = 'organiza-v2';
const ARQ = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(ARQ))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== 'organiza-cfg').map(x => caches.delete(x)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : clients.openWindow('./')));
});
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let msgs = [];
    try {
      const r = await (await caches.open('organiza-cfg')).match('cfg');
      const cfg = await r.json();
      msgs = (await (await fetch(cfg.api + '/pend/' + cfg.id, { cache: 'no-store' })).json()).pend || [];
    } catch (err) { }
    if (!msgs.length) msgs = [{ ti: 'Organiza', b: 'Você tem um lembrete.', k: 'organiza' }];
    for (const m of msgs) await self.registration.showNotification(m.ti, { body: m.b, icon: 'icon-192.png', badge: 'icon-192.png', tag: m.k });
  })());
});
