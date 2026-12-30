// Applies the admin center's show / hide / "coming soon" settings and feature switches.
// If the settings cannot be read, the site behaves as before. Hiding is cosmetic only.
(() => {
  "use strict";
  const project = String(window.SITE_CONFIG?.ID || "").slice(0, 2).toUpperCase();
  const endpoint = "https://deutsch-admin-center-reda-ae55.vercel.app/api/content/site-config?project=" + project;
  const cacheKey = project + "_ADMIN_CONFIG";
  const VIEWS = ["book", "appendix", "lesetexte", "dialogues", "shortcuts", "quiz", "progress", "dictionary"];
  let config = { flags: {}, views: {}, chapters: {} };

  const style = document.createElement("style");
  const rules = document.createElement("style");
  style.textContent = "#contentViewport[data-admin-soon]>*{display:none!important}" +
    "#contentViewport[data-admin-soon]::before{content:'🚧 قيد البناء · Bald verfügbar';display:block;text-align:center;font-weight:800;font-size:1.4rem;padding:4rem 1rem}";
  document.head.append(style, rules);

  const chapterState = (id) => config.chapters?.[id];
  const viewState = (mode) => (VIEWS.includes(mode) ? config.views?.[mode] : undefined);
  // A hidden or "soon" chapter also keeps its questions out of the quizzes and model tests.
  const locked = (id) => chapterState(id) === "hidden" || chapterState(id) === "soon";
  const off = (flag) => config.flags?.[flag] === false;

  function hiddenSelectors() {
    const list = [];
    for (const mode of VIEWS) if (viewState(mode) === "hidden") list.push(`[onclick*="switchViewMode('${mode}'"]`);
    for (const id of Object.keys(config.chapters || {})) {
      if (/^k\d+$/.test(id) && chapterState(id) === "hidden") list.push(`[onclick*="ChapterClick('${id}')"]`, `[onclick*="Index('${id}')"]`, `[onclick*="selectChapter('${id}')"]`);
    }
    for (const id of Object.keys(config.chapters || {})) {
      if (/^k\d+$/.test(id) && locked(id)) list.push(`[onclick*="selectQuizChapter('${id}')"]`, `[onclick*="openChapterQuizDirectly('${id}')"]`);
    }
    if (off("darkMode")) list.push('[onclick="toggleDarkMode()"]');
    if (off("liveEdit")) list.push("#editModeBtn");
    if (off("questionImport")) list.push(`[onclick*="('bulk')"]`);
    return list;
  }

  // Marks the content area when what is open now is "coming soon", and leaves hidden places.
  function gate() {
    const mode = typeof currentViewMode === "string" ? currentViewMode : "home";
    const inChapter = mode === "book" && typeof isChapterIndexView !== "undefined" && !isChapterIndexView;
    const state = viewState(mode) || (inChapter ? chapterState(currentChapterId) : undefined);
    if (state === "hidden") return window.switchViewMode(inChapter && !viewState(mode) ? "book" : "home");
    document.getElementById("contentViewport")?.toggleAttribute("data-admin-soon", state === "soon");
    if (off("darkMode")) document.documentElement.classList.remove("dark");
  }

  function wrap(name, blocked, after) {
    const original = window[name];
    if (typeof original !== "function") return;
    window[name] = function (...args) {
      if (blocked?.(...args)) return undefined;
      try {
        return original.apply(this, args);
      } finally {
        after?.();
      }
    };
  }
  wrap("switchViewMode", null, gate);
  wrap("renderSingleChapter", null, gate);
  wrap("toggleDarkMode", () => off("darkMode"));
  wrap("toggleEditMode", () => off("liveEdit") && !isEditMode);
  wrap("openQuizModal", (tab) => off("questionImport") && tab === "bulk");
  wrap("switchQuizModalTab", (tab) => off("questionImport") && tab === "bulk");

  const allQuestions = window.getAllOrderedQuestions;
  if (typeof allQuestions === "function") window.getAllOrderedQuestions = () => allQuestions().filter((item) => !locked(item.origChapterId));
  const startQuiz = window.initQuizSession;
  if (typeof startQuiz === "function") window.initQuizSession = (id) => startQuiz(locked(id) ? "ALL" : id);

  function apply(next) {
    if (!next || typeof next !== "object") return;
    config = next;
    const selectors = hiddenSelectors();
    rules.textContent = selectors.length ? selectors.join(",") + "{display:none!important}" : "";
    if (off("liveEdit") && typeof isEditMode !== "undefined" && isEditMode) window.toggleEditMode?.();
    gate();
    if (typeof currentViewMode === "string" && currentViewMode === "quiz" && locked(selectedQuizChapter)) {
      window.initQuizSession?.(selectedQuizChapter);
      window.renderQuizView?.();
    }
  }

  try { apply(JSON.parse(localStorage.getItem(cacheKey))); } catch { /* no saved settings */ }
  window.addEventListener("load", gate);
  // Checks again while the tab is visible, so dashboard changes show without a reload.
  const POLL_MS = 30000;
  let last = "";
  try { last = localStorage.getItem(cacheKey) || ""; } catch { /* private mode */ }
  let busy = false;
  async function refresh() {
    if (busy || document.visibilityState === "hidden") return;
    busy = true;
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const result = response.ok ? await response.json() : null;
      const text = JSON.stringify(result);
      if (!result?.flags || text === last) return;
      apply(result);
      last = text;
      try { localStorage.setItem(cacheKey, text); } catch { /* private mode */ }
    } catch { /* offline: keep the current settings */ } finally { busy = false; }
  }
  refresh();
  setInterval(refresh, POLL_MS);
  document.addEventListener("visibilitychange", refresh);
})();
