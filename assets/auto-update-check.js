(function () {
  "use strict";
  const CHECK_INTERVAL = 5 * 60 * 1000;
  const STORAGE_PREFIX = "spektrum-deploy-seen:";
  let timer = null, checking = false, pendingSha = "";
  function canReload() {
    return typeof window.SPEKTRUM_CAN_APPLY_PWA_UPDATE !== "function" || window.SPEKTRUM_CAN_APPLY_PWA_UPDATE() === true;
  }
  // Vercel: reload when a new deployment goes live, but never in the middle of a quiz or while typing.
  let loadedSha = "";
  async function checkVercel() {
    if (checking || !navigator.onLine || document.visibilityState === "hidden") return;
    checking = true;
    try {
      const r = await fetch("/api/version", { cache: "no-store" });
      const sha = r.ok ? String((await r.json()).sha || "") : "";
      if (!sha) return;
      if (!loadedSha) loadedSha = sha;
      const typing = document.activeElement && document.activeElement.matches("input, textarea, select, [contenteditable='true']");
      if (sha === loadedSha || !canReload() || typing || document.querySelector(".lese-quiz-question")) return;
      window.LESETEXTE?.rememberOpen?.();
      location.reload();
    } catch (e) {
      // Offline or unavailable: retry later.
    } finally { checking = false; }
  }
  function getIdentity() {
    const c = window.SPEKTRUM_UPDATE_CONFIG || {};
    const branch = String(c.BRANCH || "").trim(), owner = String(c.OWNER || "").trim(), repo = String(c.REPO || "").trim();
    if (!owner || !repo || !branch) return null;
    if (/vercel\.app$/i.test(location.hostname) && !/-git-[a-z0-9-]+-reda-ae55\.vercel\.app$/i.test(location.hostname)) return null;
    return { owner, repo, branch, key: STORAGE_PREFIX + owner + "/" + repo + ":" + branch };
  }
  async function fetchJson(url) {
    const r = await fetch(url, { method: "GET", cache: "no-store", headers: { Accept: "application/vnd.github+json" } });
    if (!r.ok) throw new Error("Update check unavailable: " + r.status);
    return r.json();
  }
  async function checkForUpdate() {
    if (/vercel\.app$/i.test(location.hostname)) return checkVercel();
    if (checking || !navigator.onLine || document.visibilityState === "hidden") return;
    const id = getIdentity(); if (!id) return;
    checking = true;
    try {
      const base = "https://api.github.com/repos/" + id.owner + "/" + id.repo;
      const latest = await fetchJson(base + "/commits/" + encodeURIComponent(id.branch));
      const latestSha = String(latest.sha || ""); if (!latestSha) return;
      const build = await fetchJson(base + "/pages/builds/latest");
      const deployedSha = String(build.commit || build.commit_sha || "");
      if (build.status !== "built" || !deployedSha) { pendingSha = latestSha; return; }

      // Establish the baseline from the published Pages build, never from an unpublished branch head.
      let seenSha = "";
      try { seenSha = localStorage.getItem(id.key) || ""; } catch (e) {}
      if (!seenSha) {
        try { localStorage.setItem(id.key, deployedSha); } catch (e) {}
        seenSha = deployedSha;
      }
      if (latestSha === seenSha || latestSha !== deployedSha) {
        pendingSha = latestSha !== deployedSha ? latestSha : "";
        return;
      }
      pendingSha = latestSha;
      if (!canReload()) return;
      try { localStorage.setItem(id.key, deployedSha); } catch (e) {}
      // Existing app-core pagehide handling preserves the active section and reading position.
      location.reload();
    } catch (e) {
      // Keep the working offline copy and retry later.
    } finally { checking = false; }
  }
  function schedule() { if (timer) clearInterval(timer); timer = setInterval(checkForUpdate, /vercel\.app$/i.test(location.hostname) ? 60000 : CHECK_INTERVAL); }
  window.addEventListener("online", checkForUpdate);
  window.addEventListener("focus", checkForUpdate);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
  window.addEventListener("spektrum:quiz-ended", () => { if (pendingSha) checkForUpdate(); });
  window.addEventListener("spektrum:edit-ended", () => { if (pendingSha) checkForUpdate(); });
  if (document.readyState === "complete") checkForUpdate();
  else window.addEventListener("load", checkForUpdate, { once: true });
  schedule();
})();