/* SPEKTRUM — one-time reveal on scroll for dynamic lesson content. */
(function () {
  "use strict";

  const contentRoot = document.getElementById("contentViewport");
  if (!contentRoot || !("IntersectionObserver" in window)) return;

  const selector = [
    "#contentViewport .chapter-hero",
    "#contentViewport .lesson-hero",
    "#contentViewport .grammar-rule-card",
    "#contentViewport .grammar-explanation-card",
    "#contentViewport .satzbau-card",
    "#contentViewport .shortcut-card",
    "#contentViewport .rule-shortcut-card",
    "#contentViewport .book-page",
    "#contentViewport [class*='card']",
    "#contentViewport [class*='panel']",
    "#contentViewport [class*='tile']",
    "#contentViewport section",
    "#contentViewport article",
    "#contentViewport header"
  ].join(",");

  const excluded = [
    "[hidden]",
    "[aria-hidden='true']",
    "[role='dialog']",
    "[aria-modal='true']",
    ".redesign-section-submenu",
    ".modal",
    ".no-reveal",
    "#printContent",
    "#singleChapterPrintRoot"
  ].join(",");

  function isEligible(element) {
    if (!(element instanceof HTMLElement) || element.classList.contains("reveal-on-scroll")) return false;
    if (element.closest(excluded)) return false;

    // Animate the outer visual block, not every nested card inside it.
    let parent = element.parentElement;
    while (parent && parent !== contentRoot) {
      if (parent.matches(selector)) return false;
      parent = parent.parentElement;
    }

    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" ||
        style.position === "fixed" || style.position === "sticky") return false;
    return element.getBoundingClientRect().height > 0;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-revealed");
      observer.unobserve(entry.target);
    });
  }, {
    root: null,
    rootMargin: "0px 0px -36px 0px",
    threshold: 0
  });

  // Collect candidates first, then perform all style reads before any DOM writes.
  // This avoids read/write interleaving while large lesson fragments are inserted.
  function registerBatch(candidates) {
    const pending = [];
    candidates.forEach((element) => {
      if (!(element instanceof HTMLElement) || element.classList.contains("reveal-on-scroll")) return;
      if (element.closest(excluded)) return;

      let parent = element.parentElement;
      let nested = false;
      while (parent && parent !== contentRoot) {
        if (parent.matches(selector)) {
          nested = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (nested) return;

      const style = window.getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden" ||
          style.position === "fixed" || style.position === "sticky") return;
      pending.push(element);
    });

    pending.forEach((element) => {
      element.classList.add("reveal-on-scroll");
      observer.observe(element);
    });
  }

  function collect(node, candidates) {
    if (!(node instanceof Element)) return;
    if (node.matches(selector)) candidates.add(node);
    node.querySelectorAll(selector).forEach((element) => candidates.add(element));
  }

  const initialCandidates = new Set();
  collect(contentRoot, initialCandidates);
  registerBatch(initialCandidates);
  document.documentElement.classList.add("reveal-scroll-enabled");

  const pendingRoots = new Set();
  let scanScheduled = false;
  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      scanScheduled = false;
      const candidates = new Set();
      pendingRoots.forEach((root) => collect(root, candidates));
      pendingRoots.clear();
      registerBatch(candidates);
    });
  }

  const mutations = new MutationObserver((records) => {
    records.forEach((record) => {
      record.addedNodes.forEach((node) => {
        if (node instanceof Element) pendingRoots.add(node);
      });
    });
    if (pendingRoots.size) scheduleScan();
  });
  mutations.observe(contentRoot, { childList: true, subtree: true });
})();