const CACHE_NAME = "spektrum-pwa-shell-v49";
const CACHE_PREFIX = "spektrum-pwa-shell-";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-B1+.png",
  "assets/site-config.js",
  "/icon-B1%2B.png?v=1",
  "assets/tailwind.generated.css?v=20261222-v8-lesetexte-r2",
  "fonts/fonts.css?v=20261223-local-fonts-r1",
  "fonts/ADLaMDisplay-Regular.ttf",
  "fonts/Cairo-VariableFont_slnt,wght.ttf",
  "fonts/Inter-VariableFont_opsz,wght.ttf",
  "assets/fontawesome-subset.min.css?v=20261223-fa-subset-r1",
  "assets/page-shell.min.css?v=20261223-minify-r1",
  "assets/spektrum-redesign.min.css?v=20261224-darkmotion-r3",
  "assets/b1-theme.min.css?v=20261223-minify-r1",
  "assets/b1-motion-fixes.min.css?v=20261223-minify-r1",
  "assets/navigation.min.css?v=20261223-minify-r1",
  "assets/reveal-on-scroll.min.css?v=20261223-minify-r1",
  "assets/dictionary-data.min.js?v=20261223-minify-r1",
  "assets/dictionary-manager.min.js?v=20261223-minify-r1",
  "assets/app-core.min.js?v=20261229-course-index-r1",
  "assets/offline-content.min.js?v=20261224-offline-r2",
  "assets/auto-update-check.min.js?v=20261223-minify-r1",
  "assets/lesson-translation-controls.min.js?v=20261223-minify-r1",
  "assets/lesetexte.min.js?v=20261224-lesetexte-offline-r2",
  "assets/lesetexte-admin.js?v=20261229-md-r1",
  "data/lesetexte/index.json",
  "data/lesetexte/themenkatalog.json",
  "data/lesetexte/b1-inhaltsverzeichnis.json",
  "assets/visit-counter.js?v=20261229-json-md-txt-r1",
  "assets/firebase-init.js?v=20261222-v8-lesetexte-r2",
  "assets/spektrum-redesign.min.js?v=20261223-minify-r1",
  "assets/student-navigation.min.js?v=20261223-minify-r1",
  "assets/b1-motion-fixes.min.js?v=20261223-minify-r1",
  "assets/reveal-on-scroll.min.js?v=20261223-minify-r1",
  "assets/admin-config.js?v=20261230-message-r1"
];

async function fetchWithTimeout(request, timeoutMs = 3000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(new Request(request, { cache: "no-store", signal: controller.signal }));
  } finally {
    clearTimeout(timeoutId);
  }
}

async function refreshCacheInBackground(request) {
  try {
    const response = await fetchWithTimeout(request);
    if (response && response.ok && response.type !== "opaque") {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
  } catch (error) {
    // Keep the last working local copy when the network is slow or unavailable.
  }
}

async function networkFirst(request, fallbackUrl = request, timeoutMs = 3000) {
  try {
    const response = await fetchWithTimeout(request, timeoutMs);
    if (response && response.ok && response.type !== "opaque") {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await caches.match(request) || await caches.match(fallbackUrl);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      // A new worker waits until the page confirms it is safe to activate.
      .then(() => undefined)
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.includes("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, "./index.html"));
    return;
  }

  const isAppAsset = ["script", "style", "image", "font", "manifest"].includes(request.destination);
  const isLocalLearningData = /\/data\//.test(url.pathname) && url.pathname.endsWith(".json");
  if (isAppAsset || isLocalLearningData) {
    event.respondWith(networkFirst(request, request, isLocalLearningData ? 15000 : 3000));
  }
});
