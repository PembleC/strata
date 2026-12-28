'use strict';
// Does one thing: if Strata is not running when its page is reloaded, show Strata's own note
// instead of the browser's error page. It never touches answers from the program.
const CACHE = 'strata-1', KEPT = ['closed.html', 'closed.js', 'style.css', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(KEPT)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const name = e.request.mode === 'navigate' ? 'closed.html' : u.pathname.slice(1); if (!KEPT.includes(name)) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(new URL(name, location.origin).href)));
});
