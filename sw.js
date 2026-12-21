// Pause & Seek service worker. It does one job: when a player shares a screenshot to the installed
// app (Android "Share" > Pause & Seek), it catches the photo, keeps it for a moment, and opens Log a find,
// which picks it up. Every other request goes straight to the network as usual (no offline caching).
const BOX = 'ps-shared-photo';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'POST' || !url.pathname.endsWith('/log.html') || !url.searchParams.has('share')) return;
  e.respondWith((async () => {
    try {
      const form = await e.request.formData();
      const file = form.getAll('photo').find(f => f && typeof f !== 'string');
      if (file) {
        const box = await caches.open(BOX);
        await box.put('shared', new Response(file, {headers: {'Content-Type': file.type || 'image/jpeg', 'X-Name': encodeURIComponent(file.name || 'shared.jpg')}}));
      }
    } catch {}
    return Response.redirect(new URL('log.html?shared=1', self.registration.scope).href, 303);
  })());
});
