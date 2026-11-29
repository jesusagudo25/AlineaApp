/* Generated constants contain only files from the static frontend build. */
const PUBLIC_ASSETS = __PUBLIC_ASSETS__;
const SHELL = __SHELL__;
const VERSION = __VERSION__;
const CACHE = 'alinea-public-' + VERSION;
const allowed = new Set(PUBLIC_ASSETS.map(path => new URL(path, self.location.origin).href));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      for (const path of PUBLIC_ASSETS) {
        const response = await fetch(new Request(path, { credentials: 'omit', cache: 'reload', redirect: 'error' }));
        if (!response.ok || response.type === 'opaque' || /private|no-store/i.test(response.headers.get('Cache-Control') || '')) throw new Error('Public resource unavailable');
        await cache.put(path, response);
      }
    } catch (error) { await caches.delete(CACHE); throw error; }
    // Do not skipWaiting: existing forms and all open tabs keep their current version.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('alinea-public-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || /^\/(api|health)(\/|$)/.test(url.pathname)) return;
  if (allowed.has(url.href)) {
    event.respondWith((async () => (await caches.open(CACHE)).match(request).then(cached => cached || fetch(new Request(request, { credentials: 'omit' }))))());
  } else if (request.mode === 'navigate' && url.pathname === '/' && !url.search) {
    // Navigation is never cached; only the anonymous, versioned build shell is an offline fallback.
    event.respondWith(fetch(request).catch(async () => {
      const shell = await (await caches.open(CACHE)).match(SHELL);
      return shell || Response.error();
    }));
  }
});
