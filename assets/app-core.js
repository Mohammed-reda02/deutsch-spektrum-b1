      const STORAGE_KEY = SITE_CONFIG.ID + "_BOOK";
      const EDITED_HTML_CHAPS_KEY = SITE_CONFIG.ID + "_HTML";
      const QUIZ_STORAGE_KEY = SITE_CONFIG.ID + "_QUIZ";
      const SHORTCUTS_STORAGE_KEY = SITE_CONFIG.ID + "_SHORTCUTS";
      const INITIAL_SHORTCUTS_BANK = /*SHORTCUTS_START*/ {
        general: [],
      }; /*SHORTCUTS_END*/
      let shortcutsBank = { general: [] };
      let shortcutsTab = "general";
      let shortcutsChapterFilter = "ALL";

      const INITIAL_BOOK_DATA = /*BOOK_START*/ []; /*BOOK_END*/
      const INITIAL_QUIZ_BANK = /*QUIZ_START*/ {}; /*QUIZ_END*/

      let bookData = [];
      let customChapterHTML = {};
      let quizBank = {};
      let currentViewMode = "home";
      let currentChapterId = "k1";
      let isChapterIndexView = true;
      let appendixFilter = "ALL";

      // Persist the authenticated student's current page and reading position.
      const NAV_STATE_KEY = SITE_CONFIG.ID + "_NAVIGATION_STATE";

      // Shareable hash routes work on both Vercel and static GitHub Pages.
      function getSpektrumHashRoute() {
        const raw = String(window.location.hash || "").replace(/^#\/?/, "");
        if (!raw) return null;
        const parts = raw.split("/").filter(Boolean).map((part) => {
          try { return decodeURIComponent(part); } catch (e) { return part; }
        });
        const section = (parts[0] || "").toLowerCase();
        const detail = parts[1] || "";
        if (section === "home") return { view: "home", chapter: null, chapterIndex: true, quizChapter: null };
        if (section === "lessons") return detail
          ? { view: "book", chapter: detail.toLowerCase(), chapterIndex: false, quizChapter: null }
          : { view: "book", chapter: null, chapterIndex: true, quizChapter: null };
        if (section === "exams") {
          const exam = detail.toLowerCase();
          const quizChapter = !exam || exam === "all" ? "ALL"
            : /^model-[1-5]$/.test(exam) ? exam.replace("-", "_").toUpperCase()
            : exam === "model-6" ? (parts[2] ? "MODEL_6:" + parts[2].split(",").join(",") + (parts[3] ? ":" + parts[3] : "") : "MODEL_6")
            : exam;
          return { view: "quiz", chapter: null, chapterIndex: true, quizChapter };
        }
        if (section === "lesetexte") return { view: "lesetexte", chapter: null, chapterIndex: true, quizChapter: null, lesson: parts.slice(1).join("/") };
        const views = {
          dictionary: "dictionary", appendix: "appendix", dialogues: "dialogues",
          shortcuts: "shortcuts", progress: "progress", lesetexte: "lesetexte"
        };
        return views[section]
          ? { view: views[section], chapter: null, chapterIndex: true, quizChapter: null }
          : null;
      }

      function getSpektrumRouteHash(state) {
        const view = state && state.mode || "home";
        if (view === "book") {
          return state.chapterIndex || !state.chapter
            ? "#/lessons"
            : "#/lessons/" + encodeURIComponent(state.chapter);
        }
        if (view === "quiz") {
          const exam = String(state.quizChapter || "ALL");
          if (exam.startsWith("MODEL_6:")) {
            const [ids, count] = exam.slice("MODEL_6:".length).split(":");
            return "#/exams/model-6/" + encodeURIComponent(ids) + (count ? "/" + count : "");
          }
          const segment = exam === "ALL" ? "all"
            : /^MODEL_[1-6]$/.test(exam) ? exam.toLowerCase().replace("_", "-")
            : exam.toLowerCase();
          return "#/exams/" + encodeURIComponent(segment);
        }
        if (view === "lesetexte" && state.lesson) return "#/lesetexte/" + String(state.lesson).split("/").map(encodeURIComponent).join("/");
        const routes = {
          home: "home", dictionary: "dictionary", appendix: "appendix",
          dialogues: "dialogues", shortcuts: "shortcuts", progress: "progress", lesetexte: "lesetexte"
        };
        return "#/" + (routes[view] || "home");
      }

      function saveNavigationState() {
        const scroller = document.getElementById("mainContentArea");
        try {
          localStorage.setItem(
            NAV_STATE_KEY,
            JSON.stringify({
              view: currentViewMode,
              chapter: currentChapterId,
              chapterIndex: !!isChapterIndexView,
              quizChapter: selectedQuizChapter,
              scrollTop: scroller ? scroller.scrollTop : 0,
            }),
          );
        } catch (e) {}
      }

      function restoreNavigationState() {
        let saved = getSpektrumHashRoute();
        if (saved) {
          try {
            const last = JSON.parse(localStorage.getItem(NAV_STATE_KEY) || "null");
            if (last && last.view === saved.view && (saved.view !== "book" || last.chapter === saved.chapter)) saved.scrollTop = last.scrollTop;
          } catch (e) {}
        }
        if (!saved) {
          try {
            saved = JSON.parse(localStorage.getItem(NAV_STATE_KEY) || "null");
          } catch (e) {}
        }
        // The last opened view is authoritative. EXAM_LAST_KEY only tracks the
        // selected exam and must never force navigation back to the quiz page.

        const allowedViews = [
          "home",
          "book",
          "dictionary",
          "appendix",
          "dialogues",
          "quiz",
          "shortcuts",
          "progress",
          "lesetexte",
        ];
        if (!saved || !allowedViews.includes(saved.view)) {
          switchViewMode("home");
          return;
        }

        const chapterExists = (id) =>
          Array.isArray(bookData) &&
          bookData.some((chapter) => String(chapter.id) === String(id));

        currentChapterId = chapterExists(saved.chapter)
          ? saved.chapter
          : bookData[0]?.id || "k1";
        const quizExists = (id) => {
          const value = String(id || "");
          if (value === "ALL" || value === "MODEL_6" || /^MODEL_[1-5]$/.test(value)) return true;
          if (value.startsWith("MODEL_6:")) {
            const [idsValue, countValue] = value.slice("MODEL_6:".length).split(":");
            const ids = (idsValue || "").split(",").filter(Boolean);
            const validCount = !countValue || [10,20,30,40,50,60,70].includes(Number(countValue));
            return ids.length >= 1 && ids.length <= 4 && new Set(ids).size === ids.length && validCount && ids.every(chapterExists);
          }
          return chapterExists(value);
        };
        selectedQuizChapter = quizExists(saved.quizChapter) ? saved.quizChapter : currentChapterId;
        isChapterIndexView = saved.chapterIndex !== false;

        // Model 6 opens its picker when no lesson selection has been saved yet.
        if (saved.view === "quiz" && selectedQuizChapter === "MODEL_6") {
          currentViewMode = "quiz";
          updateModeButtonsUI();
          renderSidebarChapters();
          renderQuizView();
          if (typeof openModel6ChapterPicker === "function") openModel6ChapterPicker();
          return;
        }

        window.SPEKTRUM_PENDING_LESSON = saved.lesson || "";
        switchViewMode(
          saved.view,
          saved.view === "book" && !isChapterIndexView,
          true,
        );

        // If a previously saved route cannot render (for example after an
        // offline update), recover to Home instead of leaving a blank viewport.
        const restoredViewport = document.getElementById("contentViewport");
        // These two can render later, so an empty viewport is expected for them.
        if (!["lesetexte", "dictionary"].includes(saved.view) && (!restoredViewport || !restoredViewport.innerHTML.trim())) {
          currentViewMode = "home";
          switchViewMode("home", false, true);
        }

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const scroller = document.getElementById("mainContentArea");
            if (scroller) {
              scroller.scrollTop = Math.max(0, Number(saved.scrollTop) || 0);
            }
          });
        });
      }
      // Persist the active page and reading position when the tab is hidden or reloaded.
      window.addEventListener("pagehide", saveNavigationState);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") saveNavigationState();
      });

      let isEditMode = false;
      let editingContentTarget = null;

      // Service-worker updates may reload only when no quiz/exam or live edit is active.
      window.SPEKTRUM_CAN_APPLY_PWA_UPDATE = () =>
        currentViewMode !== "quiz" && !isEditMode;

      let selectedQuizChapter = "k1";
      let activeQuizQuestions = [];
      let userQuizAnswers = {};
      let quizFilterWrongOnly = false;

      const deployHost = String(window.location.hostname || "").toLowerCase();
      const previewBranchMatch = deployHost.match(/-git-([a-z0-9-]+)-reda-ae55\.vercel\.app$/);
      const configuredBranch = String(window.SPEKTRUM_DEPLOY_CONFIG?.BRANCH || "").trim();
      const isLocalHost = deployHost === "localhost" || deployHost === "127.0.0.1";
      const isHashedPreview = /-[a-z0-9]{8,}-reda-ae55\.vercel\.app$/.test(deployHost) && !previewBranchMatch;
      const resolvedGitBranch = configuredBranch || previewBranchMatch?.[1] || (isHashedPreview ? "" : "main");
      const isResolvedGitBranchExplicit = Boolean(configuredBranch || previewBranchMatch || isLocalHost);
      const GH_CONFIG = {
        OWNER: "Mohammed-reda02",
        REPO: "deutsch-spektrum-b1",
        BRANCH: resolvedGitBranch || null,
      };
      
      // Public runtime identity for the branch-aware update checker.
      window.SPEKTRUM_UPDATE_CONFIG = {
        OWNER: GH_CONFIG.OWNER,
        REPO: GH_CONFIG.REPO,
        BRANCH: GH_CONFIG.BRANCH,
      };

      const GH_META = {
        book: {},
        bookArrayPath: null,
        quiz: {},
        quizAllPath: null,
        shortcuts: {},
        shortcutsAllPath: null,
        shas: {},
        originals: {},
        lessonIndex: null,
      };

      function ghFormatChapterPayload(ch) {
        const obj = { ...ch };
        if (customChapterHTML[ch.id]) obj.customHtml = customChapterHTML[ch.id];
        else delete obj.customHtml;
        return obj;
      }

      function normalizeQuizQuestionList(chId, questions) {
        const lessonId = String(chId || "").toLowerCase();
        return (Array.isArray(questions) ? questions : []).map((question) =>
          question && typeof question === "object" ? { ...question, lessonId } : question
        );
      }

      function ghFormatQuizPayload(chId) {
        const list = normalizeQuizQuestionList(chId, quizBank[chId] || []);
        const meta = GH_META.quiz[chId];
        if (meta && meta.format === "object_questions") {
          return {
            ...(meta.extra || {}),
            id: meta.origId || chId,
            questions: list,
          };
        }
        if (meta && meta.format === "map") {
          return { [meta.origKey || chId]: list };
        }
        return list;
      }

      const GH_CACHE_KEY = SITE_CONFIG.ID + "_GH_FAST_CACHE";

      function hydrateFromCache() {
        try {
          const raw = localStorage.getItem(GH_CACHE_KEY);
          if (!raw) return false;
          const cache = JSON.parse(raw);
          if (
            !cache ||
            !Array.isArray(cache.bookData) ||
            cache.bookData.length === 0
          )
            return false;
          bookData = cache.bookData;
          quizBank = cache.quizBank || {};
          shortcutsBank = cache.shortcutsBank || { general: [] };
          if (!Array.isArray(shortcutsBank.general)) shortcutsBank.general = [];
          customChapterHTML = cache.customChapterHTML || {};
          if (cache.meta) Object.assign(GH_META, cache.meta);
          return true;
        } catch (e) {
          return false;
        }
      }

      async function loadBookData() {
        const encodePath = (p) =>
          p.split("/").map(encodeURIComponent).join("/");
        const extractChapId = (filename) => {
          const m = filename.match(/k\s*(\d+)/i);
          return m ? "k" + parseInt(m[1], 10) : null;
        };
        const sortChapters = (arr) => {
          arr.sort((a, b) => {
            const na = parseInt((a.id || "").replace(/\D/g, ""), 10) || 999;
            const nb = parseInt((b.id || "").replace(/\D/g, ""), 10) || 999;
            return na - nb;
          });
        };

        async function fetchDirectJson(path) {
          const localUrl = `./${encodePath(path)}`;
          const branchUrl = GH_CONFIG.BRANCH
            ? `https://raw.githubusercontent.com/${GH_CONFIG.OWNER}/${GH_CONFIG.REPO}/${GH_CONFIG.BRANCH}/${encodePath(path)}`
            : null;
          // Local development must read the same branch as the deployed student
          // site. Prefer the canonical branch payload before any stale local copy.
          const urls = isLocalHost && branchUrl
            ? [branchUrl, localUrl]
            : [localUrl, ...(branchUrl ? [branchUrl] : [])];
          for (const u of urls) {
            try {
              // Revalidate cached files instead of forcing a unique URL on every load.
              const r = await fetch(u, { cache: "no-cache" });
              if (!r.ok) continue;
              return await r.json();
            } catch (e) {
              console.error("Error loading/parsing", path, e);
            }
          }
          try {
            const offlineValue = window.SPEKTRUM_OFFLINE_CONTENT &&
              await window.SPEKTRUM_OFFLINE_CONTENT.get(path);
            if (offlineValue !== null && offlineValue !== undefined) return offlineValue;
          } catch (e) {}
          return null;
        }

        // Keep the currently displayed cache intact while network requests are pending.
        // Replace it only after all primary payloads have been fetched.
        // 1. تحميل الدروس مباشرةً من data/book/Kapitel.json
        const bookPath = "data/book/Kapitel.json";
        const quizPath = "data/quiz/Fragen.json";
        const shortcutsPath = "data/shortcuts/shortcuts.json";
        const dictionaryPath = "data/dictionary/additions.json";
        // These independent payloads load concurrently to reduce startup wait.
        let [bookJson, quizJson, directSc, dictionaryJson, lessonIndexJson] = await Promise.all([
          fetchDirectJson(bookPath),
          fetchDirectJson(quizPath),
          fetchDirectJson(shortcutsPath),
          fetchDirectJson(dictionaryPath),
          fetchDirectJson("data/book/index.json"),
        ]);
        // Prefer the manifest-backed lesson files. Keep the legacy aggregate
        // payloads as an all-or-nothing fallback during the migration.
        let manifestSnapshotReady = false;
        if (lessonIndexJson && lessonIndexJson.type === "spektrum-book-index" &&
            Array.isArray(lessonIndexJson.lessons) && lessonIndexJson.lessons.length > 0) {
          const orderedEntries = [...lessonIndexJson.lessons].sort((a, b) => Number(a.order) - Number(b.order));
          const seenIds = new Set(), loadedEntries = [];
          let validManifest = true;
          for (let offset = 0; offset < orderedEntries.length; offset += 3) {
            const results = await Promise.all(orderedEntries.slice(offset, offset + 3).map(async (entry) => {
              const id = String(entry.id || "").toLowerCase();
              if (!id || seenIds.has(id) || !entry.contentPath || !entry.questionsPath) { validManifest = false; return null; }
              seenIds.add(id);
              const [lesson, questionFile] = await Promise.all([fetchDirectJson(entry.contentPath), fetchDirectJson(entry.questionsPath)]);
              if (!lesson || lesson.type !== "spektrum-lesson" || String(lesson.id).toLowerCase() !== id ||
                  !questionFile || questionFile.type !== "spektrum-questions" ||
                  String(questionFile.lessonId).toLowerCase() !== id || !Array.isArray(questionFile.questions)) {
                validManifest = false; return null;
              }
              const questionsValid = questionFile.questions.every((question) =>
                question && (question.q || question.question) && Array.isArray(question.options) &&
                question.options.length >= 2 && Number.isInteger(Number(question.correct)) &&
                Number(question.correct) >= 0 && Number(question.correct) < question.options.length);
              if (!questionsValid) { validManifest = false; return null; }
              return { entry, lesson, questionFile };
            }));
            loadedEntries.push(...results);
          }
          if (validManifest && loadedEntries.length === orderedEntries.length) {
            bookJson = loadedEntries.map(({ lesson }) => lesson);
            quizJson = Object.fromEntries(loadedEntries.map(({ entry, questionFile }) =>
              [String(entry.id).toLowerCase(), questionFile.questions]));
            manifestSnapshotReady = true;
          } else console.warn("Manifest lesson snapshot incomplete; falling back to legacy aggregate content.");
        }
        if (lessonIndexJson && Array.isArray(lessonIndexJson.lessons)) GH_META.lessonIndex = lessonIndexJson;

        // Never replace a valid cached snapshot with an empty/failed response.
        if (!bookJson || (Array.isArray(bookJson) && bookJson.length === 0)) {
          return false;
        }

        // Start a clean network snapshot only after requests finish, so cached
        // content remains visible throughout background refresh.
        bookData = [];
        quizBank = {};
        shortcutsBank = { general: [] };
        customChapterHTML = {};
        GH_META.book = {};
        GH_META.bookArrayPath = null;
        GH_META.quiz = {};
        GH_META.quizAllPath = null;
        GH_META.shortcuts = {};
        GH_META.shortcutsAllPath = null;
        GH_META.shas = {};
        GH_META.originals = {};
        if (manifestSnapshotReady && lessonIndexJson) {
          GH_META.lessonIndex = lessonIndexJson;
          GH_META.originals["data/book/index.json"] = JSON.stringify(lessonIndexJson, null, 2);
          for (const entry of lessonIndexJson.lessons) {
            const lesson = bookJson.find((item) => String(item.id).toLowerCase() === String(entry.id).toLowerCase());
            const questions = quizJson[String(entry.id).toLowerCase()] || [];
            if (lesson) GH_META.originals[entry.contentPath] = JSON.stringify(lesson, null, 2);
            GH_META.originals[entry.questionsPath] = JSON.stringify({
              schemaVersion: 1, type: "spektrum-questions", lessonId: entry.id, questions
            }, null, 2);
          }
        }

        if (bookJson) {
          const isArr = Array.isArray(bookJson);
          if (isArr) GH_META.bookArrayPath = bookPath;
          const items = isArr ? bookJson : [bookJson];
          items.forEach((item, idx) => {
            if (!item || typeof item !== "object") return;
            const chapId = (item.id || `k${idx + 1}`).toLowerCase();
            const chapNum = parseInt(chapId.replace(/\D/g, ""), 10) || idx + 1;
            // The branch-local book index is the canonical source for chapter
            // identity and course-overview metadata. Lesson files own lesson content.
            const manifestEntry = manifestSnapshotReady && lessonIndexJson
              ? lessonIndexJson.lessons.find((entry) => String(entry.id).toLowerCase() === chapId)
              : null;
            const newChap = {
              id: chapId,
              code: manifestEntry?.code || item.code || `K${chapNum}`,
              titleDe: manifestEntry?.titleDe || item.titleDe || `Kapitel ${chapNum}`,
              titleAr: manifestEntry?.titleAr || item.titleAr || "",
              curriculumTopics: manifestEntry?.curriculumTopics || item.curriculumTopics || "",
              page: manifestEntry?.page ?? item.page,
              introAr: item.introAr || "",
              rules: Array.isArray(item.rules) ? item.rules : [],
              dialogues: Array.isArray(item.dialogues) ? item.dialogues : [],
              structures: Array.isArray(item.structures) ? item.structures : [],
            };
            if (item.customHtml) customChapterHTML[chapId] = item.customHtml;
            const existingIdx = bookData.findIndex((c) => c.id === chapId);
            if (existingIdx > -1) bookData[existingIdx] = newChap;
            else bookData.push(newChap);

            const incomingQ = item.questions || item.quiz || [];
            if (Array.isArray(incomingQ) && incomingQ.length > 0) {
              if (!quizBank[chapId]) quizBank[chapId] = [];
              quizBank[chapId].push(...normalizeQuizQuestionList(chapId, incomingQ));
            }
          });
          sortChapters(bookData);
          if (GH_META.bookArrayPath) {
            GH_META.originals[GH_META.bookArrayPath] = JSON.stringify(
              bookData.map(ghFormatChapterPayload),
              null,
              2,
            );
          }
        }

        // 2. تحميل الأسئلة مباشرةً من data/quiz/Fragen.json
        if (quizJson) {
          GH_META.quizAllPath = quizPath;
          const ingestQuizObj = (obj) => {
            if (!obj || typeof obj !== "object") return;
            if (Array.isArray(obj.questions)) {
              const targetId = (obj.id || obj.code || "k1")
                .toString()
                .toLowerCase();
              if (!quizBank[targetId]) quizBank[targetId] = [];
              quizBank[targetId].push(...normalizeQuizQuestionList(targetId, obj.questions));
              return;
            }
            Object.keys(obj).forEach((k) => {
              if (Array.isArray(obj[k])) {
                const keyLower = k.toLowerCase();
                if (!quizBank[keyLower]) quizBank[keyLower] = [];
                quizBank[keyLower].push(...normalizeQuizQuestionList(keyLower, obj[k]));
              }
            });
          };
          if (Array.isArray(quizJson)) {
            quizJson.forEach(ingestQuizObj);
          } else if (typeof quizJson === "object") {
            ingestQuizObj(quizJson);
          }
          GH_META.originals[quizPath] = JSON.stringify(quizBank, null, 2);
        }

        // 3. تحميل الاختصارات (مباشر + أي ملفات إضافية في data/shortcuts إن أمكن)
        if (directSc && typeof directSc === "object") {
          GH_META.shortcutsAllPath = "data/shortcuts/shortcuts.json";
          if (Array.isArray(directSc)) {
            shortcutsBank.general.push(...directSc);
          } else {
            Object.keys(directSc).forEach((k) => {
              if (Array.isArray(directSc[k])) {
                const kl = k.toLowerCase();
                if (!Array.isArray(shortcutsBank[kl])) shortcutsBank[kl] = [];
                shortcutsBank[kl].push(...directSc[k]);
              }
            });
          }
          GH_META.originals[GH_META.shortcutsAllPath] = JSON.stringify(
            shortcutsBank,
            null,
            2,
          );
        } else {
          try {
            const scRes = await fetch(
              `https://api.github.com/repos/${GH_CONFIG.OWNER}/${GH_CONFIG.REPO}/contents/data/shortcuts?ref=${GH_CONFIG.BRANCH}`,
            );
            if (scRes.ok) {
              const files = await scRes.json();
              if (Array.isArray(files)) {
                const jsonFiles = files.filter(
                  (f) =>
                    f.type === "file" && f.name.toLowerCase().endsWith(".json"),
                );
                for (const f of jsonFiles) {
                  const scData = await fetchDirectJson(f.path);
                  if (!scData) continue;
                  GH_META.shas[f.path] = f.sha;
                  const fileChapId = extractChapId(f.name) || "general";
                  if (Array.isArray(scData)) {
                    if (!Array.isArray(shortcutsBank[fileChapId]))
                      shortcutsBank[fileChapId] = [];
                    shortcutsBank[fileChapId].push(...scData);
                    GH_META.shortcuts[fileChapId] = { path: f.path };
                    GH_META.originals[f.path] = JSON.stringify(
                      shortcutsBank[fileChapId],
                      null,
                      2,
                    );
                  } else if (scData && typeof scData === "object") {
                    if (scData.title && scData.body) {
                      if (!Array.isArray(shortcutsBank[fileChapId]))
                        shortcutsBank[fileChapId] = [];
                      shortcutsBank[fileChapId].push(scData);
                      GH_META.shortcuts[fileChapId] = { path: f.path };
                      GH_META.originals[f.path] = JSON.stringify(
                        shortcutsBank[fileChapId],
                        null,
                        2,
                      );
                    } else {
                      GH_META.shortcutsAllPath = f.path;
                      Object.keys(scData).forEach((k) => {
                        if (Array.isArray(scData[k])) {
                          const kl = k.toLowerCase();
                          if (!Array.isArray(shortcutsBank[kl]))
                            shortcutsBank[kl] = [];
                          shortcutsBank[kl].push(...scData[k]);
                        }
                      });
                      GH_META.originals[f.path] = JSON.stringify(
                        shortcutsBank,
                        null,
                        2,
                      );
                    }
                  }
                }
              }
            }
          } catch (e) {}
        }

        // Merge published dictionary additions without discarding unsent local edits.
        GH_META.dictionaryPath = dictionaryPath;
        if (dictionaryJson && typeof dictionaryJson === "object" && !Array.isArray(dictionaryJson)) {
          if (window.SPEKTRUM_DICTIONARY_MANAGER && typeof window.SPEKTRUM_DICTIONARY_MANAGER.mergeRemoteData === "function") {
            window.SPEKTRUM_DICTIONARY_MANAGER.mergeRemoteData(dictionaryJson);
          }
          GH_META.originals[dictionaryPath] = JSON.stringify(dictionaryJson, null, 2);
        }

        // حفظ الكاش السريع
        if (bookData.length > 0) {
          try {
            localStorage.setItem(
              GH_CACHE_KEY,
              JSON.stringify({
                bookData,
                quizBank,
                shortcutsBank,
                customChapterHTML,
                meta: GH_META,
              }),
            );
          } catch (e) {}
          return true;
        }
        return false;
      }
      // ==================== GITHUB DIRECT SAVE (GH_SYNC) ====================
      const GH_SYNC = (function () {
        const TOKEN_KEY = SITE_CONFIG.ID + "_GH_TOKEN";
        let sessionToken = "";
        let pendingPushResolve = null;

        // Remove any legacy persistent token. GitHub credentials must not survive
        // a page reload in browser storage.
        try {
          localStorage.removeItem(TOKEN_KEY);
        } catch (e) {}

        function getToken() {
          return sessionToken;
        }

        function utf8ToBase64(str) {
          const bytes = new TextEncoder().encode(str);
          let bin = "";
          bytes.forEach((b) => {
            bin += String.fromCharCode(b);
          });
          return btoa(bin);
        }

        function encodePath(p) {
          return p.split("/").map(encodeURIComponent).join("/");
        }

        function ensureModal() {
          if (document.getElementById("ghTokenModal")) return;
          document.body.insertAdjacentHTML(
            "beforeend",
            `
          <div id="ghTokenModal" class="no-print fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm hidden flex items-center justify-center p-4">
            <div class="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-3 text-sm border border-slate-200 dark:border-slate-700">
              <div class="flex items-center justify-between">
                <h3 class="font-extrabold text-base"><i class="fa-brands fa-github mr-1.5"></i> GitHub Token</h3>
                <button type="button" onclick="GH_SYNC.closeModal()" class="text-slate-400 hover:text-red-500"><i class="fa-solid fa-xmark"></i></button>
              </div>
              <p class="text-xs text-slate-500 dark:text-slate-300">أدخل مفتاح GitHub (Fine-grained Token). سيُستخدم في الجلسة الحالية فقط ولن يُحفظ في تخزين المتصفح.</p>
              <input id="ghTokenInput" type="password" dir="ltr" placeholder="github_pat_..." class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 de-text text-xs">
              <div class="flex gap-2 pt-1">
                <button type="button" onclick="GH_SYNC.saveTokenAndPush()" class="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs">استخدام المفتاح والرفع الآن</button>
                <button type="button" onclick="GH_SYNC.clearToken()" class="px-3 py-2 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 font-bold text-xs">مسح المفتاح</button>
              </div>
            </div>
          </div>
        `,
          );
        }

        async function putFile(path, contentStr, token) {
          const url = `https://api.github.com/repos/${GH_CONFIG.OWNER}/${GH_CONFIG.REPO}/contents/${encodePath(path)}`;
          if (!GH_META.shas[path]) {
            try {
              const metaRes = await fetch(`${url}?ref=${GH_CONFIG.BRANCH}`, {
                headers: {
                  Authorization: "Bearer " + token,
                  Accept: "application/vnd.github+json",
                },
              });
              if (metaRes.ok) {
                const metaJson = await metaRes.json();
                if (metaJson && metaJson.sha) GH_META.shas[path] = metaJson.sha;
              }
            } catch (e) {}
          }
          const body = {
            message: `Update ${path}`,
            content: utf8ToBase64(contentStr),
            branch: GH_CONFIG.BRANCH,
          };
          if (GH_META.shas[path]) body.sha = GH_META.shas[path];

          const res = await fetch(url, {
            method: "PUT",
            headers: {
              Authorization: "Bearer " + token,
              Accept: "application/vnd.github+json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || `HTTP ${res.status}`);
          }
          const data = await res.json();
          if (data && data.content && data.content.sha)
            GH_META.shas[path] = data.content.sha;
          GH_META.originals[path] = contentStr;
        }

        async function deleteFile(path, token) {
          if (!GH_META.shas[path]) return;
          const url = `https://api.github.com/repos/${GH_CONFIG.OWNER}/${GH_CONFIG.REPO}/contents/${encodePath(path)}`;
          const res = await fetch(url, {
            method: "DELETE",
            headers: {
              Authorization: "Bearer " + token,
              Accept: "application/vnd.github+json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: `Delete ${path}`,
              sha: GH_META.shas[path],
              branch: GH_CONFIG.BRANCH,
            }),
          });
          if (res.ok) {
            delete GH_META.shas[path];
            delete GH_META.originals[path];
          }
        }

        let extraUploadQueue = [];
        let extraDeleteQueue = [];
        async function commitBatch(toUpload, toDelete, token) {
          const uploadMap = new Map();
          for (const item of toUpload) uploadMap.set(item.path, item);
          const deletePaths = [...new Set(toDelete)];
          for (const path of deletePaths) {
            if (uploadMap.has(path)) throw new Error(`تعارض داخلي: الملف ${path} مطلوب حفظه وحذفه في العملية نفسها.`);
          }
          const branch = encodeURIComponent(GH_CONFIG.BRANCH);
          const baseUrl = `https://api.github.com/repos/${GH_CONFIG.OWNER}/${GH_CONFIG.REPO}`;
          const headers = {
            Authorization: "Bearer " + token,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
          };
          async function request(url, options) {
            const res = await fetch(url, { ...options, headers });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.message || `GitHub API error (HTTP ${res.status}).`);
            }
            return res.json();
          }
          const ref = await request(`${baseUrl}/git/ref/heads/${branch}`, {});
          const parentSha = ref.object?.sha;
          if (!parentSha) throw new Error("تعذر تحديد آخر نسخة من الفرع الحالي.");
          const parent = await request(`${baseUrl}/git/commits/${parentSha}`, {});
          const baseTree = parent.tree?.sha;
          if (!baseTree) throw new Error("تعذر قراءة شجرة ملفات الفرع الحالي.");
          const treeEntries = [
            ...[...uploadMap.values()].map((item) => ({
              path: item.path,
              mode: "100644",
              type: "blob",
              content: item.content,
            })),
            ...deletePaths.map((path) => ({
              path,
              mode: "100644",
              type: "blob",
              sha: null,
            })),
          ];
          if (!treeEntries.length) return true;
          const tree = await request(`${baseUrl}/git/trees`, {
            method: "POST",
            body: JSON.stringify({ base_tree: baseTree, tree: treeEntries }),
          });
          if (!tree.sha) throw new Error("GitHub لم يُرجع نسخة شجرة الملفات الجديدة.");
          const commit = await request(`${baseUrl}/git/commits`, {
            method: "POST",
            body: JSON.stringify({
              message: "Update site content from Lesetexte admin",
              tree: tree.sha,
              parents: [parentSha],
            }),
          });
          if (!commit.sha) throw new Error("GitHub لم يُرجع معرّف الحفظ الجديد.");
          await request(`${baseUrl}/git/refs/heads/${branch}`, {
            method: "PATCH",
            body: JSON.stringify({ sha: commit.sha, force: false }),
          });
          for (const [path, item] of uploadMap) {
            GH_META.originals[path] = item.content;
            delete GH_META.shas[path];
          }
          for (const path of deletePaths) {
            delete GH_META.originals[path];
            delete GH_META.shas[path];
          }
          return true;
        }

        
        async function pushChanges() {
          if (!GH_CONFIG.BRANCH) {
            showToast("تعذر تحديد فرع GitHub المستهدف للحفظ.");
            return false;
          }
          const token = getToken();
          if (!token) {
            ensureModal();
            document.getElementById("ghTokenInput").value = "";
            document.getElementById("ghTokenModal").classList.remove("hidden");
            return new Promise((resolve) => { pendingPushResolve = resolve; });
          }

          if (isEditMode && typeof saveInlineEdits === "function") {
            saveInlineEdits();
          }

          const toUpload = [...extraUploadQueue];
          const toDelete = [...extraDeleteQueue];

          // 1. فحص تعديلات الدروس (book)
          if (GH_META.bookArrayPath) {
            const str = JSON.stringify(
              bookData.map(ghFormatChapterPayload),
              null,
              2,
            );
            if (GH_META.originals[GH_META.bookArrayPath] !== str) {
              toUpload.push({ path: GH_META.bookArrayPath, content: str });
            }
          } else {
            const currentIds = new Set(bookData.map((c) => c.id));
            Object.keys(GH_META.book).forEach((oldId) => {
              if (!currentIds.has(oldId))
                toDelete.push(GH_META.book[oldId].path);
            });
            bookData.forEach((ch) => {
              const path =
                (GH_META.book[ch.id] && GH_META.book[ch.id].path) ||
                `data/book/${ch.id}.json`;
              const str = JSON.stringify(ghFormatChapterPayload(ch), null, 2);
              if (GH_META.originals[path] !== str) {
                GH_META.book[ch.id] = { path };
                toUpload.push({ path, content: str });
              }
            });
          }

          // 2. فحص تعديلات الأسئلة (quiz)
          if (GH_META.quizAllPath) {
            const str = JSON.stringify(quizBank, null, 2);
            if (GH_META.originals[GH_META.quizAllPath] !== str) {
              toUpload.push({ path: GH_META.quizAllPath, content: str });
            }
          } else {
            const allQuizIds = new Set([
              ...Object.keys(quizBank),
              ...Object.keys(GH_META.quiz),
            ]);
            allQuizIds.forEach((chId) => {
              const list = quizBank[chId];
              if (
                (!list || list.length === 0) &&
                GH_META.quiz[chId] &&
                !bookData.some((c) => c.id === chId)
              ) {
                toDelete.push(GH_META.quiz[chId].path);
                return;
              }
              if (!Array.isArray(list)) return;
              const path =
                (GH_META.quiz[chId] && GH_META.quiz[chId].path) ||
                `data/quiz/${chId}.json`;
              const str = JSON.stringify(ghFormatQuizPayload(chId), null, 2);
              if (GH_META.originals[path] !== str) {
                if (!GH_META.quiz[chId])
                  GH_META.quiz[chId] = { path, format: "array" };
                toUpload.push({ path, content: str });
              }
            });
          }
          // 3. Mirror Admin changes into the manifest + independent lesson/question files.
          // Keep legacy aggregate files writable during the migration window.
          const previousIndex = GH_META.lessonIndex && Array.isArray(GH_META.lessonIndex.lessons)
            ? GH_META.lessonIndex : { schemaVersion: 1, type: "spektrum-book-index", level: String(SITE_CONFIG.ID || "").slice(0, 2).toUpperCase(), lessons: [] };
          const nextEntries = [];
          const nextLessonIds = new Set(bookData.map((chapter) => String(chapter.id).toLowerCase()));
          bookData.forEach((chapter, index) => {
            const id = String(chapter.id).toLowerCase();
            const contentPath = "data/book/lessons/" + id + ".json";
            const questionsPath = "data/quiz/lessons/" + id + ".json";
            const content = { ...ghFormatChapterPayload(chapter), schemaVersion: 1, type: "spektrum-lesson" };
            delete content.questions;
            delete content.quiz;
            const questionData = { schemaVersion: 1, type: "spektrum-questions", lessonId: id, questions: normalizeQuizQuestionList(id, quizBank[id] || []) };
            const contentStr = JSON.stringify(content, null, 2);
            const questionsStr = JSON.stringify(questionData, null, 2);
            if (GH_META.originals[contentPath] !== contentStr) toUpload.push({ path: contentPath, content: contentStr });
            if (GH_META.originals[questionsPath] !== questionsStr) toUpload.push({ path: questionsPath, content: questionsStr });
            nextEntries.push({ id, order: index + 1, code: chapter.code || "", titleDe: chapter.titleDe || "", titleAr: chapter.titleAr || "", curriculumTopics: chapter.curriculumTopics || "", contentPath, questionsPath, counts: { rules: (chapter.rules || []).length, dialogues: (chapter.dialogues || []).length, structures: (chapter.structures || []).length } });
          });
          previousIndex.lessons.forEach((entry) => {
            if (nextLessonIds.has(String(entry.id).toLowerCase())) return;
            if (entry.contentPath) toDelete.push(entry.contentPath);
            if (entry.questionsPath) toDelete.push(entry.questionsPath);
          });
          const sameEntries = JSON.stringify(previousIndex.lessons) === JSON.stringify(nextEntries);
          const nextLessonIndex = {
            schemaVersion: 1, type: "spektrum-book-index",
            level: previousIndex.level || String(SITE_CONFIG.ID || "").slice(0, 2).toUpperCase(),
            updatedAt: sameEntries && previousIndex.updatedAt ? previousIndex.updatedAt : new Date().toISOString(),
            lessons: nextEntries
          };
          const nextIndexStr = JSON.stringify(nextLessonIndex, null, 2);
          if (GH_META.originals["data/book/index.json"] !== nextIndexStr) toUpload.push({ path: "data/book/index.json", content: nextIndexStr });

          // 4. فحص إضافات القاموس (dictionary additions)
          const dictionaryManager = window.SPEKTRUM_DICTIONARY_MANAGER;
          const dictionaryPath = GH_META.dictionaryPath || "data/dictionary/additions.json";
          if (dictionaryManager && typeof dictionaryManager.getExportData === "function") {
            const dictionaryData = dictionaryManager.getExportData();
            const dictionaryStr = JSON.stringify(dictionaryData, null, 2);
            const hasDictionaryData = Object.keys(dictionaryData || {}).length > 0;
            if ((hasDictionaryData || GH_META.originals[dictionaryPath] !== undefined) &&
                GH_META.originals[dictionaryPath] !== dictionaryStr) {
              toUpload.push({ path: dictionaryPath, content: dictionaryStr });
            }
          }

          // 4. فحص تعديلات الاختصارات (shortcuts)
          if (GH_META.shortcutsAllPath) {
            const str = JSON.stringify(shortcutsBank, null, 2);
            if (GH_META.originals[GH_META.shortcutsAllPath] !== str) {
              toUpload.push({ path: GH_META.shortcutsAllPath, content: str });
            }
          } else if (Object.keys(GH_META.shortcuts).length > 0) {
            Object.keys(shortcutsBank).forEach((bucket) => {
              const list = shortcutsBank[bucket];
              if (!Array.isArray(list)) return;
              const path =
                (GH_META.shortcuts[bucket] && GH_META.shortcuts[bucket].path) ||
                `data/shortcuts/${bucket}.json`;
              const str = JSON.stringify(list, null, 2);
              if (
                GH_META.originals[path] !== str &&
                (list.length > 0 || GH_META.shas[path])
              ) {
                GH_META.shortcuts[bucket] = { path };
                toUpload.push({ path, content: str });
              }
            });
          } else {
            const hasAnySc = Object.values(shortcutsBank).some(
              (a) => Array.isArray(a) && a.length > 0,
            );
            if (hasAnySc) {
              const path = "data/shortcuts/shortcuts.json";
              const str = JSON.stringify(shortcutsBank, null, 2);
              if (GH_META.originals[path] !== str) {
                GH_META.shortcutsAllPath = path;
                toUpload.push({ path, content: str });
              }
            }
          }

          if (toUpload.length === 0 && toDelete.length === 0) {
            showToast("لا توجد تعديلات جديدة لرفعها على GitHub.");
            return true;
          }

          showToast(
            `جاري الحفظ على GitHub (${toUpload.length + toDelete.length} ملف)...`,
          );
          try {
            await commitBatch(toUpload, toDelete, token);
            GH_META.lessonIndex = nextLessonIndex;
            const savedPaths = new Set(toUpload.map((item) => item.path));
            const deletedPaths = new Set(toDelete);
            extraUploadQueue = extraUploadQueue.filter((item) => !savedPaths.has(item.path));
            extraDeleteQueue = extraDeleteQueue.filter((path) => !deletedPaths.has(path));
            showToast("تم حفظ التعديلات على GitHub بنجاح ✔ (تظهر للزوار خلال دقيقة)");
            return true;
          } catch (e) {
            console.error(e);
            showToast("فشل الحفظ على GitHub: " + e.message);
            if (
              String(e.message).includes("401") ||
              String(e.message).includes("403") ||
              String(e.message).includes("Bad credentials") ||
              String(e.message).includes("Resource not accessible")
            ) {
              ensureModal();
              document.getElementById("ghTokenInput").value = "";
              document.getElementById("ghTokenModal").classList.remove("hidden");
            }
            return false;
          }
        }

        return {
          pushChanges,
          queueFiles: (files) => { extraUploadQueue.push(...files); },
          queueDeletes: (paths) => { extraDeleteQueue.push(...paths); },
          closeModal: function () {
            const m = document.getElementById("ghTokenModal");
            if (m) m.classList.add("hidden");
            if (pendingPushResolve) {
              const resolve = pendingPushResolve;
              pendingPushResolve = null;
              resolve(false);
            }
          },
          saveTokenAndPush: async function () {
            const val = document.getElementById("ghTokenInput").value.trim();
            if (!val) return showToast("أدخل الـ Token أولاً!");
            sessionToken = val;
            const resolve = pendingPushResolve;
            pendingPushResolve = null;
            this.closeModal();
            const ok = await pushChanges();
            if (resolve) resolve(ok === true);
          },
          openTokenModal: function () {
            ensureModal();
            const input = document.getElementById("ghTokenInput");
            if (input) input.value = "";
            document.getElementById("ghTokenModal").classList.remove("hidden");
          },
          clearToken: function () {
            sessionToken = "";
            this.closeModal();
            showToast("تم مسح مفتاح GitHub من ذاكرة الجلسة.");
          },
        };
      })();
      const assertLesetexteWriteBranch = () => {
        if (!GH_CONFIG.BRANCH) throw new Error("تعذر تحديد فرع GitHub المستهدف للحفظ.");
      };
      window.SPEKTRUM_GH_SYNC = {
        saveFiles: async (files) => { assertLesetexteWriteBranch(); GH_SYNC.queueFiles(files); if (await GH_SYNC.pushChanges() !== true) throw new Error("لم يتم تأكيد حفظ الملفات على GitHub."); return true; },
        deleteFiles: async (paths) => { assertLesetexteWriteBranch(); GH_SYNC.queueDeletes(paths); if (await GH_SYNC.pushChanges() !== true) throw new Error("لم يتم تأكيد حذف الملفات من GitHub."); return true; },
        saveChanges: async (files, paths = []) => { assertLesetexteWriteBranch(); GH_SYNC.queueFiles(files); GH_SYNC.queueDeletes(paths); if (await GH_SYNC.pushChanges() !== true) throw new Error("لم يتم تأكيد حفظ التغييرات وحذف الملفات على GitHub."); return true; },
      };
      // ==================== MEIN FORTSCHRITT & LESEZEICHEN ====================
      window._BM_REGISTRY = {};
      let progressBookmarkFilter = "ALL";

      const PROGRESS_APP = (function () {
        const getKey = () => window.SPEKTRUM_PROGRESS_STORAGE_KEY || (SITE_CONFIG.ID + "_STUDENT_PROGRESS_GUEST");

        function getDefault() {
          return {
            completedChapters: [],
            lastChapter: null,
            quizResults: {},
            bookmarks: [],
            lesetexteState: { completed: [], bookmarks: [], sentenceBookmarks: [], attempts: {} },
            lesetexteStateUpdatedAt: 0,
            completedChaptersUpdatedAt: 0,
            bookmarksUpdatedAt: 0,
            quizResultsResetAt: 0,
            lastChapterUpdatedAt: 0,
          };
        }

        function load() {
          try {
            const raw = localStorage.getItem(getKey());
            if (!raw) return getDefault();
            const parsed = JSON.parse(raw);
            return {
              completedChapters: Array.isArray(parsed.completedChapters)
                ? parsed.completedChapters
                : [],
              lastChapter: parsed.lastChapter || null,
              quizResults:
                parsed.quizResults && typeof parsed.quizResults === "object"
                  ? parsed.quizResults
                  : {},
              bookmarks: Array.isArray(parsed.bookmarks)
                ? parsed.bookmarks
                : [],
              lesetexteState: parsed.lesetexteState && typeof parsed.lesetexteState === "object" ? parsed.lesetexteState : { completed: [], bookmarks: [], sentenceBookmarks: [], attempts: {} },
              lesetexteStateUpdatedAt: Number(parsed.lesetexteStateUpdatedAt) || 0,
              completedChaptersUpdatedAt: Number(parsed.completedChaptersUpdatedAt) || 0,
              bookmarksUpdatedAt: Number(parsed.bookmarksUpdatedAt) || 0,
              quizResultsResetAt: Number(parsed.quizResultsResetAt) || 0,
              lastChapterUpdatedAt: Number(parsed.lastChapterUpdatedAt) || 0,
            };
          } catch (e) {
            return getDefault();
          }
        }

        function save(data) {
          try {
            localStorage.setItem(getKey(), JSON.stringify(data));
          } catch (e) {}
          if (window.CLOUD_SYNC) window.CLOUD_SYNC.push(data);
          if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
            const now = Date.now();
            if (!window.__spektrumProgressSnapshotAt || now - window.__spektrumProgressSnapshotAt > 15000) {
              window.__spektrumProgressSnapshotAt = now;
              window.SPEKTRUM_TRACK_ANALYTICS?.("progress_snapshot", { progress: data });
            }
          }
        }
        setTimeout(() => {
          if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
            window.SPEKTRUM_TRACK_ANALYTICS?.("progress_snapshot", { progress: load() });
          }
        }, 2500);
        function isChapterCompleted(chId) {
          return load().completedChapters.includes(chId);
        }

        function toggleChapterCompleted(chId) {
          const data = load();
          const idx = data.completedChapters.indexOf(chId);
          let done = false;
          if (idx > -1) {
            data.completedChapters.splice(idx, 1);
          } else {
            data.completedChapters.push(chId);
            done = true;
          }
          data.completedChaptersUpdatedAt = Date.now();
          save(data);
          if (done) window.SPEKTRUM_TRACK_ANALYTICS?.("lesson_completed", { lessonId: String(chId) });
          renderSidebarChapters();

          if (currentViewMode === "progress") {
            // Refresh only the progress content and keep the user's scroll position.
            const mainScroller = document.getElementById("mainContentArea");
            const previousScrollTop = mainScroller ? mainScroller.scrollTop : 0;
            const previousWindowScroll = window.scrollY || 0;

            renderProgressView();

            requestAnimationFrame(() => {
              const refreshedScroller = document.getElementById("mainContentArea");
              if (refreshedScroller) refreshedScroller.scrollTop = previousScrollTop;
              window.scrollTo(0, previousWindowScroll);

              if (done) {
                const chapterRow = Array.from(
                  document.querySelectorAll("[data-progress-chapter]"),
                ).find((row) => row.dataset.progressChapter === chId);
                if (chapterRow) {
                  chapterRow.classList.remove("progress-chapter-complete");
                  requestAnimationFrame(() => {
                    requestAnimationFrame(() => chapterRow.classList.add("progress-chapter-complete"));
                  });
                }
              }
            });
          } else {
            renderMainViewport();
          }

          showToast(
            done
              ? "Kapitel als erledigt markiert ✓ | تم تحديد الفصل كمكتمل"
              : "Markierung entfernt | تم إلغاء اكتمال الفصل",
          );
        }

        function setLastChapter(chId) {
          const ch = bookData.find((c) => c.id === chId);
          if (!ch) return;
          const data = load();
          data.lastChapterUpdatedAt = Date.now();
          data.lastChapter = {
            id: ch.id,
            code: ch.code,
            titleDe: ch.titleDe,
            titleAr: ch.titleAr || "",
            updatedAt: Date.now(),
          };
          save(data);
        }

        function recordQuizProgress(quizKey, correct, answered, total) {
          if (!total) return;
          const data = load();
          const percent = Math.round((correct / total) * 100);
          const prev = data.quizResults[quizKey] || {};
          data.quizResults[quizKey] = {
            correct,
            answered,
            total,
            lastPercent: percent,
            bestPercent: Math.max(percent, prev.bestPercent || 0),
            updatedAt: Date.now(),
          };
          save(data);
        }

        function isBookmarked(key) {
          return load().bookmarks.some((b) => b.key === key);
        }

        function toggleBookmark(key) {
          const data = load();
          const idx = data.bookmarks.findIndex((b) => b.key === key);
          let added = false;
          if (idx > -1) {
            data.bookmarks.splice(idx, 1);
          } else {
            const item = window._BM_REGISTRY[key];
            if (!item) return;
            data.bookmarks.unshift({ ...item, key, savedAt: Date.now() });
            added = true;
          }
          data.bookmarksUpdatedAt = Date.now();
          save(data);
          renderMainViewport();
          showToast(
            added
              ? "In Lesezeichen gespeichert 🔖 | تم الحفظ في المحفوظات"
              : "Aus Lesezeichen entfernt | تم الحذف من المحفوظات",
          );
        }

        function removeBookmark(key) {
          const data = load();
          data.bookmarks = data.bookmarks.filter((b) => b.key !== key);
          data.bookmarksUpdatedAt = Date.now();
          save(data);
          renderProgressView();
          showToast("Aus Lesezeichen entfernt | تم الحذف من المحفوظات");
        }

        function openBookmark(key) {
          const item = load().bookmarks.find((b) => b.key === key);
          if (!item) return;
          if (item.type === "shortcut") {
            shortcutsTab =
              item.chapterId === "general" ? "general" : "chapters";
            if (item.chapterId !== "general" && item.code)
              shortcutsChapterFilter = item.code;
            switchViewMode("shortcuts");
          } else if (item.chapterId) {
            selectChapter(item.chapterId);
          }
        }

        function renderBookmarkBtn(key, itemObj, compact = false) {
          window._BM_REGISTRY[key] = itemObj;
          const saved = isBookmarked(key);
          return `
          <button type="button" onclick="event.stopPropagation(); PROGRESS_APP.toggleBookmark('${escapeB1Attr(key)}')"
            class="no-print ${compact ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-xs"} rounded-xl font-bold flex items-center gap-1.5 transition border shrink-0 ${
              saved
                ? "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border-amber-400"
                : "bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600 hover:bg-amber-50 dark:hover:bg-amber-900/30"
            }"
            title="${saved ? "Aus Lesezeichen entfernen / إزالة من المحفوظات" : "In Lesezeichen speichern / حفظ في المحفوظات"}">
            <i class="${saved ? "fa-solid" : "fa-regular"} fa-bookmark text-amber-500"></i>
            ${compact ? "" : `<span>${saved ? "Gespeichert" : "Lesezeichen"}</span>`}
          </button>
        `;
        }

        function resetAll() {
          if (
            !confirm(
              "Möchtest du deinen gesamten Fortschritt wirklich zurücksetzen?\nهل تريد بالتأكيد مسح كل التقدم والنتائج والمحفوظات؟",
            )
          )
            return;
          const reset = getDefault();
          const resetAt = Date.now();
          reset.completedChaptersUpdatedAt = resetAt;
          reset.bookmarksUpdatedAt = resetAt;
          reset.quizResultsResetAt = resetAt;
          reset.lastChapterUpdatedAt = resetAt;
          save(reset);
          renderSidebarChapters();
          renderProgressView();
          showToast("Fortschritt zurückgesetzt | تم إعادة تعيين التقدم");
        }

        return {
          load,
          saveLesetexteState: (lesetexteState) => { const data = load(); data.lesetexteState = lesetexteState; data.lesetexteStateUpdatedAt = Date.now(); save(data); },
          isChapterCompleted,
          toggleChapterCompleted,
          setLastChapter,
          recordQuizProgress,
          isBookmarked,
          toggleBookmark,
          removeBookmark,
          openBookmark,
          renderBookmarkBtn,
          resetAll,
        };
      })();
      // lesetexte.js reads progress through window; a top-level const is not a window property.
      window.PROGRESS_APP = PROGRESS_APP;

      function filterProgressBookmarks(type) {
        progressBookmarkFilter = type;
        renderProgressView();
      }

      function renderProgressView() {
        const viewport = document.getElementById("contentViewport");
        const state = PROGRESS_APP.load();
        const totalChapters = bookData.length;
        const validCompleted = state.completedChapters.filter((id) =>
          bookData.some((c) => c.id === id),
        );
        const completedCount = validCompleted.length;
        const percent =
          totalChapters > 0
            ? Math.round((completedCount / totalChapters) * 100)
            : 0;

        const quizResultKeys = Object.keys(state.quizResults || {});
        const examAttemptLists = getExamAttemptLists();
        const quizKeys = [...new Set([...quizResultKeys, ...Object.keys(examAttemptLists).filter((key) => examAttemptLists[key].length)])];
        const avgQuiz = quizKeys.length
          ? Math.round(quizKeys.reduce((sum, key) => {
              const savedBest = Number(state.quizResults[key]?.bestPercent);
              const attempts = examAttemptLists[key] || [];
              const attemptBest = attempts.length ? Math.max(...attempts.map((attempt) => Number(attempt.percent) || 0)) : 0;
              return sum + (Number.isFinite(savedBest) ? savedBest : attemptBest);
            }, 0) / quizKeys.length)
          : 0;

        const lastCh =
          state.lastChapter &&
          bookData.find((c) => c.id === state.lastChapter.id);

        const typeMeta = {
          rule: {
            label: "Regel • قاعدة",
            cls: "bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300",
            icon: "fa-scale-balanced",
          },
          structure: {
            label: "Redemittel • تعبير",
            cls: "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300",
            icon: "fa-star",
          },
          shortcut: {
            label: "Lerntipp • اختصار",
            cls: "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300",
            icon: "fa-bolt",
          },
        };

        const filteredBookmarks = (state.bookmarks || []).filter(
          (b) =>
            progressBookmarkFilter === "ALL" ||
            b.type === progressBookmarkFilter,
        );

        const quizLabel = (k) => {
          if (k === "ALL") return "Alle Fragen • كل الأسئلة";
          if (k.startsWith("MODEL_"))
            return `Modelltest ${k.split("_")[1]} • نموذج اختبار ${k.split("_")[1]}`;
          const ch = bookData.find((c) => c.id === k);
          return ch ? `${ch.code} – ${ch.titleDe}` : k.toUpperCase();
        };

        viewport.innerHTML = `
        <div class="space-y-6">
          <!-- Header -->
          <div class="book-page bg-gradient-to-r from-brand-800 via-emerald-700 to-teal-700 text-white rounded-3xl p-6 sm:p-8 shadow-lg">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span class="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-extrabold text-xs">Lernübersicht • متابعة التقدّم</span>
                <h1 class="text-2xl sm:text-3xl font-extrabold mt-2">Mein Fortschritt <span class="ar-text text-amber-300 text-xl sm:text-2xl mr-2">• تقدّمي في الكورس</span></h1>
                <p class="text-xs sm:text-sm text-emerald-100 mt-1">Verfolge deine erledigten Kapitel, Testergebnisse und Lesezeichen.</p>
                <p class="ar-text text-xs sm:text-sm text-emerald-100 mt-0.5">تابع الفصول المكتملة، نسبة الإنجاز، درجات الاختبارات، والمحفوظات في مكان واحد.</p>
              </div>
              <button type="button" onclick="PROGRESS_APP.resetAll()" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-red-600 text-white text-xs font-bold transition flex items-center gap-1.5">
                <i class="fa-solid fa-rotate-left"></i>
                <span>Zurücksetzen • تصفير التقدّم</span>
              </button>
            </div>
          </div>

          <!-- Stats & Progress Bar -->
          <div class="stats-bar print-keep-together grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="book-page rounded-2xl p-5 border border-slate-200 dark:border-slate-700 space-y-2">
              <div class="stats-label-row flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>📊 Kursfortschritt</span>
                <span class="ar-text">نسبة الإنجاز</span>
              </div>
              <div class="text-3xl font-extrabold text-brand-700 dark:text-amber-400">${percent}%</div>
              <div class="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div class="h-full bg-emerald-600 dark:bg-amber-400 rounded-full transition-all duration-500" style="width:${percent}%"></div>
              </div>
              <div class="text-xs text-slate-500 dark:text-slate-400 flex justify-between">
                <span>${completedCount} / ${totalChapters} Kapitel</span>
                <span class="ar-text">${completedCount} من ${totalChapters} فصول</span>
              </div>
            </div>

            <div class="book-page rounded-2xl p-5 border border-slate-200 dark:border-slate-700 space-y-2">
              <div class="stats-label-row flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>📝 Quiz-Durchschnitt</span>
                <span class="ar-text">متوسط الاختبارات</span>
              </div>
              <div class="text-3xl font-extrabold text-amber-600 dark:text-amber-400">${quizKeys.length ? avgQuiz + "%" : "—"}</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 flex justify-between">
                <span>${quizKeys.length} Tests bearbeitet</span>
                <span class="ar-text">${quizKeys.length} اختبار تم حلّه</span>
              </div>
            </div>

            <div class="book-page rounded-2xl p-5 border border-slate-200 dark:border-slate-700 space-y-2">
              <div class="stats-label-row flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>🔖 Lesezeichen</span>
                <span class="ar-text">المحفوظات</span>
              </div>
              <div class="text-3xl font-extrabold text-purple-700 dark:text-purple-400">${state.bookmarks.length}</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 flex justify-between">
                <span>Gespeicherte Einträge</span>
                <span class="ar-text">عناصر محفوظة للمراجعة</span>
              </div>
            </div>
          </div>

          <!-- Last Visited Chapter -->
          <div class="book-page rounded-2xl p-5 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
            <div class="space-y-1">
              <div class="text-xs font-extrabold text-brand-700 dark:text-amber-400 flex items-center gap-1.5">
                <i class="fa-solid fa-location-dot"></i>
                <span>Zuletzt gelernt • آخر مكان وصلت له</span>
              </div>
              ${
                lastCh
                  ? `
                <div class="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white de-text">${lastCh.code} – ${escapeB1Html(lastCh.titleDe)}</div>
                ${lastCh.titleAr ? `<div class="ar-text text-xs sm:text-sm text-slate-500 dark:text-slate-400">${escapeB1Html(lastCh.titleAr)}</div>` : ""}
              `
                  : `
                <div class="text-sm text-slate-500 dark:text-slate-400">Noch kein Kapitel geöffnet • لم تفتح أي فصل بعد</div>
              `
              }
            </div>
            ${
              lastCh
                ? `
              <button type="button" onclick="selectChapter('${lastCh.id}')" class="px-4 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-600 text-white text-xs sm:text-sm font-extrabold shadow flex items-center gap-2 transition">
                <i class="fa-solid fa-play"></i>
                <span>Weiterlernen • متابعة الدراسة</span>
              </button>
            `
                : `
              <button type="button" onclick="switchViewMode('book')" class="px-4 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-600 text-white text-xs sm:text-sm font-extrabold shadow transition">
                Kapitel öffnen • ابدأ الدراسة
              </button>
            `
            }
          </div>

          <!-- Chapters Completion List -->
          <section class="book-page rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-700 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <h2 class="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">✅ Abgeschlossene Kapitel • الفصول المكتملة</h2>
              <span class="text-xs font-bold text-emerald-700 dark:text-emerald-400">${completedCount} / ${totalChapters}</span>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              ${bookData
                .map((ch) => {
                  const done = validCompleted.includes(ch.id);
                  return `
                  <div data-progress-chapter="${escapeB1Attr(ch.id)}" class="progress-chapter-item p-3.5 rounded-xl border flex items-center justify-between gap-3 transition ${
                    done
                      ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700"
                      : "bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700"
                  }">
                    <button type="button" onclick="selectChapter('${ch.id}')" class="flex-1 min-w-0 text-left">
                      <div class="flex items-center gap-2">
                        <span class="px-2 py-0.5 rounded-lg text-xs font-extrabold ${done ? "bg-emerald-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"}">${ch.code}</span>
                        <span class="de-text font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">${escapeB1Html(ch.titleDe.replace(/^Kapitel \d+:\s*/i, ""))}</span>
                      </div>
                      ${ch.titleAr ? `<div class="ar-text text-xs text-slate-500 dark:text-slate-400 truncate mt-1">${escapeB1Html(ch.titleAr)}</div>` : ""}
                    </button>
                    <button type="button" onclick="PROGRESS_APP.toggleChapterCompleted('${ch.id}')"
                      class="px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition ${
                        done
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-emerald-500"
                      }">
                      ${done ? '<i class="fa-solid fa-check mr-1"></i>Erledigt • تم' : "Offen • لم يكتمل"}
                    </button>
                  </div>
                `;
                })
                .join("")}
            </div>
          </section>

          <!-- Quiz Results -->
          <section class="book-page rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-700 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <h2 class="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">📝 Testergebnisse • نتائج الاختبارات</h2>
              <button type="button" onclick="switchViewMode('quiz')" class="text-xs font-bold text-brand-700 dark:text-amber-400 hover:underline">Zu den Übungen • الذهاب للاختبارات</button>
            </div>
            ${renderExamDashboardHTML()}
            ${
              quizKeys.length === 0
                ? `
              <div class="p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-semibold">
                Noch keine Testergebnisse gespeichert. Starte eine Übung im Bereich „Übungen“.<br>
                <span class="ar-text block mt-1">لا توجد نتائج اختبارات بعد. ابدأ بحل أي اختبار وستُحفظ درجتك هنا تلقائياً.</span>
              </div>
            `
                : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${quizKeys
                  .map((k) => {
                    const attempts = examAttemptLists[k] || [];
                    const latestAttempt = attempts[0];
                    const bestAttemptPercent = attempts.length ? Math.max(...attempts.map((attempt) => Number(attempt.percent) || 0)) : 0;
                    const r = state.quizResults[k] || { correct:latestAttempt?.correct || 0, total:latestAttempt?.total || 0, lastPercent:latestAttempt?.percent || 0, bestPercent:bestAttemptPercent };
                    const attemptCount = attempts.length;
                    const cls =
                      r.bestPercent >= 80
                        ? "text-emerald-600 dark:text-emerald-400"
                        : r.bestPercent >= 50
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-red-600 dark:text-red-400";
                    return `
                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                      <div class="min-w-0">
                        <div class="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">${escapeB1Html(quizLabel(k))}</div>
                        <div class="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Richtig: <strong>${r.correct}/${r.total}</strong> • Letztes: <strong>${r.lastPercent}%</strong> • Bestes: <strong class="${cls}">${r.bestPercent}%</strong> • Anzahl der Versuche: <strong>${attemptCount}</strong>
                        </div>
                      </div>
                      <button type="button" onclick="openChapterQuizDirectly('${k}')" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shrink-0">
                        Üben • تدريب
                      </button>
                    </div>
                  `;
                  })
                  .join("")}
              </div>
            `
            }
          </section>

          <!-- Bookmarks (Lesezeichen) -->
          <section class="book-page rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-700 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
              <h2 class="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">🔖 Lesezeichen • المحفوظات (${state.bookmarks.length})</h2>
              <div class="flex flex-wrap gap-1.5 text-xs font-bold">
                ${[
                  { id: "ALL", label: "Alle • الكل" },
                  { id: "rule", label: "Regeln • القواعد" },
                  { id: "structure", label: "Redemittel • التعبيرات" },
                  { id: "shortcut", label: "Lerntipps • الاختصارات" },
                ]
                  .map(
                    (t) => `
                  <button type="button" onclick="filterProgressBookmarks('${t.id}')" class="px-3 py-1.5 rounded-xl transition ${
                    progressBookmarkFilter === t.id
                      ? "bg-brand-700 text-white shadow"
                      : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                  }">${t.label}</button>
                `,
                  )
                  .join("")}
              </div>
            </div>

            ${
              filteredBookmarks.length === 0
                ? `
              <div class="p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-semibold">
                Keine Lesezeichen in dieser Kategorie. Klicke auf das 🔖-Symbol neben Regeln, Redemitteln oder Lerntipps.<br>
                <span class="ar-text block mt-1">لا توجد عناصر محفوظة هنا. اضغط على زر 🔖 بجانب أي قاعدة أو تعبير أو اختصار لحفظه.</span>
              </div>
            `
                : `
              <div class="space-y-2.5">
                ${filteredBookmarks
                  .map((bm) => {
                    const meta = typeMeta[bm.type] || typeMeta.rule;
                    return `
                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3">
                      <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <span class="px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${meta.cls}"><i class="fa-solid ${meta.icon} mr-1"></i>${meta.label}</span>
                          ${bm.code ? `<span class="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold">${escapeB1Html(bm.code)}</span>` : ""}
                        </div>
                        <div class="font-extrabold text-sm text-slate-900 dark:text-white" dir="auto">${escapeB1Html(bm.title || "")}</div>
                        ${bm.subtitle ? `<div class="text-xs text-slate-600 dark:text-slate-300" dir="auto">${escapeB1Html(bm.subtitle)}</div>` : ""}
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="PROGRESS_APP.openBookmark('${escapeB1Attr(bm.key)}')" class="px-3 py-1.5 rounded-xl bg-brand-700 hover:bg-brand-600 text-white text-xs font-bold">Öffnen • فتح</button>
                        <button type="button" onclick="PROGRESS_APP.removeBookmark('${escapeB1Attr(bm.key)}')" class="p-2 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-600 dark:text-red-300 hover:bg-red-600 hover:text-white text-xs transition" title="Entfernen / إزالة">
                          <i class="fa-solid fa-trash-can"></i>
                        </button>
                      </div>
                    </div>
                  `;
                  })
                  .join("")}
              </div>
            `
            }
          </section>

          <!-- Lesetexte progress and saved items -->
          <section class="book-page rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-700 space-y-4">
            <div id="lesetexte-progress-card" class="space-y-3"></div>
            <div id="lesetexte-results-card" class="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3"></div>
          </section>

          <!-- LocalStorage Notice -->
          <div class="p-4 rounded-2xl bg-blue-50 dark:bg-slate-800/80 border border-blue-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <div><i class="fa-solid fa-circle-info text-brand-600 mr-1"></i><strong>Hinweis:</strong> Ohne Anmeldung wird dein Fortschritt lokal in diesem Browser gespeichert. Wenn du angemeldet bist, wird er mit deinem Konto synchronisiert und kann auf anderen Geräten verfügbar sein.</div>
            <div class="ar-text"><strong>ملاحظة:</strong> بدون تسجيل دخول، يتم حفظ تقدّمك محليًا في هذا المتصفح. عند تسجيل الدخول، تتم مزامنته مع حسابك ويمكنك متابعة تقدمك على أجهزتك الأخرى.</div>
          </div>
        </div>
      `;
        window.LESETEXTE?.renderProgressSummary?.();
      }
      function saveBookData() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(bookData));
          updateStatsBadges();
        } catch (e) {}
      }

      function saveQuizBank() {
        try {
          bookData.forEach((chapter) => {
            const id = String(chapter.id || "").toLowerCase();
            if (Array.isArray(quizBank[id])) quizBank[id] = normalizeQuizQuestionList(id, quizBank[id]);
          });
          localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(quizBank));
          updateStatsBadges();
        } catch (e) {}
      }

      function saveShortcutsBank() {
        try {
          localStorage.setItem(
            SHORTCUTS_STORAGE_KEY,
            JSON.stringify(shortcutsBank),
          );
        } catch (e) {}
      }

      function getTotalQuizCount() {
        let total = 0;
        Object.keys(quizBank).forEach((k) => {
          if (Array.isArray(quizBank[k])) total += quizBank[k].length;
        });
        return total;
      }

      function updateStatsBadges() {
        const chBadge = document.getElementById("totalChaptersBadge");
        const stBadge = document.getElementById("totalStrukturenBadge");
        const qzBadge = document.getElementById("totalQuizBadge");
        if (chBadge) chBadge.textContent = bookData.length;
        let totalS = 0;
        bookData.forEach((c) => {
          if (c.structures) totalS += c.structures.length;
        });
        if (stBadge) stBadge.textContent = totalS;
        if (qzBadge) qzBadge.textContent = getTotalQuizCount();
      }

      // ==================== SIDEBAR & NAVIGATION ====================
      function renderSidebarChapters() {
        const container = document.getElementById("chapterListContainer");
        if (!container) return;

        container.innerHTML = bookData
          .map((ch) => {
            const isActive =
              (currentViewMode === "book" &&
                !isChapterIndexView &&
                currentChapterId === ch.id) ||
              (currentViewMode === "quiz" && selectedQuizChapter === ch.id);
            const rulesCount = ch.rules ? ch.rules.length : 0;
            const struktCount = ch.structures ? ch.structures.length : 0;
            const qCount = (quizBank[ch.id] || []).length;

            return `
          <button
            onclick="handleSidebarChapterClick('${ch.id}')"
            class="w-full text-left p-3 rounded-xl transition flex items-start gap-3 border ${
              isActive
                ? "bg-brand-50 dark:bg-brand-900/40 border-brand-600 dark:border-amber-400 shadow-sm"
                : "bg-white dark:bg-slate-800/40 border-slate-100 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700/50"
            }"
          >
            <span class="px-2.5 py-1 rounded-lg text-xs font-extrabold shrink-0 ${
              isActive
                ? "bg-brand-700 dark:bg-amber-500 text-white dark:text-slate-950"
                : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
            }">
              ${ch.code}${PROGRESS_APP.isChapterCompleted(ch.id) ? " ✓" : ""}
            </span>
            <div class="flex-1 min-w-0">
              <div class="de-text font-bold text-xs text-slate-900 dark:text-white truncate">${ch.titleDe.replace(/^Kapitel \d+:\s*/i, "")}</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">${ch.titleAr ? ch.titleAr.replace(/^(?:الفصل|Kapitel)\s*\d*\s*:?\s*/i, "") : ch.titleDe}</div>
              <div class="flex items-center gap-2 mt-1.5 text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
                <span><i class="fa-solid fa-scale-balanced mr-0.5"></i>${rulesCount} Regeln</span>
                <span>•</span>
                <span><i class="fa-solid fa-star mr-0.5"></i>${struktCount} Redemittel</span>
                <span>•</span>
                <span class="text-amber-600 dark:text-amber-400"><i class="fa-solid fa-circle-question mr-0.5"></i>${qCount}</span>
              </div>
            </div>
          </button>
        `;
          })
          .join("");

        updateStatsBadges();
      }

      function handleSidebarChapterClick(chId) {
        if (currentViewMode === "quiz") {
          selectQuizChapter(chId);
        } else {
          selectChapter(chId);
        }
      }

      function selectChapter(chId) {
        currentChapterId = chId;
        PROGRESS_APP.setLastChapter(chId);
        currentViewMode = "book";
        isChapterIndexView = false;
        updateModeButtonsUI();
        renderSidebarChapters();
        renderSingleChapter(chId);
        const mainScroller = document.getElementById("mainContentArea");
        if (mainScroller) mainScroller.scrollTop = 0;
        window.scrollTo({ top: 0, behavior: "smooth" });
        saveNavigationState();
        const sidebar = document.getElementById("sidebarNav");
        if (
          window.innerWidth < 1024 &&
          !sidebar.classList.contains("-translate-x-full")
        ) {
          toggleSidebar();
        }
      }

      function switchViewMode(mode, preserveBookLesson = false, skipScrollToTop = false) {
        if (currentViewMode === "quiz" && mode !== "quiz") examSaveActive();
        currentViewMode = mode;
        // Opening Lesetexte from the menu shows its index; restoring a page passes which one.
        window.SPEKTRUM_LESSON = (mode === "lesetexte" && window.SPEKTRUM_PENDING_LESSON) || "";
        window.SPEKTRUM_PENDING_LESSON = "";
        if (window.LESETEXTE?.setSidebarControl) window.LESETEXTE.setSidebarControl(mode === "lesetexte");
        window.dispatchEvent(new Event("spektrum:safe-update-check"));
        updateModeButtonsUI();
        renderSidebarChapters();
        if (mode === "home") {
          renderHomeView();
        } else if (mode === "book") {
          if (!preserveBookLesson) isChapterIndexView = true;
          renderBookView();
        } else if (mode === "dictionary") {
          if (typeof window.openDictionaryPage === "function") window.openDictionaryPage();
          // After a reload the page script may not have run yet.
          else document.addEventListener("DOMContentLoaded", () => {
            if (currentViewMode === "dictionary") window.openDictionaryPage?.();
          }, { once: true });
        } else if (mode === "appendix") {
          renderAppendixView();
        } else if (mode === "dialogues") {
          renderDialoguesView();
        } else if (mode === "quiz") {
          initQuizSession(selectedQuizChapter);
          renderQuizView();
        } else if (mode === "shortcuts") {
          renderShortcutsView();
        } else if (mode === "progress") {
          renderProgressView();
        } else if (mode === "lesetexte") {
          const renderLesetexte = window.renderLesetexteView || window.LESETEXTE?.render;
          if (typeof renderLesetexte === "function") {
            try {
              const result = renderLesetexte();
              if (result && typeof result.catch === "function") result.catch((error) => {
                console.error("Lesetexte render failed:", error);
                const target = document.getElementById("contentViewport");
                if (target) target.innerHTML = '<section class="lesetexte-root p-5 rounded-xl border border-red-200 bg-red-50 text-red-700">تعذر فتح صفحة Lesetexte. حدّث الصفحة وحاول مرة أخرى.</section>';
              });
            } catch (error) {
              console.error("Lesetexte render failed:", error);
              const target = document.getElementById("contentViewport");
              if (target) target.innerHTML = '<section class="lesetexte-root p-5 rounded-xl border border-red-200 bg-red-50 text-red-700">تعذر فتح صفحة Lesetexte. حدّث الصفحة وحاول مرة أخرى.</section>';
            }
          } else {
            const target = document.getElementById("contentViewport");
            if (target) target.innerHTML = '<section class="lesetexte-root p-5 rounded-xl border border-red-200 bg-red-50 text-red-700">ملف Lesetexte لم يتم تحميله. حدّث الصفحة وحاول مرة أخرى.</section>';
          }
        }
        const mainScroller = document.getElementById("mainContentArea");
        if (!skipScrollToTop) {
          if (mainScroller) mainScroller.scrollTop = 0;
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        saveNavigationState();
      }

      function renderBookView() {
        if (isChapterIndexView) {
          renderChapterIndexPage();
        } else {
          renderSingleChapter(currentChapterId);
        }
      }

      // ===== Kapitel-Index: مربعات متقسمة كل اثنين جنب بعض بدون خروج للنص =====
      function renderChapterIndexPage() {
        const container = document.getElementById("contentViewport");
        if (!container) return;

        const chapters =
          typeof bookData !== "undefined" && Array.isArray(bookData)
            ? bookData
            : typeof INITIAL_BOOK_DATA !== "undefined" &&
                Array.isArray(INITIAL_BOOK_DATA)
              ? INITIAL_BOOK_DATA
              : [];

        if (!chapters.length) {
          container.innerHTML =
            '<div class="bg-white dark:bg-slate-800 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-700"><p class="font-bold">Keine Kapitel vorhanden. Öffnen Sie das Bearbeitungsmenü und fügen Sie ein neues Kapitel hinzu.</p></div>';
          return;
        }

        const cardsHtml = chapters
          .map((ch) => {
            const rules = Array.isArray(ch.rules) ? ch.rules : [];
            const structuresCount = Array.isArray(ch.structures) ? ch.structures.length : 0;
            const dialoguesCount = Array.isArray(ch.dialogues) ? ch.dialogues.length : 0;
            const rulesListHtml = rules.length
              ? rules
                  .map(
                    (r, idx) => `
              <div class="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 text-xs sm:text-sm text-slate-700 dark:text-slate-200 min-w-0">
                <span class="px-2 py-0.5 rounded-lg bg-brand-100 dark:bg-brand-900/50 text-brand-800 dark:text-amber-300 font-extrabold text-[11px] shrink-0 mt-0.5">
                  ${escapeB1Html(String(r.num ?? idx + 1))}
                </span>
                <div class="flex-1 min-w-0 leading-snug">
                  <span class="font-bold de-text text-slate-900 dark:text-white break-words inline-block">
                    ${escapeB1Html(r.titleDe || "")}
                  </span>
                  ${
                    r.titleAr
                      ? `
                    <div class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 ar-text break-words mt-1">
                      • ${escapeB1Html(r.titleAr)}
                    </div>
                  `
                      : ""
                  }
                </div>
              </div>
            `,
                  )
                  .join("")
              : '<div class="text-xs text-slate-400 py-1 col-span-2">لا توجد قواعد مسجلة لهذا الفصل.</div>';

            return `
          <div class="book-page rounded-2xl p-5 border border-slate-200 dark:border-slate-700 text-right flex flex-col gap-4 w-full overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2.5 min-w-0">
                <span class="px-2.5 py-1 rounded-lg bg-brand-800 text-white text-xs font-extrabold shrink-0">${escapeB1Html(ch.code || "")}</span>
                <h3 class="sp-gradient-heading font-extrabold text-base sm:text-lg de-text">${escapeB1Html(ch.titleDe || "")}</h3>
                ${ch.titleAr ? `<span class="text-xs sm:text-sm font-bold text-brand-700 dark:text-amber-300 ar-text">(${escapeB1Html(ch.titleAr)})</span>` : ""}
              </div>
              <button type="button" onclick="openChapterFromB1Index('${escapeB1Attr(ch.id)}')"
                class="chapter-index-action text-xs font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition shrink-0 cursor-pointer">
                <span>فتح الدرس</span>
                <i class="fa-solid fa-arrow-left text-[11px]"></i>
              </button>
            </div>

            ${ch.curriculumTopics ? `
              <div class="rounded-xl bg-brand-50/70 dark:bg-slate-900/60 border border-brand-100 dark:border-slate-700 p-3 text-xs sm:text-sm leading-7 text-slate-600 dark:text-slate-300">
                <span class="font-extrabold text-brand-800 dark:text-amber-300">Themen des Kapitels:</span>
                <span>${escapeB1Html(ch.curriculumTopics)}</span>
              </div>
            ` : ""}
            <div class="flex flex-wrap gap-2 text-[11px] font-extrabold"><span class="chapter-metric chapter-metric-grammar px-2.5 py-1.5 rounded-lg">Grammatik: ${rules.length}</span><span class="chapter-metric chapter-metric-structures px-2.5 py-1.5 rounded-lg">Redemittel: ${structuresCount}</span><span class="chapter-metric chapter-metric-dialogues px-2.5 py-1.5 rounded-lg">Dialoge: ${dialoguesCount}</span></div>
            <div class="pt-3 border-t border-slate-100 dark:border-slate-700/70 space-y-2.5">
              <div class="text-xs font-extrabold text-slate-500 dark:text-slate-400">القواعد المشروحة (${rules.length}):</div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 w-full">
                ${rulesListHtml}
              </div>
            </div>
          </div>
        `;
          })
          .join("");

        container.innerHTML = `
        <section class="space-y-5">
          
          <div class="chapter-index-header rounded-2xl p-5 sm:p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="sp-gradient-heading font-extrabold text-xl sm:text-2xl">Lektionen – Grammatikübersicht</h2>
              <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">Wählen Sie eine Lektion aus, um Grammatik, Redemittel und Dialoge zu öffnen.</p>
            </div>
            <span class="chapter-index-action chapter-count-badge px-3 py-1.5 rounded-xl text-xs font-extrabold">
              ${chapters.length} فصول
            </span>
          </div>
          <div class="flex flex-col gap-4">${cardsHtml}</div>
        </section>
      `;
      }
      function openChapterFromB1Index(chapterId) {
        selectChapter(chapterId);
      }

      function escapeB1Html(str) {
        return String(str).replace(
          /[&<>"']/g,
          (m) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            })[m],
        );
      }

      function renderGrammarRuleExplanation(rawText) {
        const escaped = escapeB1Html(String(rawText ?? ""));
        return escaped.replace(/\([^()]*[A-Za-zÄÖÜäöüß][^()]*\)|„[^“]*[A-Za-zÄÖÜäöüß][^“]*“|&quot;[^&]*[A-Za-zÄÖÜäöüß][^&]*&quot;/g, (match) =>
          `<span class="grammar-de-example" dir="ltr" lang="de">${match}</span>`
        );
      }

      function escapeB1Attr(str) {
        return String(str).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      }

      function escapeA2Html(str) {
        return String(str).replace(
          /[&<>"']/g,
          (m) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            })[m],
        );
      }

      function updateModeButtonsUI() {
        const modes = {
          book: document.getElementById("modeBookBtn"),
          appendix: document.getElementById("modeAppendixBtn"),
          dialogues: document.getElementById("modeDialoguesBtn"),
          quiz: document.getElementById("modeQuizBtn"),
          shortcuts: document.getElementById("modeShortcutsBtn"),
          progress: document.getElementById("modeProgressBtn"),
          lesetexte: document.getElementById("modeLesetexteBtn"),
        };
        Object.keys(modes).forEach((k) => {
          if (!modes[k]) return;
          const span = k === "quiz" || k === "progress" ? "col-span-2 " : "";
          if (k === currentViewMode) {
            modes[k].className =
              span +
              "py-2 px-2 rounded-lg bg-white dark:bg-brand-600 text-brand-800 dark:text-white shadow-sm transition flex items-center justify-center gap-1";
          } else {
            modes[k].className =
              span +
              "py-2 px-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white/60 transition flex items-center justify-center gap-1";
          }
        });
      }


      // ==================== PRIVACY POLICY ====================
      function renderPrivacyPolicyContent() {
        return '<div class="space-y-5 text-sm leading-8 text-slate-700 dark:text-slate-200 ar-text">' +
          '<div><h2 class="font-extrabold text-lg mb-2">1. البيانات التي نجمعها</h2><p>قد نجمع بيانات الحساب الأساسية مثل الاسم والبريد الإلكتروني والصورة الشخصية ومعرّف الحساب المرتبط بتسجيل الدخول باستخدام Google.</p><p class="mt-2">وقد نعالج بيانات التعلم، مثل الدروس المكتملة، وآخر درس وصلت إليه، ونتائج الاختبارات، والإجابات اللازمة لتصحيحها، والقواعد المحفوظة في المفضلة أو الإشارات المرجعية.</p><p class="mt-2">وقد تُعالج معلومات تقنية أساسية عن الجهاز والمتصفح وبيانات تشغيل الموقع وحمايته عند توفرها.</p></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">2. كيفية استخدام بياناتك</h2><ul class="list-disc pr-6 space-y-1"><li>إنشاء حسابك والتحقق من هويتك.</li><li>حفظ تقدمك الدراسي ومزامنته بين أجهزتك.</li><li>حفظ نتائج الاختبارات والإشارات المرجعية.</li><li>إدارة صلاحيات الوصول ومفاتيح الدخول الخاصة بالموقع.</li><li>تحسين تجربة التعلم وتشخيص المشكلات التقنية وحماية المنصة.</li></ul></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">3. تخزين البيانات وحمايتها</h2><p>يستخدم الموقع خدمات Google Firebase للمصادقة وتسجيل الدخول وحفظ بيانات التقدم الدراسي. تُخزّن البيانات المرتبطة بحسابك في خدمات Firebase المرتبطة بالمشروع، وتُتخذ إجراءات تقنية معقولة لحمايتها من الوصول أو التعديل غير المصرح بهما. ومع ذلك، لا يمكن ضمان أمان أي خدمة إلكترونية بنسبة 100%.</p></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">4. الخدمات الخارجية</h2><p>قد يعتمد الموقع على خدمات خارجية لتشغيل وظائفه، ومنها Google Authentication وFirebase Authentication وCloud Firestore وVercel للاستضافة إذا كان النشر يتم من خلالها. وتخضع معالجة البيانات لدى هذه الجهات لسياساتها وشروطها الخاصة:</p><ul class="list-disc pr-6 space-y-1 mt-2 de-text"><li><a class="text-brand-700 dark:text-amber-400 underline" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a></li><li><a class="text-brand-700 dark:text-amber-400 underline" href="https://firebase.google.com/support/privacy" target="_blank" rel="noopener noreferrer">Firebase Privacy and Security</a></li><li><a class="text-brand-700 dark:text-amber-400 underline" href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noopener noreferrer">Vercel Privacy Policy</a></li></ul></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">5. مشاركة البيانات</h2><p>لا نبيع بيانات المستخدمين الشخصية ولا نتاجر بها. ولا تتم مشاركة البيانات إلا بالقدر اللازم لتشغيل الموقع وتقديم خدماته عبر مزودي الخدمات المذكورين، أو عند وجود التزام قانوني يستوجب ذلك.</p></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">6. الاحتفاظ بالبيانات وحذف الحساب</h2><p>نحتفظ بالبيانات ما دامت هناك حاجة إليها لتقديم خدمات الموقع وتحقيق الأغراض الموضحة في هذه السياسة، مع مراعاة الالتزامات القانونية المعمول بها. لطلب حذف الحساب أو البيانات الشخصية، يُرجى التواصل مع إدارة الموقع من خلال وسيلة التواصل الرسمية المتاحة عند توفيرها. وقد يتطلب الحذف اتخاذ إجراءات منفصلة في خدمات Google أو Firebase بحسب مكان تخزين البيانات.</p></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">7. مسؤولية المستخدم</h2><ul class="list-disc pr-6 space-y-1"><li>الحفاظ على أمان حساب Google وعدم مشاركة بيانات الدخول.</li><li>استخدام الموقع للأغراض التعليمية المشروعة.</li><li>عدم محاولة الوصول إلى حسابات أو بيانات مستخدمين آخرين.</li></ul></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">8. خصوصية الطلاب</h2><p>تُستخدم البيانات المرتبطة بالتعلم في الحدود التعليمية والتشغيلية الموضحة في هذه السياسة. وإذا كان المستخدم دون السن القانوني المعمول به، فيجب مراعاة متطلبات موافقة ولي الأمر والضوابط القانونية ذات الصلة.</p></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">9. تحديث سياسة الخصوصية</h2><p>قد نحدّث هذه السياسة عند تطوير الموقع أو تغيير الخدمات المستخدمة أو المتطلبات القانونية. عند إجراء تغيير جوهري، قد نطلب منك مراجعة الإصدار الجديد والموافقة عليه قبل مواصلة استخدام المحتوى والخدمات التي تتطلب تسجيل الدخول.</p><p class="mt-2 font-bold">رقم إصدار السياسة: <bdi dir="ltr">1.0</bdi></p><p class="font-bold">تاريخ آخر تحديث: 6 ديسمبر 2026</p></div>' +
          '<div><h2 class="font-extrabold text-lg mb-2">10. التواصل معنا</h2><p>إذا كانت لديك أسئلة أو طلبات متعلقة ببياناتك الشخصية أو بهذه السياسة، يمكنك التواصل مع إدارة Spektrum Deutsch B1+ من خلال وسيلة التواصل الرسمية التي ستُضاف إلى الموقع لاحقًا.</p></div>' +
          '<p class="pt-4 border-t border-slate-200 dark:border-slate-700 font-bold">باستخدامك لمنصة Spektrum Deutsch B1+، فإنك تقر بأنك قرأت سياسة الخصوصية وفهمت كيفية التعامل مع بياناتك، وتوافق عليها وفقًا لما هو موضح أعلاه.</p></div>';
      }

      function renderPrivacyPolicyPage() {
        const viewport = document.getElementById("contentViewport");
        if (!viewport) return;
        viewport.innerHTML = '<div class="space-y-5"><nav class="book-page rounded-2xl p-3 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"><button type="button" onclick="returnFromPrivacyPolicy()" class="px-4 py-2 rounded-xl bg-brand-50 dark:bg-slate-900 text-brand-800 dark:text-amber-300 text-xs font-extrabold"><i class="fa-solid fa-arrow-right ml-1"></i> العودة للرئيسية</button><span class="text-xs font-bold text-slate-500 dark:text-slate-400">Privacy Policy • v1.0</span></nav><section class="max-w-4xl mx-auto book-page rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700"><div class="mb-6 text-center"><div class="w-14 h-14 mx-auto mb-3 rounded-2xl bg-brand-50 dark:bg-slate-900 text-brand-700 dark:text-amber-300 flex items-center justify-center text-2xl"><i class="fa-solid fa-shield-halved"></i></div><h1 class="text-2xl font-extrabold">سياسة الخصوصية</h1><p class="text-sm text-slate-500 mt-1">Spektrum Deutsch B1+</p><p class="text-xs text-slate-400 mt-2">آخر تحديث: 6 ديسمبر 2026 • الإصدار 1.0</p></div>' + renderPrivacyPolicyContent() + '</section></div>';
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      window.renderPrivacyPolicyPage = renderPrivacyPolicyPage;

      // ==================== HOME VIEW ====================
      function renderHomeView() {
        const viewport = document.getElementById("contentViewport");
        const totalChapters = bookData.length;
        const totalStructures = bookData.reduce(
          (s, c) => s + (c.structures ? c.structures.length : 0),
          0,
        );
        const totalDialogues = bookData.reduce(
          (s, c) => s + (c.dialogues ? c.dialogues.length : 0),
          0,
        );
        const totalShortcuts =
          Object.values(shortcutsBank || {}).reduce(
            (s, a) => s + (Array.isArray(a) ? a.length : 0),
            0,
          ) +
          bookData.reduce(
            (s, c) => s + (c.rules || []).filter((r) => r.shortcut).length,
            0,
          );
        const totalQuiz = getTotalQuizCount();

        const cards = [
          {
            mode: "book",
            icon: "fa-book-open",
            color: "brand",
            title: "Kapitel",
            desc: "Alle Grammatikregeln, Tabellen und Beispiele.",
            count: `${totalChapters} Kapitel`,
          },
          {
            mode: "quiz",
            icon: "fa-circle-question",
            color: "amber",
            title: "Übungen",
            desc: "Interaktive Tests nach Kapitel oder Modelltests.",
            count: `${totalQuiz} Fragen`,
          },
          {
            mode: "shortcuts",
            icon: "fa-bolt",
            color: "purple",
            title: "Lerntipps & Tricks",
            desc: "Eselsbrücken und schnelle Merkhilfen.",
            count: `${totalShortcuts} Tipps`,
          },
          {
            mode: "dictionary",
            icon: "fa-book-atlas",
            color: "brand",
            title: "Wörterbuch",
            desc: "Mehrere Bedeutungen und Synonyme nach Kapitel.",
            count: "K1–K12",
          },
          {
            mode: "dialogues",
            icon: "fa-comments",
            color: "dialogues",
            title: "Dialoge",
            desc: "Alltagsdialoge zum Lesen und Üben.",
            count: `${totalDialogues} Dialoge`,
          },
          {
            mode: "appendix",
            icon: "fa-star",
            color: "orange",
            title: "Redemittel",
            desc: "Wichtige Strukturen und Wendungen im Überblick.",
            count: `${totalStructures} Redemittel`,
          },
          {
            mode: "lesetexte",
            icon: "fa-book-open",
            color: "emerald",
            title: "Lesetexte",
            desc: "Deutsche Lesetexte mit Übersetzung, Erklärungen und Wortschatz.",
            count: "14 Hauptthemen • 156 Unterthemen",
          },
          {
            mode: "progress",
            icon: "fa-chart-line",
            color: "emerald",
            title: "Mein Fortschritt • تقدّمي",
            desc: "Erledigte Kapitel, Quiz-Ergebnisse & Lesezeichen.",
            count: `${totalChapters ? Math.round((PROGRESS_APP.load().completedChapters.filter((id) => bookData.some((c) => c.id === id)).length / totalChapters) * 100) : 0}%`,
            wide: true,
          },
        ];

        const badgeCls = {
          brand:
            "bg-brand-100 text-brand-800 dark:bg-transparent dark:text-emerald-300",
          orange:
            "bg-orange-100 text-orange-800 dark:bg-transparent dark:text-orange-300",
          emerald:
            "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
          dialogues:
            "bg-emerald-100 text-emerald-800 dark:bg-transparent dark:text-emerald-300",
          purple:
            "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
          amber:
            "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
        };

        viewport.innerHTML = `
        <div class="space-y-6">
          
          <div class="book-page chapter-hero rounded-3xl p-6 sm:p-8 shadow-lg">
            <h1 class="home-book-title de-text text-2xl sm:text-3xl font-extrabold">${SITE_CONFIG.TITLE}</h1>
            <p class="text-xs sm:text-sm text-emerald-100 mt-1">${SITE_CONFIG.SUBTITLE}</p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${cards
              .map(
                (c) => `
              <button onclick="${c.mode === "quiz" ? "renderExamIndexPage()" : "switchViewMode('" + c.mode + "\')"}" class="${c.wide ? "sm:col-span-2" : ""} text-left book-page rounded-2xl p-5 border border-slate-200 dark:border-slate-700 hover:border-brand-600 dark:hover:border-amber-400 hover:-translate-y-0.5 transition flex flex-col items-stretch gap-3 min-w-0">
                <div class="flex items-start justify-between gap-3 min-w-0 w-full">
                  <div class="flex items-center gap-3.5 min-w-0 flex-1">
                    <div class="w-11 h-11 rounded-xl ${badgeCls[c.color]} flex items-center justify-center text-lg shrink-0">
                      <i class="fa-solid ${c.icon}"></i>
                    </div>
                    <div class="min-w-0 flex-1">
                      <h2 class="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white break-words">${c.title}</h2>
                    </div>
                  </div>
                  <span class="px-2.5 py-1 rounded-full text-xs font-extrabold text-center leading-tight whitespace-normal break-words max-w-[48%] min-w-0 shrink ${badgeCls[c.color]}">${c.count}</span>
                </div>
                <p class="w-full text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">${c.desc}</p>
              </button>
            `,
              )
              .join("")}
          </div>
          <footer class="book-page rounded-2xl border border-slate-200 dark:border-slate-700 p-5 text-center space-y-2">
            <button type="button" onclick="renderPrivacyPolicyPage()" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-50 dark:bg-slate-900 text-brand-800 dark:text-amber-300 hover:bg-brand-100 dark:hover:bg-slate-700 text-sm font-extrabold transition">
              <i class="fa-solid fa-shield-halved"></i> سياسة الخصوصية
            </button>
            <p class="text-[11px] text-slate-400">Spektrum Deutsch B1+ • Privacy Policy v1.0</p>
          </footer>
        </div>
      `;
      }

      // Isolate Arabic and Latin runs in mixed-language text without
      // changing, translating, correcting, or reordering the stored wording.
      function getStrongTextDirection(char) {
        if (/\p{Script=Arabic}/u.test(char)) return "rtl";
        if (/\p{Script=Latin}/u.test(char)) return "ltr";
        return null;
      }

      function firstStrongTextDirection(value) {
        for (const char of String(value || "")) {
          const direction = getStrongTextDirection(char);
          if (direction) return direction;
        }
        return "ltr";
      }

      // Assign a base direction to text blocks that do not already declare one.
      // This also covers Arabic-only or German-only text, not just mixed text nodes.
      function applyAutomaticTextDirection(root) {
        if (!root) return;
        const selector = [
          "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "td", "th",
          "label", "blockquote", "dd", "dt", "figcaption",
          "span", "b", "strong", "em", "a", "small",
          ".grammar-explanation-card", ".shortcut-card", ".rule-shortcut-card",
          ".chapter-redemittel-title", ".chapter-redemittel-translation",
          ".chapter-redemittel-example", "div"
        ].join(",");
        const elements = [];
        if (root.nodeType === Node.ELEMENT_NODE && root.matches(selector))
          elements.push(root);
        if (root.querySelectorAll)
          elements.push(...root.querySelectorAll(selector));

        elements.forEach((el) => {
          if (el.hasAttribute("dir") ||
              el.matches("bdi, code, pre, script, style, textarea, input, select, option, .de-text, .ar-text, .mixed-content, .struktur-highlight, [contenteditable='true']"))
            return;
          // A wrapper containing other block elements should not receive its own
          // direction; its actual text blocks will be handled individually.
          if (el.tagName === "DIV" &&
              el.querySelector("p,h1,h2,h3,h4,h5,h6,li,td,th,blockquote,dd,dt,figcaption,div"))
            return;
          const value = el.textContent || "";
          if (!/[\p{Script=Arabic}\p{Script=Latin}]/u.test(value)) return;
          el.setAttribute("dir", firstStrongTextDirection(value));
        });
      }

      function isolateMixedDirectionTextNode(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE || !node.parentNode)
          return;
        const parent = node.parentElement;
        if (
          parent &&
          parent.closest("bdi, code, pre, script, style, textarea, input, select, option")
        )
          return;

        const value = node.nodeValue || "";
        const hasArabic = /\p{Script=Arabic}/u.test(value);
        const hasLatin = /\p{Script=Latin}/u.test(value);
        if (!hasArabic || !hasLatin) return;

        const explicit = parent
          ? parent.closest('[dir="rtl"], [dir="ltr"], [dir="auto"]')
          : null;
        let baseDirection = null;
        if (explicit) {
          baseDirection =
            explicit.getAttribute("dir") === "auto"
              ? firstStrongTextDirection(explicit.textContent || value)
              : explicit.getAttribute("dir");
          if (explicit.getAttribute("dir") === "auto")
            explicit.setAttribute("dir", baseDirection);
        }

        if (!baseDirection && parent) {
          const context = parent.closest(".mixed-content, .ar-text, .de-text");
          if (context) {
            baseDirection = context.classList.contains("de-text")
              ? firstStrongTextDirection(context.textContent || value)
              : "rtl";
            if (!context.hasAttribute("dir"))
              context.setAttribute("dir", baseDirection);
          } else {
            const textBlock =
              parent.closest(
                "p, h1, h2, h3, h4, h5, h6, li, td, th, label, .chapter-redemittel-title, .chapter-redemittel-translation, .chapter-redemittel-example, .struktur-highlight",
              ) || (parent.children.length === 0 ? parent : null);
            baseDirection = firstStrongTextDirection(
              textBlock ? textBlock.textContent : value,
            );
            if (textBlock && !textBlock.hasAttribute("dir"))
              textBlock.setAttribute("dir", baseDirection);
          }
        }
        if (!baseDirection) baseDirection = firstStrongTextDirection(value);

        // Keep punctuation with the language it encloses. Neutral characters
        // are buffered until the next strong character tells us whether they
        // are opening punctuation (belongs to the next run) or closing
        // punctuation (belongs to the previous run).
        const groups = [];
        let currentDirection = null;
        let currentText = "";
        let pendingNeutral = "";

        const openingPunctuation = /[([{«‹“‘„「『【〔〈《]/u;
        const closingPunctuation = /[)\]}»›”’」』】〕〉》]/u;
        const quotePunctuation = /["'“”‘’«»‹›„]/u;

        function flushRun() {
          if (currentDirection && currentText) {
            groups.push({ direction: currentDirection, text: currentText });
          }
        }

        for (const char of value) {
          const direction = getStrongTextDirection(char);

          if (!direction) {
            if (currentDirection) pendingNeutral += char;
            else currentText += char;
            continue;
          }

          if (!currentDirection) {
            currentDirection = direction;
            currentText += char;
            continue;
          }

          if (direction === currentDirection) {
            currentText += pendingNeutral + char;
            pendingNeutral = "";
            continue;
          }

          const neutralHasOpening = openingPunctuation.test(pendingNeutral);
          const neutralHasClosing = closingPunctuation.test(pendingNeutral);
          const neutralHasQuote = quotePunctuation.test(pendingNeutral);

          if (
            (neutralHasOpening && !neutralHasClosing) ||
            (neutralHasQuote && currentDirection === "rtl")
          ) {
            // Example: Arabic (GermanWord — move the opening bracket to LTR.
            flushRun();
            currentDirection = direction;
            currentText = pendingNeutral + char;
          } else if (
            neutralHasClosing ||
            (neutralHasQuote && currentDirection === "ltr")
          ) {
            // Example: GermanWord) Arabic — keep the closing bracket with LTR.
            currentText += pendingNeutral;
            flushRun();
            currentDirection = direction;
            currentText = char;
          } else {
            // Plain spaces and other neutral separators stay with the preceding
            // run; the next language run starts cleanly.
            currentText += pendingNeutral;
            flushRun();
            currentDirection = direction;
            currentText = char;
          }
          pendingNeutral = "";
        }

        currentText += pendingNeutral;
        flushRun();
        if (!groups.length) return;

        const fragment = document.createDocumentFragment();
        groups.forEach((group) => {
          if (group.direction === baseDirection) {
            fragment.appendChild(document.createTextNode(group.text));
          } else {
            const bdi = document.createElement("bdi");
            bdi.setAttribute("dir", group.direction);
            bdi.className = group.direction === "rtl" ? "mixed-rtl" : "mixed-ltr";
            bdi.textContent = group.text;
            fragment.appendChild(bdi);
          }
        });
        node.parentNode.replaceChild(fragment, node);
      }

      
      // Render Markdown **bold** markers as semantic, theme-styled emphasis.
      // Runs on text nodes only, so existing HTML and user content stay intact.
      function renderMarkdownBoldTextNode(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE || !node.parentNode)
          return false;
        const parent = node.parentElement;
        if (
          parent &&
          parent.closest("bdi, code, pre, script, style, textarea, input, select, option, .sp-markdown-bold")
        )
          return false;
        const value = node.nodeValue || "";
        if (!value.includes("**")) return false;

        const pattern = /\*\*([\s\S]+?)\*\*/g;
        let match;
        let lastIndex = 0;
        let found = false;
        const fragment = document.createDocumentFragment();
        const generatedTextNodes = [];

        while ((match = pattern.exec(value)) !== null) {
          found = true;
          if (match.index > lastIndex) {
            const before = document.createTextNode(value.slice(lastIndex, match.index));
            fragment.appendChild(before);
            generatedTextNodes.push(before);
          }
          const emphasis = document.createElement("strong");
          emphasis.className = "sp-markdown-bold";
          const emphasizedText = document.createTextNode(match[1]);
          emphasis.appendChild(emphasizedText);
          fragment.appendChild(emphasis);
          generatedTextNodes.push(emphasizedText);
          lastIndex = pattern.lastIndex;
        }

        if (!found) return false;
        if (lastIndex < value.length) {
          const after = document.createTextNode(value.slice(lastIndex));
          fragment.appendChild(after);
          generatedTextNodes.push(after);
        }

        node.parentNode.replaceChild(fragment, node);
        generatedTextNodes.forEach((textNode) => isolateMixedDirectionTextNode(textNode));
        return true;
      }

function normalizeMixedDirectionSubtree(root) {
        if (!root) return;
        if (root.nodeType === Node.TEXT_NODE) {
          if (renderMarkdownBoldTextNode(root)) return;
          isolateMixedDirectionTextNode(root);
          applyAutomaticTextDirection(root.parentElement);
          return;
        }
        if (
          root.nodeType === Node.ELEMENT_NODE &&
          root.matches &&
          root.matches("bdi, code, pre, script, style, textarea, input, select, option")
        )
          return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach((node) => {
          if (!renderMarkdownBoldTextNode(node)) isolateMixedDirectionTextNode(node);
        });
        applyAutomaticTextDirection(root);
      }

      let mixedDirectionObserverInstalled = false;
      function installMixedDirectionObserver() {
        const viewport = document.getElementById("contentViewport");
        if (!viewport || mixedDirectionObserverInstalled) return;
        mixedDirectionObserverInstalled = true;
        normalizeMixedDirectionSubtree(viewport);
        const observer = new MutationObserver((records) => {
          records.forEach((record) => {
            if (record.type === "characterData") {
              isolateMixedDirectionTextNode(record.target);
              applyAutomaticTextDirection(record.target.parentElement);
            }
            record.addedNodes.forEach((node) => normalizeMixedDirectionSubtree(node));
          });
        });
        observer.observe(viewport, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }

      function renderMixedDirection(rawHtml) {
        const template = document.createElement("template");
        template.innerHTML = String(rawHtml ?? "");
        normalizeMixedDirectionSubtree(template.content);
        return template.innerHTML;
      }

      // ==================== CHAPTER RENDERER ====================
      function buildChapterHTML(ch, includePageBreak = false, printMode = false) {
        const printTopicsHTML = (ch.rules || [])
          .map((rule, index) => ({ title: String(rule.titleDe || rule.title || "").trim(), index }))
          .filter((item) => item.title)
          .map((item) => `<li class="print-chapter-topic-item" dir="ltr" lang="de"><bdi class="print-chapter-topic-number" dir="ltr">${item.index + 1}.</bdi><bdi class="print-chapter-topic-text" dir="ltr" lang="de">${escapeB1Html(item.title)}</bdi></li>`)
          .join("");

        if (customChapterHTML[ch.id] && !includePageBreak && !printMode) {
          return `<div id="chapterRenderRoot_${ch.id}" ${isEditMode ? 'contenteditable="true"' : ""}>${customChapterHTML[ch.id]}</div>`;
        }

        const rulesHTML = (ch.rules || [])
          .map((rule, rIdx) => {
            const tableHTML = rule.table
              ? `
          <div class="print-table-block print-keep-together my-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
            <table class="w-full text-xs sm:text-sm de-text border-collapse">
              <thead>
                <tr class="bg-brand-800 text-white">
                  ${rule.table.headers.map((h) => `<th class="p-3 font-bold border border-brand-700">${h}</th>`).join("")}
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
                ${rule.table.rows
                  .map(
                    (r, rIdx) => `
                  <tr class="${rIdx % 2 === 0 ? "bg-white dark:bg-slate-800" : "bg-slate-50 dark:bg-slate-800/60"}">
                    ${r.map((cell, cIdx) => `<td class="p-3 border border-slate-200 dark:border-slate-700 whitespace-pre-line ${cIdx === 0 ? "font-bold text-brand-800 dark:text-amber-400" : ""}">${cell}</td>`).join("")}
                  </tr>
                `,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        `
              : "";

            const examplesHTML = (rule.examples || [])
              .map(
                (ex) => `
          <div class="grammar-example-pair print-keep-together my-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3.5 border border-slate-200/80 dark:border-slate-700/80">
            <div class="grammar-example-de de-text font-bold text-slate-900 dark:text-white text-sm sm:text-base border-l-4 border-brand-600 pl-3 py-0.5">${ex.de}</div>
            <div class="grammar-example-ar ar-text text-slate-600 dark:text-slate-300 text-xs sm:text-sm border-r-2 border-teal-500 pr-3 mt-2">${ex.ar}</div>
          </div>
        `,
              )
              .join("");

            const linkedDictionaryWords = (window.SPEKTRUM_DICTIONARY?.chapters || []).flatMap((chapter) =>
              (chapter.words || []).filter((entry) => (entry.ruleLinks || []).some((link) => link.chapterId === ch.id && Number(link.ruleIndex) === rIdx))
            );
            const linkedDictionaryWordsHTML = linkedDictionaryWords.length ? `
              <div class="linked-dictionary-words rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 space-y-2">
                <h4 class="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">Wortschatz dieser Regel • كلمات مرتبطة بالقاعدة</h4>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${linkedDictionaryWords.map((entry) => {
                  const meaning = (entry.meanings || [])[0] || {};
                  return `<div class="rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 p-2"><div class="text-xs font-extrabold" dir="ltr" lang="de">${escapeA2Html(entry.word || "")}</div>${meaning.de ? `<div class="text-[11px] text-slate-600 dark:text-slate-300 mt-1" dir="ltr" lang="de">${escapeA2Html(meaning.de)}</div>` : ""}${meaning.ar ? `<div class="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5" dir="rtl" lang="ar">${escapeA2Html(meaning.ar)}</div>` : ""}</div>`;
                }).join("")}</div>
              </div>` : "";

            const ruleShortcuts = (shortcutsBank[ch.id] || []).filter((item) => {
              const placement = item.chapterPlacements && item.chapterPlacements[ch.id];
              const placements = Array.isArray(placement) ? placement : placement ? [placement] : [];
              return placements.includes("rule:" + rIdx);
            });
            const ruleShortcutsHTML = ruleShortcuts.map((item) => `
              <div class="print-keep-together rule-shortcut-card p-4 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-300/50 dark:border-purple-800/50 space-y-2">
                <div class="font-extrabold text-purple-800 dark:text-purple-300">${escapeA2Html(item.title || "Shortcut")}</div>
                ${renderShortcutRichContent(item)}
              </div>`).join("");

            return `
          <section class="grammar-rule-card book-page print-keep-together rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-700 space-y-4">
            <div class="grammar-rule-heading flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <div class="grammar-rule-title-group flex items-center gap-2.5">
                <span class="w-8 h-8 rounded-xl bg-teal-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">${rule.num}</span>
                <div class="grammar-rule-title-stack">
                  <div class="grammar-rule-title-de" dir="ltr" lang="de">${escapeB1Html(rule.titleDe || "")}</div>
                  <h3 class="grammar-rule-title-ar" dir="rtl" lang="ar">${renderMixedDirection(escapeB1Html(rule.titleAr || ""))}</h3>
                </div>
              </div>
              ${PROGRESS_APP.renderBookmarkBtn(`rule:${ch.id}:${rIdx}`, { type: "rule", chapterId: ch.id, code: ch.code, title: rule.titleDe || rule.titleAr, subtitle: rule.titleAr || "" })}
              ${isEditMode ? '<div class="no-print flex items-center gap-1"><button type="button" onclick="openEditContentModal(\'rule\',\'' + ch.id + '\',' + rIdx + ')" class="px-2 py-1 rounded-lg bg-blue-100 text-blue-700 text-xs font-bold"><i class="fa-solid fa-pen"></i> تعديل</button><button type="button" onclick="openDeleteSpecificContent(\'rule\',\'' + ch.id + '\',' + rIdx + ')" class="px-2 py-1 rounded-lg bg-red-100 text-red-700 text-xs font-bold"><i class="fa-solid fa-trash"></i> حذف</button></div>' : ""}
            </div>

            ${
              rule.deExplanation
                ? `
              <div class="print-keep-together grammatikregel-box p-3.5 rounded-xl bg-blue-50/70 dark:bg-slate-900/80 border-l-4 border-brand-700 de-text text-xs sm:text-sm text-slate-800 dark:text-slate-200 font-medium">
                <span class="font-extrabold text-brand-800 dark:text-blue-400 block mb-1"><i class="fa-solid fa-circle-info mr-1"></i>Grammatikregel (Deutsch):</span>
                ${renderGrammarRuleExplanation(rule.deExplanation)}
              </div>
            `
                : ""
            }

            <div class="print-keep-together grammar-explanation-card text-sm sm:text-base leading-relaxed" dir="rtl" lang="ar">
              <strong class="grammar-explanation-label text-teal-700 dark:text-teal-400 block mb-1" dir="ltr" lang="de"><i class="fa-solid fa-lightbulb mr-1"></i>Erklärung:</strong><div class="mixed-content whitespace-pre-line" dir="rtl" lang="ar">${renderMixedDirection(rule.arExplanation)}</div>
            </div>

            ${
              rule.satzbau
                ? (() => {
                    const defaultDemo = {
                      parts: [
                        {
                          cls: "sb-tok-1",
                          de: "Wir",
                          labelAr: "الفاعل / الضمير (Subjekt)",
                        },
                        {
                          cls: "sb-tok-2",
                          de: "lernen",
                          labelAr:
                            "الفعل المصرف في الموضع الثاني (Verb Pos. 2)",
                        },
                        {
                          cls: "sb-tok-3",
                          de: "jeden Tag",
                          labelAr: "ظرف الزمان / التكملة (Rest / Zeit)",
                        },
                        {
                          cls: "sb-tok-4",
                          de: "Deutsch.",
                          labelAr: "المفعول / بقية الجملة (Ende / Objekt)",
                        },
                      ],
                      ar: "نحن نتعلم الألمانية كل يوم.",
                    };
                    const roleToCls = {
                      subjekt: "sb-tok-1",
                      verb: "sb-tok-2",
                      rest: "sb-tok-3",
                      extra: "sb-tok-4",
                      "verb-final": "sb-tok-4",
                    };
                    const demo =
                      rule.satzbauDemo &&
                      Array.isArray(rule.satzbauDemo.parts) &&
                      rule.satzbauDemo.parts.length
                        ? {
                            parts: rule.satzbauDemo.parts.map((p, idx) => ({
                              cls:
                                p.cls ||
                                roleToCls[p.role] ||
                                `sb-tok-${(idx % 4) + 1}`,
                              de: p.de,
                              labelAr: p.labelAr || p.role,
                            })),
                            ar: rule.satzbauDemo.ar || "",
                          }
                        : defaultDemo;

                    return `
    <div class="print-keep-together satzbau-card p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 space-y-3">
      <div class="de-text text-xs sm:text-sm">
        <span class="font-extrabold text-brand-700 dark:text-amber-400 uppercase tracking-wider"><i class="fa-solid fa-sitemap mr-1.5"></i>Satzbau (Satzstruktur): </span>
        <span class="font-mono font-bold text-slate-900 dark:text-white">${rule.satzbau}</span>
      </div>
      <div class="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
        
        <div class="satzbau-example-line flex flex-wrap items-center gap-x-3 gap-y-2">
          <div class="de-text text-sm sm:text-base flex flex-wrap items-center gap-1.5">
            ${demo.parts.map((p) => `<span class="${p.cls} satzbau-example-token">${p.de}</span>`).join(" ")}
          </div>
          ${demo.ar ? `<span class="satzbau-sentence-translation ar-text text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200" dir="rtl" lang="ar">${demo.ar}</span>` : ""}
        </div>
        <div class="flex flex-wrap gap-2 pt-1">
          ${demo.parts
            .map(
              (p) => `
            <span class="satzbau-part-legend inline-flex items-center gap-1.5 text-xs bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
              <span class="${p.cls}" dir="ltr" lang="de">${p.de}</span>
              <span class="satzbau-part-label ar-text text-slate-600 dark:text-slate-300" dir="rtl" lang="ar">= ${escapeB1Html(p.labelAr)}</span>
            </span>
          `,
            )
            .join("")}
        </div>
      </div>
    </div>
  `;
                  })()
                : ""
            }

            ${tableHTML}

            ${
              rule.shortcut
                ? `
              <div class="print-keep-together rule-shortcut-card p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-500/40 border-l-4 border-l-teal-600 text-xs sm:text-sm">
                <div class="font-extrabold text-teal-800 dark:text-teal-300 mb-1 flex items-center gap-1.5">
                  <i class="fa-solid fa-wand-magic-sparkles"></i>
                  <span>Shortcut / Merktipp (Merkhilfe für Prüfungen):</span>
                </div>
                <div class="mixed-content whitespace-pre-line text-slate-700 dark:text-slate-200 leading-relaxed" dir="rtl" lang="ar">${renderMixedDirection(rule.shortcut)}</div>
              </div>
            `
                : ""
            }

            <div class="pt-2">
              <h4 class="font-bold text-xs sm:text-sm text-brand-800 dark:text-blue-300 mb-2 flex items-center gap-1.5">
                <i class="fa-solid fa-list-check"></i>
                <span>Beispiele</span>
              </h4>
              ${examplesHTML}
            </div>
            ${linkedDictionaryWordsHTML}
            ${ruleShortcutsHTML}
          </section>
        `;
          })
          .join("");

        const afterGrammarShortcuts = (shortcutsBank[ch.id] || []).filter((item) => {
          const placement = item.chapterPlacements && item.chapterPlacements[ch.id];
          const placements = Array.isArray(placement) ? placement : placement ? [placement] : [];
          return !placement || placements.includes("after_grammar");
        });
        const afterGrammarShortcutsHTML = afterGrammarShortcuts.map((item) => `
          <div class="book-page print-keep-together rounded-2xl p-4 border border-purple-200/70 dark:border-slate-700 bg-purple-50/50 dark:bg-purple-950/20 space-y-2">
            <div class="font-extrabold text-purple-800 dark:text-purple-300">${escapeA2Html(item.title || "Shortcut")}</div>
            ${renderShortcutRichContent(item)}
          </div>`).join("");

        const dialoguesHTML =
          ch.dialogues && ch.dialogues.length > 0
            ? `
        <section class="chapter-dialogues-section book-page rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-700 space-y-4">
          <div class="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-700 pb-3">
            <span class="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center"><i class="fa-solid fa-comments"></i></span>
            <div>
              <h3 class="font-extrabold text-base sm:text-lg text-emerald-900 dark:text-emerald-300">Dialoge & Themen</h3>
            </div>
          </div>
          <div class="space-y-4">
            ${ch.dialogues
              .map(
                (dlg) => `
              <div class="chapter-dialogue-item print-keep-together p-4 rounded-xl bg-indigo-50/40 dark:bg-slate-900/60 border border-indigo-200/60 dark:border-slate-700 space-y-3">
                <div class="flex items-center justify-between gap-2"><h4 class="font-extrabold text-sm text-indigo-800 dark:text-indigo-300">${dlg.title}</h4>${isEditMode ? '<div class="no-print flex items-center gap-1"><button type="button" onclick="openEditContentModal(\'dialogue\',\'' + ch.id + '\',' + ch.dialogues.indexOf(dlg) + ')" class="px-2 py-1 rounded-lg bg-blue-100 text-blue-700 text-xs font-bold"><i class="fa-solid fa-pen"></i> تعديل</button><button type="button" onclick="openDeleteSpecificContent(\'dialogue\',\'' + ch.id + '\',' + ch.dialogues.indexOf(dlg) + ')" class="px-2 py-1 rounded-lg bg-red-100 text-red-700 text-xs font-bold"><i class="fa-solid fa-trash"></i> حذف</button></div>' : ""}</div>
                <div class="de-text text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-pre-line border-l-4 border-indigo-600 pl-3 leading-relaxed" dir="ltr" lang="de">${renderDialogueSpeakerText(dlg.de, dlg.de, false)}</div>
                <div class="ar-text text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line border-r-2 border-indigo-400 pr-3 leading-relaxed" dir="rtl" lang="ar">${renderDialogueSpeakerText(dlg.ar, dlg.de, true)}</div>
              </div>
            `,
              )
              .join("")}
          </div>
        </section>
      `
            : "";

        const structuresHTML =
          ch.structures && ch.structures.length > 0
            ? `
        <section class="chapter-redemittel-section book-page rounded-2xl p-5 sm:p-6 shadow-sm border-2 border-orange-500/30 space-y-4">
          <div class="chapter-redemittel-section-heading flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
            <div class="flex items-center gap-2.5">
              <span class="w-8 h-8 rounded-xl bg-orange-600 text-white flex items-center justify-center"><i class="fa-solid fa-star"></i></span>
              <div>
                <h3 class="font-extrabold text-base sm:text-lg text-orange-900 dark:text-orange-300">Wichtige Redemittel & Strukturen</h3>
              </div>
            </div>
            <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-300">${ch.structures.length} Redemittel</span>
          </div>
          <div class="grid grid-cols-1 gap-3">
            ${ch.structures
              .map(
                (st, sIdx) => `
              <div class="chapter-redemittel-item print-keep-together p-3.5 rounded-xl bg-orange-50/40 dark:bg-slate-900/60 border border-orange-200/70 dark:border-slate-700">
                <div class="flex items-start justify-between gap-2">
                  <div class="chapter-redemittel-title struktur-highlight text-sm sm:text-base" dir="ltr" lang="de">${st.de}</div>
                  ${PROGRESS_APP.renderBookmarkBtn(`struct:${ch.id}:${sIdx}`, { type: "structure", chapterId: ch.id, code: ch.code, title: st.de, subtitle: st.ar || "" }, true)}
                  ${isEditMode ? '<div class="no-print flex items-center gap-1"><button type="button" onclick="openEditContentModal(\'structure\',\'' + ch.id + '\',' + sIdx + ')" class="px-2 py-1 rounded-lg bg-blue-100 text-blue-700 text-xs font-bold"><i class="fa-solid fa-pen"></i> تعديل</button><button type="button" onclick="openDeleteSpecificContent(\'structure\',\'' + ch.id + '\',' + sIdx + ')" class="px-2 py-1 rounded-lg bg-red-100 text-red-700 text-xs font-bold"><i class="fa-solid fa-trash"></i> حذف</button></div>' : ""}
                </div>
                <div class="chapter-redemittel-translation text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 mt-1" dir="rtl" lang="ar"><bdi dir="ltr" lang="de">Übersetzung &amp; Verwendung:</bdi> <span class="font-normal" dir="rtl" lang="ar">${st.ar}</span></div>
                ${st.ex ? `<div class="chapter-redemittel-example mt-1.5 text-xs text-slate-500 dark:text-slate-400 border-r-2 border-orange-400 pr-2.5" dir="auto">${st.ex}</div>` : ""}
              </div>
            `,
              )
              .join("")}
          </div>
        </section>
      `
            : "";

        const chapterDictionary = (window.SPEKTRUM_DICTIONARY?.chapters || []).find((item) => item.id === ch.id);
        const dictionaryHTML = chapterDictionary && ((chapterDictionary.words || []).length || (chapterDictionary.synonymGroups || []).length) ? `
          <section class="dictionary-chapter-section rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 class="dictionary-chapter-title font-extrabold text-base sm:text-lg">Wörterbuch • Mehrere Bedeutungen & ähnliche Wörter</h3>
            ${(chapterDictionary.words || []).length ? `
              <h4 class="dictionary-section-label dictionary-section-label-meanings">Mehrere Bedeutungen • معاني متعددة</h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                ${chapterDictionary.words.map((entry, wordIndex) => `
                  <article class="dictionary-word-card rounded-xl p-3.5 print-keep-together" style="--dictionary-word-index: ${wordIndex % 6}">
                    <h4 class="dictionary-word-term font-extrabold text-base" dir="ltr" lang="de">${entry.word || ""}</h4>
                    <ol class="dictionary-meanings-list mt-2 space-y-2">
                      ${(entry.meanings || []).map((meaning, index) => `
                        <li class="dictionary-meaning-item">
                          <p class="dictionary-meaning-de" dir="ltr" lang="de">${index + 1}. ${meaning.de || ""}</p>
                          <p class="dictionary-meaning-ar mt-0.5" dir="rtl" lang="ar">${meaning.ar || ""}</p>
                          ${(() => {
                            const examples = [];
                            if (meaning.exampleDe || meaning.exampleAr) examples.push({ de: meaning.exampleDe || "", ar: meaning.exampleAr || "" });
                            if (meaning.example && (meaning.example.de || meaning.example.ar)) examples.push(meaning.example);
                            if (Array.isArray(meaning.examples)) examples.push(...meaning.examples);
                            return examples.map(example => `
                              <div class="dictionary-meaning-example">
                                <span class="dictionary-example-label">Beispiel • مثال</span>
                                <p class="dictionary-example-de" dir="ltr" lang="de">${example.de || ""}</p>
                                ${example.ar ? `<p class="dictionary-example-ar" dir="rtl" lang="ar">${example.ar}</p>` : ""}
                              </div>
                            `).join("");
                          })()}
                        </li>
                      `).join("")}
                    </ol>
                    ${Array.isArray(entry.similarWords) && entry.similarWords.length ? `
                      <div class="mt-3">
                        <p class="dictionary-example-label">Ähnliche Wörter • كلمات ألمانية مشابهة</p>
                        <div class="dictionary-synonym-terms mt-1">${entry.similarWords.map(term => `<span class="dictionary-synonym-chip" dir="ltr" lang="de">${term}</span>`).join("")}</div>
                      </div>
                    ` : ""}
                    ${(entry.examples || []).length ? `
                      ${entry.examples.map(example => `
                        <div class="dictionary-meaning-example dictionary-word-example">
                          <span class="dictionary-example-label">Weitere Beispiele • أمثلة إضافية</span>
                          <p class="dictionary-example-de" dir="ltr" lang="de">${example.de || ""}</p>
                          ${example.ar ? `<p class="dictionary-example-ar" dir="rtl" lang="ar">${example.ar}</p>` : ""}
                        </div>
                      `).join("")}
                    ` : ""}
                  </article>
                `).join("")}
              </div>
            ` : ""}
            ${(chapterDictionary.synonymGroups || []).length ? `
              <h4 class="dictionary-section-label dictionary-section-label-synonyms">Synonyme & ähnliche Bedeutungen • كلمات مترادفة أو متقاربة</h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                ${chapterDictionary.synonymGroups.map((group, groupIndex) => `
                  <article class="dictionary-synonym-card rounded-xl p-3.5 print-keep-together" style="--dictionary-word-index: ${groupIndex % 4}">
                    <div class="dictionary-synonym-terms">
                      ${(group.words || []).map(term => `<span class="dictionary-synonym-chip" dir="ltr" lang="de">${term}</span>`).join("")}
                    </div>
                    ${group.meaning ? `<p class="dictionary-meaning-de mt-2" dir="ltr" lang="de">${group.meaning}</p>` : ""}
                    ${group.ar ? `<p class="dictionary-meaning-ar mt-0.5" dir="rtl" lang="ar">${group.ar}</p>` : ""}
                    ${(() => {
                      const differences = group.differences || group.difference || group.distinctions;
                      const differenceItems = Array.isArray(differences) ? differences : differences ? [differences] : [];
                      return differenceItems.length ? `
                        <div class="dictionary-synonym-differences">
                          <span class="dictionary-difference-label">Unterschiede • الفروق</span>
                          ${differenceItems.map(difference => `<p class="dictionary-difference-text">${typeof difference === "string" ? difference : [difference.word || difference.term || "", difference.de || difference.difference || difference.meaning || "", difference.ar || ""].filter(Boolean).join(" — ")}</p>`).join("")}
                        </div>` : "";
                    })()}
                    ${(group.examples || []).map(example => `
                      <div class="dictionary-meaning-example">
                        <span class="dictionary-example-label">Beispiel • مثال</span>
                        <p class="dictionary-example-de" dir="ltr" lang="de">${example.de || ""}</p>
                        ${example.ar ? `<p class="dictionary-example-ar" dir="rtl" lang="ar">${example.ar}</p>` : ""}
                      </div>
                    `).join("")}
                  </article>
                `).join("")}
              </div>
            ` : ""}
          </section>` : "";
        const dictionarySynonymsHTML = "";
        const idx = bookData.findIndex((c) => c.id === ch.id);
        const prevCh = idx > 0 ? bookData[idx - 1] : null;
        const nextCh = idx < bookData.length - 1 ? bookData[idx + 1] : null;

        return `
        <article id="chapterRenderRoot_${ch.id}" ${isEditMode ? 'contenteditable="true"' : ""} class="${includePageBreak ? "print-page-break" : ""} lesson-content-stack">
          <div class="book-page lesson-hero print-lesson-cover rounded-3xl p-6 sm:p-8 shadow-lg">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span class="lesson-hero-kicker text-xs font-extrabold uppercase tracking-wider">${SITE_CONFIG.HERO_LABEL} • ${ch.code}</span>
              <div class="flex items-center gap-2">
                <button onclick="openChapterQuizDirectly('${ch.id}')" class="no-print px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold text-amber-300 flex items-center gap-1.5 transition">
                  <i class="fa-solid fa-circle-question"></i>
                  <span>Übungen zu ${ch.code} starten</span>
                </button>
                <button type="button" onclick="PROGRESS_APP.toggleChapterCompleted('${ch.id}')" class="no-print px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition ${PROGRESS_APP.isChapterCompleted(ch.id) ? "bg-emerald-500 text-white shadow" : "bg-white/15 hover:bg-white/25 text-white"}">
                  <i class="fa-solid ${PROGRESS_APP.isChapterCompleted(ch.id) ? "fa-circle-check" : "fa-regular fa-circle"}"></i>
                  <span>${PROGRESS_APP.isChapterCompleted(ch.id) ? "Erledigt ✓ • مكتمل" : "Als erledigt • إنهاء الفصل"}</span>
                </button>
              </div>
            </div>
            <h1 class="lesson-title-de de-text text-2xl sm:text-3xl font-extrabold tracking-tight">${ch.titleDe}</h1>
            <h2 class="lesson-title-ar ar-text text-lg sm:text-xl font-bold mt-1" lang="ar" dir="rtl">${ch.titleAr || ""}</h2>
            <p class="chapter-description mixed-content text-xs sm:text-sm mt-3 leading-relaxed" lang="ar" dir="rtl">${renderMixedDirection(ch.introAr || "")}</p>
            ${printMode ? `
              <div class="chapter-description chapter-curriculum index-curriculum-banner print-chapter-topics" lang="de" dir="ltr">
                <strong class="index-curriculum-label" lang="de">Grammatikthemen des Kapitels:</strong>
                ${printTopicsHTML ? `<ol class="print-chapter-topic-list">${printTopicsHTML}</ol>` : `<span class="print-chapter-topics-empty">Keine Grammatikthemen hinterlegt</span>`}
              </div>
            ` : `
              <div class="chapter-description chapter-curriculum index-curriculum-banner mt-4" lang="de" dir="ltr">
                <strong class="index-curriculum-label" lang="ar" dir="rtl">Themen des Kapitels:</strong>
                <span>${ch.curriculumTopics || ""}</span>
              </div>
            `}
          </div>

          <div class="space-y-2">${rulesHTML}</div>
          ${afterGrammarShortcutsHTML}
          ${dictionaryHTML}
          ${dictionarySynonymsHTML}
          ${dialoguesHTML}
          ${structuresHTML}

          <div class="no-print pt-4 flex flex-wrap items-center justify-between gap-3">
            ${
              prevCh
                ? `
              <button onclick="selectChapter('${prevCh.id}')" class="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-brand-600 text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm transition">
                <i class="fa-solid fa-arrow-left text-brand-600"></i>
                <span>Zurück: ${prevCh.titleDe}</span>
              </button>
            `
                : "<div></div>"
            }
            <button onclick="openChapterQuizDirectly('${ch.id}')" class="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow flex items-center gap-2 transition">
              <i class="fa-solid fa-graduation-cap"></i>
              <span>Übungen zu ${ch.code} starten</span>
            </button>
            ${
              nextCh
                ? `
              <button onclick="selectChapter('${nextCh.id}')" class="px-4 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow transition">
                <span>Weiter: ${nextCh.titleDe}</span>
                <i class="fa-solid fa-arrow-right"></i>
              </button>
            `
                : "<div></div>"
            }
          </div>
        </article>
      `;
      }

      function renderSingleChapter(chId) {
        window.SPEKTRUM_OFFLINE_CONTENT?.prioritize(chId);
        if (!bookData.length) {
          document.getElementById("contentViewport").innerHTML =
            '<div class="bg-white dark:bg-slate-800 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-700"><p class="font-bold">Keine Kapitel vorhanden. Öffnen Sie das Bearbeitungsmenü und fügen Sie ein neues Kapitel hinzu.</p></div>';
          return;
        }
        const ch = bookData.find((c) => c.id === chId) || bookData[0];
        const chapterViewport = document.getElementById("contentViewport");
        chapterViewport.innerHTML = buildChapterHTML(ch, false);
      }

      function openChapterQuizDirectly(chId) {
        selectedQuizChapter = chId;
        switchViewMode("quiz");
      }

      // ==================== APPENDIX VIEW ====================
      function filterAppendix(code) {
        appendixFilter = code;
        renderAppendixView();
      }

      function renderAppendixView() {
        const viewport = document.getElementById("contentViewport");
        let allItems = [];
        bookData.forEach((ch) => {
          (ch.structures || []).forEach((st, sIdx) => {
            if (appendixFilter === "ALL" || appendixFilter === ch.code) {
              allItems.push({
                chId: ch.id,
                sIdx,
                code: ch.code,
                titleDe: ch.titleDe,
                ...st,
              });
            }
          });
        });

        const filterBtns = ["ALL", ...bookData.map((c) => c.code)]
          .map(
            (code) => `
        <button onclick="filterAppendix('${code}')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
          appendixFilter === code
            ? "bg-brand-700 text-white shadow"
            : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
        }">
          ${code === "ALL" ? "Alle (K1–K12)" : code}
        </button>
      `,
          )
          .join("");

        viewport.innerHTML = `
        <div class="space-y-6">
          <div class="bg-gradient-to-l from-orange-800 via-amber-700 to-brand-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg">
            <span class="px-3 py-1 rounded-full bg-white/20 text-xs font-bold">Schnellreferenz vor der Prüfung</span>
            <h1 class="de-text text-2xl sm:text-3xl font-extrabold mt-2">Gesamte Übersicht – Wichtige Strukturen (K1 bis K12)</h1>
            <p class="text-xs sm:text-sm text-amber-100 mt-1">Alle wichtigen Redemittel, Strukturen und Wendungen von Kapitel 1 bis Kapitel 12 übersichtlich zusammengefasst.</p>
          </div>

          <div class="no-print flex flex-wrap gap-2">${filterBtns}</div>

          <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr class="bg-brand-800 text-white">
                    <th class="p-3 text-left">Kapitel</th>
                    <th class="p-3 text-left de-text">Struktur / Redemittel</th>
                    <th class="p-3 text-left">Übersetzung & Beispielsatz</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
                  ${allItems
                    .map(
                      (item, i) => `
                    <tr class="redemittel-print-row ${i % 2 === 0 ? "bg-white dark:bg-slate-800" : "bg-slate-50 dark:bg-slate-800/50"}">
                      <td class="p-3 font-extrabold text-brand-700 dark:text-amber-400">${item.code}</td>
                      <td class="p-3">
                        <div class="flex items-start justify-between gap-2">
                          <span class="struktur-highlight" dir="ltr" lang="de">${item.de}</span>
                          ${PROGRESS_APP.renderBookmarkBtn(`struct:${item.chId}:${item.sIdx}`, { type: "structure", chapterId: item.chId, code: item.code, title: item.de, subtitle: item.ar || "" }, true)}
                        </div>
                      </td>
                      <td class="p-3">
                        <div class="font-bold text-slate-800 dark:text-slate-100" dir="rtl" lang="ar">${item.ar}</div>
                        ${item.ex ? `<div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5" dir="auto">${item.ex}</div>` : ""}
                      </td>
                    </tr>
                  `,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
      }

      // ==================== DIALOGUES VIEW ====================
      let dialoguesFilter = "ALL";

      function filterDialogues(code) {
        dialoguesFilter = code;
        renderDialoguesView();
      }

      function renderDialogueSpeakerText(rawText, germanSource, isArabic = false) {
        const source = String(rawText ?? "");
        const lines = source.split(/\r?\n/);
        const germanLines = String(germanSource ?? rawText ?? "").split(/\r?\n/);
        const labelPattern = /^\s*([^:\n]{1,40})\s*:\s*(\S.*)$/u;
        const parseTurn = (line) => {
          const match = String(line).match(labelPattern);
          if (!match) return null;
          const label = match[1].trim();
          if (!/^[\p{L}\p{N}][\p{L}\p{N} .&/'’()_-]*$/u.test(label)) return null;
          return { label, text: match[2] };
        };
        const normalize = (value) => String(value).trim().replace(/\s+/g, " ").toLocaleLowerCase("de");
        const aliasByName = new Map();
        germanLines.forEach((line) => {
          const turn = parseTurn(line);
          if (!turn) return;
          const alias = normalize(turn.label).match(/^(?:person\s+)?([ab])(?:\s*\(([^)]*)\))?$/i);
          if (alias && alias[2]) aliasByName.set(normalize(alias[2]), "alias:" + alias[1].toUpperCase());
        });
        const germanTurns = germanLines.map((line) => {
          const turn = parseTurn(line);
          if (!turn) return null;
          const normalized = normalize(turn.label);
          const alias = normalized.match(/^(?:person\s+)?([ab])(?:\s*\(([^)]*)\))?$/i);
          const key = alias ? "alias:" + alias[1].toUpperCase() : (aliasByName.get(normalized) || "label:" + normalized);
          return { ...turn, key, alias: alias ? alias[1].toUpperCase() : "" };
        });
        const distinctSpeakers = [...new Set(germanTurns.filter(Boolean).map((turn) => turn.key))];
        if (!germanTurns.some(Boolean)) return escapeB1Html(source);

        const speakerColors = new Map();
        distinctSpeakers.forEach((key) => speakerColors.set(key, speakerColors.size % 8));

        const aliasNames = new Map();
        const isRole = (value) => /^(?:lehrerin|schülerin|lehrer|schüler|kellner(?:in)?|gast|verkäufer(?:in)?|patient(?:in)?|interviewer|teilnehmer(?:\s+\d+)?|sekretärin|anrufer|arzt|arzthelferin)$/i.test(String(value).trim());
        germanTurns.forEach((turn) => {
          if (!turn || !turn.alias) return;
          const alias = turn.label.match(/^(?:person\s+)?([ab])\s*\(([^)]*)\)$/i);
          if (alias && !isRole(alias[2])) aliasNames.set(turn.alias, alias[2].trim());
        });
        germanTurns.forEach((turn) => {
          if (!turn || !turn.alias || aliasNames.has(turn.alias)) return;
          const selfIntro = turn.text.match(/\b(?:ich heiße|mein name ist|ich bin)\s+([A-ZÄÖÜ][\p{L}'’-]{1,30})/iu);
          if (selfIntro && !isRole(selfIntro[1])) aliasNames.set(turn.alias, selfIntro[1]);
        });
        germanTurns.forEach((turn) => {
          if (!turn || !turn.alias) return;
          const greeting = turn.text.match(/\b(?:Hallo|Hi|Guten Tag)\s+([A-ZÄÖÜ][\p{L}'’-]{1,30})/u);
          if (!greeting) return;
          const other = turn.alias === "A" ? "B" : "A";
          if (!aliasNames.has(other)) aliasNames.set(other, greeting[1]);
        });
        const cleanName = (value) => {
          const name = String(value || "").trim();
          if (/^anna$/i.test(name)) return "Mira";
          if (/^peter$/i.test(name)) return "Youssef";
          return name;
        };
        const aliasDisplayName = (alias) => cleanName(aliasNames.get(alias) || (alias === "A" ? "Mira" : "Youssef"));
        const toArabicName = (name) => {
          const knownNames = {
            mira: "ميرا", anna: "ميرا", youssef: "يوسف", peter: "يوسف",
            lena: "لينا", mario: "ماريو", ahmed: "أحمد", andreas: "أندرياس",
            petra: "بيترا", thomas: "توماس", klaus: "كلاوس", lisa: "ليزا",
            david: "ديفيد", sabine: "سابينه", max: "ماكس", ben: "بن",
            ali: "علي", hany: "هاني", erik: "إريك", paola: "باولا",
            martina: "مارتينا", jonas: "يوناس", marie: "ماري", birgit: "بيرغيت",
            "otto gruber": "أوتو جروبر", "frau schmidt": "السيدة شميت",
            "herr gruber": "السيد جروبر", "frau müller": "السيدة مولر",
            "herr becker": "السيد بيكر", schneider: "شنايدر", müller: "مولر"
          };
          return knownNames[normalize(name)] || name;
        };
        const arabicAliasPattern = /^(?:المتحدث\s*)?([أب])(?:\s*\(([^)]*)\))?$/u;
        const displayLabel = (rawLabel, key, arabic) => {
          const label = String(rawLabel).trim();
          const normalized = normalize(label);
          if (!arabic) {
            const personAlias = normalized.match(/^(?:person\s+)?([ab])(?:\s*\(([^)]*)\))?$/i);
            if (personAlias) {
              const detail = personAlias[2] ? personAlias[2].trim() : "";
              if (detail && isRole(detail)) return detail;
              return aliasDisplayName(personAlias[1].toUpperCase());
            }
            if (/^anna$/i.test(label)) return "Mira";
            if (/^peter$/i.test(label)) return "Youssef";
            return label;
          }
          const arabicAlias = label.match(arabicAliasPattern);
          if (arabicAlias) {
            const detail = arabicAlias[2] ? arabicAlias[2].trim() : "";
            if (detail && !/^(?:آنا|انا|anna|بيتر|peter)$/i.test(detail)) return detail;
            const aliasKey = key.startsWith("alias:") ? key.slice(-1) : arabicAlias[1] === "أ" ? "A" : "B";
            return toArabicName(aliasDisplayName(aliasKey));
          }
          if (/^(?:آنا|انا|anna)$/i.test(label)) return "ميرا";
          if (/^(?:بيتر|peter)$/i.test(label)) return "يوسف";
          return toArabicName(label);
        };

        const renderedLines = lines.map((line, index) => {
          const turn = parseTurn(line);
          if (!turn) {
            return line.trim()
              ? '<div class="dialogue-speaker-plain" dir="' + (isArabic ? "rtl" : "ltr") + '">' + escapeB1Html(line) + '</div>'
              : '<div class="dialogue-speaker-spacer" aria-hidden="true"></div>';
          }
          const germanTurn = germanTurns[index];
          const key = germanTurn && germanTurn.key
            ? germanTurn.key
            : (isArabic && turn.label.match(arabicAliasPattern)
              ? "alias:" + (turn.label.match(arabicAliasPattern)[1] === "أ" ? "A" : "B")
              : "label:" + normalize(turn.label));
          const color = speakerColors.has(key) ? speakerColors.get(key) : 0;
          const shownLabel = displayLabel(turn.label, key, isArabic);
          const direction = isArabic ? "rtl" : "ltr";
          return '<div class="dialogue-speaker-row" dir="' + direction + '"><span dir="' + direction + '" class="dialogue-speaker-label dialogue-speaker-color-' + color + '">' +
            escapeB1Html(shownLabel + ":") +
            '</span><span dir="' + direction + '" class="dialogue-speaker-line">' + escapeB1Html(turn.text) + '</span></div>';
        }).join("");
        return '<div class="dialogue-speaker-transcript" dir="' + (isArabic ? "rtl" : "ltr") + '">' + renderedLines + '</div>';
      }

      function renderDialoguesView() {
        const viewport = document.getElementById("contentViewport");
        let allDialogues = [];
        bookData.forEach((ch) => {
          (ch.dialogues || []).forEach((dlg) => {
            if (dialoguesFilter === "ALL" || dialoguesFilter === ch.code) {
              allDialogues.push({ code: ch.code, titleDe: ch.titleDe, ...dlg });
            }
          });
        });

        const filterBtns = ["ALL", ...bookData.map((c) => c.code)]
          .map(
            (code) => `
        <button onclick="filterDialogues('${code}')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
          dialoguesFilter === code
            ? "bg-brand-800 text-white shadow"
            : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-brand-50"
        }">
          ${code === "ALL" ? "Alle Kapitel" : code}
        </button>
      `,
          )
          .join("");

        viewport.innerHTML = `
        <div class="space-y-6">
          <div class="bg-gradient-to-r from-brand-800 to-emerald-600 text-white rounded-3xl p-6 sm:p-8 shadow-lg">
            <span class="px-3 py-1 rounded-full bg-white/20 text-xs font-bold">Hören & Sprechen</span>
            <h1 class="text-2xl sm:text-3xl font-extrabold mt-2">Dialoge & Themen</h1>
            <p class="text-xs sm:text-sm text-emerald-100 mt-1">Alle wichtigen Alltagsdialoge aus den Kapiteln im Überblick.</p>
          </div>

          <div class="no-print flex flex-wrap gap-2">${filterBtns}</div>

          <div class="space-y-4">
            ${
              allDialogues.length === 0
                ? `
              <div class="book-page rounded-2xl p-8 text-center text-slate-500 font-bold">
                Noch keine Dialoge in diesem Bereich vorhanden.
              </div>
            `
                : allDialogues
                    .map(
                      (dlg) => `
              <div class="book-page dialogue-print-card print-keep-together rounded-2xl p-5 sm:p-6 space-y-3">
                <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                  <h3 class="font-extrabold text-base text-brand-800 dark:text-emerald-400">${dlg.title}</h3>
                  <span class="px-2.5 py-0.5 rounded-lg bg-brand-100 dark:bg-slate-700 text-brand-800 dark:text-emerald-300 text-xs font-extrabold">${dlg.code}</span>
                </div>
                <div class="de-text text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-pre-line border-l-4 border-brand-600 pl-3 leading-relaxed" dir="ltr" lang="de">${renderDialogueSpeakerText(dlg.de, dlg.de, false)}</div>
                ${dlg.ar ? `<div class="ar-text text-xs sm:text-sm text-slate-500 dark:text-slate-400 whitespace-pre-line border-r-2 border-orange-400 pr-3 pt-1 leading-relaxed" dir="rtl" lang="ar">${renderDialogueSpeakerText(dlg.ar, dlg.de, true)}</div>` : ""}
              </div>
            `,
                    )
                    .join("")
            }
          </div>
        </div>
      `;
      }

      // ==================== SHORTCUTS & HACKS VIEW + REORDER ====================
      function switchShortcutsTab(tab) {
        shortcutsTab = tab;
        renderShortcutsView();
      }

      function filterChapterShortcuts(code) {
        shortcutsChapterFilter = code;
        renderShortcutsView();
      }

      let armedShortcutDel = null;

      function moveShortcutItem(bucket, idx, dir) {
        if (!Array.isArray(shortcutsBank[bucket])) return;
        const targetIdx = idx + dir;
        if (targetIdx < 0 || targetIdx >= shortcutsBank[bucket].length) return;
        const list = shortcutsBank[bucket];
        const temp = list[idx];
        list[idx] = list[targetIdx];
        list[targetIdx] = temp;
        saveShortcutsBank();
        renderShortcutsView();
        showToast(
          dir < 0 ? "تم تحريك الإضافة لأعلى ↑" : "تم تحريك الإضافة لأسفل ↓",
        );
      }

      function deleteShortcutItem(bucket, idx, btn) {
        const key = bucket + ":" + idx;
        if (armedShortcutDel !== key) {
          armedShortcutDel = key;
          if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>Sicher?';
            btn.className =
              "px-2 py-0.5 rounded-lg bg-red-600 text-white text-[11px] font-bold transition";
          }
          setTimeout(() => {
            if (armedShortcutDel === key) {
              armedShortcutDel = null;
              renderShortcutsView();
            }
          }, 3000);
          return;
        }
        armedShortcutDel = null;
        if (!shortcutsBank[bucket]) return;
        shortcutsBank[bucket].splice(idx, 1);
        saveShortcutsBank();
        renderShortcutsView();
        showToast("Lerntipp gelöscht.");
      }

      // Render shortcut content one line at a time so Arabic and German
      // lines get independent writing directions. Mixed-language lines are
      // then isolated by renderMixedDirection without changing their wording.
      function renderShortcutMixedText(rawText) {
        return String(rawText ?? "")
          .split(/\r?\n/)
          .map((line) => {
            if (!line.trim()) {
              return '<div class="shortcut-line shortcut-line-spacer" aria-hidden="true">&nbsp;</div>';
            }
            const direction = firstStrongTextDirection(line);
            const lang = direction === "rtl" ? "ar" : "de";
            return `<div class="shortcut-line" dir="${direction}" lang="${lang}">${renderMixedDirection(escapeB1Html(line))}</div>`;
          })
          .join("");
      }

      function renderShortcutRichContent(sc) {
        const blocks = Array.isArray(sc.content) ? sc.content : [];
        if (!blocks.length) {
          return `<div class="mixed-content shortcut-body text-sm text-slate-700 dark:text-slate-200 leading-relaxed">${renderShortcutMixedText(sc.body || "")}</div>
            ${sc.ex ? `<div class="mixed-content shortcut-example text-xs text-slate-500 dark:text-slate-400 border-r-2 border-purple-400 pr-2.5 pt-1">${renderShortcutMixedText(sc.ex)}</div>` : ""}`;
        }
        return blocks.map((block) => {
          if (!block || typeof block !== "object") return "";
          if (block.type === "text" || block.type === "note") {
            const value = block.value || block.text || "";
            const tone = block.tone === "warning" ? "amber" : block.tone === "success" ? "emerald" : block.tone === "info" ? "sky" : "indigo";
            return `<div class="rounded-xl border border-${tone}-200 dark:border-${tone}-900 bg-${tone}-50 dark:bg-${tone}-950/30 p-3 text-sm leading-relaxed">${renderShortcutMixedText(value)}</div>`;
          }
          if (block.type === "image") {
            const src = String(block.src || block.url || "");
            const safeSrc = /^(https?:\/\/|assets\/|\.\/|\/)/i.test(src) ? escapeB1Html(src) : "";
            if (!safeSrc) return "";
            return `<figure class="space-y-1.5"><img src="${safeSrc}" alt="${escapeB1Html(block.alt || sc.title || "Shortcut illustration")}" loading="lazy" class="w-full max-h-[620px] object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white" />${block.caption ? `<figcaption class="text-xs text-center text-slate-500">${renderShortcutMixedText(block.caption)}</figcaption>` : ""}</figure>`;
          }
          if (block.type === "table") {
            const cols = Array.isArray(block.columns) ? block.columns : [];
            const rows = Array.isArray(block.rows) ? block.rows : [];
            if (!cols.length) return "";
            return `<div class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700"><table class="w-full text-sm border-collapse"><thead><tr class="bg-indigo-100 dark:bg-slate-700">${cols.map(c => `<th class="p-2 text-center font-extrabold">${renderShortcutMixedText(typeof c === "string" ? c : c.label || "")}</th>`).join("")}</tr></thead><tbody>${rows.map((row,ri) => `<tr class="${ri % 2 ? "bg-slate-50 dark:bg-slate-800/60" : "bg-white dark:bg-slate-900"}">${(Array.isArray(row) ? row : []).map(cell => `<td class="p-2 border-t border-slate-200 dark:border-slate-700 align-top">${renderShortcutMixedText(String(cell ?? ""))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
          }
          if (block.type === "sentence_steps") {
            const steps = Array.isArray(block.items) ? block.items : [];
            const roleColors = {Subjekt:"bg-rose-100 border-rose-300 text-rose-900",Verb:"bg-emerald-100 border-emerald-300 text-emerald-900",TE:"bg-sky-100 border-sky-300 text-sky-900",KA:"bg-amber-100 border-amber-300 text-amber-900",MO:"bg-violet-100 border-violet-300 text-violet-900",LO:"bg-pink-100 border-pink-300 text-pink-900"};
            return `<div class="space-y-3">${steps.map((step,i) => `<div class="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(150px,0.65fr)] gap-2 items-center rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-900"><div class="flex items-center gap-2 min-w-0"><span class="w-8 h-8 shrink-0 rounded-full bg-indigo-950 text-white flex items-center justify-center font-extrabold">${i+1}</span><div class="flex flex-wrap gap-1.5">${(step.parts || []).map(part => `<div class="rounded-lg border px-3 py-2 text-center font-bold ${roleColors[part.role] || "bg-slate-100 border-slate-300 text-slate-800"}"><div class="text-[10px] opacity-70">${escapeB1Html(part.role || "")}</div><div dir="auto">${renderMixedDirection(escapeB1Html(part.text || ""))}</div></div>`).join("")}</div></div><div class="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">${renderShortcutMixedText(step.explanation || step.label || "")}</div></div>`).join("")}</div>`;
          }
          return "";
        }).join("");
      }

      function previewShortcutJson() {
        const input = document.getElementById("rawShortcutJsonText");
        const wrap = document.getElementById("shortcutJsonPreview");
        const content = document.getElementById("shortcutJsonPreviewContent");
        if (!input || !wrap || !content) return;
        try {
          const parsed = JSON.parse(input.value.trim());
          const items = Array.isArray(parsed) ? parsed : [parsed];
          if (!items.length || !items[0] || typeof items[0] !== "object") throw new Error("Invalid shortcut");
          const item = items[0];
          if (!item.title && !item.titleDe && !item.titel) throw new Error("Missing title");
          const normalized = {...item, title:item.title || item.titleDe || item.titel, body:item.body || "", ex:item.ex || "", content:Array.isArray(item.content) ? item.content : []};
          content.innerHTML = `<div class="font-extrabold text-purple-800 dark:text-purple-300 mb-2">${escapeB1Html(normalized.title)}</div>${renderShortcutRichContent(normalized)}`;
          wrap.classList.remove("hidden");
        } catch (error) {
          wrap.classList.add("hidden");
          content.innerHTML = "";
        }
      }

      function renderShortcutsView() {
        const viewport = document.getElementById("contentViewport");
        const generalList = shortcutsBank.general || [];

        let chapterItems = [];
        bookData.forEach((ch) => {
          if (
            shortcutsChapterFilter !== "ALL" &&
            shortcutsChapterFilter !== ch.code
          )
            return;
          const chBucketList = shortcutsBank[ch.id] || [];
          chBucketList.forEach((sc, idx) => {
            chapterItems.push({
              ...sc,
              code: ch.code,
              bucket: ch.id,
              idx,
              bucketLen: chBucketList.length,
              deletable: true,
              reorderable: true,
            });
          });
          (ch.rules || []).forEach((r) => {
            if (r.shortcut) {
              chapterItems.push({
                title: r.titleDe || r.titleAr,
                body: r.shortcut,
                ex: "",
                code: ch.code,
                deletable: false,
                reorderable: false,
              });
            }
          });
        });

        const filterBtns = ["ALL", ...bookData.map((c) => c.code)]
          .map(
            (code) => `
        <button onclick="filterChapterShortcuts('${code}')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
          shortcutsChapterFilter === code
            ? "bg-purple-700 text-white shadow"
            : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
        }">${code === "ALL" ? "Alle Kapitel" : code}</button>
      `,
          )
          .join("");

        const renderCards = (items, isGeneral) =>
          items.length === 0
            ? `<div class="book-page rounded-2xl p-8 text-center text-slate-500 font-bold">Noch keine Shortcuts hier. Über das Admin-Menü → "Inhalt hinzufügen" → "Shortcut" ergänzen.</div>`
            : items
                .map((sc, i) => {
                  const canMoveUp = isGeneral
                    ? i > 0
                    : sc.reorderable && sc.idx > 0;
                  const canMoveDown = isGeneral
                    ? i < items.length - 1
                    : sc.reorderable && sc.idx < sc.bucketLen - 1;
                  const targetBucket = isGeneral ? "general" : sc.bucket;
                  const targetIdx = isGeneral ? i : sc.idx;

                  return `
            <div class="book-page shortcut-card print-keep-together rounded-2xl p-5 space-y-2 border border-purple-200/70 dark:border-slate-700">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-extrabold text-base text-purple-800 dark:text-purple-300" dir="auto"><i class="fa-solid fa-bolt text-amber-500 mr-1.5"></i>${sc.title}</h3>
                <div class="flex items-center gap-1.5">
                  ${!isGeneral ? `<span class="px-2 py-0.5 rounded-lg bg-purple-100 dark:bg-slate-700 text-purple-800 dark:text-purple-300 text-xs font-extrabold">${sc.code}</span>` : ""}
                  ${PROGRESS_APP.renderBookmarkBtn(`sc:${targetBucket || "ch"}:${isGeneral ? i : sc.code + "_" + i}`, { type: "shortcut", chapterId: isGeneral ? "general" : sc.bucket || "", code: isGeneral ? "Allgemein" : sc.code, title: sc.title || "", subtitle: (sc.body || "").slice(0, 120) }, true)}
                  ${isEditMode && (isGeneral || sc.reorderable) ? '<button type="button" onclick="openEditContentModal(\'shortcut\',\'' + targetBucket + '\',' + targetIdx + ')" class="px-2 py-1 rounded-lg bg-blue-100 text-blue-700 text-xs font-bold" title="Bearbeiten"><i class="fa-solid fa-pen"></i></button><button type="button" onclick="openDeleteSpecificContent(\'shortcut\',\'' + targetBucket + '\',' + targetIdx + ')" class="px-2 py-1 rounded-lg bg-red-100 text-red-700 text-xs font-bold" title="Löschen"><i class="fa-solid fa-trash"></i></button>' : ""}
                  ${
                    isEditMode && (isGeneral || sc.reorderable)
                      ? `
                    <button type="button" onclick="moveShortcutItem('${targetBucket}', ${targetIdx}, -1)" ${!canMoveUp ? "disabled" : ""} class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-slate-700 dark:text-slate-200 text-xs font-bold disabled:opacity-30 transition" title="Nach oben">
                      <i class="fa-solid fa-arrow-up"></i>
                    </button>
                    <button type="button" onclick="moveShortcutItem('${targetBucket}', ${targetIdx}, 1)" ${!canMoveDown ? "disabled" : ""} class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-slate-700 dark:text-slate-200 text-xs font-bold disabled:opacity-30 transition" title="Nach unten">
                      <i class="fa-solid fa-arrow-down"></i>
                    </button>
                  `
                      : ""
                  }
                  ${isEditMode && (isGeneral || sc.deletable) ? `<button onclick="deleteShortcutItem('${targetBucket}', ${targetIdx}, this)" class="text-slate-400 hover:text-red-600 text-xs px-1.5" title="Löschen"><i class="fa-solid fa-trash-can"></i></button>` : ""}
                </div>
              </div>
              ${renderShortcutRichContent(sc)}
            </div>
          `;
                })
                .join("");

        viewport.innerHTML = `
        <div class="space-y-6">
          <div class="bg-gradient-to-r from-purple-800 via-indigo-700 to-brand-800 text-white rounded-3xl p-6 sm:p-8 shadow-lg">
            <span class="px-3 py-1 rounded-full bg-white/20 text-xs font-bold">Eselsbrücken &amp; Merkhilfen</span>
            <h1 class="text-2xl sm:text-3xl font-extrabold mt-2">Lerntipps &amp; Tricks</h1>
            <p class="text-xs sm:text-sm text-purple-100 mt-1">Schnelle Regeln, Eselsbrücken und Merkhilfen – allgemein oder nach Kapitel sortiert.</p>
          </div>

          <div class="flex gap-2 p-1.5 bg-slate-200 dark:bg-slate-800 rounded-xl w-fit text-xs sm:text-sm font-extrabold">
            <button onclick="switchShortcutsTab('general')" class="px-4 py-2 rounded-lg transition ${shortcutsTab === "general" ? "bg-white dark:bg-purple-700 text-purple-800 dark:text-white shadow" : "text-slate-600 dark:text-slate-300"}">
              <i class="fa-solid fa-globe mr-1"></i>Allgemeine Tipps (${generalList.length})
            </button>
            <button onclick="switchShortcutsTab('chapters')" class="px-4 py-2 rounded-lg transition ${shortcutsTab === "chapters" ? "bg-white dark:bg-purple-700 text-purple-800 dark:text-white shadow" : "text-slate-600 dark:text-slate-300"}">
              <i class="fa-solid fa-book mr-1"></i>Kapitel-Tipps (${chapterItems.length})
            </button>
          </div>

          ${shortcutsTab === "chapters" ? `<div class="no-print flex flex-wrap gap-2">${filterBtns}</div>` : ""}

          <div class="space-y-4">
            ${shortcutsTab === "general" ? renderCards(generalList, true) : renderCards(chapterItems, false)}
          </div>
        </div>
      `;
      }

      // Share shortcut content as readable text.
      function getShortcutShareText(card) {
        const clone = card.cloneNode(true);
        clone.querySelectorAll("button").forEach((el) => el.remove());
        const title = clone.querySelector("h3")?.innerText?.trim() || "Spektrum Deutsch – Shortcut";
        const content = clone.innerText.replace(title, "").replace(/\n{3,}/g, "\n\n").trim();
        return `${title}\n\n${content}\n\nSpektrum Deutsch`;
      }


      const EXAM_ACTIVE_KEY = SITE_CONFIG.ID + "_EXAM_ACTIVE_V1";
      const EXAM_LAST_KEY = SITE_CONFIG.ID + "_EXAM_LAST_EXAM_V1";
      const EXAM_ATTEMPTS_KEY = SITE_CONFIG.ID + "_EXAM_ATTEMPTS_V1";
      const EXAM_ALGORITHM_VERSION = 2;
      let currentExamAttempt = null;
      window.SPEKTRUM_EXAM_ACTIVE_STORAGE_KEY = EXAM_ACTIVE_KEY;
      window.SPEKTRUM_GET_EXAM_ATTEMPTS_STORAGE_KEY = examAttemptsStorageKey;
      window.SPEKTRUM_GET_GUEST_EXAM_ATTEMPTS_KEY = () => EXAM_ATTEMPTS_KEY + "_GUEST";
      window.SPEKTRUM_GET_LEGACY_EXAM_ATTEMPTS_KEY = () => EXAM_ATTEMPTS_KEY;

      function examAttemptsStorageKey() {
        const progressKey = String(window.SPEKTRUM_PROGRESS_STORAGE_KEY || "");
        const userMatch = progressKey.match(/_STUDENT_PROGRESS_USER_(.+)$/);
        return EXAM_ATTEMPTS_KEY + "_" + (userMatch ? userMatch[1] : "GUEST");
      }
      function examRead(key) { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (e) { return {}; } }
      function getExamAlgorithmVersion(key) {
        const value = String(key || "");
        return value === "ALL" || value.startsWith("MODEL_") ? EXAM_ALGORITHM_VERSION : 1;
      }
      function examLabel(key) {
        if (key === "ALL") return "Alle Fragen • كل الأسئلة";
        if (String(key).startsWith("MODEL_6:")) return "Modelltest 6 • ausgewählte Kapitel";
        if (String(key).startsWith("MODEL_")) return "Modelltest " + String(key).split("_")[1];
        const ch = bookData.find((x) => String(x.id) === String(key));
        return ch ? ch.code + " – " + ch.titleDe : String(key);
      }
      function examSnapshot() {
        return activeQuizQuestions.map((q, i) => ({ index:i, question:String(q.q || q.question || ""), options:(q.options || []).map(String), correct:Number(q.correct), explanation:String(q.explain || q.explanation || ""), chapterCode:String(q.chapterCode || ""), chapterTitle:String(q.chapterTitle || ""), origChapterId:String(q.origChapterId || ""), origIdx:Number(q.origIdx ?? -1) }));
      }
      function examMake(status) {
        const questions = examSnapshot(), answers = { ...userQuizAnswers };
        let correct = 0;
        Object.keys(answers).forEach((i) => { if (questions[Number(i)] && Number(answers[i]) === questions[Number(i)].correct) correct++; });
        return { id:currentExamAttempt.id, examKey:String(selectedQuizChapter), examLabel:examLabel(selectedQuizChapter), examAlgorithmVersion:getExamAlgorithmVersion(selectedQuizChapter), status, startedAt:currentExamAttempt.startedAt, finishedAt:Date.now(), total:questions.length, answered:Object.keys(answers).length, correct, wrong:Object.keys(answers).length-correct, percent:questions.length ? Math.round(correct/questions.length*100) : 0, answers, questions };
      }
      function examSaveActive() {
        if (!currentExamAttempt || currentExamAttempt.status === "completed") return;
        const all = examRead(EXAM_ACTIVE_KEY);
        all[selectedQuizChapter] = { ...currentExamAttempt, examAlgorithmVersion:getExamAlgorithmVersion(selectedQuizChapter), status:"in_progress", answers:{...userQuizAnswers}, questions:examSnapshot(), updatedAt:Date.now() };
        try { localStorage.setItem(EXAM_ACTIVE_KEY, JSON.stringify(all)); } catch(e) { console.error(e); }
        if (window.SPEKTRUM_SAVE_ACTIVE_EXAM) window.SPEKTRUM_SAVE_ACTIVE_EXAM(all[selectedQuizChapter]).catch((error) => console.error("Active exam cloud save failed:", error));
        if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
          const activeAttempt = all[selectedQuizChapter];
          const now = Date.now();
          const throttleKey = "__spektrumActiveExamAnalytics_" + activeAttempt.id;
          if (!window[throttleKey] || now - window[throttleKey] > 10000) {
            window[throttleKey] = now;
            window.SPEKTRUM_TRACK_ANALYTICS?.("exam_progress", { examId:String(selectedQuizChapter), attempt:activeAttempt });
          }
        }
      }
      function examArchive(attempt) {
        const all = examRead(examAttemptsStorageKey()), list = Array.isArray(all[attempt.examKey]) ? all[attempt.examKey] : [];
        if (!list.some((x) => x.id === attempt.id)) list.unshift(attempt);
        all[attempt.examKey] = list;
        try { localStorage.setItem(examAttemptsStorageKey(), JSON.stringify(all)); } catch(e) { console.error(e); }
        if (window.SPEKTRUM_SAVE_EXAM_ATTEMPT) window.SPEKTRUM_SAVE_EXAM_ATTEMPT(attempt).catch((error) => console.error("Exam attempt cloud save failed:", error));
      }
      function examFinish() {
        if (!currentExamAttempt || currentExamAttempt.status === "completed") return;
        const attempt = examMake("completed"); examArchive(attempt);
        const active = examRead(EXAM_ACTIVE_KEY); delete active[selectedQuizChapter];
        try { localStorage.setItem(EXAM_ACTIVE_KEY, JSON.stringify(active)); } catch(e) {}
        if (window.SPEKTRUM_CLEAR_ACTIVE_EXAM) window.SPEKTRUM_CLEAR_ACTIVE_EXAM(selectedQuizChapter).catch((error) => console.error("Active exam cloud cleanup failed:", error));
        currentExamAttempt = attempt;
        window.SPEKTRUM_TRACK_ANALYTICS?.("exam_completed", { examId:String(attempt.examKey), score:attempt.percent, attempt });
        if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") PROGRESS_APP.recordQuizProgress(selectedQuizChapter, attempt.correct, attempt.answered, attempt.total);
      }
      function examRestore(key) {
        const active = examRead(EXAM_ACTIVE_KEY), saved = active[key];
        const algorithmVersion = getExamAlgorithmVersion(key);
        try { localStorage.setItem(EXAM_LAST_KEY, String(key)); } catch(e) {}
        if (saved && saved.questions && Number(saved.examAlgorithmVersion ?? 1) !== algorithmVersion) {
          const legacyKey = String(key) + "__legacy_" + String(saved.examAlgorithmVersion || "unknown");
          active[legacyKey] = saved;
          delete active[key];
          try { localStorage.setItem(EXAM_ACTIVE_KEY, JSON.stringify(active)); } catch(e) {}
        }
        const restoreQuestions = (record) => {
          activeQuizQuestions = record.questions.map((q) => ({
            q:String(q.question || q.q || ""), options:(q.options || []).map(String), correct:Number(q.correct),
            explain:String(q.explanation || q.explain || ""), chapterCode:String(q.chapterCode || ""),
            chapterTitle:String(q.chapterTitle || ""), origChapterId:String(q.origChapterId || ""), origIdx:Number(q.origIdx ?? -1)
          }));
        };
        if (saved && Number(saved.examAlgorithmVersion ?? 1) === algorithmVersion && saved.questions && saved.questions.length === activeQuizQuestions.length) {
          restoreQuestions(saved); userQuizAnswers = { ...(saved.answers || {}) }; currentExamAttempt = saved;
        } else {
          const history = examRead(examAttemptsStorageKey()), list = history[key] || [], latest = list[0];
          if (latest && latest.status === "in_progress" && Number(latest.examAlgorithmVersion ?? 1) === algorithmVersion && latest.questions && latest.questions.length === activeQuizQuestions.length) {
            restoreQuestions(latest); userQuizAnswers = { ...(latest.answers || {}) }; currentExamAttempt = latest;
          } else {
            userQuizAnswers = {};
            currentExamAttempt = { id:String(Date.now())+"_"+Math.random().toString(36).slice(2,8), examKey:String(key), examLabel:examLabel(key), examAlgorithmVersion:algorithmVersion, startedAt:Date.now(), status:"in_progress" };
            window.SPEKTRUM_TRACK_ANALYTICS?.("exam_started", { examId:String(key) });
            examSaveActive();
          }
        }
        quizFilterWrongOnly = false;
      }
      function renderExamAttemptsChart(lists, keys) {
        const width=1000,height=360,left=58,right=28,top=26,bottom=76,plotWidth=width-left-right,plotHeight=height-top-bottom;
        const xFor=(i)=>left+(keys.length<=1?plotWidth/2:i*plotWidth/(keys.length-1));
        const yFor=(v)=>top+plotHeight-(Math.max(0,Math.min(100,Number(v)||0))/100)*plotHeight;
        const points=[];
        keys.forEach((key,gi)=>{
          const list=[...(lists[key]||[])].sort((a,b)=>Number(a.finishedAt||a.startedAt||0)-Number(b.finishedAt||b.startedAt||0));
          const spread=Math.min(12,76/Math.max(1,list.length-1));
          list.forEach((a,i)=>points.push({key,a,x:xFor(gi)+(i-(list.length-1)/2)*spread,y:yFor(a.percent)}));
        });
        const chronological=[...points].sort((a,b)=>Number(a.a.finishedAt||a.a.startedAt||0)-Number(b.a.finishedAt||b.a.startedAt||0));
        const grid=[0,25,50,75,100].map(v=>{const y=yFor(v);return '<line x1="'+left+'" y1="'+y+'" x2="'+(width-right)+'" y2="'+y+'" stroke="currentColor" opacity=".13" stroke-dasharray="4 6"/><text x="'+(left-12)+'" y="'+(y+4)+'" text-anchor="end" font-size="13" fill="currentColor" opacity=".7">'+v+'%</text>';}).join("");
        const line=chronological.length>1?'<polyline points="'+chronological.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(" ")+'" fill="none" stroke="var(--sp-secondary,#3ba7f2)" stroke-width="2.5" opacity=".38" stroke-linecap="round" stroke-linejoin="round"/>':"";
        const dots=chronological.map(p=>{const a=p.a,d=new Date(a.finishedAt||a.startedAt),tip=d.toLocaleString()+" • "+a.percent+"% • "+a.correct+"/"+a.total;return '<circle class="exam-chart-point" cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="7" fill="var(--sp-primary,#0b3d91)" stroke="var(--sp-surface,#fff)" stroke-width="3" tabindex="0" role="button" aria-label="'+escapeB1Attr(tip)+'" onclick="showExamAttemptDetails(\''+escapeB1Attr(p.key)+'\',\''+escapeB1Attr(a.id)+'\')"><title>'+escapeB1Html(tip)+'</title></circle>';}).join("");
        const labels=keys.map((key,i)=>{const label=bookData.find(ch=>String(ch.id)===String(key))?.code||(key.startsWith("MODEL_")?"M"+key.split("_")[1]:key==="ALL"?"ALL":key);return '<text x="'+xFor(i)+'" y="'+(height-34)+'" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">'+escapeB1Html(label)+'</text>';}).join("");
        return '<section class="exam-chart-wrap rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4 space-y-2"><div class="flex flex-wrap justify-between gap-2"><strong class="text-sm">Prüfungsverlauf</strong><span class="text-xs text-slate-500">Jeder Punkt steht für einen Versuch • Anklicken für die Korrektur</span></div>'+(points.length?'<div class="w-full overflow-x-auto"><svg class="exam-attempts-chart" viewBox="0 0 '+width+' '+height+'" role="group" aria-label="Ergebnisse aller Versuche">'+grid+line+dots+labels+'</svg></div><div class="text-xs text-slate-500">Vertikal: Ergebnis von 0 bis 100% • Horizontal: Lektionen und Tests</div>':'<p class="text-center text-sm text-slate-500 py-8">Das Diagramm erscheint nach dem ersten abgeschlossenen Test.</p>')+'</section>';
      }
      function getExamAttemptLists() {
        const rawAttempts = examRead(examAttemptsStorageKey());
        const all = rawAttempts && typeof rawAttempts === "object" && !Array.isArray(rawAttempts) ? rawAttempts : {};
        const keys = [...bookData.map((chapter) => String(chapter.id)), "MODEL_1", "MODEL_2", "MODEL_3", "MODEL_4", "MODEL_5", "ALL"];
        return Object.fromEntries(keys.map((key) => [key, Array.isArray(all[key]) ? all[key].filter((attempt) => attempt && typeof attempt === "object" && attempt.status !== "abandoned") : []]));
      }
      function renderExamDashboardHTML() {
        const lists = getExamAttemptLists();
        return renderExamAttemptsChart(lists, Object.keys(lists));
      }
      function showExamAttemptDetails(key,id) {
        const list = examRead(examAttemptsStorageKey())[key] || [], a = list.find((x)=>x.id===id); if(!a) return;
        const overlay = document.createElement("div"); overlay.id="examAttemptDetailsOverlay"; overlay.className="fixed inset-0 z-[10000] bg-slate-950/70 p-3 flex items-center justify-center";
        const attemptDate = new Date(a.finishedAt || a.startedAt).toLocaleString();
        let html='<section class="w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-5"><div class="flex flex-wrap justify-between items-start gap-3 mb-4"><div><h2 class="font-extrabold">تفاصيل المحاولة — '+a.percent+'%</h2><p class="text-xs text-slate-500 mt-1">'+escapeB1Html(attemptDate)+' • '+a.correct+'/'+a.total+' إجابة صحيحة</p></div><button onclick="document.getElementById(\'examAttemptDetailsOverlay\')?.remove()" class="px-3 py-2 bg-slate-200 rounded-lg">إغلاق ✕</button></div>';
        (a.questions||[]).forEach((q,i)=>{ const ans=a.answers&&a.answers[i], has=ans!==undefined, ok=has&&Number(ans)===Number(q.correct);
          html+='<article class="p-4 mb-3 rounded-xl border '+(!has?'border-amber-300':ok?'border-emerald-300':'border-red-300')+'"><p class="font-bold text-sm">'+(i+1)+'. '+escapeB1Html(q.question)+'</p>';
          (q.options||[]).forEach((op,j)=>{html+='<p class="mt-2 p-2 rounded '+(j===Number(q.correct)?'bg-emerald-100':has&&j===Number(ans)?'bg-red-100':'bg-slate-100 dark:bg-slate-800')+'">'+String.fromCharCode(65+j)+') '+escapeB1Html(op)+(j===Number(q.correct)?' ✓ الإجابة الصحيحة':has&&j===Number(ans)?' ✕ إجابتك':'')+'</p>';});
          html+='<p class="mt-2 text-xs font-bold">'+(!has?'لم تتم الإجابة':ok?'إجابة صحيحة':'إجابة خاطئة')+'</p>'+(q.explanation?'<p class="text-xs mt-1">'+escapeB1Html(q.explanation)+'</p>':'')+'</article>';
        });
        overlay.innerHTML=html+'</section>'; document.body.appendChild(overlay); overlay.addEventListener("click",(e)=>{if(e.target===overlay)overlay.remove();});
      }

      // ==================== QUIZ & EXAM ENGINE ====================
      function openModel6ChapterPicker() {
        const old = document.getElementById("model6ChapterPicker");
        if (old) old.remove();
        const escapeText = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
        const overlay = document.createElement("div");
        overlay.id = "model6ChapterPicker";
        overlay.className = "fixed inset-0 flex items-center justify-center bg-slate-950/60 p-3";
        overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;isolation:isolate;display:flex;align-items:center;justify-content:center;";
        overlay.innerHTML = `
          <section role="dialog" aria-modal="true" aria-labelledby="model6PickerTitle" style="position:relative;z-index:1;isolation:isolate;opacity:1;" class="w-full max-w-xl max-h-[88vh] overflow-hidden rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col">
            <header class="p-4 border-b border-slate-200 dark:border-slate-700">
              <h3 id="model6PickerTitle" class="font-extrabold text-base text-slate-900 dark:text-white">Modelltest 6 — اختيار الدروس وعدد الأسئلة</h3>
              <p class="text-sm text-slate-500 dark:text-slate-300 mt-1">اختار من درس إلى أربعة دروس، ثم حدد عدد الأسئلة من 10 إلى 70.</p>
            </header>
            <div class="p-3 border-b border-slate-200 dark:border-slate-700 space-y-2">
              <label for="model6QuestionCount" class="block text-sm font-bold text-slate-800 dark:text-slate-100">عدد الأسئلة</label>
              <select id="model6QuestionCount" class="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm">
                ${[10,20,30,40,50,60,70].map((n) => `<option value="${n}">${n} سؤال</option>`).join("")}
              </select>
              <p id="model6Availability" class="text-xs text-slate-500 dark:text-slate-300" aria-live="polite">اختار درسًا واحدًا أو أكثر لعرض عدد الأسئلة المتاحة.</p>
            </div>
            <div class="p-3 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${bookData.map((ch) => {
                const available = (quizBank[ch.id] || []).length;
                return `<label class="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-2 min-h-[58px] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/60">
                  <input type="checkbox" class="model6-chapter-choice w-4 h-4 accent-teal-600" value="${escapeText(ch.id)}">
                  <span class="min-w-0 flex-1"><strong class="block text-xs">${escapeText(ch.code || ch.id)}</strong><span class="block text-xs text-slate-500 dark:text-slate-300 truncate">${escapeText(ch.titleDe || ch.title || "")}</span></span>
                  <span class="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">${available} سؤال</span>
                </label>`;
              }).join("")}
            </div>
            <footer class="p-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <button type="button" id="model6Cancel" class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold">إلغاء</button>
              <button type="button" id="model6Start" class="px-4 py-2 rounded-xl bg-brand-700 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed">ابدأ الامتحان</button>
            </footer>
          </section>`;
        document.body.appendChild(overlay);
        const countSelect = overlay.querySelector("#model6QuestionCount");
        const availability = overlay.querySelector("#model6Availability");
        const startButton = overlay.querySelector("#model6Start");
        const getSelectedIds = () => [...overlay.querySelectorAll(".model6-chapter-choice:checked")].map((input) => input.value);
        const updateAvailability = () => {
          const ids = getSelectedIds();
          overlay.querySelectorAll(".model6-chapter-choice").forEach((input) => {
            input.disabled = !input.checked && ids.length >= 4;
          });
          const total = getModel6AvailableCount(ids);
          const maxFeasible = Math.min(70, Math.floor(total / 10) * 10);
          [...countSelect.options].forEach((option) => {
            option.disabled = Number(option.value) > maxFeasible;
          });
          if (Number(countSelect.value) > maxFeasible) {
            countSelect.value = String(maxFeasible || 10);
          }
          availability.textContent = ids.length
            ? `المتاح في الدروس المختارة: ${total} سؤال. الحد الأقصى الممكن: ${maxFeasible} سؤال.`
            : "اختار درسًا واحدًا أو أكثر لعرض عدد الأسئلة المتاحة.";
          startButton.disabled = ids.length === 0 || maxFeasible < 10;
        };
        overlay.addEventListener("click", (event) => { if (event.target === overlay) overlay.remove(); });
        overlay.querySelector("#model6Cancel").addEventListener("click", () => overlay.remove());
        overlay.querySelectorAll(".model6-chapter-choice").forEach((input) => input.addEventListener("change", updateAvailability));
        updateAvailability();
        startButton.addEventListener("click", () => {
          const ids = getSelectedIds();
          const count = Number(countSelect.value);
          const available = getModel6AvailableCount(ids);
          if (!ids.length) { showToast("اختار درسًا واحدًا على الأقل."); return; }
          if (ids.length > 4) { showToast("مسموح باختيار أربعة دروس كحد أقصى."); return; }
          if (!Number.isInteger(count) || count < 10 || count > 70 || count > available) {
            showToast("عدد الأسئلة المختار أكبر من المتاح في الدروس المحددة.");
            updateAvailability();
            return;
          }
          overlay.remove();
          selectQuizChapter("MODEL_6:" + ids.join(",") + ":" + count);
        });
      }

      function selectQuizChapter(chId) {
        if (chId === "MODEL_6") { openModel6ChapterPicker(); return; }
        selectedQuizChapter = chId;
        currentViewMode = "quiz";
        updateModeButtonsUI();
        initQuizSession(chId);
        renderSidebarChapters();
        renderQuizView();
        const mainScroller = document.getElementById("mainContentArea");
        if (mainScroller) mainScroller.scrollTop = 0;
        window.scrollTo({ top: 0, behavior: "smooth" });
        saveNavigationState();
        const sidebar = document.getElementById("sidebarNav");
        if (
          window.innerWidth < 1024 &&
          !sidebar.classList.contains("-translate-x-full")
        ) {
          toggleSidebar();
        }
      }
      function shuffleExamList(items) {
        const list = [...items];
        for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
        return list;
      }
      function shuffleExamOptions(question) {
        const options = (question.options || []).map((text, index) => ({text, correct:index === Number(question.correct)}));
        const shuffled = shuffleExamList(options);
        return {...question, options:shuffled.map((item) => item.text), correct:Math.max(0,shuffled.findIndex((item) => item.correct))};
      }
      function getAllOrderedQuestions() {
        let allQ = [];
        bookData.forEach((ch) => {
          const list = quizBank[ch.id] || [];
          list.forEach((item, idx) => {
            allQ.push({
              ...item,
              q: item.q || item.question || "",
              explain: item.explain || item.explanation || "",
              options: (item.options || []).map((opt) =>
                String(opt).replace(/^[A-Da-d]\)\s*/, ""),
              ),
              chapterCode: ch.code,
              chapterTitle: ch.titleDe,
              origChapterId: ch.id,
              lessonId: ch.id,
              origIdx: idx,
            });
          });
        });
        return allQ;
      }

      function getModel6AvailableCount(chapterIds) {
        return [...new Set(chapterIds || [])].reduce((total, id) => total + (quizBank[id] || []).length, 0);
      }

      function getModelExamQuestions(allQ, modelIndex) {
        const result = [];
        let remainderRotation = 0;
        bookData.forEach((chapter) => {
          const lessonQuestions = allQ.filter((question) => String(question.origChapterId) === String(chapter.id));
          lessonQuestions.forEach((question, index) => {
            if ((index + remainderRotation) % 5 === modelIndex) result.push(question);
          });
          remainderRotation = (remainderRotation + (lessonQuestions.length % 5)) % 5;
        });
        return result;
      }

      function getModel6ExamQuestions(allQ, chapterIds, requestedCount) {
        const lessonPools = [...new Set(chapterIds)].map((id) =>
          shuffleExamList(allQ.filter((question) => String(question.origChapterId) === String(id)))
        );
        const selected = [];
        while (selected.length < requestedCount) {
          let added = false;
          for (const pool of lessonPools) {
            if (!pool.length) continue;
            selected.push(pool.shift());
            added = true;
            if (selected.length >= requestedCount) break;
          }
          if (!added) break;
        }
        return shuffleExamList(selected);
      }

      function initQuizSession(chId) {
        selectedQuizChapter = chId;
        const allQ = getAllOrderedQuestions();
        if (chId === "ALL") activeQuizQuestions = allQ;
        else if (String(chId).startsWith("MODEL_6:")) {
          const [idsValue, countValue] = chId.slice("MODEL_6:".length).split(":");
          const chapterIds = [...new Set(idsValue.split(",").filter(Boolean))];
          const totalAvailable = getModel6AvailableCount(chapterIds);
          const requestedCount = Number(countValue) || (chapterIds.length === 2 ? 40 : 60);
          const feasibleCount = Math.min(70, Math.floor(totalAvailable / 10) * 10);
          if (feasibleCount < 10) {
            activeQuizQuestions = [];
            selectedQuizChapter = "MODEL_6";
          } else {
            const count = Math.min(requestedCount, feasibleCount);
            activeQuizQuestions = getModel6ExamQuestions(allQ, chapterIds, count).map(shuffleExamOptions);
            if (countValue && Number(countValue) !== count) {
              selectedQuizChapter = "MODEL_6:" + chapterIds.join(",") + ":" + count;
            }
          }
        } else if (chId.startsWith("MODEL_")) {
          const modelIndex = parseInt(chId.split("_")[1], 10) - 1;
          activeQuizQuestions = shuffleExamList(getModelExamQuestions(allQ, modelIndex)).map(shuffleExamOptions);
        } else {
          const chObj = bookData.find((c) => c.id === chId), list = quizBank[chId] || [];
          activeQuizQuestions = list.map((item, idx) => ({
            ...item, q:item.q || item.question || "", explain:item.explain || item.explanation || "",
            options:(item.options || []).map((opt) => String(opt).replace(/^[A-Da-d]\)\s*/, "")),
            chapterCode:chObj ? chObj.code : chId.toUpperCase(), chapterTitle:chObj ? chObj.titleDe : chId,
            origChapterId:chId, origIdx:idx
          }));
        }
        examRestore(selectedQuizChapter);
      }

      function answerQuizQuestion(qIndex, optIndex, event) {
        // Keep answer clicks local to the option; do not let parent click handlers
        // trigger navigation or replay the full-page entrance transition.
        if (event) {
          event.preventDefault();
          event.stopPropagation();
        }
        const question = activeQuizQuestions[qIndex];
        if (!question || userQuizAnswers[qIndex] !== undefined) return;

        userQuizAnswers[qIndex] = optIndex;
        examSaveActive();
        const totalQ = activeQuizQuestions.length;
        const answeredCount = Object.keys(userQuizAnswers).length;
        let correctCount = 0;
        Object.keys(userQuizAnswers).forEach((idx) => {
          const q = activeQuizQuestions[idx];
          if (q && userQuizAnswers[idx] === q.correct) correctCount++;
        });
        if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
          PROGRESS_APP.recordQuizProgress(
            selectedQuizChapter, correctCount, answeredCount, totalQ,
          );
        }
        const wrongCount = answeredCount - correctCount;
        const scorePercent = totalQ > 0 ? Math.round((correctCount / totalQ) * 100) : 0;
        const answeredMetric = document.getElementById("quizAnsweredCount");
        const correctMetric = document.getElementById("quizCorrectCount");
        const wrongMetric = document.getElementById("quizWrongCount");
        const scoreMetric = document.getElementById("quizScorePercent");
        if (answeredMetric) answeredMetric.textContent = answeredCount + " / " + totalQ;
        if (correctMetric) correctMetric.textContent = correctCount;
        if (wrongMetric) wrongMetric.textContent = wrongCount;
        if (scoreMetric) scoreMetric.textContent = scorePercent + "%";

        // Update this question only. Rebuilding #contentViewport after every
        // answer caused a full-page flash and replayed the page transition.
        const card = document.querySelector(
          '#contentViewport [data-quiz-question="' + qIndex + '"]'
        );
        if (!card) return;
        const isCorrect = optIndex === question.correct;
        card.classList.add(isCorrect ? "quiz-result-correct" : "quiz-result-wrong");
        card.classList.remove("border-slate-200", "dark:border-slate-700");
        card.classList.add(isCorrect ? "border-emerald-500" : "border-red-500");

        card.querySelectorAll("[data-quiz-option]").forEach((button) => {
          const optionIndex = Number(button.dataset.quizOption);
          button.disabled = true;
          button.classList.add("quiz-option-result");
          if (optionIndex === question.correct) {
            button.classList.add("quiz-option-correct");
            button.innerHTML =
              '<span class="quiz-option-icon quiz-icon-correct"><i class="fa-solid fa-check"></i></span>' +
              '<span dir="auto"></span>';
            button.lastElementChild.textContent = question.options[optionIndex];
          } else if (optionIndex === optIndex) {
            button.classList.add("quiz-option-wrong");
            button.innerHTML =
              '<span class="quiz-option-icon quiz-icon-wrong"><i class="fa-solid fa-xmark"></i></span>' +
              '<span dir="auto"></span>';
            button.lastElementChild.textContent = question.options[optionIndex];
          } else {
            button.classList.add("quiz-option-muted");
          }
        });

        const feedback = document.createElement("div");
        feedback.className = "quiz-answer-feedback " +
          (isCorrect ? "quiz-feedback-correct" : "quiz-feedback-wrong");
        const message = document.createElement("strong");
        message.textContent = isCorrect
          ? "Richtig, sehr gut!"
          : "Falsch — die richtige Antwort ist (" +
            ["A", "B", "C", "D"][question.correct] + "): " +
            question.options[question.correct];
        feedback.appendChild(message);
        const explanation = question.explain || question.explanation || "";
        if (explanation) {
          const detail = document.createElement("p");
          detail.textContent = explanation;
          feedback.appendChild(detail);
        }
        const options = card.querySelector(".grid.grid-cols-1");
        if (options) options.insertAdjacentElement("afterend", feedback);
        if (Object.keys(userQuizAnswers).length >= activeQuizQuestions.length && activeQuizQuestions.length) examFinish();
      }

      function resetCurrentQuiz() {
        if (!confirm("هل تريد إعادة الامتحان؟ سيتم الاحتفاظ بالمحاولة الحالية في سجل النتائج وبدء محاولة جديدة.")) return;
        if (currentExamAttempt && currentExamAttempt.status !== "completed" && Object.keys(userQuizAnswers).length) examArchive(examMake("abandoned"));
        const active = examRead(EXAM_ACTIVE_KEY); delete active[selectedQuizChapter];
        try { localStorage.setItem(EXAM_ACTIVE_KEY, JSON.stringify(active)); } catch(e) {}
        if (String(selectedQuizChapter).startsWith("MODEL_")) initQuizSession(selectedQuizChapter);
        userQuizAnswers = {}; quizFilterWrongOnly = false;
        currentExamAttempt = { id:String(Date.now())+"_"+Math.random().toString(36).slice(2,8), examKey:String(selectedQuizChapter), examLabel:examLabel(selectedQuizChapter), startedAt:Date.now(), status:"in_progress" };
        window.SPEKTRUM_TRACK_ANALYTICS?.("exam_started", { examId:String(selectedQuizChapter) });
        examSaveActive(); renderQuizView();
        showToast("تم بدء محاولة امتحان جديدة. المحاولات السابقة محفوظة في لوحة التقدم.");
      }

      function toggleWrongAnswersFilter() {
        quizFilterWrongOnly = !quizFilterWrongOnly;
        examSaveActive();
        renderQuizView();
      }

      function deleteQuizQuestion(chId, qIdx) {
        if (!quizBank[chId]) return;
        quizBank[chId].splice(qIdx, 1);
        saveQuizBank();
        initQuizSession(selectedQuizChapter);
        renderQuizView();
        showToast("Frage erfolgreich gelöscht.");
      }

      function renderQuizView() {
        const viewport = document.getElementById("contentViewport");
        const totalQ = activeQuizQuestions.length;
        const answeredCount = Object.keys(userQuizAnswers).length;
        let correctCount = 0;
        let wrongCount = 0;

        Object.keys(userQuizAnswers).forEach((qIdx) => {
          const q = activeQuizQuestions[qIdx];
          if (q && userQuizAnswers[qIdx] === q.correct) {
            correctCount++;
          } else {
            wrongCount++;
          }
        });

        const scorePercent =
          totalQ > 0 ? Math.round((correctCount / totalQ) * 100) : 0;
        const allOrdered = getAllOrderedQuestions();

        const modelsButtonsHtml = [1, 2, 3, 4, 5]
          .map((num) => {
            const mId = `MODEL_${num}`;
            const mCount = allOrdered.filter(
              (_, idx) => idx % 5 === num - 1,
            ).length;
            const active = selectedQuizChapter === mId;
            return `
          <button onclick="selectQuizChapter('${mId}')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 border ${
            active
              ? "bg-teal-700 text-white border-teal-700 shadow"
              : "bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-300 dark:border-teal-800 hover:bg-teal-100"
          }">
            <i class="fa-solid fa-award"></i>
            <span>Modelltest ${num}</span>
            <span class="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-950">${mCount}</span>
          </button>
        `;
          })
          .join("");

        const chapterButtonsHtml = [
          ...bookData.map((ch) => {
            const cnt = (quizBank[ch.id] || []).length;
            const active = selectedQuizChapter === ch.id;
            return `
            <button onclick="selectQuizChapter('${ch.id}')" class="px-3 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 border ${
              active
                ? "bg-brand-700 text-white border-brand-700 shadow"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
            }">
              <span>${ch.code}</span>
              <span class="px-1.5 py-0.5 rounded-full text-[10px] ${active ? "bg-amber-400 text-slate-950" : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"}">${cnt}</span>
            </button>
          `;
          }),
          modelsButtonsHtml,
          `<button onclick="selectQuizChapter('MODEL_6')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 border bg-violet-50 dark:bg-violet-950/50 text-violet-800 dark:text-violet-300 border-violet-300 dark:border-violet-800 hover:bg-violet-100"><i class="fa-solid fa-list-check"></i><span>Modelltest 6 • اختيار الدروس</span></button>`,
          `<button onclick="selectQuizChapter('ALL')" class="px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 border ${
            selectedQuizChapter === "ALL"
              ? "bg-indigo-700 text-white border-indigo-700 shadow"
              : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800 hover:bg-indigo-100"
          }">
          <i class="fa-solid fa-layer-group"></i>
          <span>Alle Fragen (K1–K12)</span>
          <span class="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-950">${getTotalQuizCount()}</span>
        </button>`,
        ].join("");

        const activeChObj = bookData.find((c) => c.id === selectedQuizChapter);
        let currentHeaderTitle = "";
        if (selectedQuizChapter === "ALL") {
          currentHeaderTitle = "Gesamtfragenbank aller Kapitel (K1 bis K12)";
        } else if (selectedQuizChapter.startsWith("MODEL_")) {
          const mNum = selectedQuizChapter.split("_")[1];
          currentHeaderTitle = String(selectedQuizChapter).startsWith("MODEL_6:") ? "Modelltest 6 — ausgewählte Kapitel" : `Gesamttest — Modell ${mNum} (gleichmäßig aus K1 bis K12 verteilt)`;
        } else {
          currentHeaderTitle = `${activeChObj ? activeChObj.titleDe + (activeChObj.titleAr ? " — " + activeChObj.titleAr : "") : selectedQuizChapter}`;
        }

        const questionsToDisplay = activeQuizQuestions
          .map((q, idx) => ({ ...q, displayIndex: idx }))
          .filter((item) => {
            if (!quizFilterWrongOnly) return true;
            const uAns = userQuizAnswers[item.displayIndex];
            return uAns !== undefined && uAns !== item.correct;
          });

        viewport.innerHTML = `
        <div class="space-y-6">
          <div class="bg-gradient-to-l from-brand-900 via-brand-800 to-teal-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-visible">
            <div class="relative z-20 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-300 text-xs font-bold mb-2">
                  <i class="fa-solid fa-graduation-cap"></i>
                  <span>Interaktiver Übungs- und Fragenbereich (B1 Grammatik & Strukturen)</span>
                </div>
                <h2 class="text-xl sm:text-2xl font-extrabold">${currentHeaderTitle}</h2>
                <p class="text-blue-100 text-xs sm:text-sm mt-1">Wählen Sie ein Kapitel oder einen Modelltest (1–5), oder geben Sie Ihre eigenen Fragen per Text oder JSON ein.</p>
              </div>



            </div>
          </div>

          <div class="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
            <div class="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2.5 flex items-center justify-between">
              <span><i class="fa-solid fa-layer-group mr-1 text-brand-600"></i>Kapitel oder Modelltest auswählen:</span>
              <span>Gesamte Fragen in diesem Bereich: <strong class="text-brand-700 dark:text-amber-400">${totalQ} Fragen</strong></span>
            </div>
            <div class="flex flex-wrap gap-2">${chapterButtonsHtml}</div>
          </div>

          <div class="bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-4 sm:gap-6">
              <div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Beantwortet</div>
                <div id="quizAnsweredCount" class="text-lg font-extrabold text-slate-800 dark:text-white">${answeredCount} / ${totalQ}</div>
              </div>
              <div class="h-8 w-px bg-slate-200 dark:bg-slate-700"></div>
              <div>
                <div class="text-xs text-emerald-600 dark:text-emerald-400 font-bold">Richtig</div>
                <div id="quizCorrectCount" class="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">${correctCount}</div>
              </div>
              <div>
                <div class="text-xs text-red-600 dark:text-red-400 font-bold">Falsch</div>
                <div id="quizWrongCount" class="text-lg font-extrabold text-red-600 dark:text-red-400">${wrongCount}</div>
              </div>
              <div>
                <div class="text-xs text-brand-700 dark:text-amber-400 font-bold">Ergebnis</div>
                <div id="quizScorePercent" class="text-lg font-extrabold text-brand-700 dark:text-amber-400">${scorePercent}%</div>
              </div>
            </div>

            <div class="flex items-center gap-2">
              ${
                wrongCount > 0
                  ? `
                <button onclick="toggleWrongAnswersFilter()" class="px-3 py-2 rounded-xl text-xs font-bold transition ${
                  quizFilterWrongOnly
                    ? "bg-red-600 text-white"
                    : "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
                }">
                  <i class="fa-solid fa-filter mr-1"></i>${quizFilterWrongOnly ? "Alle Fragen anzeigen" : "Nur Fehler anzeigen (" + wrongCount + ")"}
                </button>
              `
                  : ""
              }
              <button onclick="resetCurrentQuiz()" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold transition">
                <i class="fa-solid fa-rotate-right mr-1"></i>إعادة الامتحان • Neu starten
              </button>
            </div>
          </div>

          <div class="space-y-4">
            ${
              questionsToDisplay.length === 0
                ? `
              <div class="bg-white dark:bg-slate-800 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-700">
                <i class="fa-solid fa-clipboard-question text-4xl text-slate-400 mb-3"></i>
                <p class="font-bold text-slate-700 dark:text-slate-200">Keine Fragen in diesem Bereich vorhanden.</p>
                <button onclick="openQuizModal('bulk')" class="mt-4 px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold">Fragen direkt aus Text hinzufügen</button>
              </div>
            `
                : questionsToDisplay
                    .map((item) => {
                      const qIdx = item.displayIndex;
                      const userChoice = userQuizAnswers[qIdx];
                      const isAnswered = userChoice !== undefined;
                      const isCorrect =
                        isAnswered && userChoice === item.correct;
                      const letters = ["A", "B", "C", "D"];
                      const questionText = item.q || item.question || "";
                      const explainText =
                        item.explain || item.explanation || "";

                      return `
                <div data-quiz-question="${qIdx}" data-correct-index="${item.correct}" class="bg-white dark:bg-slate-800 rounded-2xl p-5 border-2 transition shadow-sm ${
                  !isAnswered
                    ? "border-slate-200 dark:border-slate-700"
                    : isCorrect
                      ? "border-emerald-500/70 bg-emerald-50/20 dark:bg-emerald-950/10"
                      : "border-red-500/70 bg-red-50/20 dark:bg-red-950/10"
                }">
                  <div class="flex items-start gap-3 mb-4">
                    <span class="w-8 h-8 rounded-xl bg-brand-800 dark:bg-amber-500 text-white dark:text-slate-950 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      ${qIdx + 1}
                    </span>
                    <div>
                      <span class="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 mb-1">
                        ${String(selectedQuizChapter).startsWith("MODEL_") ? "" : item.chapterCode}
                      </span>
                      <h4 class="de-text font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug" dir="auto">${questionText}</h4>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 de-text">
                    ${(item.options || [])
                      .map((optText, oIdx) => {
                        let btnStyle =
                          "bg-slate-50 dark:bg-slate-900/70 hover:bg-brand-50 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100";
                        let iconHtml = `<span class="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-xs flex items-center justify-center shrink-0">${letters[oIdx]}</span>`;

                        if (isAnswered) {
                          if (oIdx === item.correct) {
                            btnStyle =
                              "quiz-option-correct font-extrabold shadow";
                            iconHtml = `<span class="w-6 h-6 rounded-lg bg-white text-emerald-700 font-extrabold text-xs flex items-center justify-center shrink-0"><i class="fa-solid fa-check"></i></span>`;
                          } else if (
                            oIdx === userChoice &&
                            userChoice !== item.correct
                          ) {
                            btnStyle =
                              "quiz-option-wrong font-bold";
                            iconHtml = `<span class="w-6 h-6 rounded-lg bg-white text-red-700 font-extrabold text-xs flex items-center justify-center shrink-0"><i class="fa-solid fa-xmark"></i></span>`;
                          } else {
                            btnStyle =
                              "bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-75";
                          }
                        }

                        return `
                        <button
                          data-quiz-option="${oIdx}" data-quiz-question="${qIdx}"
                          onclick="answerQuizQuestion(${qIdx}, ${oIdx}, event)"
                          ${isAnswered ? "disabled" : ""}
                          class="p-3 rounded-xl border-2 text-left transition flex items-center gap-2.5 text-sm font-semibold ${btnStyle}"
                        >
                          ${iconHtml}
                          <span class="truncate" dir="auto">${optText}</span>
                        </button>
                      `;
                      })
                      .join("")}
                  </div>

                  ${
                    isAnswered
                      ? `
                    <div class="mt-3.5 pt-3 border-t border-slate-200/80 dark:border-slate-700/80 flex items-start gap-2 text-xs sm:text-sm ${
                      isCorrect
                        ? "text-emerald-800 dark:text-emerald-300"
                        : "text-red-800 dark:text-red-300"
                    }">
                      <i class="fa-solid ${isCorrect ? "fa-circle-check text-emerald-600" : "fa-circle-info text-red-600"} mt-1 shrink-0"></i>
                      <div>
                        <span class="font-extrabold">${isCorrect ? "Richtig, sehr gut!" : `Falsch — die richtige Antwort ist (${letters[item.correct]}): ${item.options[item.correct]}`}</span>
                        ${explainText ? `<p class="text-slate-600 dark:text-slate-300 mt-0.5">${explainText}</p>` : ""}
                      </div>
                    </div>
                  `
                      : ""
                  }
                </div>
              `;
                    })
                    .join("")
            }
          </div>
        </div>
      `;
      }

      // ==================== QUIZ MODAL & SMART TEXT IMPORTER ====================
      
      function openQuizModal(tab = "single") {
        refreshChapterSelectDropdowns();
        const backdrop = document.getElementById("quizModalBackdrop");
        const select = document.getElementById("qModalChapterSelect");
        if (selectedQuizChapter && selectedQuizChapter !== "ALL") {
          select.value = selectedQuizChapter;
        }
        backdrop.classList.remove("hidden");
        switchQuizModalTab(tab);
      }

      function closeQuizModal() {
        document.getElementById("quizModalBackdrop").classList.add("hidden");
      }

      function switchQuizModalTab(tab) {
        const singlePane = document.getElementById("quizModalSinglePane");
        const bulkPane = document.getElementById("quizModalBulkPane");
        const btnSingle = document.getElementById("tabSingleQBtn");
        const btnBulk = document.getElementById("tabBulkQBtn");

        if (tab === "single") {
          singlePane.classList.remove("hidden");
          bulkPane.classList.add("hidden");
          btnSingle.className =
            "py-2.5 px-4 rounded-t-xl bg-white dark:bg-slate-800 text-brand-700 dark:text-amber-400 border-t border-x border-slate-200 dark:border-slate-700";
          btnBulk.className =
            "py-2.5 px-4 rounded-t-xl text-slate-600 dark:text-slate-400 hover:text-brand-700";
        } else {
          singlePane.classList.add("hidden");
          bulkPane.classList.remove("hidden");
          btnBulk.className =
            "py-2.5 px-4 rounded-t-xl bg-white dark:bg-slate-800 text-brand-700 dark:text-amber-400 border-t border-x border-slate-200 dark:border-slate-700";
          btnSingle.className =
            "py-2.5 px-4 rounded-t-xl text-slate-600 dark:text-slate-400 hover:text-brand-700";
        }
      }

      function addSingleQuestionFromModal() {
        const chId = document.getElementById("qModalChapterSelect").value;
        const qText = document.getElementById("singleQText").value.trim();
        const optA = document.getElementById("singleQOptA").value.trim();
        const optB = document.getElementById("singleQOptB").value.trim();
        const optC = document.getElementById("singleQOptC").value.trim();
        const correctIdx = parseInt(
          document.getElementById("singleQCorrect").value,
          10,
        );
        const explain = document.getElementById("singleQExplain").value.trim();

        if (!qText || !optA || !optB) {
          showToast("Bitte Fragetext und Antwortoptionen eingeben!");
          return;
        }

        if (!quizBank[chId]) quizBank[chId] = [];
        quizBank[chId].push({
          lessonId: chId,
          q: qText,
          options: optC ? [optA, optB, optC] : [optA, optB],
          correct: correctIdx,
          explain: explain,
        });

        saveQuizBank();
        document.getElementById("singleQText").value = "";
        document.getElementById("singleQOptA").value = "";
        document.getElementById("singleQOptB").value = "";
        document.getElementById("singleQOptC").value = "";
        document.getElementById("singleQExplain").value = "";

        closeQuizModal();
        selectedQuizChapter = chId;
        switchViewMode("quiz");
        showToast(
          "Frage erfolgreich zu " + chId.toUpperCase() + " hinzugefügt.",
        );
      }

      function parseAndImportBulkQuestions() {
        const chId = document.getElementById("qModalChapterSelect").value;
        let rawText = document
          .getElementById("bulkQuestionsInput")
          .value.trim();
        const rawKey = document
          .getElementById("bulkAnswersKeyInput")
          .value.trim();
        const replaceExisting = document.getElementById(
          "replaceExistingChapterQ",
        ).checked;

        if (!rawText) {
          showToast("Bitte zuerst den Fragen-Text oder JSON-Code einfügen!");
          return;
        }

        rawText = rawText
          .replace(/^```(?:json|js|javascript)?\s*/i, "")
          .replace(/\s*```$/, "")
          .trim();

        if (rawText.startsWith("[") || rawText.startsWith("{")) {
          try {
            const parsed = JSON.parse(rawText);

            if (
              parsed &&
              !Array.isArray(parsed) &&
              typeof parsed === "object" &&
              Array.isArray(parsed.questions)
            ) {
              const rawTarget = (parsed.id || parsed.code || chId || "")
                .toString()
                .trim()
                .toLowerCase();
              const matchedChap = bookData.find(
                (c) =>
                  c.id.toLowerCase() === rawTarget ||
                  (c.code || "").toLowerCase() === rawTarget,
              );
              const targetKey = matchedChap
                ? matchedChap.id
                : rawTarget || chId;

              if (replaceExisting) quizBank[targetKey] = [];
              if (!quizBank[targetKey]) quizBank[targetKey] = [];
              quizBank[targetKey].push(...parsed.questions);
              saveQuizBank();
              closeQuizModal();
              selectedQuizChapter = targetKey;
              switchViewMode("quiz");
              showToast(
                `${parsed.questions.length} Fragen erfolgreich zu ${targetKey.toUpperCase()} hinzugefügt!`,
              );
              return;
            }

            if (Array.isArray(parsed)) {
              if (replaceExisting) quizBank[chId] = [];
              if (!quizBank[chId]) quizBank[chId] = [];
              quizBank[chId].push(...parsed);
              saveQuizBank();
              closeQuizModal();
              selectedQuizChapter = chId;
              switchViewMode("quiz");
              showToast(
                `${parsed.length} Fragen erfolgreich zu ${chId.toUpperCase()} importiert!`,
              );
              return;
            } else if (typeof parsed === "object" && parsed !== null) {
              let totalAdded = 0;
              let lastKey = chId;
              Object.keys(parsed).forEach((k) => {
                const keyLower = k.toLowerCase();
                if (Array.isArray(parsed[k])) {
                  if (replaceExisting) quizBank[keyLower] = [];
                  if (!quizBank[keyLower]) quizBank[keyLower] = [];
                  quizBank[keyLower].push(...parsed[k]);
                  totalAdded += parsed[k].length;
                  lastKey = keyLower;
                }
              });
              saveQuizBank();
              closeQuizModal();
              selectedQuizChapter = lastKey;
              switchViewMode("quiz");
              showToast(
                `${totalAdded} Fragen erfolgreich auf die Kapitel verteilt!`,
              );
              return;
            }
          } catch (err) {
            console.warn(
              "Not valid JSON, falling back to Smart Text Parser...",
            );
          }
        }

        const externalKeyMap = {};
        if (rawKey) {
          const keyLines = rawKey.split(/\r?\n/);
          keyLines.forEach((line) => {
            const m = line.match(/(\d+)\s*[-–.)\s]*([ABCabc])/);
            if (m) {
              const qNum = parseInt(m[1], 10);
              const letter = m[2].toUpperCase();
              externalKeyMap[qNum] =
                letter === "A" ? 0 : letter === "B" ? 1 : 2;
            }
          });
        }

        const lines = rawText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const imported = [];
        let currentQ = null;

        lines.forEach((line) => {
          const optMatch = line.match(/^([ABCabc])\s*[).:-]\s*(.+)$/);
          const ansLineMatch = line.match(
            /^(?:Antwort|Answer|Lösung|الإجابة|الحل)\s*[:=-]?\s*([ABCabc])/i,
          );
          const explainMatch = line.match(
            /^(?:Erklärung|Hinweis|التوضيح|الشرح)\s*[:=-]?\s*(.+)$/i,
          );

          if (optMatch && currentQ) {
            let optText = optMatch[2].trim();
            const letter = optMatch[1].toUpperCase();
            const idx = letter === "A" ? 0 : letter === "B" ? 1 : 2;
            if (
              optText.endsWith("*") ||
              optText.includes("✓") ||
              optText.includes("✔")
            ) {
              optText = optText.replace(/[*✓✔]/g, "").trim();
              currentQ.correct = idx;
            }
            currentQ.options[idx] = optText;
          } else if (ansLineMatch && currentQ) {
            const letter = ansLineMatch[1].toUpperCase();
            currentQ.correct = letter === "A" ? 0 : letter === "B" ? 1 : 2;
          } else if (explainMatch && currentQ) {
            currentQ.explain = explainMatch[1].trim();
          } else {
            const qNumMatch = line.match(/^(\d+)\s*[.)-]\s*(.+)$/);
            if (
              qNumMatch ||
              !currentQ ||
              (currentQ && currentQ.options.length >= 2)
            ) {
              if (currentQ && currentQ.options.length >= 2) {
                imported.push(currentQ);
              }
              const qNum = qNumMatch
                ? parseInt(qNumMatch[1], 10)
                : imported.length + 1;
              currentQ = {
                qNum: qNum,
                q: line,
                options: [],
                correct:
                  externalKeyMap[qNum] !== undefined ? externalKeyMap[qNum] : 0,
                explain: "",
              };
            } else if (currentQ && currentQ.options.length === 0) {
              currentQ.q += " ___ " + line;
            }
          }
        });

        if (currentQ && currentQ.options.length >= 2) {
          imported.push(currentQ);
        }

        if (imported.length === 0) {
          showToast(
            "Fragenformat nicht erkannt. Achten Sie darauf, dass unter jeder Frage A) B) und C) stehen.",
          );
          return;
        }

        if (replaceExisting) quizBank[chId] = [];
        if (!quizBank[chId]) quizBank[chId] = [];
        imported.forEach((item) => {
          quizBank[chId].push({
            lessonId: chId,
            q: item.q,
            options: item.options,
            correct: item.correct,
            explain: item.explain,
          });
        });

        saveQuizBank();
        document.getElementById("bulkQuestionsInput").value = "";
        document.getElementById("bulkAnswersKeyInput").value = "";
        closeQuizModal();
        selectedQuizChapter = chId;
        switchViewMode("quiz");
        showToast(
          `${imported.length} Fragen erfolgreich zu ${chId.toUpperCase()} hinzugefügt!`,
        );
      }

      // ==================== GLOBAL SEARCH ====================
      function handleGlobalSearch(query) {
        const clearBtn = document.getElementById("clearSearchBtn");
        const q = (query || "").trim().toLowerCase();
        if (!q) {
          clearBtn.classList.add("hidden");
          switchViewMode(currentViewMode, true);
          return;
        }
        clearBtn.classList.remove("hidden");

        const viewport = document.getElementById("contentViewport");
        let matchedRules = [];
        let matchedStructures = [];
        let matchedShortcuts = [];

        Object.keys(shortcutsBank || {}).forEach((bucket) => {
          const ch = bookData.find((c) => c.id === bucket);
          const label =
            bucket === "general"
              ? "Allgemein"
              : ch
                ? ch.code
                : bucket.toUpperCase();
          (shortcutsBank[bucket] || []).forEach((sc) => {
            const hay =
              `${sc.title || ""} ${sc.body || ""} ${sc.ex || ""}`.toLowerCase();
            if (hay.includes(q)) matchedShortcuts.push({ bucket, label, sc });
          });
        });

        bookData.forEach((ch) => {
          (ch.rules || []).forEach((r) => {
            const hay =
              `${r.titleDe} ${r.titleAr} ${r.deExplanation} ${r.arExplanation} ${r.shortcut} ${(r.examples || []).map((e) => e.de + " " + e.ar).join(" ")}`.toLowerCase();
            if (hay.includes(q)) matchedRules.push({ ch, r });
          });
          (ch.structures || []).forEach((st) => {
            const hay = `${st.de} ${st.ar} ${st.ex || ""}`.toLowerCase();
            if (hay.includes(q)) matchedStructures.push({ ch, st });
          });
        });

        viewport.innerHTML = `
        <div class="space-y-6">
          <div class="bg-brand-800 text-white rounded-2xl p-5 flex items-center justify-between">
            <div>
              <h2 class="font-extrabold text-lg">Suchergebnisse für: "${query}"</h2>
              <p class="text-xs text-blue-200 mt-0.5">${matchedRules.length} Regeln, ${matchedStructures.length} Redemittel und ${matchedShortcuts.length} Shortcuts gefunden</p>
            </div>
            <button onclick="clearGlobalSearch()" class="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold">Suche schließen</button>
          </div>

          ${
            matchedRules.length > 0
              ? `
            <div class="space-y-3">
              <h3 class="font-extrabold text-base text-brand-800 dark:text-amber-400">Passende Regeln (${matchedRules.length}):</h3>
              ${matchedRules
                .map(
                  ({ ch, r }) => `
                <div class="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                  <div>
                    <span class="text-xs font-extrabold px-2 py-0.5 rounded bg-brand-100 dark:bg-slate-700 text-brand-800 dark:text-amber-400">${ch.code}</span>
                    <h4 class="font-extrabold text-sm sm:text-base mt-1">${r.titleAr ? r.titleAr + " — " : ""}<span class="de-text text-teal-700 dark:text-teal-400">${r.titleDe}</span></h4>
                    <p class="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">${r.arExplanation || ""}</p>
                  </div>
                  <button onclick="clearGlobalSearch(); selectChapter('${ch.id}')" class="px-3.5 py-2 rounded-xl bg-brand-700 text-white text-xs font-bold shrink-0">Kapitel öffnen</button>
                </div>
              `,
                )
                .join("")}
            </div>
          `
              : ""
          }

          ${
            matchedStructures.length > 0
              ? `
            <div class="space-y-3">
              <h3 class="font-extrabold text-base text-orange-800 dark:text-orange-300">Passende Redemittel (${matchedStructures.length}):</h3>
              <div class="grid grid-cols-1 gap-3">
                ${matchedStructures
                  .map(
                    ({ ch, st }) => `
                  <div class="bg-white dark:bg-slate-800 p-4 rounded-xl border border-orange-200 dark:border-slate-700">
                    <div class="flex items-center justify-between">
                      <span class="struktur-highlight text-sm sm:text-base">${st.de}</span>
                      <span class="text-xs font-bold px-2 py-0.5 rounded bg-orange-100 dark:bg-slate-700 text-orange-800 dark:text-orange-300">${ch.code}</span>
                    </div>
                    <div class="text-xs sm:text-sm font-bold mt-1">${st.ar || ""}</div>
                    ${st.ex ? `<div class="text-xs text-slate-500 mt-1">${st.ex}</div>` : ""}
                  </div>
                `,
                  )
                  .join("")}
              </div>
            </div>
          `
              : ""
          }

          ${
            matchedShortcuts.length > 0
              ? `
            <div class="space-y-3">
              <h3 class="font-extrabold text-base text-purple-800 dark:text-purple-300">Passende Shortcuts (${matchedShortcuts.length}):</h3>
              <div class="grid grid-cols-1 gap-3">
                ${matchedShortcuts
                  .map(
                    ({ bucket, label, sc }) => `
                  <div class="bg-white dark:bg-slate-800 p-4 rounded-xl border border-purple-200 dark:border-slate-700 flex items-start justify-between gap-4">
                    <div>
                      <span class="text-xs font-bold px-2 py-0.5 rounded bg-purple-100 dark:bg-slate-700 text-purple-800 dark:text-purple-300">${label}</span>
                      <h4 class="font-extrabold text-sm sm:text-base mt-1" dir="auto">${sc.title || ""}</h4>
                      <p class="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2" dir="auto">${sc.body || ""}</p>
                    </div>
                    <button onclick="shortcutsTab='${bucket === "general" ? "general" : "chapters"}'; currentViewMode='shortcuts'; clearGlobalSearch();" class="px-3.5 py-2 rounded-xl bg-purple-700 text-white text-xs font-bold shrink-0">Öffnen</button>
                  </div>
                `,
                  )
                  .join("")}
              </div>
            </div>
          `
              : ""
          }
        </div>
      `;
      }

      function clearGlobalSearch() {
        const input = document.getElementById("globalSearchInput");
        if (input) input.value = "";
        document.getElementById("clearSearchBtn")?.classList.add("hidden");
        switchViewMode(currentViewMode, true);
      }

      // ==================== SINGLE CHAPTER PDF PRINT ====================
      function printCurrentChapter() {
        printCurrentViewAsPDF();
      }

      // Print the complete content represented by the currently selected section.
      // The temporary filters are reset only while building the print snapshot and
      // are restored immediately, so the student's screen state is not changed.

      // ==================== SHORTCUT PRINT SELECTION ====================
      let shortcutsPrintSelection = null;

      function escapeShortcutsPrintText(value) {
        return String(value || "").replace(/[&<>"']/g, (char) => ({
          "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[char]);
      }

      function closeShortcutsPrintSelectionModal() {
        const modal = document.getElementById("shortcutsPrintSelectionModal");
        if (!modal) return;
        if (modal.__shortcutsEscapeHandler) {
          window.removeEventListener("keydown", modal.__shortcutsEscapeHandler);
        }
        if (modal.__previousBodyOverflow !== undefined) {
          document.body.style.overflow = modal.__previousBodyOverflow;
        }
        modal.remove();
      }

      function updateShortcutsPrintSelectedCount() {
        const modal = document.getElementById("shortcutsPrintSelectionModal");
        if (!modal) return;
        const choices = Array.from(modal.querySelectorAll(".shortcuts-print-choice"));
        const selected = choices.filter((input) => input.checked).length;
        const count = modal.querySelector("#shortcutsPrintSelectedCount");
        if (count) count.textContent = "المحدد: " + selected + " من " + choices.length;

        modal.querySelectorAll("[data-shortcuts-group-select]").forEach((groupInput) => {
          const group = groupInput.dataset.shortcutsGroupSelect;
          const groupChoices = Array.from(modal.querySelectorAll('.shortcuts-print-choice[data-shortcuts-group="' + group + '"]'));
          const selectedInGroup = groupChoices.filter((input) => input.checked).length;
          groupInput.checked = groupChoices.length > 0 && selectedInGroup === groupChoices.length;
          groupInput.indeterminate = selectedInGroup > 0 && selectedInGroup < groupChoices.length;
        });
      }

      function toggleShortcutsPrintChoices(checked) {
        const modal = document.getElementById("shortcutsPrintSelectionModal");
        if (!modal) return;
        modal.querySelectorAll(".shortcuts-print-choice, [data-shortcuts-group-select]").forEach((input) => {
          input.checked = checked;
          if ("indeterminate" in input) input.indeterminate = false;
        });
        updateShortcutsPrintSelectedCount();
      }

      function printShortcutsSelection(printAll) {
        const modal = document.getElementById("shortcutsPrintSelectionModal");
        if (!modal) return;
        const choices = Array.from(modal.querySelectorAll(".shortcuts-print-choice"));
        const selectedIndexes = choices
          .filter((input) => printAll || input.checked)
          .map((input) => Number(input.value));
        if (!selectedIndexes.length) {
          showToast("حدد اختصارًا واحدًا على الأقل أو درسًا كاملًا قبل الطباعة.");
          return;
        }
        const allItems = window.__shortcutsPrintItems || [];
        const selectedItems = selectedIndexes.map((index) => allItems[index]).filter(Boolean);
        const generalHTML = selectedItems.filter((item) => item.section === "general").map((item) => item.html).join("");
        const chapterHTML = selectedItems.filter((item) => item.section === "chapters").map((item) => item.html).join("");
        shortcutsPrintSelection = generalHTML + (generalHTML && chapterHTML ? '<div class="print-page-break"></div>' : "") + chapterHTML;
        closeShortcutsPrintSelectionModal();
        printCurrentViewAsPDF();
      }

      function openShortcutsPrintSelection() {
        const viewport = document.getElementById("contentViewport");
        if (!viewport) return;
        const previousTab = shortcutsTab;
        const previousFilter = shortcutsChapterFilter;
        const items = [];

        try {
          shortcutsChapterFilter = "ALL";
          ["general", "chapters"].forEach((tab) => {
            shortcutsTab = tab;
            renderShortcutsView();
            viewport.querySelectorAll(".shortcut-card").forEach((card) => {
              const clone = card.cloneNode(true);
              clone.querySelectorAll("button").forEach((button) => button.remove());
              const titleNode = card.querySelector("h3");
              const codeNode = tab === "chapters"
                ? card.querySelector(":scope > div:first-child > div span")
                : null;
              const chapterCode = codeNode ? codeNode.textContent.trim() : "";
              items.push({
                section: tab,
                chapterCode,
                title: titleNode ? titleNode.textContent.trim() : "Shortcut",
                html: clone.outerHTML
              });
            });
          });
        } finally {
          shortcutsTab = previousTab;
          shortcutsChapterFilter = previousFilter;
          renderShortcutsView();
        }

        window.__shortcutsPrintItems = items;
        if (!items.length) {
          showToast("لا توجد اختصارات متاحة للطباعة.");
          return;
        }

        const groups = [{
          key: "general",
          title: "الاختصارات العامة",
          description: "اختصارات عامة غير مرتبطة بدرس",
          section: "general",
          items: items.map((item, index) => ({ item, index })).filter(({ item }) => item.section === "general")
        }];
        bookData.forEach((chapter) => {
          const chapterItems = items.map((item, index) => ({ item, index }))
            .filter(({ item }) => item.section === "chapters" && item.chapterCode === String(chapter.code).trim());
          if (chapterItems.length) {
            groups.push({
              key: "chapter-" + groups.length,
              title: String(chapter.code || "درس"),
              description: chapter.titleDe || chapter.title || chapter.name || "اختصارات الدرس",
              section: "chapters",
              items: chapterItems
            });
          }
        });
        const groupedChapterIndexes = new Set(groups.slice(1).flatMap((group) => group.items.map(({ index }) => index)));
        const ungrouped = items.map((item, index) => ({ item, index }))
          .filter(({ item, index }) => item.section === "chapters" && !groupedChapterIndexes.has(index));
        if (ungrouped.length) {
          groups.push({
            key: "chapter-other",
            title: "دروس أخرى",
            description: "اختصارات لم يتم ربطها برمز درس معروف",
            section: "chapters",
            items: ungrouped
          });
        }

        const groupHTML = groups.filter((group) => group.items.length).map((group, groupIndex) => {
          const choicesHTML = group.items.map(({ item, index }) => `
            <label class="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer">
              <input type="checkbox" class="shortcuts-print-choice mt-1 h-4 w-4 shrink-0 accent-purple-600" data-shortcuts-group="${groupIndex}" value="${index}">
              <span class="min-w-0 flex-1 text-sm font-bold text-slate-800 dark:text-slate-100">${escapeShortcutsPrintText(item.title)}</span>
            </label>
          `).join("");
          return `
            <section class="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden" data-shortcuts-group-section="${groupIndex}">
              <div class="flex items-center gap-3 p-3 sm:p-4 bg-slate-50 dark:bg-slate-700/50">
                <input type="checkbox" class="h-5 w-5 shrink-0 accent-purple-600" data-shortcuts-group-select="${groupIndex}" aria-label="تحديد المجموعة كاملة">
                <div class="min-w-0 flex-1">
                  <h3 class="font-extrabold text-sm sm:text-base text-slate-800 dark:text-slate-100">${escapeShortcutsPrintText(group.title)}</h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${group.items.length} اختصار · ${escapeShortcutsPrintText(group.description)}</p>
                </div>
                <span class="text-xs text-slate-500 dark:text-slate-400">حدد الدرس بالكامل</span>
              </div>
              <details class="group-details">
                <summary class="cursor-pointer select-none px-4 py-3 text-xs font-bold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-slate-700/40">عرض اختصارات المجموعة واختيار عناصر منفردة</summary>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 border-t border-slate-200 dark:border-slate-700">${choicesHTML}</div>
              </details>
            </section>
          `;
        }).join("");

        const modal = document.createElement("div");
        modal.id = "shortcutsPrintSelectionModal";
        modal.className = "no-print fixed inset-0 z-[2147483600] flex items-center justify-center bg-black/60";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "shortcutsPrintModalTitle");
        modal.style.cssText = "position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:max(8px,env(safe-area-inset-top)) 8px max(8px,env(safe-area-inset-bottom));overflow:hidden;touch-action:pan-y;";
        modal.__previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        modal.innerHTML = `
          <section style="width:min(100%,48rem);max-height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 16px);min-height:0;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;" class="rounded-2xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-2xl border border-slate-200 dark:border-slate-700">
            <header class="flex items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-700 shrink-0">
              <div class="min-w-0">
                <h2 class="font-extrabold text-base sm:text-lg">اختيار الاختصارات للطباعة</h2>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">اختار الاختصارات العامة أو درسًا كاملًا، أو افتح الدرس وحدد اختصارات بعينها.</p>
              </div>
              <button type="button" data-shortcuts-action="close" class="rounded-lg px-3 py-2 bg-slate-100 dark:bg-slate-700 font-bold shrink-0" aria-label="إغلاق">✕</button>
            </header>
            <div class="flex flex-wrap items-center gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-700 shrink-0">
              <button type="button" data-shortcuts-action="select-all" class="rounded-lg px-3 py-2 bg-slate-100 dark:bg-slate-700 text-xs font-bold">تحديد الكل</button>
              <button type="button" data-shortcuts-action="clear-all" class="rounded-lg px-3 py-2 bg-slate-100 dark:bg-slate-700 text-xs font-bold">إلغاء التحديد</button>
              <span id="shortcutsPrintSelectedCount" class="sm:mr-auto text-xs font-extrabold text-purple-700 dark:text-purple-300">المحدد: 0</span>
            </div>
            <div id="shortcutsPrintChoicesList" style="min-height:0;flex:1 1 auto;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;" class="p-3 sm:p-4 space-y-3">${groupHTML}</div>
            <footer class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-4 sm:px-5 py-3 sm:py-4 border-t border-slate-200 dark:border-slate-700 shrink-0">
              <button type="button" data-shortcuts-action="close" class="rounded-xl px-4 py-3 sm:py-2.5 bg-slate-100 dark:bg-slate-700 text-xs font-bold">إلغاء</button>
              <button type="button" data-shortcuts-action="print-selected" class="rounded-xl px-4 py-3 sm:py-2.5 bg-purple-700 text-white text-xs font-extrabold">طباعة المحدد</button>
              <button type="button" data-shortcuts-action="print-all" class="rounded-xl px-4 py-3 sm:py-2.5 bg-emerald-600 text-white text-xs font-extrabold">طباعة الكل</button>
            </footer>
          </section>
        `;
        document.body.appendChild(modal);
        modal.__shortcutsEscapeHandler = (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeShortcutsPrintSelectionModal();
          }
        };
        window.addEventListener("keydown", modal.__shortcutsEscapeHandler);
        modal.addEventListener("click", (event) => {
          if (event.target === modal) closeShortcutsPrintSelectionModal();
        });
        modal.querySelector('[data-shortcuts-action="close"]')?.focus();

        modal.addEventListener("change", (event) => {
          const target = event.target;
          if (target.matches("[data-shortcuts-group-select]")) {
            const group = target.dataset.shortcutsGroupSelect;
            modal.querySelectorAll('.shortcuts-print-choice[data-shortcuts-group="' + group + '"]').forEach((input) => {
              input.checked = target.checked;
            });
          }
          updateShortcutsPrintSelectedCount();
        });
        modal.addEventListener("click", (event) => {
          const action = event.target.closest("[data-shortcuts-action]")?.dataset.shortcutsAction;
          if (!action) return;
          if (action === "close") closeShortcutsPrintSelectionModal();
          if (action === "select-all") toggleShortcutsPrintChoices(true);
          if (action === "clear-all") toggleShortcutsPrintChoices(false);
          if (action === "print-selected") printShortcutsSelection(false);
          if (action === "print-all") printShortcutsSelection(true);
        });
        updateShortcutsPrintSelectedCount();
      }

      async function printCurrentViewAsPDF() {
        window.SPEKTRUM_TRACK_ANALYTICS?.("print_requested", { examId: null });
        if (currentViewMode === "lesetexte" && window.LESETEXTE?.printView?.()) return;
        if (currentViewMode === "shortcuts" && !shortcutsPrintSelection) {
          openShortcutsPrintSelection();
          return;
        }
        const viewport = document.getElementById("contentViewport");
        if (!viewport) return;

        if (!window.__spektrumPrintStatusListener) {
          window.addEventListener("message", function (event) {
            if (event.origin !== window.location.origin) return;
            const data = event.data;
            if (!data || data.source !== "spektrum-print") return;
            if (data.message && data.type !== "done" && typeof showToast === "function" && !document.hidden) showToast(data.message);
          });
          window.__spektrumPrintStatusListener = true;
        }
        const mode = currentViewMode;
        const isFullBookRequest = mode === "home" || (mode === "book" && isChapterIndexView);
        let printWindow = null;
        if (isFullBookRequest && "Notification" in window && Notification.permission === "default") {
          try { Notification.requestPermission().catch(function () {}); } catch (_) {}
        }
        if (isFullBookRequest) {
          try { printWindow = window.open("", "_blank"); } catch (error) { console.error("Unable to open print window:", error); }
          if (!printWindow) {
            showToast("لم يتم فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة للموقع ثم حاول مرة أخرى.");
            return;
          }
          printWindow.document.open();
          printWindow.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>تجهيز الكتاب</title></head><body style="margin:0;padding:32px;background:#f4f7f5;color:#173f36;font:700 16px/1.8 Arial,sans-serif;text-align:center"><main><div style="font-size:28px;margin-bottom:12px">SPEKTRUM DEUTSCH</div><div id="printBuildProgress">جاري تجهيز الكتاب الكامل...</div><div style="height:6px;max-width:360px;margin:22px auto;background:#dce8e2;border-radius:9px;overflow:hidden"><div style="height:100%;width:35%;background:#25866a;border-radius:9px;animation:printPulse 1.2s ease-in-out infinite alternate"></div></div><style>@keyframes printPulse{from{width:18%}to{width:92%}}</style></main></body></html>');
          printWindow.document.close();
          showToast("بدأ تجهيز الكتاب الكامل في نافذة منفصلة...");
        }

        const previous = {
          appendix: appendixFilter,
          dialogues: dialoguesFilter,
          shortcuts: shortcutsChapterFilter,
          shortcutsTab: shortcutsTab
        };
        let printTitle = "SPEKTRUM DEUTSCH B1+";
        let printMarkup = "";
        let isFullBookPrint = false;

        try {
          if (mode === "book" || mode === "home") {
            if (mode === "home" || isChapterIndexView) {
              isFullBookPrint = true;
              printTitle += " – Gesamtbuch";
              const chapterPrintParts = [];
              for (let chapterIndex = 0; chapterIndex < bookData.length; chapterIndex += 1) {
                const chapter = bookData[chapterIndex];
                const chapterAnchor = String(chapter.id || chapter.code || "chapter").replace(/[^a-zA-Z0-9_-]/g, "");
                chapterPrintParts.push(`<section class="print-book-chapter" id="print-chapter-${chapterAnchor}">${buildChapterHTML(chapter, false, true)}</section>`);
                if ((chapterIndex + 1) % 6 === 0 && chapterIndex + 1 < bookData.length) {
                  const progress = "تم تجهيز " + (chapterIndex + 1) + " من " + bookData.length + " فصلًا...";
                  if (printWindow && !printWindow.closed) {
                    const progressNode = printWindow.document.getElementById("printBuildProgress");
                    if (progressNode) progressNode.textContent = progress;
                  }
                  await new Promise((resolve) => setTimeout(resolve, 0));
                }
              }
              printMarkup = chapterPrintParts.join("");
            } else {
              const chapter = bookData.find((item) => item.id === currentChapterId);
              if (!chapter) {
                showToast("Das aktuelle Kapitel konnte nicht gefunden werden.");
                return;
              }
              printTitle += " – " + (chapter.title || chapter.titleDe || chapter.code || "Kapitel");
              printMarkup = buildChapterHTML(chapter, false, true);
            }
          } else if (mode === "appendix") {
            appendixFilter = "ALL";
            renderAppendixView();
            printTitle += " – Redemittel";
            printMarkup = viewport.innerHTML;
          } else if (mode === "dialogues") {
            dialoguesFilter = "ALL";
            renderDialoguesView();
            printTitle += " – Dialoge";
            printMarkup = viewport.innerHTML;
          } else if (mode === "shortcuts") {
            printTitle += " – Shortcuts";
            printMarkup = shortcutsPrintSelection || "";
          } else {
            showToast("Bitte öffnen Sie zuerst Inhaltsverzeichnis, Redemittel, Dialoge oder Shortcuts.");
            return;
          }
        } catch (error) {
          console.error("Unable to build print content:", error);
          if (printWindow && !printWindow.closed) printWindow.close();
          showToast("تعذر تجهيز المحتوى للطباعة. حاول مرة أخرى.");
          return;
        } finally {
          appendixFilter = previous.appendix;
          dialoguesFilter = previous.dialogues;
          shortcutsChapterFilter = previous.shortcuts;
          shortcutsTab = previous.shortcutsTab;
          if (mode === "shortcuts") shortcutsPrintSelection = null;
          if (mode === "appendix") renderAppendixView();
          else if (mode === "dialogues") renderDialoguesView();
          else if (mode === "shortcuts") renderShortcutsView();
        }

        // Normalize the exact print snapshot independently from the live page.
        // This keeps Arabic/German direction correct for every section and future edits.
        const printNormalizer = document.createElement("div");
        printNormalizer.innerHTML = printMarkup;
        normalizeMixedDirectionSubtree(printNormalizer);
        printMarkup = printNormalizer.innerHTML;

        if (!printMarkup.trim()) {
          if (printWindow && !printWindow.closed) printWindow.close();
          showToast("لا يوجد محتوى متاح للطباعة في هذا القسم.");
          return;
        }

        if (isFullBookPrint) {
          const tocRows = bookData.map((chapter, index) => {
            const chapterAnchor = String(chapter.id || chapter.code || "chapter").replace(/[^a-zA-Z0-9_-]/g, "");
            const chapterCode = String(chapter.code || ("Kapitel " + (index + 1)));
            const chapterTitle = String(chapter.titleDe || chapter.title || chapterCode);
            return `<li class="print-book-toc-row"><a href="#print-chapter-${chapterAnchor}"><span class="print-book-toc-code">${escapeB1Html(chapterCode)}</span><span class="print-book-toc-title">${escapeB1Html(chapterTitle)}</span></a></li>`;
          }).join("");
          const level = String((window.SITE_CONFIG && window.SITE_CONFIG.LOGO) || "Deutsch");
          const coverTheme = getComputedStyle(document.documentElement);
          const isDarkCover = document.documentElement.classList.contains("dark");
          const coverPrimary = coverTheme.getPropertyValue(isDarkCover ? "--sp-dark-primary" : "--sp-primary").trim() || "#0b3d91";
          const coverAccent = coverTheme.getPropertyValue(isDarkCover ? "--sp-dark-secondary" : "--sp-secondary").trim() || "#3ba7f2";
          const coverLight = coverTheme.getPropertyValue(isDarkCover ? "--sp-dark-accent" : "--sp-accent").trim() || "#7fe7d6";
          const coverVars = `--print-cover-primary:${coverPrimary};--print-cover-accent:${coverAccent};--print-cover-light:${coverLight}`;
          const indexMarkup = `<section class="print-book-index" style="${coverVars}"><div class="print-book-index-brand">SPEKTRUM DEUTSCH <span>${escapeB1Html(level)}</span></div><h1>Inhaltsverzeichnis</h1><p class="print-book-index-subtitle">Kapitelübersicht</p><ol>${tocRows}</ol><div class="print-book-index-footer">Deutsch lernen – Schritt für Schritt</div></section>`;
          const coverImageUrl = new URL("SPEKTRUM DEUTSCH B1+ v2.jpeg", window.location.href).href;
          const coverMarkup = `<section class="print-book-cover"><img src="${escapeB1Html(coverImageUrl)}" alt="SPEKTRUM DEUTSCH B1+"></section>`;
          printMarkup = coverMarkup + indexMarkup + printMarkup;
        }
        // Open synchronously from the button click to avoid popup blockers.
        if (!printWindow) {
          try { printWindow = window.open("", "_blank"); } catch (error) { console.error("Unable to open print window:", error); }
        }
        if (!printWindow) {
          showToast("لم يتم فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة للموقع ثم حاول مرة أخرى.");
          return;
        }

        const safeTitle = String(printTitle).replace(/[&<>"]/g, (ch) => ({
          "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
        })[ch]);

        // Reuse the app's loaded stylesheets and inline styles so the print
        // snapshot keeps the same typography, layout, and custom theme.
        const headAssets = Array.from(document.head.querySelectorAll('link[rel="stylesheet"], style'))
          .map((node) => node.outerHTML).join("\n");

        const printDocument = `<!doctype html>
<html lang="de" dir="ltr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safeTitle}</title>
  ${headAssets}

  <style id="shortcuts-print-layout">
    @media print {
      #printContent .shortcut-card {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
        break-inside: avoid-page !important;
        page-break-inside: avoid !important;
        overflow: visible !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      #printContent .shortcut-card button,
      #printContent .shortcut-card .no-print {
        display: none !important;
      }
      #printContent .shortcut-card h3,
      #printContent .shortcut-card p,
      #printContent .shortcut-card li,
      #printContent .shortcut-card div {
        orphans: 2;
        widows: 2;
      }
      #printContent .shortcut-card [dir="rtl"] {
        direction: rtl !important;
        unicode-bidi: plaintext;
        text-align: right;
      }
      #printContent .shortcut-card [dir="ltr"] {
        direction: ltr !important;
        unicode-bidi: isolate;
        text-align: left;
      }
    }
  </style>



</head>
<body class="${isFullBookPrint ? "full-book-print" : "single-section-print"}">
  <div id="printStatus" class="no-print" style="position:sticky;top:0;z-index:99999;padding:12px 18px;background:var(--sp-primary,#173f36);color:#fff;font:700 14px/1.5 Inter,Arial,sans-serif;text-align:center">جارٍ تجهيز ملف الطباعة...</div>
  <main id="contentViewport" class="print-document"><div id="printContent">${printMarkup}</div></main>
  <script>
    function notifyOpener(type, message) {
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage({ source: "spektrum-print", type: type, message: message }, window.location.origin);
        }
      } catch (error) { console.warn("Print status notification failed:", error); }
    }
    function fitLongDialoguesForPrint() {
      var availableHeight = Math.max(760, Math.floor((document.documentElement.clientHeight || window.innerHeight || 1050) * 0.88));
      document.querySelectorAll("#printContent .dialogue-print-card, #printContent .chapter-dialogue-item, #printContent .dialogue-section").forEach(function (dialogue) {
        var current = 1;
        var steps = 0;
        dialogue.style.setProperty("font-size", "inherit", "important");
        while (dialogue.scrollHeight > availableHeight && current > 0.82 && steps < 4) {
          current = Math.max(0.82, current - 0.045);
          dialogue.style.setProperty("font-size", (current * 8.5) + "pt", "important");
          dialogue.querySelectorAll(".dialogue-speaker-row, .dialogue-speaker-label, .dialogue-speaker-line").forEach(function (part) {
            part.style.setProperty("font-size", "inherit", "important");
          });
          steps += 1;
        }
      });
    }
    function updatePrintStatus(message, type) {
      var status = document.getElementById("printStatus");
      if (status) status.textContent = message;
      if (type) notifyOpener(type, message);
    }
    window.addEventListener("load", function () {
      updatePrintStatus("بدأ تجهيز محتوى الطباعة وتحميل الخطوط والصور...", "progress");
      var printStartedAt = performance.now();
      var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      var printImages = Array.from(document.querySelectorAll("#printContent img"));
      function waitForPrintImage(img) {
        img.loading = "eager";
        var loaded = img.complete ? Promise.resolve() : new Promise(function (resolve) {
          var settled = false;
          function finish() {
            if (settled) return;
            settled = true;
            clearTimeout(timeoutId);
            resolve();
          }
          var timeoutId = setTimeout(finish, 12000);
          img.addEventListener("load", finish, { once: true });
          img.addEventListener("error", finish, { once: true });
        });
        return loaded.then(function () {
          if (!img.naturalWidth || !img.naturalHeight) return false;
          if (typeof img.decode === "function") {
            return img.decode().then(function () {
              return !!(img.naturalWidth && img.naturalHeight);
            }).catch(function () {
              return !!(img.naturalWidth && img.naturalHeight);
            });
          }
          return true;
        });
      }
      var imagesReady = Promise.all(printImages.map(waitForPrintImage)).then(function (results) {
        var coverImage = document.querySelector("#printContent .print-book-cover img");
        var coverIndex = coverImage ? printImages.indexOf(coverImage) : -1;
        if (coverIndex !== -1 && results[coverIndex] !== true) {
          var coverError = new Error("The full-book cover image did not load or decode.");
          coverError.code = "PRINT_COVER_IMAGE_FAILED";
          throw coverError;
        }
        var failedImages = results.filter(function (ready) { return ready !== true; }).length;
        if (failedImages) {
          updatePrintStatus("تعذر تحميل " + failedImages + " صورة داخل المحتوى؛ سيتم متابعة الطباعة بعد التأكد من الغلاف.", "warning");
        }
        return results;
      });

      Promise.all([fontsReady, imagesReady]).then(function () {
        updatePrintStatus("تم تحميل الموارد؛ جاري تنسيق صفحات الطباعة...");
        console.info("Spektrum print assets ready:", Math.round(performance.now() - printStartedAt) + "ms");
        // Fit lesson covers before pagination so Paged.js measures their final height.
        document.querySelectorAll("#printContent .print-lesson-cover, #contentViewport .print-lesson-cover").forEach(function (cover) {
          var scale = 1;
          cover.style.setProperty("--cover-fit-scale", scale);
          var guard = 0;
          while (cover.scrollHeight > cover.clientHeight + 2 && scale > 0.58 && guard < 12) {
            scale = Math.max(0.58, scale - 0.035);
            cover.style.setProperty("--cover-fit-scale", scale.toFixed(3));
            guard += 1;
          }
        });

        console.info("Spektrum native print layout ready:", Math.round(performance.now() - printStartedAt) + "ms");
        // Let the browser's native print layout finish painting before opening the dialog.
        return new Promise(function (resolve) {
          requestAnimationFrame(function () {
            requestAnimationFrame(resolve);
          });
        });
      }).then(function () {
        var readyMessage = "اكتمل تجهيز الملف بنجاح؛ سيتم فتح نافذة الطباعة الآن.";
        updatePrintStatus(readyMessage, "done");
        if ("Notification" in window && Notification.permission === "granted") {
          try { new Notification("Spektrum Deutsch", { body: readyMessage }); } catch (_) {}
        }
        window.focus();
        // Keep the ready status visible briefly before the browser print dialog takes focus.
        setTimeout(function () {
          var statusBanner = document.getElementById("printStatus");
          if (statusBanner) statusBanner.remove();
          window.focus();
          fitLongDialoguesForPrint();
          window.print();
        }, 700);
      }).catch(function (error) {
        console.error("Print pagination did not finish cleanly:", error);
        if (error && error.code === "PRINT_COVER_IMAGE_FAILED") {
          updatePrintStatus("صورة الغلاف لم تُحمّل بشكل صحيح؛ لم نبدأ الطباعة حتى لا يصدر الكتاب بدون غلاف. أعد تحميل الصفحة وحاول مرة أخرى.", "warning");
          return;
        }
        updatePrintStatus("تعذر إكمال تنسيق بعض الصفحات؛ سيتم فتح الطباعة بالمحتوى المتاح.", "warning");
        window.focus();
        setTimeout(function () {
          var statusBanner = document.getElementById("printStatus");
          if (statusBanner) statusBanner.remove();
          window.focus();
          fitLongDialoguesForPrint();
          window.print();
        }, 900);
      });
    });
    window.addEventListener("afterprint", function () { window.close(); });
  <\/script>
   </body>
</html>`;

        try {
          printWindow.document.open();
          printWindow.document.write(printDocument);
          printWindow.document.close();
        } catch (error) {
          console.error("Unable to prepare print page:", error);
          printWindow.close();
          showToast("تعذر تجهيز صفحة الطباعة. حاول مرة أخرى.");
        }
      }

      function prepareAppendixAndDialoguePrint() {
        const viewport = document.getElementById("contentViewport");
        if (!viewport) return;
        viewport.querySelectorAll(".redemittel-print-row > td").forEach((cell) => {
          cell.style.overflowWrap = "anywhere";
        });
        viewport.querySelectorAll("table").forEach((table) => {
          table.style.width = "100%";
          table.style.tableLayout = "fixed";
          table.querySelectorAll("th, td").forEach((cell) => {
            cell.style.whiteSpace = "normal";
          });
        });
      }

      window.addEventListener("beforeprint", prepareAppendixAndDialoguePrint);

      // ==================== FULL BOOK PRINT VIEW ====================
      function printFullBookView() {
        const viewport = document.getElementById("contentViewport");
        const allChapsHTML = bookData
          .map((ch, idx) => buildChapterHTML(ch, idx > 0, true))
          .join('<hr class="my-10 border-slate-300 dark:border-slate-700" />');
        viewport.innerHTML = `
        <div class="space-y-8">
          <div class="no-print bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-400 p-4 rounded-2xl flex items-center justify-between">
            <div class="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
              <i class="fa-solid fa-check-circle mr-1"></i>Alle zwölf Kapitel (K1–K12) sind auf einer Seite zum Drucken oder Speichern als PDF vorbereitet.
            </div>
            <button onclick="window.print()" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow">Jetzt drucken / Als PDF speichern</button>
          </div>
          ${allChapsHTML}
        </div>
      `;
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      // ==================== LIVE EDIT MODE & STANDALONE HTML EXPORT ====================
      function toggleEditMode() {
        isEditMode = !isEditMode;
        window.dispatchEvent(new Event("spektrum:safe-update-check"));
        const banner = document.getElementById("editModeBanner");
        const btn = document.getElementById("editModeBtn");
        if (isEditMode) {
          banner.classList.remove("hidden");
          btn.classList.add("ring-4", "ring-white");
          showToast(
            "Direktbearbeitung aktiviert! Klicken Sie auf einen beliebigen Text, um ihn zu bearbeiten.",
          );
        } else {
          saveInlineEdits();
          banner.classList.add("hidden");
          btn.classList.remove("ring-4", "ring-white");
        }
        if (currentViewMode === "book") {
          renderBookView();
        } else if (currentViewMode === "quiz") {
          renderQuizView();
        } else if (currentViewMode === "shortcuts") {
          renderShortcutsView();
        }
      }

      function saveInlineEdits() {
        if (currentViewMode === "book") {
          const root = document.getElementById(
            `chapterRenderRoot_${currentChapterId}`,
          );
          if (root) {
            customChapterHTML[currentChapterId] = root.innerHTML;
            try {
              localStorage.setItem(
                EDITED_HTML_CHAPS_KEY,
                JSON.stringify(customChapterHTML),
              );
            } catch (e) {}
          }
        }
        saveBookData();
        saveQuizBank();
        showToast(
          "Alle Änderungen und Fragen erfolgreich im Browser gespeichert!",
        );
      }

      function downloadUpdatedHTMLFile() {
        const clone = document.documentElement.cloneNode(true);
        clone.classList.remove("dark");
        clone.querySelectorAll("base").forEach((el) => el.remove());

        const OWN_SCRIPT_MARKERS = [
          "window.SITE_CONFIG",
          "function applyTailwindConfig",
          "tailwind.config =",
          "const STORAGE_KEY",
          "var A1_COUNTER",
        ];
        const SANDBOX_SCRIPT_MARKERS = [
          "__atariInitRender",
          "guardsInstalled",
          "LOCAL_DOWNLOAD_URL_RE",
        ];
        clone.querySelectorAll("script").forEach((sc) => {
          const src = sc.getAttribute("src") || "";
          const txt = sc.textContent || "";
          if (src) {
            if (!src.includes("cdn.tailwindcss.com")) sc.remove();
            return;
          }
          const isSandbox = SANDBOX_SCRIPT_MARKERS.some((m) => txt.includes(m));
          const isOurs = OWN_SCRIPT_MARKERS.some((m) => txt.includes(m));
          if (isSandbox && !isOurs) sc.remove();
        });

        ["contentViewport", "chapterListContainer"].forEach((id) => {
          const el = clone.querySelector("#" + id);
          if (el) el.innerHTML = "";
        });
        [
          "adminDropdownMenu",
          "adminPasscodeBox",
          "editModeBanner",
          "toastBox",
          "sidebarBackdrop",
          "ownerPanel",
          "clearSearchBtn",
          "quizModalBackdrop",
          "addLessonModalBackdrop",
          "deleteChapterModalBackdrop",
          "deleteQuestionsModalBackdrop",
        ].forEach((id) => {
          const el = clone.querySelector("#" + id);
          if (el) el.classList.add("hidden");
        });
        const editBtn = clone.querySelector("#editModeBtn");
        if (editBtn) editBtn.classList.remove("ring-4", "ring-white");
        const sidebar = clone.querySelector("#sidebarNav");
        if (sidebar) sidebar.classList.add("-translate-x-full");
        const searchInp = clone.querySelector("#globalSearchInput");
        if (searchInp) searchInp.setAttribute("value", "");

        let html = "<!DOCTYPE html>\n" + clone.outerHTML;
        const put = (tag, data) => {
          const re = new RegExp(
            "/\\*" + tag + "_START\\*/[\\s\\S]*?/\\*" + tag + "_END\\*/",
          );
          const json = JSON.stringify(data, null, 2).replace(/<\//g, "<\\/");
          html = html.replace(
            re,
            () => "/*" + tag + "_START*/" + json + "/*" + tag + "_END*/",
          );
        };
        put("BOOK", bookData);
        put("QUIZ", quizBank);
        put("SHORTCUTS", shortcutsBank);
        const blob = new Blob([html], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = SITE_CONFIG.ID + "_updated.html";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(
          "Aktualisierte HTML-Datei inklusive Kapitel und Fragen heruntergeladen!",
        );
      }

      async function resetToDefaultData() {
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(EDITED_HTML_CHAPS_KEY);
          localStorage.removeItem(QUIZ_STORAGE_KEY);
          localStorage.removeItem(SHORTCUTS_STORAGE_KEY);
        } catch (e) {}
        customChapterHTML = {};
        await loadBookData();
        renderSidebarChapters();
        switchViewMode(currentViewMode, true);
        showToast("Originalversion erfolgreich wiederhergestellt.");
      }

      function toggleSidebar() {
        const sidebar = document.getElementById("sidebarNav");
        const backdrop = document.getElementById("sidebarBackdrop");
        const header = document.querySelector("header.no-print");
        const sidebarFooter = document.getElementById("sidebarFooter");

        // On desktop, the original header menu button collapses/expands
        // the sidebar. On mobile, the same button opens/closes the drawer.
        if (window.matchMedia("(min-width: 1024px)").matches) {
          const collapsed = document.body.classList.toggle("redesign-sidebar-collapsed");
          const menuButton = document.querySelector('header.no-print button[onclick="toggleSidebar()"]');
          if (menuButton) menuButton.setAttribute("aria-expanded", String(!collapsed));
          backdrop.classList.add("hidden");
          if (header) header.classList.remove("header-hidden");
          if (sidebarFooter) sidebarFooter.classList.remove("sidebar-footer-hidden");
          return;
        }

        // When opening the mobile drawer, restore the header and footer first.
        // They may have been collapsed by the reader's previous scroll position.
        const isOpening = sidebar.classList.contains("-translate-x-full");
        if (isOpening) {
          if (header) header.classList.remove("header-hidden");
          if (sidebarFooter) sidebarFooter.classList.remove("sidebar-footer-hidden");
          sidebar.classList.remove("sidebar-shifted");
        }

        sidebar.classList.toggle("-translate-x-full");
        backdrop.classList.toggle("hidden");
      }

      function toggleDarkMode() {
        const html = document.documentElement;
        const icon = document.getElementById("themeIcon");
        html.classList.toggle("dark");
        try {
          if (html.classList.contains("dark")) {
            icon.className = "fa-solid fa-sun";
            localStorage.setItem(SITE_CONFIG.ID + "_THEME", "dark");
          } else {
            icon.className = "fa-solid fa-moon";
            localStorage.setItem(SITE_CONFIG.ID + "_THEME", "light");
          }
        } catch (e) {}
      }

      function showToast(msg) {
        const box = document.getElementById("toastBox");
        const text = document.getElementById("toastMessage");
        text.textContent = msg;
        box.classList.remove("hidden");
        setTimeout(() => {
          box.classList.add("hidden");
        }, 3500);
      }

      // Mobile/browser Back navigation: walk through in-app views, then let
      // the browser/Android handle Back normally once the Home view is reached.
      (function installSpektrumBackNavigation() {
        const HISTORY_KEY = "__spektrumAppView";
        let restoring = false;
        let appDepth = 0;
        let rootReady = false;
        let backing = false;

        function snapshot() {
          return {
            mode: currentViewMode || "home",
            chapter: currentChapterId || null,
            chapterIndex: !!isChapterIndexView,
            quizChapter: typeof selectedQuizChapter === "undefined" ? null : selectedQuizChapter,
            lesson: currentViewMode === "lesetexte" ? window.SPEKTRUM_LESSON || "" : ""
          };
        }

        function sameState(a, b) {
          return !!a && !!b && a.mode === b.mode &&
            a.chapter === b.chapter && a.chapterIndex === b.chapterIndex &&
            a.quizChapter === b.quizChapter && (a.lesson || "") === (b.lesson || "");
        }

        function writeState(state, replace) {
          // depth and prev live in the entry itself, so they survive a reload
          const current = history.state || {};
          const payload = { [HISTORY_KEY]: true, view: state, depth: appDepth,
            prev: replace ? current.prev || "" : location.hash };
          const routeUrl = location.pathname + location.search + getSpektrumRouteHash(state);
          if (replace) history.replaceState(payload, "", routeUrl);
          else history.pushState(payload, "", routeUrl);
        }

        function recordCurrentView() {
          // history.back() is asynchronous, so a second record must not step back again.
          if (restoring || backing || !rootReady) return;
          const next = snapshot();
          if (next.mode === "home") {
            if (appDepth > 0) {
              const depth = appDepth;
              appDepth = 0;
              history.go(-depth);
            } else {
              writeState(next, true);
            }
            return;
          }
          if (sameState(history.state && history.state.view, next)) return;
          // An in-page "back" button walks back instead of stacking a copy.
          if (history.state && history.state.prev === getSpektrumRouteHash(next)) { backing = true; history.back(); return; }
          appDepth += 1;
          writeState(next, false);
        }
        window.spektrumRecordView = recordCurrentView;

        const originalSwitchViewMode = window.switchViewMode;
        const originalSelectChapter = window.selectChapter;
        const originalSelectQuizChapter = window.selectQuizChapter;

        if (typeof originalSwitchViewMode === "function") {
          window.switchViewMode = function (...args) {
            const result = originalSwitchViewMode.apply(this, args);
            recordCurrentView();
            return result;
          };
        }
        if (typeof originalSelectChapter === "function") {
          window.selectChapter = function (...args) {
            const result = originalSelectChapter.apply(this, args);
            recordCurrentView();
            return result;
          };
        }
        if (typeof originalSelectQuizChapter === "function") {
          window.selectQuizChapter = function (...args) {
            const result = originalSelectQuizChapter.apply(this, args);
            recordCurrentView();
            return result;
          };
        }

        function restoreView(view) {
          if (!view) return;
          restoring = true;
          try {
            if (view.mode === "book" && !view.chapterIndex && view.chapter && typeof originalSelectChapter === "function") {
              originalSelectChapter(view.chapter);
            } else if (view.mode === "quiz" && view.quizChapter && typeof originalSelectQuizChapter === "function") {
              originalSelectQuizChapter(view.quizChapter);
            } else if (typeof originalSwitchViewMode === "function") {
              window.SPEKTRUM_PENDING_LESSON = view.lesson || "";
              originalSwitchViewMode(view.mode || "home");
            }
          } finally {
            restoring = false;
          }
        }

        window.addEventListener("popstate", function (event) {
          const state = event.state;
          backing = false;
          if (!state || state[HISTORY_KEY] !== true) return;
          appDepth = state.depth || 0;
          restoreView(state.view);
        });

        // The first app entry is Home. If a saved session restores another
        // section, make it the first Back destination.
        window.setTimeout(function () {
          if (rootReady) return;
          // After a reload the browser still holds the earlier entries.
          if (history.state && history.state[HISTORY_KEY] === true) {
            appDepth = history.state.depth || 0;
            rootReady = true;
            return;
          }
          const route = getSpektrumHashRoute();
          let savedNavigation = null;
          if (!route) {
            try {
              savedNavigation = JSON.parse(localStorage.getItem(NAV_STATE_KEY) || "null");
            } catch (e) {}
          }
          const savedModes = ["home", "book", "dictionary", "appendix", "dialogues", "quiz", "shortcuts", "progress", "lesetexte"];
          const current = route
            ? {
                mode: route.view,
                chapter: route.chapter || "k1",
                chapterIndex: !!route.chapterIndex,
                quizChapter: route.quizChapter || selectedQuizChapter || "k1",
                lesson: route.lesson || ""
              }
            : savedNavigation && savedModes.includes(savedNavigation.view)
              ? {
                  mode: savedNavigation.view,
                  chapter: savedNavigation.chapter || "k1",
                  chapterIndex: savedNavigation.chapterIndex !== false,
                  quizChapter: savedNavigation.quizChapter || selectedQuizChapter || "k1"
                }
              : snapshot();
          const home = { mode: "home", chapter: current.chapter, chapterIndex: true, quizChapter: current.quizChapter };
          // Build the way back: page -> its index -> home.
          const chain = [home];
          if (current.mode === "lesetexte" && current.lesson) chain.push({ ...current, lesson: "" });
          if (current.mode === "book" && !current.chapterIndex) chain.push({ ...current, chapterIndex: true });
          if (current.mode !== "home") chain.push(current);
          chain.forEach((state, index) => { appDepth = index; writeState(state, index === 0); });
          rootReady = true;
        }, 0);
      })();
