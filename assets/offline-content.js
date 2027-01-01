(function () {
  "use strict";
  if (window.SPEKTRUM_OFFLINE_CONTENT) return;
  const site = window.SITE_CONFIG || {};
  const update = window.SPEKTRUM_UPDATE_CONFIG || {};
  const siteId = String(site.ID || "spektrum");
  const dbName = siteId + "_OFFLINE_CONTENT_V1";
  const storeName = "json";
  const dayMs = 24 * 60 * 60 * 1000;
  const state = { ready: false, total: 0, completed: 0, active: "", paused: false };
  let dbPromise = null, manifest = null, queue = [], running = false;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!("indexedDB" in window)) { reject(new Error("IndexedDB unavailable")); return; }
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = function () {
        const db = request.result;
        if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName, { keyPath: "path" });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error("IndexedDB open failed")); };
    });
    return dbPromise;
  }
  async function read(path) {
    try {
      const db = await openDb();
      return await new Promise(function (resolve, reject) {
        const request = db.transaction(storeName, "readonly").objectStore(storeName).get(path);
        request.onsuccess = function () { resolve(request.result || null); };
        request.onerror = function () { reject(request.error); };
      });
    } catch (_) { return null; }
  }
  async function write(path, value, response) {
    try {
      const db = await openDb();
      await new Promise(function (resolve, reject) {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).put({
          path: path, value: value, checkedAt: Date.now(),
          etag: response && response.headers ? response.headers.get("etag") : null,
          bytes: response && response.headers ? Number(response.headers.get("content-length")) || 0 : 0
        });
        tx.oncomplete = resolve;
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    } catch (_) {}
  }
  function localUrl(path) {
    return "./" + path.split("/").map(encodeURIComponent).join("/");
  }
  async function fetchNetworkJson(path) {
    const urls = [localUrl(path)];
    if (update.OWNER && update.REPO && update.BRANCH) {
      urls.push("https://raw.githubusercontent.com/" + update.OWNER + "/" + update.REPO + "/" + update.BRANCH + "/" + path.split("/").map(encodeURIComponent).join("/"));
    }
    for (let i = 0; i < urls.length; i++) {
      try {
        const response = await fetch(urls[i], { cache: "no-cache", credentials: "same-origin" });
        if (!response.ok) continue;
        const value = await response.json();
        await write(path, value, response);
        return value;
      } catch (_) {}
    }
    return null;
  }
  async function loadJson(path, force) {
    const cached = await read(path);
    if (!force && cached && Date.now() - Number(cached.checkedAt || 0) < dayMs) return cached.value;
    const fresh = await fetchNetworkJson(path);
    return fresh !== null ? fresh : cached ? cached.value : null;
  }
  function activeLessonId() {
    const match = String(location.hash || "").match(/^#\/?lessons\/([^/]+)/i);
    if (match) {
      try { return decodeURIComponent(match[1]).toLowerCase(); } catch (_) { return match[1].toLowerCase(); }
    }
    try {
      const saved = JSON.parse(localStorage.getItem(siteId + "_NAV_STATE") || "null");
      if (saved && saved.view === "book" && saved.chapterIndex === false && saved.chapter) return String(saved.chapter).toLowerCase();
    } catch (_) {}
    return "";
  }
  function emitProgress() {
    try {
      window.dispatchEvent(new CustomEvent("spektrum:offline-progress", { detail: {
        total: state.total, completed: state.completed, active: state.active, ready: state.ready
      }}));
    } catch (_) {}
  }
  async function fetchAndCache(path, force) {
    const cached = await read(path);
    if (!force && cached && Date.now() - Number(cached.checkedAt || 0) < dayMs) return true;
    state.active = path; emitProgress();
    const result = await fetchNetworkJson(path);
    if (result !== null) { state.completed += 1; emitProgress(); return true; }
    return !!cached;
  }
  function enqueue(path, front) {
    if (!path || queue.indexOf(path) >= 0 || state.active === path) return;
    if (front) queue.unshift(path); else queue.push(path);
    state.total += 1;
  }
  function prioritize(id) {
    if (!manifest || !Array.isArray(manifest.lessons)) return;
    const lesson = manifest.lessons.find(function (item) { return String(item.id).toLowerCase() === String(id).toLowerCase(); });
    if (!lesson) return;
    [lesson.questionsPath, lesson.contentPath].filter(Boolean).forEach(function (path) { enqueue(path, true); });
    if (!running) processQueue();
  }
  async function processQueue() {
    if (running) return;
    running = true;
    try {
      while (queue.length) {
        if (!navigator.onLine) { state.paused = true; break; }
        state.paused = false;
        const path = queue.shift();
        await fetchAndCache(path, false);
        // Discover Lesetexte files progressively from the same central index and
        // lightweight topic manifests used by the app. Each fetched JSON request
        // also passes through the Service Worker, which keeps an offline CacheStorage copy.
        if (path === "data/lesetexte/index.json") {
          const savedIndex = await read(path);
          const topics = savedIndex && savedIndex.value && Array.isArray(savedIndex.value.topics)
            ? savedIndex.value.topics : [];
          topics.forEach(function (topic) {
            if (topic && typeof topic.path === "string") enqueue(topic.path, false);
            else if (topic && typeof topic.id === "string") enqueue("data/lesetexte/topics/" + topic.id + ".json", false);
          });
        } else if (path.indexOf("data/lesetexte/topics/") === 0) {
          const savedTopic = await read(path);
          const topic = savedTopic && savedTopic.value;
          if (topic && Array.isArray(topic.textFiles)) {
            topic.textFiles.forEach(function (item) {
              if (item && typeof item.path === "string" && item.path.indexOf("data/lesetexte/texts/") === 0 && item.path.endsWith(".json")) enqueue(item.path, false);
            });
          } else if (topic && Array.isArray(topic.texts)) {
            // Legacy embedded texts remain supported until all old topic files are migrated.
          }
        }
        await new Promise(function (resolve) { setTimeout(resolve, 450); });
      }
    } finally {
      running = false; state.active = ""; state.ready = queue.length === 0; emitProgress();
    }
  }
  async function start() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      manifest = await loadJson("data/book/index.json", false);
      if (!manifest || !Array.isArray(manifest.lessons)) return;
      const lessons = manifest.lessons.slice().sort(function (a, b) { return Number(a.order) - Number(b.order); });
      const activeId = activeLessonId();
      const active = lessons.find(function (item) { return String(item.id).toLowerCase() === activeId; }) || lessons[0];
      const ordered = active ? [active].concat(lessons.filter(function (item) { return item !== active; })) : lessons;
      const tasks = [];
      ordered.forEach(function (lesson) {
        if (lesson.contentPath) tasks.push(lesson.contentPath);
        if (lesson.questionsPath) tasks.push(lesson.questionsPath);
      });
      tasks.push("data/shortcuts/shortcuts.json", "data/dictionary/additions.json", "data/lesetexte/index.json");
      tasks.push("data/book/Kapitel.json", "data/quiz/Fragen.json");

      // Lesetexte: keep the complete reading library available offline.
      // Topic manifests are small; read them first to discover every independent text file.
      const lesetexteIndex = await loadJson("data/lesetexte/index.json", false);
      if (lesetexteIndex && Array.isArray(lesetexteIndex.topics)) {
        tasks.push("data/lesetexte/themenkatalog.json", "data/lesetexte/b1-inhaltsverzeichnis.json");
        for (const topicMeta of lesetexteIndex.topics) {
          const topicPath = topicMeta.path || ("data/lesetexte/topics/" + topicMeta.id + ".json");
          const topicData = await loadJson(topicPath, false);
          if (topicData && Array.isArray(topicData.textFiles)) {
            topicData.textFiles.forEach(function (entry) {
              if (entry && typeof entry.path === "string" && entry.path.startsWith("data/lesetexte/texts/") && entry.path.endsWith(".json")) {
                tasks.push(entry.path);
              }
            });
          }
        }
      }
      queue = tasks.filter(function (path, index) { return tasks.indexOf(path) === index; });
      state.total = queue.length;
      if (active) {
        const first = [active.contentPath, active.questionsPath].filter(Boolean);
        for (let i = 0; i < first.length; i++) await fetchAndCache(first[i], false);
        queue = queue.filter(function (path) { return first.indexOf(path) < 0; });
      }
      emitProgress(); setTimeout(processQueue, 500);
    } catch (_) { state.ready = false; }
  }
  window.SPEKTRUM_OFFLINE_CONTENT = {
    prioritize: prioritize,
    get: async function (path) { const cached = await read(path); if (navigator.onLine) { const latest = await fetchNetworkJson(path); if (latest !== null) return latest; } return cached ? cached.value : null; },
    status: function () { return { total: state.total, completed: state.completed, active: state.active, ready: state.ready, paused: state.paused }; },
    refresh: function () { return start(); }
  };
  window.addEventListener("online", function () { if (queue.length) processQueue(); });
  window.addEventListener("spektrum:offline-priority", function (event) { if (event.detail && event.detail.lessonId) prioritize(event.detail.lessonId); });
  setTimeout(start, 1200);
})();