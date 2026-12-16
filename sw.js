// Caches of this kind carry the "u-" prefix: their page shows an "Update ready" chip and lets the user apply a waiting
// version. Older caches ("notepad-<build>") belong to pages without that chip; for them a new version still takes over
// at once, as before, so the first update to this scheme is not stuck behind a page that cannot offer it.
const CACHE = "notepad-u-20261216052900";
const SHELL = [
  "./",
  "./index.html",
  "./app.js?v=20261216052900",
  "./app.css?v=20261216052900",
  "./pdfworker.js?v=20261216052900",
  "./manifest.webmanifest",
  "./fonts/DejaVuSans.ttf",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // "reload" skips the browser's HTTP cache, so a new version never installs half old files.
    await Promise.all(SHELL.map((url) => cache.add(new Request(url, { cache: "reload" }))));
    const keys = await caches.keys();
    const olderScheme = keys.some((key) => key.startsWith("notepad-") && !key.startsWith("notepad-u-"));
    if (olderScheme) await self.skipWaiting();
  })());
});

// The page asks for this when the user taps "Update ready" (and only once its notes are written locally).
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Old versions go only now, when no page of theirs is left running (or the user chose to update), so an open page
  // never loses the files of its own build (for example its PDF worker while offline).
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("notepad-") && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(event.request);
    if (hit) return hit;
    try {
      const response = await fetch(event.request);
      // Only the app's own files are kept; anything else (version.txt, ?debug=1 pages) always comes from the network.
      if (response.ok && SHELL.some((item) => new URL(item, self.location.href).href === url.href)) cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      if (event.request.mode === "navigate") {
        const fallback = await cache.match("./index.html");
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
