(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const overrides = new Map();
  let showAll = true;

  function makeButton(key) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "lesson-translation-item-toggle no-print";
    button.dataset.lessonTranslationToggle = key;
    button.title = "Übersetzung umschalten";
    button.setAttribute("aria-label", button.title);
    button.innerHTML = '<i class="fa-solid fa-language" aria-hidden="true"></i>';
    return button;
  }

  function addGroup(wrapper, key, nodes, anchor, placement) {
    if (!nodes.length) return;
    wrapper.dataset.lessonTranslationId = key;
    nodes.forEach((node) => { node.dataset.lessonTranslation = key; });
    if (wrapper.querySelector('[data-lesson-translation-toggle="' + CSS.escape(key) + '"]')) return;
    const button = makeButton(key);
    if (placement === "before") anchor.insertAdjacentElement("beforebegin", button);
    else if (placement === "after") anchor.insertAdjacentElement("afterend", button);
    else anchor.appendChild(button);
  }

  function processLesson(viewport) {
    const chapterRoot = viewport.querySelector('[id^="chapterRenderRoot_"]');
    if (!chapterRoot) return;
    const chapterId = chapterRoot.id.replace(/^chapterRenderRoot_/, "") || "chapter";

    Array.from(chapterRoot.querySelectorAll(".grammar-rule-card")).forEach((rule, index) => {
      const nodes = Array.from(rule.querySelectorAll(".grammar-example-ar"));
      const heading = Array.from(rule.querySelectorAll("h4")).find((el) => /Beispiele/i.test(el.textContent || ""));
      if (heading && nodes.length) addGroup(rule, chapterId + ":examples:" + index, nodes, heading, "after");
    });

    Array.from(chapterRoot.querySelectorAll(".dictionary-word-card")).forEach((card, index) => {
      const nodes = Array.from(card.querySelectorAll(".dictionary-meaning-ar, .dictionary-example-ar"));
      const heading = card.querySelector(".dictionary-word-term");
      if (heading && nodes.length) addGroup(card, chapterId + ":word:" + index, nodes, heading, "after");
    });

    Array.from(chapterRoot.querySelectorAll(".linked-dictionary-words .grid > div")).forEach((card, index) => {
      const nodes = Array.from(card.querySelectorAll('[dir="rtl"]'));
      const heading = card.firstElementChild;
      if (heading && nodes.length) addGroup(card, chapterId + ":linked-word:" + index, nodes, heading, "after");
    });

    Array.from(chapterRoot.querySelectorAll(".chapter-dialogue-item")).forEach((item, index) => {
      const nodes = Array.from(item.querySelectorAll(".ar-text"));
      const heading = item.querySelector(".flex.items-center.justify-between") || item.querySelector("h4");
      if (heading && nodes.length) addGroup(item, chapterId + ":dialogue:" + index, nodes, heading, "append");
    });

    Array.from(chapterRoot.querySelectorAll(".chapter-redemittel-item")).forEach((item, index) => {
      const nodes = Array.from(item.querySelectorAll(".chapter-redemittel-translation"));
      if (nodes.length) addGroup(item, chapterId + ":redemittel:" + index, nodes, nodes[0], "before");
    });
  }

  function applyLessonVisibility() {
    document.querySelectorAll("[data-lesson-translation]").forEach((node) => {
      const key = node.dataset.lessonTranslation;
      const visible = overrides.has(key) ? overrides.get(key) : showAll;
      node.classList.toggle("hidden", !visible);
    });
    document.querySelectorAll("[data-lesson-translation-toggle]").forEach((button) => {
      const key = button.dataset.lessonTranslationToggle;
      const visible = overrides.has(key) ? overrides.get(key) : showAll;
      const label = visible ? "Übersetzung ausblenden" : "Übersetzung anzeigen";
      button.title = label;
      button.setAttribute("aria-label", label);
    });
    const globalButton = $("lessonTranslationsToggle");
    if (globalButton) {
      const label = showAll ? "Übersetzung ausblenden" : "Übersetzung anzeigen";
      globalButton.title = label;
      globalButton.setAttribute("aria-label", label);
      const text = globalButton.querySelector(".lesson-translation-label");
      if (text) text.textContent = label;
    }
  }

  function syncMainButton() {
    const button = $("lessonTranslationsToggle");
    const viewport = $("contentViewport");
    if (!button || !viewport) return;
    const isLesson = !!viewport.querySelector('[id^="chapterRenderRoot_"]');
    button.classList.toggle("hidden", !isLesson);
    if (isLesson) applyLessonVisibility();
  }

  function installLesetexteOverrides() {
    const api = window.LESETEXTE;
    if (!api || api.__independentTranslationOverrides) return;
    const itemOverrides = new Map();
    let globalVisible = false;

    function apply() {
      document.querySelectorAll("[data-lese-trans]").forEach((node) => {
        const key = node.getAttribute("data-lese-trans");
        const visible = itemOverrides.has(key) ? itemOverrides.get(key) : globalVisible;
        node.classList.toggle("hidden", !visible);
      });
    }

    const originalToggleOne = api.toggleOne;
    api.toggleOne = function (id) {
      const nodes = Array.from(document.querySelectorAll('[data-lese-trans="' + CSS.escape(id) + '"]'));
      if (!nodes.length) return originalToggleOne.call(api, id);
      const currentlyVisible = nodes.some((node) => !node.classList.contains("hidden"));
      itemOverrides.set(id, !currentlyVisible);
      apply();
    };

    const originalToggleAll = api.toggleAll;
    api.toggleAll = function () {
      itemOverrides.clear();
      const result = originalToggleAll.apply(api, arguments);
      const button = $("lesetexteSidebarTranslations");
      globalVisible = !!button && button.title === "Übersetzung ausblenden";
      apply();
      return result;
    };

    const leseObserver = new MutationObserver(apply);
    leseObserver.observe(document.body, { childList: true, subtree: true });
    api.__independentTranslationOverrides = true;
  }

  function start() {
    const viewport = $("contentViewport");
    if (!viewport) {
      document.addEventListener("DOMContentLoaded", start, { once: true });
      return;
    }
    processLesson(viewport);
    syncMainButton();
    const observer = new MutationObserver(() => {
      processLesson(viewport);
      syncMainButton();
    });
    observer.observe(viewport, { childList: true, subtree: true });

    const globalButton = $("lessonTranslationsToggle");
    if (globalButton) globalButton.addEventListener("click", () => {
      showAll = !showAll;
      overrides.clear();
      applyLessonVisibility();
    });

    document.addEventListener("click", (event) => {
      const button = event.target.closest("[data-lesson-translation-toggle]");
      if (!button) return;
      const key = button.dataset.lessonTranslationToggle;
      const current = overrides.has(key) ? overrides.get(key) : showAll;
      overrides.set(key, !current);
      applyLessonVisibility();
    });

    installLesetexteOverrides();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();