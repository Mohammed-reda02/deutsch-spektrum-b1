// Reports uncaught page errors to the admin dashboard. No form values, at most 5 per page load.
(() => {
  "use strict";
  const endpoint = "https://deutsch-admin-center-reda-ae55.vercel.app/api/analytics/events";
  const project = document.currentScript?.dataset.project;
  const seen = new Set();
  const queue = [];
  let timer = null;

  function visitor() {
    const key = "SPEKTRUM_ERROR_VISITOR";
    try {
      let value = localStorage.getItem(key);
      if (!value) localStorage.setItem(key, (value = "err_" + Math.random().toString(36).slice(2)));
      return value;
    } catch {
      return "err_private";
    }
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    for (const item of queue.splice(0)) {
      // The site's tracker adds the signed-in student; the direct request covers a site that failed to boot.
      const send = window.SPEKTRUM_TRACK_ANALYTICS
        ? window.SPEKTRUM_TRACK_ANALYTICS("client_error", item)
        : fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...item, project, type: "client_error", visitorId: visitor() }),
            keepalive: true,
            credentials: "omit",
          });
      Promise.resolve(send).catch(() => {});
    }
  }

  function report(message, source, line) {
    message = String(message || "").slice(0, 300);
    const key = message + "|" + source + "|" + line;
    if (!message || message === "Script error." || seen.has(key) || seen.size >= 5) return;
    seen.add(key);
    queue.push({ message, source: String(source || "").split("?")[0].slice(0, 200), line, path: location.pathname });
    // ponytail: waits 8s so sign-in can restore first; an earlier tab close relies on pagehide.
    if (!timer) timer = setTimeout(flush, 8000);
  }

  window.addEventListener("error", (event) => report(event.message, event.filename, event.lineno));
  window.addEventListener("unhandledrejection", (event) => report(event.reason?.message || event.reason, "promise", 0));
  window.addEventListener("pagehide", flush);
})();
