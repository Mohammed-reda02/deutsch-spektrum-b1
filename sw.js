const CACHE_NAME = "spektrum-pwa-shell-v24";
const CACHE_PREFIX = "spektrum-pwa-shell-";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-B1+.png",
  "assets/site-config.js",
  "/icon-B1%2B.png?v=1",
  "assets/tailwind.generated.css?v=20261222-v8-lesetexte-r2",
  "assets/page-shell.css?v=20261221-system-bars-r1",
  "assets/spektrum-redesign.css?v=20261223-nav-unified-r2",
  "assets/b1-theme.css?v=v6-theme-palette-r10",
  "assets/b1-motion-fixes.css?v=20261218-theme-override-cleanup-r3",
  "assets/navigation.css?v=20261223-mobile-bottom-menu-r1",
  "assets/reveal-on-scroll.css?v=20261218-reveal-scroll-r1",
  "assets/dictionary-data.js?v=20261216-v6-dictionary-merge-r4",
  "assets/dictionary-manager.js?v=20261216-import-v1",
  "assets/app-core.js?v=20261223-lesetexte-open-r2",
  "assets/auto-update-check.js?v=20261223-auto-update-r1",
  "assets/lesson-translation-controls.js?v=20261223-lesson-translation-r1",
  "assets/lesetexte.js?v=20261223-translation-controls-r2",
  "data/lesetexte/index.json",
  "assets/visit-counter.js?v=20261221-pwa-offline-r1",
  "assets/firebase-init.js?v=20261222-v8-lesetexte-r2",
  "assets/spektrum-redesign.js?v=20261223-nav-unified-r3",
  "assets/student-navigation.js?v=20261223-nav-unified-r1",
  "assets/b1-motion-fixes.js?v=20261210-b1-motion-r1",
  "assets/reveal-on-scroll.js?v=20261218-reveal-scroll-r1"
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

async function networkFirst(request, fallbackUrl = request) {
  try {
    const response = await fetchWithTimeout(request);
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
    event.respondWith(networkFirst(request));
  }
});
