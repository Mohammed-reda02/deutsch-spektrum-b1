(function () {
  "use strict";

  const CHECK_INTERVAL = 5 * 60 * 1000;
  const STORAGE_PREFIX = "spektrum-deploy-seen:";
  let timer = null;
  let checking = false;
  let pendingSha = "";

  function canReload() {
    return typeof window.SPEKTRUM_CAN_APPLY_PWA_UPDATE !== "function" ||
      window.SPEKTRUM_CAN_APPLY_PWA_UPDATE() === true;
  }

  function getIdentity() {
    const config = window.SPEKTRUM_UPDATE_CONFIG || {};
    const branch = String(config.BRANCH || "").trim();
    const owner = String(config.OWNER || "").trim();
    const repo = String(config.REPO || "").trim();
    if (!owner || !repo || !branch) return null;
    // Do not guess the branch on opaque Vercel preview URLs.
    if (/vercel\.app$/i.test(location.hostname) && !/-git-[a-z0-9-]+-reda-ae55\.vercel\.app$/i.test(location.hostname)) return null;
    return { owner, repo, branch, key: STORAGE_PREFIX + owner + "/" + repo + ":" + branch };
  }

  async function fetchJson(url) {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json" }
    });
    if (!response.ok) throw new Error("GitHub update check unavailable: " + response.status);
    return response.json();
  }

  async function checkForUpdate() {
    if (checking || !navigator.onLine || document.visibilityState === "hidden") return;
    const identity = getIdentity();
    if (!identity) return;
    checking = true;
    try {
      const base = "https://api.github.com/repos/" + identity.owner + "/" + identity.repo;
      const branchPath = encodeURIComponent(identity.branch);
      const latest = await fetchJson(base + "/commits/" + branchPath);
      const latestSha = String(latest.sha || "");
      if (!latestSha) return;

      let seenSha = "";
      try { seenSha = localStorage.getItem(identity.key) || ""; } catch (error) {}
      if (!seenSha) {
        try { localStorage.setItem(identity.key, latestSha); } catch (error) {}
        return;
      }
      if (latestSha === seenSha) {
        pendingSha = "";
        return;
      }

      // Wait until GitHub Pages has actually published this exact branch commit.
      const build = await fetchJson(base + "/pages/builds/latest");
      const deployedSha = String(build.commit || build.commit_sha || "");
      if (build.status !== "built" || deployedSha !== latestSha) {
        pendingSha = latestSha;
        return;
      }

      pendingSha = latestSha;
      if (!canReload()) return;

      try { localStorage.setItem(identity.key, latestSha); } catch (error) {}
      // Existing app-core pagehide handling preserves the active section and reading position.
      location.reload();
    } catch (error) {
      // Keep the current working/offline copy; retry on the next interval.
    } finally {
      checking = false;
    }
  }

  function schedule() {
    if (timer) clearInterval(timer);
    timer = setInterval(checkForUpdate, CHECK_INTERVAL);
  }

  window.addEventListener("online", checkForUpdate);
  window.addEventListener("focus", checkForUpdate);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") checkForUpdate();
  });
  window.addEventListener("spektrum:quiz-ended", function () {
    if (pendingSha) checkForUpdate();
  });
  window.addEventListener("spektrum:edit-ended", function () {
    if (pendingSha) checkForUpdate();
  });

  if (document.readyState === "complete") {
    checkForUpdate();
  } else {
    window.addEventListener("load", checkForUpdate, { once: true });
  }
  schedule();
})();
