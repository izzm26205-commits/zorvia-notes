const CACHE_NAME = "zorvia-notes-v6-resilient";
const APP_SHELL_ASSETS = [
  "/",
  "/manifest.json",
  "/favicon.ico",
  "/pdf.worker.min.mjs",
  "/icons/zorvia-icon.svg",
  "/icons/zorvia-icon.png",
  "/icons/zorvia-icon.jpeg",
  "/icons/favicon-16x16.png",
  "/icons/favicon-32x32.png",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/icon-maskable-512x512.png",
  "/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL_ASSETS).catch(() => Promise.resolve());
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Let dynamic API routes (e.g. /api/tts) handle their own caching and fallbacks
  if (url.pathname.startsWith("/api/")) return;

  // Network-First strategy for all same-origin requests (HTML, JS, CSS, assets):
  // Fetch the latest deployment from Vercel immediately when online; fall back to cache offline.
  event.respondWith(
    fetch(request, { cache: request.mode === "navigate" ? "no-store" : "default" })
      .then((response) => {
        if (response && (response.status === 200 || response.type === "opaque")) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") {
          return (await caches.match("/")) || Response.error();
        }
        return Response.error();
      })
  );
});
