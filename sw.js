// Service worker: la app abre al instante y sin internet. Los datos van por la cola de IndexedDB (index.html).
const VERSION = 'bexv-3.7.9';
const SHELL = ['./', './index.html', './admin.html', './residente.html', './residente.webmanifest', './config.js', './manifest.webmanifest', './admin.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));   // sin caché HTTP: siempre la versión recién publicada
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;                                   // el servidor (POST) nunca se cachea
  const fonts = /fonts\.(googleapis|gstatic)\.com$|cdnjs\.cloudflare\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !fonts) return;
  if (req.mode === 'navigate') {                                       // abrir la app: copia local inmediata, se actualiza en segundo plano
    const page = /admin\.html$/.test(url.pathname) ? './admin.html' : /residente\.html$/.test(url.pathname) ? './residente.html' : /camara\.html$/.test(url.pathname) ? './camara.html' : './index.html';
    e.respondWith(caches.match(page).then(cached => {
      const net = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(page, cp)); } return r; }).catch(() => cached);
      return cached || net;
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: !fonts }).then(cached => {   // stale-while-revalidate
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; }).catch(() => cached);
    return cached || net;
  }));
});
// Al tocar un aviso de pánico, abre (o enfoca) la app de garita
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => !/admin\.html|residente\.html/.test(x.url));
    return c ? c.focus() : self.clients.openWindow('./');
  }));
});
