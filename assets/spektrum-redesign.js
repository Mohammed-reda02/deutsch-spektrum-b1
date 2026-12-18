
(function () {
  const $ = (id) => document.getElementById(id);
  const isMobile = () => window.matchMedia("(max-width: 767px)").matches;

  function stopMenuPositionTracking(menu) {
    const handler = menu?.__positionHandler;
    if (!handler) return;
    window.removeEventListener("resize", handler);
    window.removeEventListener("scroll", handler, true);
    window.visualViewport?.removeEventListener("resize", handler);
    window.visualViewport?.removeEventListener("scroll", handler);
    menu.__positionHandler = null;
  }

  function navButton(label, icon, action, extra = "") {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "redesign-nav-btn " + extra;
    b.innerHTML = '<i class="fa-solid ' + icon + '"></i><span>' + label + '</span>';
    b.addEventListener("click", action);
    return b;
  }

  function closeGuestSidebar() {
    if (!isMobile()) return;
    const sidebar = $("sidebarNav");
    if (sidebar && !sidebar.classList.contains("-translate-x-full") && typeof window.toggleSidebar === "function") {
      window.toggleSidebar();
    }
  }

  function go(mode) {
    if (typeof window.switchViewMode === "function") window.switchViewMode(mode);
    closeMenus();
    closeGuestSidebar();
  }

  function updateThemeIcons() {
    const dark = document.documentElement.classList.contains("dark");
    const headerIcon = $("themeIcon");
    const dockIcon = $("dockThemeBtn") && $("dockThemeBtn").querySelector("i");
    if (headerIcon) headerIcon.className = dark ? "fa-solid fa-sun" : "fa-solid fa-moon";
    if (dockIcon) dockIcon.className = dark ? "fa-solid fa-sun" : "fa-solid fa-moon";
  }

  function closeMenus() {
    document.querySelectorAll(".redesign-section-submenu").forEach((submenu) => {
      stopMenuPositionTracking(submenu);
      submenu.classList.remove("is-open");
      submenu.style.removeProperty("display");
      window.setTimeout(() => {
        if (submenu.classList.contains("is-open")) return;
        submenu.hidden = true;
        if (submenu.__redesignHomePlaceholder?.parentNode) {
          submenu.__redesignHomePlaceholder.parentNode.insertBefore(submenu, submenu.__redesignHomePlaceholder.nextSibling);
        }
      }, 220);
      const group = submenu.__redesignHomeGroup || submenu.closest(".redesign-section-group");
      group?.querySelectorAll(".redesign-section-main,.redesign-nav-arrow")
        .forEach((control) => control.setAttribute("aria-expanded", "false"));
    });
    document.querySelectorAll(".dictionary-chapter-trigger").forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
    const mobile = $("redesignMobileMenu");
    const dockContent = $("dockContentBtn");
    if (mobile) mobile.classList.remove("menu-open");
    if (dockContent) dockContent.setAttribute("aria-expanded", "false");
    document.body.classList.remove("dock-menu-open");
  }

  function getChapters() {
    return Array.isArray(bookData) ? bookData : [];
  }

  function chapterTitle(ch) {
    return String(ch.titleDe || ch.code || "Kapitel").replace(/^Kapitel\s*\d+\s*:\s*/i, "").trim();
  }

  function makeIndexButton(label, meta, icon, action, className = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "redesign-index-link " + className;
    const leading = document.createElement("span");
    leading.className = "redesign-index-link-main";
    const glyph = document.createElement("i");
    glyph.className = "fa-solid " + icon;
    const textWrap = document.createElement("span");
    textWrap.className = "redesign-index-link-text";
    const title = document.createElement("span");
    title.className = "redesign-index-link-title";
    title.textContent = label;
    textWrap.appendChild(title);
    if (meta) {
      const detail = document.createElement("span");
      detail.className = "redesign-index-link-meta";
      detail.textContent = meta;
      textWrap.appendChild(detail);
    }
    leading.append(glyph, textWrap);
    button.appendChild(leading);
    button.addEventListener("click", action);
    return button;
  }

  function buildLessonIndex(submenu) {
    submenu.replaceChildren();
    submenu.appendChild(makeIndexButton("فهرس الدروس", "عرض كل الدروس", "fa-list", () => {
      go("book");
      closeMenus();
      closeGuestSidebar();
    }, "redesign-index-link"));
    getChapters().forEach((chapter) => {
      const card = document.createElement("section");
      card.className = "redesign-chapter-group";
      const titleButton = makeIndexButton(
        chapter.code + " · " + chapterTitle(chapter),
        "",
        "fa-book-open",
        () => {
          if (typeof window.selectChapter === "function") window.selectChapter(chapter.id);
          closeMenus();
          closeGuestSidebar();
        },
        "redesign-chapter-title"
      );
      card.appendChild(titleButton);

      const topics = document.createElement("div");
      topics.className = "redesign-chapter-metrics";
      const rules = Array.isArray(chapter.rules) ? chapter.rules.length : 0;
      const structures = Array.isArray(chapter.structures) ? chapter.structures.length : 0;
      const dialogues = Array.isArray(chapter.dialogues) ? chapter.dialogues.length : 0;
      [
        ["Grammatik", rules, "fa-scale-balanced"],
        ["Redemittel", structures, "fa-comments"],
        ["Dialoge", dialogues, "fa-message"]
      ].forEach(([label, count, icon]) => {
        const metric = document.createElement("span");
        metric.className = "redesign-chapter-metric";
        metric.setAttribute("aria-label", label + ": " + count);
        metric.title = label + ": " + count;
        metric.innerHTML = '<i class="fa-solid ' + icon + '" aria-hidden="true"></i><strong>' + count + '</strong>';
        topics.appendChild(metric);
      });
      card.appendChild(topics);
      submenu.appendChild(card);
    });
    if (!submenu.children.length) {
      const empty = document.createElement("p");
      empty.className = "redesign-index-empty";
      empty.textContent = "Noch keine Kapitel vorhanden";
      submenu.appendChild(empty);
    }
  }
  function buildExamIndex(submenu) {
    submenu.replaceChildren();
    submenu.appendChild(makeIndexButton("فهرس الامتحانات", "عرض كل الامتحانات والنماذج", "fa-list", () => {
      if (typeof window.renderExamIndexPage === "function") window.renderExamIndexPage();
      closeMenus();
      closeGuestSidebar();
    }, "redesign-index-link"));
    const totalModelQuestions = getChapters().reduce((sum, chapter) => {
      const questions = typeof quizBank !== "undefined" && Array.isArray(quizBank[chapter.id])
        ? quizBank[chapter.id].length : 0;
      return sum + questions;
    }, 0);
    for (let modelIndex = 1; modelIndex <= 5; modelIndex++) {
      const modelCount = Math.max(0, Math.floor((totalModelQuestions - modelIndex) / 5) + 1);
      submenu.appendChild(makeIndexButton(
        "Modelltest " + modelIndex,
        modelCount + " Fragen • Alle Lektionen",
        "fa-award",
        () => {
          if (typeof window.selectQuizChapter === "function") window.selectQuizChapter("MODEL_" + modelIndex);
          closeMenus();
          closeGuestSidebar();
        },
        "redesign-exam-link"
      ));
    }
    submenu.appendChild(makeIndexButton("Modelltest 6", "اختيار درسين أو أكثر", "fa-list-check", () => {
      if (typeof window.selectQuizChapter === "function") window.selectQuizChapter("MODEL_6");
      closeMenus();
      closeGuestSidebar();
    }, "redesign-exam-link"));
    getChapters().forEach((chapter) => {
      const count = typeof quizBank !== "undefined" && Array.isArray(quizBank[chapter.id])
        ? quizBank[chapter.id].length : 0;
      submenu.appendChild(makeIndexButton(
        chapter.code + " · " + chapterTitle(chapter),
        count + " Fragen",
        "fa-clipboard-check",
        () => {
          if (typeof window.selectQuizChapter === "function") window.selectQuizChapter(chapter.id);
          closeMenus();
          closeGuestSidebar();
        },
        "redesign-exam-link"
      ));
    });
    if (!submenu.children.length) {
      const empty = document.createElement("p");
      empty.className = "redesign-index-empty";
      empty.textContent = "Noch keine Kapitel vorhanden";
      submenu.appendChild(empty);
    }
  }

  function expandableNavItem(label, icon, openPage, makeIndex, id) {
    const group = document.createElement("div");
    group.className = "redesign-section-group";
    const row = document.createElement("div");
    row.className = "redesign-section-row";

    const main = document.createElement("button");
    main.type = "button";
    main.className = "redesign-nav-btn redesign-section-main";
    main.innerHTML = '<i class="fa-solid ' + icon + '"></i><span>' + label + '</span>';

    const arrow = document.createElement("button");
    arrow.type = "button";
    arrow.className = "redesign-nav-arrow";
    arrow.id = id + "Arrow";
    arrow.setAttribute("aria-label", "Inhaltsverzeichnis " + label + " öffnen");
    arrow.setAttribute("aria-controls", id + "Index");
    arrow.setAttribute("aria-expanded", "false");
    arrow.innerHTML = '<i class="fa-solid fa-chevron-right"></i>';

    const submenu = document.createElement("div");
    submenu.className = "redesign-section-submenu" + (id === "desktopExams" ? " is-exam-submenu" : "");
    submenu.id = id + "Index";
    submenu.hidden = true;
    submenu.setAttribute("aria-label", label);
    submenu.setAttribute("role", "menu");

    function positionSubmenu() {
      const bounds = row.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = window.innerHeight;
      const width = Math.max(1, Math.min(340, viewportWidth - 32));
      const left = Math.max(16, Math.min(bounds.right + 10, viewportWidth - width - 16));
      const availableHeight = Math.max(1, viewportHeight - 32);
      const panelHeight = Math.min(submenu.scrollHeight || 0, availableHeight);
      const top = Math.max(16, Math.min(bounds.top, viewportHeight - panelHeight - 16));
      submenu.style.setProperty("--submenu-left", left + "px");
      submenu.style.setProperty("--submenu-top", top + "px");
      submenu.style.setProperty("--submenu-width", width + "px");
      submenu.style.setProperty("--submenu-max-height", availableHeight + "px");
    }

    function setOpen(open) {
      if (open) {
        document.querySelectorAll(".redesign-section-submenu").forEach((other) => {
          if (other !== submenu) {
            stopMenuPositionTracking(other);
            other.hidden = true;
            other.classList.remove("is-open");
            const otherGroup = other.__redesignHomeGroup || other.closest(".redesign-section-group");
            otherGroup?.querySelectorAll(".redesign-section-main,.redesign-nav-arrow")
              .forEach((control) => control.setAttribute("aria-expanded", "false"));
            if (other.__redesignHomePlaceholder?.parentNode) {
              other.__redesignHomePlaceholder.parentNode.insertBefore(
                other, other.__redesignHomePlaceholder.nextSibling
              );
            }
          }
        });
        makeIndex(submenu);
        // Render the floating index directly under <body> so sidebar overflow,
        // transforms and stacking contexts cannot crop or cover the popup.
        submenu.__redesignHomeGroup = group;
        if (!submenu.__redesignHomePlaceholder) {
          submenu.__redesignHomePlaceholder = document.createComment("submenu-home");
          group.insertBefore(submenu.__redesignHomePlaceholder, submenu);
        }
        document.body.appendChild(submenu);
        submenu.hidden = false;
        positionSubmenu();
        submenu.__positionHandler = positionSubmenu;
        window.addEventListener("resize", positionSubmenu);
        window.addEventListener("scroll", positionSubmenu, true);
        window.visualViewport?.addEventListener("resize", positionSubmenu);
        window.visualViewport?.addEventListener("scroll", positionSubmenu);
        const triggerBounds = arrow.getBoundingClientRect();
        const panelBounds = submenu.getBoundingClientRect();
        const originX = Math.max(0, Math.min(panelBounds.width, triggerBounds.left + triggerBounds.width / 2 - panelBounds.left));
        const originY = Math.max(0, Math.min(panelBounds.height, triggerBounds.top + triggerBounds.height / 2 - panelBounds.top));
        submenu.style.setProperty("--submenu-origin-x", originX + "px");
        submenu.style.setProperty("--submenu-origin-y", originY + "px");
        requestAnimationFrame(() => submenu.classList.add("is-open"));
      } else {
        stopMenuPositionTracking(submenu);
        submenu.classList.remove("is-open");
        window.setTimeout(() => {
          if (submenu.classList.contains("is-open")) return;
          submenu.hidden = true;
          if (submenu.__redesignHomePlaceholder?.parentNode) submenu.__redesignHomePlaceholder.parentNode.insertBefore(submenu, submenu.__redesignHomePlaceholder.nextSibling);
        }, 220);
      }
      main.setAttribute("aria-expanded", String(open));
      arrow.setAttribute("aria-expanded", String(open));
    }

    const toggle = (event) => {
      event.preventDefault();
      event.stopPropagation();
      setOpen(submenu.hidden);
    };
    main.setAttribute("aria-controls", id + "Index");
    main.setAttribute("aria-expanded", "false");
    main.addEventListener("click", toggle);
    arrow.addEventListener("click", toggle);

    row.append(main, arrow);
    group.append(row, submenu);
    return group;
  }

  function moveAccountControlsToSidebar() {
    const account = $("sidebarAccountActions");
    if (!account) return;
    ["loginBtn", "userBox"].forEach((id) => {
      const control = $(id);
      if (control && control.parentElement !== account) account.appendChild(control);
    });
  }

  function openDictionaryPage(selectedChapterId = "all") {
    const viewport = $("contentViewport");
    if (!viewport) return;
    const chapters = window.SPEKTRUM_DICTIONARY?.chapters || [];
    const page = document.createElement("section");
    page.className = "dictionary-page space-y-5";
    const heading = document.createElement("header");
    heading.className = "dictionary-page-header rounded-2xl p-5 sm:p-6 shadow-sm";
    const eyebrow = document.createElement("span");
    eyebrow.className = "text-xs font-extrabold uppercase tracking-wider dictionary-eyebrow";
    eyebrow.textContent = "Deutsch lernen • " + (window.SPEKTRUM_DICTIONARY?.level || "Deutsch");
    const title = document.createElement("h1");
    title.className = "text-2xl font-extrabold mt-2";
    title.textContent = "Wörterbuch";
    const description = document.createElement("p");
    description.className = "text-sm mt-1 dictionary-description";
    description.textContent = "Mehrere Bedeutungen mit passenden Beispielen und ähnlichen Wörtern mit ihren Unterschieden. كل معنى بشرحه ومثاله، مع توضيح الفروق بين الكلمات المتقاربة.";
    heading.append(eyebrow, title, description);
    page.appendChild(heading);

    const filterBar = document.createElement("div");
    filterBar.className = "dictionary-filter-bar";
    const allWordsButton = document.createElement("button");
    allWordsButton.type = "button";
    allWordsButton.className = "dictionary-filter-all" + (selectedChapterId === "all" ? " is-active" : "");
    allWordsButton.textContent = "كل الكلمات";
    allWordsButton.setAttribute("aria-pressed", String(selectedChapterId === "all"));
    allWordsButton.addEventListener("click", () => openDictionaryPage("all"));
    const selectedChapter = chapters.find((chapter) => String(chapter.id) === String(selectedChapterId));
    const chapterTrigger = document.createElement("button");
    chapterTrigger.type = "button";
    chapterTrigger.className = "dictionary-chapter-trigger";
    chapterTrigger.setAttribute("aria-label", "اختيار درس لعرض كلماته");
    chapterTrigger.setAttribute("aria-haspopup", "menu");
    chapterTrigger.setAttribute("aria-expanded", "false");
    const triggerLabel = selectedChapter
      ? String(selectedChapter.title || selectedChapter.code || selectedChapter.id)
      : "اختيار الدرس";
    chapterTrigger.innerHTML = '<span>' + triggerLabel + '</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i>';

    const chapterMenu = document.createElement("div");
    chapterMenu.className = "redesign-section-submenu dictionary-chapter-menu";
    chapterMenu.hidden = true;
    chapterMenu.setAttribute("role", "menu");
    chapterMenu.setAttribute("aria-label", "دروس القاموس");

    chapters.forEach((chapter) => {
      if (chapter.id === "general") return;
      const wordCount = Array.isArray(chapter.words) ? chapter.words.length : 0;
      chapterMenu.appendChild(makeIndexButton(
        String(chapter.title || chapter.code || chapter.id),
        wordCount + " Wörter",
        "fa-book-open",
        () => {
          stopMenuPositionTracking(chapterMenu);
          chapterMenu.remove();
          openDictionaryPage(String(chapter.id));
        },
        "dictionary-chapter-link"
      ));
    });

    chapterTrigger.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (chapterMenu.classList.contains("is-open")) {
        closeMenus();
        return;
      }
      closeMenus();
      if (!chapterMenu.__redesignHomePlaceholder) {
        chapterMenu.__redesignHomePlaceholder = document.createComment("dictionary-menu-home");
        page.insertBefore(chapterMenu.__redesignHomePlaceholder, chapterMenu);
      }
      document.body.appendChild(chapterMenu);
      chapterMenu.hidden = false;
      const positionChapterMenu = () => {
        const bounds = chapterTrigger.getBoundingClientRect();
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const viewportHeight = window.innerHeight;
        const width = Math.max(1, Math.min(360, viewportWidth - 32));
        const left = Math.max(16, Math.min(bounds.left, viewportWidth - width - 16));
        const availableHeight = Math.max(1, viewportHeight - 32);
        const panelHeight = Math.min(chapterMenu.scrollHeight || 0, availableHeight);
        let top = bounds.bottom + 8;
        if (top + panelHeight > viewportHeight - 16) top = bounds.top - panelHeight - 8;
        top = Math.max(16, Math.min(top, viewportHeight - panelHeight - 16));
        chapterMenu.style.setProperty("--submenu-left", left + "px");
        chapterMenu.style.setProperty("--submenu-top", top + "px");
        chapterMenu.style.setProperty("--submenu-width", width + "px");
        chapterMenu.style.setProperty("--submenu-max-height", availableHeight + "px");
      };
      positionChapterMenu();
      chapterMenu.__positionHandler = positionChapterMenu;
      window.addEventListener("resize", positionChapterMenu);
      window.addEventListener("scroll", positionChapterMenu, true);
      window.visualViewport?.addEventListener("resize", positionChapterMenu);
      window.visualViewport?.addEventListener("scroll", positionChapterMenu);
      const triggerBounds = chapterTrigger.getBoundingClientRect();
      const menuLeft = parseFloat(chapterMenu.style.getPropertyValue("--submenu-left")) || 16;
      const menuWidth = parseFloat(chapterMenu.style.getPropertyValue("--submenu-width")) || 360;
      chapterMenu.style.setProperty("--submenu-origin-x", Math.max(0, Math.min(menuWidth, triggerBounds.left + triggerBounds.width / 2 - menuLeft)) + "px");
      chapterMenu.style.setProperty("--submenu-origin-y", "0px");
      chapterTrigger.setAttribute("aria-expanded", "true");
      // Apply the open state synchronously so closeMenus' pending hide timer
      // can see the menu is open and cannot hide it after this click.
      chapterMenu.classList.add("is-open");
    });

    const generalButton = document.createElement("button");
    generalButton.type = "button";
    generalButton.className = "dictionary-filter-all" + (selectedChapterId === "general" ? " is-active" : "");
    generalButton.textContent = "كلمات عامة";
    generalButton.setAttribute("aria-pressed", String(selectedChapterId === "general"));
    generalButton.addEventListener("click", () => openDictionaryPage("general"));
    filterBar.append(allWordsButton, generalButton, chapterTrigger);
    page.appendChild(chapterMenu);
    page.appendChild(filterBar);
    const visibleChapters = (selectedChapterId === "all"
      ? chapters
      : chapters.filter((chapter) => String(chapter.id) === String(selectedChapterId)))
      .map((chapter) => ({
        ...chapter,
        words: (chapter.words || []).map((entry) => ({
          ...entry,
          meanings: (entry.meanings || []).map((meaning) => ({ ...meaning, examples: Array.isArray(meaning.examples) ? meaning.examples.map((example) => ({ ...example })) : meaning.examples })),
          examples: Array.isArray(entry.examples) ? entry.examples.map((example) => ({ ...example })) : entry.examples,
          chapterIds: Array.isArray(entry.chapterIds) ? [...entry.chapterIds] : entry.chapterIds,
          similarWords: Array.isArray(entry.similarWords) ? [...entry.similarWords] : entry.similarWords
        }))
      }));
    if (selectedChapterId === "all") {
      const seenWords = new Map();
      visibleChapters.forEach((chapter) => {
        chapter.words = chapter.words.filter((entry) => {
          const key = String(entry.word || "").trim().toLocaleLowerCase("de").replace(/\s+/g, " ");
          if (!key) return true;
          if (!seenWords.has(key)) {
            entry.chapterIds = Array.from(new Set([...(entry.chapterIds || []), chapter.id]));
            seenWords.set(key, entry);
            return true;
          }
          const first = seenWords.get(key);
          first.chapterIds = Array.from(new Set([...(first.chapterIds || []), ...(entry.chapterIds || []), chapter.id]));
          first.isGeneral = !!(first.isGeneral || entry.isGeneral);
          const meaningKey = (item) => String(item.de || "").trim().toLocaleLowerCase("de") + "|" + String(item.ar || "").trim();
          (entry.meanings || []).forEach((meaning) => {
            const key = meaningKey(meaning);
            const existingMeaning = (first.meanings || []).find((item) => meaningKey(item) === key);
            if (!existingMeaning) {
              first.meanings.push({ ...meaning });
              return;
            }
            const examples = [];
            const collect = (item) => {
              if (item.exampleDe || item.exampleAr) examples.push({ de: item.exampleDe || "", ar: item.exampleAr || "" });
              if (item.example && (item.example.de || item.example.ar)) examples.push(item.example);
              if (Array.isArray(item.examples)) examples.push(...item.examples);
            };
            collect(existingMeaning);
            collect(meaning);
            const mergedExamples = [];
            examples.forEach((example) => {
              const exampleKey = String(example.de || "").trim().toLocaleLowerCase("de") + "|" + String(example.ar || "").trim();
              if (!mergedExamples.some((item) => String(item.de || "").trim().toLocaleLowerCase("de") + "|" + String(item.ar || "").trim() === exampleKey)) mergedExamples.push({ de: example.de || "", ar: example.ar || "" });
            });
            delete existingMeaning.exampleDe;
            delete existingMeaning.exampleAr;
            delete existingMeaning.example;
            if (mergedExamples.length) existingMeaning.examples = mergedExamples;
          });
          const mergeUnique = (target, incoming, keyOf) => {
            const result = Array.isArray(target) ? target : [];
            (incoming || []).forEach((item) => {
              const itemKey = keyOf(item);
              if (!result.some((existing) => keyOf(existing) === itemKey)) result.push(item);
            });
            return result;
          };
          first.examples = mergeUnique(first.examples, entry.examples, (item) => String(item.de || "").trim().toLocaleLowerCase("de") + "|" + String(item.ar || "").trim());
          first.similarWords = Array.from(new Set([...(first.similarWords || []), ...(entry.similarWords || [])]));
          return false;
        });
      });
    }

    if (!visibleChapters.length) {
      const emptyState = document.createElement("div");
      emptyState.className = "dictionary-empty-state";
      emptyState.textContent = "Für dieses Niveau wurden noch keine Wörter hinzugefügt.";
      page.appendChild(emptyState);
    } else {
      visibleChapters.forEach((chapter, chapterIndex) => {
        const source = typeof getChapters === "function" ? getChapters().find((item) => item.id === chapter.id) : null;
        const section = document.createElement("section");
        section.className = "dictionary-chapter-section rounded-2xl p-4 sm:p-5 space-y-3";
        section.style.setProperty("--dictionary-chapter-index", String(chapterIndex % 4));
        const chapterTitle = document.createElement("h2");
        chapterTitle.className = "dictionary-chapter-title font-extrabold text-base sm:text-lg";
        chapterTitle.textContent = chapter.title || (source && source.titleDe) || chapter.id.toUpperCase();
        section.appendChild(chapterTitle);

        const wordsHeading = document.createElement("h3");
        wordsHeading.className = "dictionary-section-label dictionary-section-label-meanings";
        wordsHeading.textContent = "Mehrere Bedeutungen • معاني متعددة";
        section.appendChild(wordsHeading);
        const grid = document.createElement("div");
        grid.className = "grid grid-cols-1 sm:grid-cols-2 gap-3";
        (chapter.words || []).forEach((entry, wordIndex) => {
          const card = document.createElement("article");
          card.className = "dictionary-word-card rounded-xl p-3.5";
          card.style.setProperty("--dictionary-word-index", String(wordIndex % 6));
          const word = document.createElement("h3");
          word.className = "dictionary-word-term font-extrabold text-base";
          word.lang = "de"; word.dir = "ltr"; word.textContent = entry.word || "";
          card.appendChild(word);
          if (entry.isGeneral || (entry.chapterIds || []).length) {
            const linked = document.createElement("p");
            linked.className = "text-[11px] text-slate-500 dark:text-slate-400 mt-1";
            const labels = (entry.chapterIds || []).map((id) => {
              const linkedChapter = chapters.find((item) => item.id === id);
              return linkedChapter ? (linkedChapter.code || linkedChapter.id.toUpperCase()) : id.toUpperCase();
            });
            linked.textContent = (entry.isGeneral ? "عام" : "") + (entry.isGeneral && labels.length ? " • " : "") + labels.join("، ");
            card.appendChild(linked);
          }
          const list = document.createElement("ol");
          list.className = "dictionary-meanings-list mt-2 space-y-2";
          (entry.meanings || []).forEach((meaning, index) => {
            const item = document.createElement("li");
            item.className = "dictionary-meaning-item";
            const german = document.createElement("p");
            german.className = "dictionary-meaning-de";
            german.lang = "de"; german.dir = "ltr";
            german.textContent = (index + 1) + ". " + (meaning.de || "");
            const arabic = document.createElement("p");
            arabic.className = "dictionary-meaning-ar mt-0.5";
            arabic.lang = "ar"; arabic.dir = "rtl";
            arabic.textContent = meaning.ar || "";
            item.append(german, arabic);

            const examples = [];
            if (meaning.exampleDe || meaning.exampleAr) examples.push({ de: meaning.exampleDe || "", ar: meaning.exampleAr || "" });
            if (meaning.example && (meaning.example.de || meaning.example.ar)) examples.push(meaning.example);
            if (Array.isArray(meaning.examples)) examples.push(...meaning.examples);
            examples.forEach((example) => {
              const exampleBox = document.createElement("div");
              exampleBox.className = "dictionary-meaning-example";
              const exampleLabel = document.createElement("span");
              exampleLabel.className = "dictionary-example-label";
              exampleLabel.textContent = "Beispiel • مثال";
              const exampleDe = document.createElement("p");
              exampleDe.className = "dictionary-example-de";
              exampleDe.lang = "de"; exampleDe.dir = "ltr";
              exampleDe.textContent = example.de || "";
              exampleBox.append(exampleLabel, exampleDe);
              if (example.ar) {
                const exampleAr = document.createElement("p");
                exampleAr.className = "dictionary-example-ar";
                exampleAr.lang = "ar"; exampleAr.dir = "rtl";
                exampleAr.textContent = example.ar;
                exampleBox.appendChild(exampleAr);
              }
              item.appendChild(exampleBox);
            });
            list.appendChild(item);
          });
          card.appendChild(list);
          if (Array.isArray(entry.examples) && entry.examples.length) {
            const extraExamples = document.createElement("div");
            extraExamples.className = "dictionary-extra-examples mt-3 space-y-2";
            const extraLabel = document.createElement("p");
            extraLabel.className = "dictionary-example-label";
            extraLabel.textContent = "Weitere Beispiele • أمثلة إضافية";
            extraExamples.appendChild(extraLabel);
            entry.examples.forEach((example) => {
              const exampleBox = document.createElement("div");
              exampleBox.className = "dictionary-meaning-example";
              const exampleDe = document.createElement("p");
              exampleDe.className = "dictionary-example-de";
              exampleDe.lang = "de"; exampleDe.dir = "ltr";
              exampleDe.textContent = example.de || "";
              exampleBox.appendChild(exampleDe);
              if (example.ar) {
                const exampleAr = document.createElement("p");
                exampleAr.className = "dictionary-example-ar";
                exampleAr.lang = "ar"; exampleAr.dir = "rtl";
                exampleAr.textContent = example.ar;
                exampleBox.appendChild(exampleAr);
              }
              extraExamples.appendChild(exampleBox);
            });
            card.appendChild(extraExamples);
          }
          if (Array.isArray(entry.similarWords) && entry.similarWords.length) {
            const similarSection = document.createElement("div");
            similarSection.className = "mt-3";
            const similarLabel = document.createElement("p");
            similarLabel.className = "dictionary-example-label";
            similarLabel.textContent = "Ähnliche Wörter • كلمات ألمانية مشابهة";
            const similarTerms = document.createElement("div");
            similarTerms.className = "dictionary-synonym-terms mt-1";
            entry.similarWords.forEach((term) => {
              const chip = document.createElement("span");
              chip.className = "dictionary-synonym-chip";
              chip.lang = "de"; chip.dir = "ltr"; chip.textContent = term;
              similarTerms.appendChild(chip);
            });
            similarSection.append(similarLabel, similarTerms);
            card.appendChild(similarSection);
          }
          (entry.examples || []).forEach((example) => {
            const exampleBox = document.createElement("div");
            exampleBox.className = "dictionary-meaning-example dictionary-word-example";
            const label = document.createElement("span");
            label.className = "dictionary-example-label";
            label.textContent = "Weitere Beispiele • أمثلة إضافية";
            const de = document.createElement("p");
            de.className = "dictionary-example-de"; de.lang = "de"; de.dir = "ltr"; de.textContent = example.de || "";
            exampleBox.append(label, de);
            if (example.ar) {
              const ar = document.createElement("p");
              ar.className = "dictionary-example-ar"; ar.lang = "ar"; ar.dir = "rtl"; ar.textContent = example.ar;
              exampleBox.appendChild(ar);
            }
            card.appendChild(exampleBox);
          });
          grid.appendChild(card);
        });
        section.appendChild(grid);

        const groups = chapter.synonymGroups || [];
        if (groups.length) {
          const synonymHeading = document.createElement("h3");
          synonymHeading.className = "dictionary-section-label dictionary-section-label-synonyms";
          synonymHeading.textContent = "Synonyme & ähnliche Bedeutungen • كلمات مترادفة أو متقاربة";
          section.appendChild(synonymHeading);
          const synonymGrid = document.createElement("div");
          synonymGrid.className = "grid grid-cols-1 sm:grid-cols-2 gap-3";
          groups.forEach((group, groupIndex) => {
            const card = document.createElement("article");
            card.className = "dictionary-synonym-card rounded-xl p-3.5";
            card.style.setProperty("--dictionary-word-index", String(groupIndex % 4));
            const terms = document.createElement("div");
            terms.className = "dictionary-synonym-terms";
            (group.words || []).forEach((term) => {
              const chip = document.createElement("span");
              chip.className = "dictionary-synonym-chip";
              chip.lang = "de"; chip.dir = "ltr"; chip.textContent = term;
              terms.appendChild(chip);
            });
            card.appendChild(terms);
            if (group.meaning) {
              const meaning = document.createElement("p");
              meaning.className = "dictionary-meaning-de mt-2";
              meaning.lang = "de"; meaning.dir = "ltr"; meaning.textContent = group.meaning;
              card.appendChild(meaning);
            }
            if (group.ar) {
              const arabic = document.createElement("p");
              arabic.className = "dictionary-meaning-ar mt-0.5";
              arabic.lang = "ar"; arabic.dir = "rtl"; arabic.textContent = group.ar;
              card.appendChild(arabic);
            }
            const differences = group.differences || group.difference || group.distinctions;
            const differenceItems = Array.isArray(differences) ? differences : differences ? [differences] : [];
            if (differenceItems.length) {
              const diffBox = document.createElement("div");
              diffBox.className = "dictionary-synonym-differences";
              const diffTitle = document.createElement("span");
              diffTitle.className = "dictionary-difference-label";
              diffTitle.textContent = "Unterschiede • الفروق";
              diffBox.appendChild(diffTitle);
              differenceItems.forEach((difference) => {
                const row = document.createElement("p");
                row.className = "dictionary-difference-text";
                if (typeof difference === "string") row.textContent = difference;
                else row.textContent = [difference.word || difference.term || "", difference.de || difference.difference || difference.meaning || "", difference.ar || ""].filter(Boolean).join(" — ");
                diffBox.appendChild(row);
              });
              card.appendChild(diffBox);
            }
            (group.examples || []).forEach((example) => {
              const exampleBox = document.createElement("div");
              exampleBox.className = "dictionary-meaning-example";
              const label = document.createElement("span");
              label.className = "dictionary-example-label";
              label.textContent = "Beispiel • مثال";
              const de = document.createElement("p");
              de.className = "dictionary-example-de"; de.lang = "de"; de.dir = "ltr"; de.textContent = example.de || "";
              exampleBox.append(label, de);
              if (example.ar) {
                const ar = document.createElement("p");
                ar.className = "dictionary-example-ar"; ar.lang = "ar"; ar.dir = "rtl"; ar.textContent = example.ar;
                exampleBox.appendChild(ar);
              }
              card.appendChild(exampleBox);
            });
            synonymGrid.appendChild(card);
          });
          section.appendChild(synonymGrid);
        }
        page.appendChild(section);
      });
    }
    viewport.replaceChildren(page);
    closeMenus();
    if (typeof closeGuestSidebar === "function") closeGuestSidebar();
    const scroller = $("mainContentArea");
    if (scroller) scroller.scrollTop = 0;
  }
  window.openDictionaryPage = openDictionaryPage;

  function buildDesktopNav() {
    const sidebar = $("sidebarNav");
    if (!sidebar || $("redesignSidebarNav")) return;
    const nav = document.createElement("nav");
    nav.id = "redesignSidebarNav";
    nav.setAttribute("aria-label", "Hauptnavigation");
    nav.innerHTML = '<span class="redesign-nav-label">Navigation</span>';
    nav.appendChild(navButton("Startseite", "fa-house", () => go("home")));
    nav.appendChild(expandableNavItem("Lektionen", "fa-book-open", () => go("book"), buildLessonIndex, "desktopLessons"));
    nav.appendChild(expandableNavItem("Übungen", "fa-clipboard-check", () => {
      if (typeof window.renderExamIndexPage === "function") window.renderExamIndexPage();
      closeMenus();
    }, buildExamIndex, "desktopExams"));
    nav.appendChild(navButton("Shortcuts", "fa-bolt", () => go("shortcuts")));
    nav.appendChild(navButton("Wörterbuch", "fa-book-atlas", () => go("dictionary")));
    nav.appendChild(navButton("Dialoge", "fa-message", () => go("dialogues")));
    nav.appendChild(navButton("Redemittel", "fa-comments", () => go("appendix")));
    nav.appendChild(navButton("Fortschritt", "fa-chart-line", () => go("progress")));
    const account = $("sidebarAccountActions");
    if (account) sidebar.insertBefore(nav, account);
    else sidebar.insertBefore(nav, sidebar.firstChild);
  }

  function buildMobileDock() {
    if ($("redesignMobileDock")) return;
    const dock = document.createElement("nav");
    dock.id = "redesignMobileDock";
    dock.setAttribute("aria-label", "Hauptnavigation");
    dock.innerHTML = [
      '<button class="dock-action" id="dockRedemittelBtn" type="button" title="Redemittel" aria-label="Redemittel"><i class="fa-solid fa-comments"></i></button>',
      '<button class="dock-action" id="dockDialoguesBtn" type="button" title="Dialoge" aria-label="Dialoge"><i class="fa-solid fa-message"></i></button>',
      '<button class="dock-action" id="dockShortcutsBtn" type="button" title="Shortcuts" aria-label="Shortcuts"><i class="fa-solid fa-bolt"></i></button>',
      '<button class="dock-action dock-home-action" id="dockHomeBtn" type="button" title="Startseite" aria-label="Startseite"><i class="fa-solid fa-house"></i></button>',
      '<button class="dock-action" id="dockLessonsBtn" type="button" title="Lektionen" aria-label="Lektionen"><i class="fa-solid fa-book-open"></i></button>',
      '<button class="dock-action" id="dockExamsBtn" type="button" title="Prüfungen" aria-label="Prüfungen"><i class="fa-solid fa-clipboard-check"></i></button>',
      '<button class="dock-action" id="dockProgressBtn" type="button" title="Fortschritt" aria-label="Fortschritt"><i class="fa-solid fa-chart-line"></i></button>'
    ].join("");
    document.body.appendChild(dock);

    const menu = document.createElement("div");
    menu.id = "redesignMobileMenu";
    menu.setAttribute("role", "menu");
    const addMobileHeading = (label, icon) => {
      const heading = document.createElement("div");
      heading.className = "redesign-mobile-group-title";
      heading.innerHTML = '<i class="fa-solid ' + icon + '" aria-hidden="true"></i><span>' + label + '</span>';
      menu.appendChild(heading);
    };

    document.body.appendChild(menu);

    function openDockIndex(kind) {
      menu.replaceChildren();
      const isLessons = kind === "lessons";
      addMobileHeading(isLessons ? "Lektionen" : "Prüfungen", isLessons ? "fa-book-open" : "fa-clipboard-check");
      getChapters().forEach((chapter) => {
        const count = typeof quizBank !== "undefined" && Array.isArray(quizBank[chapter.id])
          ? quizBank[chapter.id].length : 0;
        menu.appendChild(makeIndexButton(
          chapter.code + " · " + chapterTitle(chapter),
          isLessons ? "Lektion öffnen" : count + " Fragen",
          isLessons ? "fa-book-open" : "fa-clipboard-check",
          () => {
            if (isLessons && typeof window.selectChapter === "function") window.selectChapter(chapter.id);
            if (!isLessons && typeof window.selectQuizChapter === "function") window.selectQuizChapter(chapter.id);
            closeMenus();
            closeGuestSidebar();
          },
          "redesign-mobile-direct-link"
        ));
      });
      if (!menu.children.length) {
        const empty = document.createElement("p");
        empty.className = "redesign-index-empty";
        empty.textContent = "Noch keine Kapitel vorhanden";
        menu.appendChild(empty);
      }
      menu.classList.add("menu-open");
      document.body.classList.add("dock-menu-open");
      dock.classList.remove("dock-hidden");
    }

    $("dockHomeBtn").addEventListener("click", () => go("home"));
    $("dockProgressBtn").addEventListener("click", () => go("progress"));
    $("dockRedemittelBtn").addEventListener("click", () => go("appendix"));
    $("dockDialoguesBtn").addEventListener("click", () => go("dialogues"));
    $("dockShortcutsBtn").addEventListener("click", () => go("shortcuts"));
    $("dockLessonsBtn").addEventListener("click", () => openDockIndex("lessons"));
    $("dockExamsBtn").addEventListener("click", () => openDockIndex("exams"));
    document.addEventListener("click", (event) => {
      if (!menu.contains(event.target) && !dock.contains(event.target)) closeMenus();
    });

    const scroller = $("mainContentArea");
    if (scroller) {
      let last = scroller.scrollTop;
      scroller.addEventListener("scroll", () => {
        if (!isMobile() || document.body.classList.contains("dock-menu-open")) return;
        const current = scroller.scrollTop;
        const delta = current - last;
        if (current < 30 || (delta > 5 && current > 70)) dock.classList.remove("dock-hidden");
        else if (delta < -3 && current > 30) dock.classList.add("dock-hidden");
        last = current;
      }, { passive: true });
    }
  }

  // Login and admin actions live only inside the sidebar account area.
  // Do not inject a second login button into the home page.
  function removeHomeLoginButton() {
    const old = $("homeLoginBtn");
    if (old) old.remove();
  }

  function installThemeTransition() {
    const original = window.toggleDarkMode;
    if (typeof original !== "function" || original.__spektrumTransition) return;

    const wrapped = function () {
      const root = document.documentElement;
      const themeButton =
        document.querySelector('header.no-print button[onclick="toggleDarkMode()"]') ||
        (document.activeElement && document.activeElement.closest
          ? document.activeElement.closest("button")
          : null);
      const rect = themeButton ? themeButton.getBoundingClientRect() : null;
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const radius = Math.ceil(Math.max(
        Math.hypot(x, y),
        Math.hypot(window.innerWidth - x, y),
        Math.hypot(x, window.innerHeight - y),
        Math.hypot(window.innerWidth - x, window.innerHeight - y)
      )) + 2;

      root.style.setProperty("--theme-x", x + "px");
      root.style.setProperty("--theme-y", y + "px");
      root.style.setProperty("--theme-radius", radius + "px");

      // Native View Transitions animate the new theme as a circle expanding
      // from the actual theme button. Browsers without the API use the
      // coordinated CSS color transitions as a graceful fallback.
      if (typeof document.startViewTransition === "function" &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        try {
          document.startViewTransition(() => {
            original();
            updateThemeIcons();
          });
          return;
        } catch (error) {
          console.warn("Theme reveal fallback:", error);
        }
      }

      original();
      updateThemeIcons();
    };
    wrapped.__spektrumTransition = true;
    window.toggleDarkMode = wrapped;
  }

  function addExamIndex() {
    window.renderExamIndexPage = function () {
      const viewport = $("contentViewport");
      if (!viewport) return;
      const chapters = Array.isArray(bookData) ? bookData : [];
      const quizData = typeof quizBank !== "undefined" ? quizBank : {};
      const totalQuestions = chapters.reduce((sum, chapter) => {
        const list = quizData[chapter.id];
        return sum + (Array.isArray(list) ? list.length : 0);
      }, 0);
      const section = document.createElement("section");
      section.className = "exam-index-page space-y-5";
      const heading = document.createElement("header");
      heading.className = "exam-index-header rounded-2xl p-5 sm:p-6 shadow-sm";
      const eyebrow = document.createElement("span");
      eyebrow.className = "exam-index-eyebrow text-xs font-extrabold uppercase tracking-wider";
      eyebrow.textContent = "Prüfung";
      const title = document.createElement("h1");
      title.className = "text-2xl font-extrabold mt-2";
      title.textContent = "Wähle eine Prüfung";
      const description = document.createElement("p");
      description.className = "text-sm mt-1";
      description.textContent = "اختر امتحان درس محدد أو أحد النماذج الشاملة.";
      heading.append(eyebrow, title, description);
      section.appendChild(heading);

      const createExamCard = (label, detail, count, examKey, icon, extraClass = "") => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "exam-index-card " + extraClass;
        const iconNode = document.createElement("span");
        iconNode.className = "exam-index-card-icon";
        iconNode.innerHTML = '<i class="fa-solid ' + icon + '" aria-hidden="true"></i>';
        const titleWrap = document.createElement("span");
        titleWrap.className = "exam-index-card-copy";
        const cardTitle = document.createElement("strong");
        cardTitle.className = "block text-sm font-extrabold";
        cardTitle.textContent = label;
        const sub = document.createElement("span");
        sub.className = "block mt-1 text-xs exam-index-card-detail";
        sub.textContent = detail;
        titleWrap.append(cardTitle, sub);
        const badge = document.createElement("span");
        badge.className = "exam-index-count";
        badge.textContent = typeof count === "string" ? count : count + " Fragen";
        if (examKey === "MODEL_6") {
          sub.dir = "rtl";
          sub.lang = "ar";
          badge.dir = "rtl";
          badge.lang = "ar";
        }
        card.append(iconNode, titleWrap, badge);
        card.addEventListener("click", () => {
          if (typeof window.selectQuizChapter === "function") window.selectQuizChapter(examKey);
        });
        return card;
      };

      const lessonsHeading = document.createElement("h2");
      lessonsHeading.className = "exam-index-section-title";
      lessonsHeading.textContent = "Prüfungen nach Lektion";
      section.appendChild(lessonsHeading);
      const lessonsGrid = document.createElement("div");
      lessonsGrid.className = "exam-index-grid";
      chapters.forEach((chapter) => {
        const list = quizData[chapter.id];
        const count = Array.isArray(list) ? list.length : 0;
        lessonsGrid.appendChild(createExamCard(
          String(chapter.titleDe || chapter.code || "Lektion"),
          "Prüfung für " + String(chapter.code || ""),
          count,
          chapter.id,
          "fa-book-open"
        ));
      });
      section.appendChild(lessonsGrid);

      const modelsHeading = document.createElement("h2");
      modelsHeading.className = "exam-index-section-title";
      modelsHeading.textContent = "Modelltests • النماذج الشاملة";
      section.appendChild(modelsHeading);
      const modelsGrid = document.createElement("div");
      modelsGrid.className = "exam-index-grid exam-index-models-grid";
      for (let modelIndex = 0; modelIndex < 5; modelIndex++) {
        const count = Math.max(0, Math.floor((totalQuestions - 1 - modelIndex) / 5) + 1);
        const modelNumber = modelIndex + 1;
        modelsGrid.appendChild(createExamCard(
          "Modelltest " + modelNumber,
          "Alle Lektionen • Gesamttest",
          count,
          "MODEL_" + modelNumber,
          "fa-award",
          "exam-index-model-card"
        ));
      }
      modelsGrid.appendChild(createExamCard(
        "Modelltest 6",
        "اختر درسين أو أكثر",
        "40 أو 60 سؤالًا",
        "MODEL_6",
        "fa-list-check",
        "exam-index-model-card"
      ));
      section.appendChild(modelsGrid);
      const allGrid = document.createElement("div");
      allGrid.className = "exam-index-all-grid";
      allGrid.appendChild(createExamCard(
        "Alle Fragen (K1–K12)",
        "Gesamte Fragenbank",
        totalQuestions,
        "ALL",
        "fa-layer-group",
        "exam-index-all-card"
      ));
      section.appendChild(allGrid);

      viewport.replaceChildren(section);
      closeMenus();
      closeGuestSidebar();
      const scroller = $("mainContentArea");
      if (scroller) scroller.scrollTop = 0;
    };
  }
  function patchExistingLabels() {
    const login = $("loginBtn");
    if (login) {
      const span = login.querySelector("span");
      if (span) span.textContent = "Anmelden";
      login.title = "Mit Google anmelden";
    }
    const pdf = $("sidebarFooter") && $("sidebarFooter").querySelector("button");
    if (pdf) pdf.innerHTML = '<i class="fa-solid fa-file-pdf"></i> Als PDF speichern';
    const edit = $("penAdminBtn");
    if (edit) edit.title = "Bearbeiten";
    const title = $("siteTitle");
    if (title) title.textContent = (window.SITE_CONFIG && window.SITE_CONFIG.TITLE) || "SPEKTRUM DEUTSCH A2+";
  }



  // Calm page-to-page motion: animate only major navigation changes,
  // never every quiz answer or every keystroke in a form.
  function installPageTransitions() {
    const animateAfter = (fn) => function (...args) {
      const viewport = $("contentViewport");
      if (!viewport || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return fn.apply(this, args);
      }
      viewport.classList.remove("sp-page-enter");
      const result = fn.apply(this, args);
      // Reflow lets the next navigation action replay the same short entrance.
      void viewport.offsetWidth;
      viewport.classList.add("sp-page-enter");
      return result;
    };
    ["switchViewMode", "selectChapter", "selectQuizChapter"].forEach((name) => {
      const original = window[name];
      if (typeof original !== "function" || original.__spektrumMotion) return;
      const wrapped = animateAfter(original);
      wrapped.__spektrumMotion = true;
      window[name] = wrapped;
    });
  }


  function installSearchTransition() {
    const original = window.handleGlobalSearch;
    if (typeof original !== "function" || original.__spektrumSearchMotion) return;
    const wrapped = function (...args) {
      const viewport = $("contentViewport");
      const result = original.apply(this, args);
      if (viewport && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        viewport.classList.remove("sp-search-enter");
        void viewport.offsetWidth;
        viewport.classList.add("sp-search-enter");
      }
      return result;
    };
    wrapped.__spektrumSearchMotion = true;
    window.handleGlobalSearch = wrapped;
  }

  function init() {
    if (document.body.dataset.spektrumRedesign === "ready") return;
    document.body.dataset.spektrumRedesign = "ready";
    document.body.classList.toggle("spektrum-embedded", window.self !== window.top);
    moveAccountControlsToSidebar();
    buildDesktopNav();
    // Close the floating index whenever the user interacts outside it or its triggers.
    document.addEventListener("pointerdown", (event) => {
      const activePopup = document.querySelector(".redesign-section-submenu.is-open");
      if (!activePopup || activePopup.contains(event.target)) return;
      if (event.target.closest(".redesign-section-main, .redesign-nav-arrow, .dictionary-chapter-trigger")) return;
      closeMenus();
    }, true);
    // Mobile navigation reuses the desktop sidebar drawer; no separate bottom dock.
    addExamIndex();
    installThemeTransition();
    installPageTransitions();
    installSearchTransition();
    patchExistingLabels();
    updateThemeIcons();
    removeHomeLoginButton();
    const viewport = $("contentViewport");
    if (viewport && window.MutationObserver) {
      new MutationObserver(removeHomeLoginButton).observe(viewport, { childList: true, subtree: true });
    }

  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
