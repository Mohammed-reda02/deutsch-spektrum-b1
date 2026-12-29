      var A1_COUNTER = (function () {
        var NS = SITE_CONFIG.COUNTER_NS;
        var KEY = SITE_CONFIG.COUNTER_KEY;
        var BASE = "https://abacus.jasoncameron.dev/";
        var LS = SITE_CONFIG.ID + "_ADMINKEY";
        var el = document.getElementById("visitCounterValue");

        function getKey() {
          try {
            return sessionStorage.getItem(LS) || "";
          } catch (e) {
            return "";
          }
        }
        function show(v) {
          el.textContent = Number(v).toLocaleString("en-US");
          var c = document.getElementById("ownerCurrent");
          if (c) c.textContent = el.textContent;
        }
        function msg(t) {
          document.getElementById("ownerMsg").textContent = t;
        }

        // A page view is counted on every full app load, including reloads.
        // The admin key and admin actions below remain independent and unchanged.
        fetch(BASE + "hit/" + NS + "/" + KEY)
          .then(function (r) {
            if (!r.ok) throw new Error(r.status);
            return r.json();
          })
          .then(function (d) {
            show(d.value);
          })
          .catch(function () {
            el.textContent = "—";
          });

        var clicks = 0,
          timer = null;
        document
          .getElementById("visitCounterBadge")
          .addEventListener("click", function () {
            clicks++;
            clearTimeout(timer);
            timer = setTimeout(function () {
              clicks = 0;
            }, 3000);
            if (clicks >= 5) {
              clicks = 0;
              document.getElementById("ownerKeyInput").value = getKey();
              document.getElementById("ownerPanel").classList.remove("hidden");
            }
          });

        return {
          saveKey: function () {
            var k = document.getElementById("ownerKeyInput").value.trim();
            try {
              sessionStorage.setItem(LS, k);
              msg("Der Key wurde nur in diesem Browser gespeichert.");
            } catch (e) {
              msg(
                "Der Browser blockiert das Speichern. Bitte den Key jedes Mal einfügen.",
              );
            }
          },
          forgetKey: function () {
            try {
              sessionStorage.removeItem(LS);
            } catch (e) {}
            document.getElementById("ownerKeyInput").value = "";
            msg("Key gelöscht.");
          },
          action: function (type) {
            var k =
              document.getElementById("ownerKeyInput").value.trim() || getKey();
            if (!k) {
              msg("Bitte zuerst den Admin-Key eingeben.");
              return;
            }
            var v = document.getElementById("ownerValueInput").value;
            if (type !== "reset" && v === "") {
              msg("Bitte eine Zahl eingeben.");
              return;
            }
            var url =
              BASE +
              type +
              "/" +
              NS +
              "/" +
              KEY +
              (type === "reset" ? "" : "?value=" + encodeURIComponent(v));
            msg("Wird ausgeführt...");
            fetch(url, {
              method: "POST",
              headers: { Authorization: "Bearer " + k },
            })
              .then(function (r) {
                if (!r.ok) throw new Error(r.status);
                return r.json();
              })
              .then(function (d) {
                show(d.value);
                msg("Erledigt ✔");
              })
              .catch(function (e) {
                msg("Fehlgeschlagen (" + e.message + ") — Key prüfen.");
              });
          },
        };
      })();
      function ownerClose() {
        document.getElementById("ownerPanel").classList.add("hidden");
      }
      function ownerSaveKey() {
        A1_COUNTER.saveKey();
      }
      function ownerForgetKey() {
        A1_COUNTER.forgetKey();
      }
      function ownerAction(t) {
        A1_COUNTER.action(t);
      }

      function toggleAdminDropdown(e) {
        if (e) e.stopPropagation();
        const menu = document.getElementById("adminDropdownMenu");
        if (menu) menu.classList.toggle("hidden");
      }

      function closeAdminDropdown() {
        const menu = document.getElementById("adminDropdownMenu");
        if (menu) menu.classList.add("hidden");
      }

      // Admin Page remains open until explicitly closed or locked.

      function refreshChapterSelectDropdowns() {
        const selects = [
          "qModalChapterSelect",
          "deleteChapterSelect",
          "delQChapterSelect",
        ];
        selects.forEach((id) => {
          const el = document.getElementById(id);
          if (!el) return;
          const currentVal = el.value;
          el.innerHTML = bookData
            .map(
              (ch) =>
                `<option value="${ch.id}">${ch.code} - ${ch.titleDe} (${ch.titleAr})</option>`,
            )
            .join("");
          if (bookData.some((c) => c.id === currentVal)) {
            el.value = currentVal;
          }
        });
      }

      let deleteArmed = false;

      function resetDeleteConfirm() {
        deleteArmed = false;
        const box = document.getElementById("deleteConfirmBox");
        const lbl = document.getElementById("confirmDeleteBtnLabel");
        if (box) box.classList.add("hidden");
        if (lbl) lbl.textContent = "Löschen";
      }

      function openDeleteChapterModal() {
        refreshChapterSelectDropdowns();
        document.getElementById("deleteContentType").value = "chapter";
        onDeleteTypeChange();
        resetDeleteConfirm();
        document
          .getElementById("deleteChapterModalBackdrop")
          .classList.remove("hidden");
      }

      function closeDeleteChapterModal() {
        resetDeleteConfirm();
        document
          .getElementById("deleteChapterModalBackdrop")
          .classList.add("hidden");
      }

      function onDeleteTypeChange() {
        resetDeleteConfirm();
        const type = document.getElementById("deleteContentType").value;
        if (type === "question") {
          closeDeleteChapterModal();
          openDeleteQuestionsModal();
          return;
        }
        const sel = document.getElementById("deleteChapterSelect");
        let opts = bookData
          .map(
            (ch) =>
              `<option value="${ch.id}">${ch.code} - ${ch.titleDe}</option>`,
          )
          .join("");
        if (type === "shortcut") {
          opts =
            `<option value="general">🌐 Allgemein (ohne Kapitel)</option>` +
            opts;
        }
        sel.innerHTML = opts;
        if (type !== "shortcut" && currentChapterId)
          sel.value = currentChapterId;

        document
          .getElementById("deleteItemSelectWrap")
          .classList.toggle("hidden", type === "chapter");
        if (type !== "chapter") renderDeleteItemOptions();
      }

      function renderDeleteItemOptions() {
        const type = document.getElementById("deleteContentType").value;
        if (type === "chapter") return;
        const targetId = document.getElementById("deleteChapterSelect").value;
        const itemSel = document.getElementById("deleteItemSelect");
        let list = [];

        if (type === "shortcut") {
          list = (shortcutsBank[targetId] || []).map((sc, i) => ({
            i,
            label: sc.title || sc.body.slice(0, 50),
          }));
        } else {
          const ch = bookData.find((c) => c.id === targetId);
          const prop = {
            rule: "rules",
            structure: "structures",
            dialogue: "dialogues",
          }[type];
          list = ((ch && ch[prop]) || []).map((item, i) => ({
            i,
            label: item.titleDe || item.title || item.de || `#${i + 1}`,
          }));
        }

        itemSel.innerHTML = list.length
          ? list
              .map(
                (x) => `<option value="${x.i}">${x.i + 1}. ${x.label}</option>`,
              )
              .join("")
          : `<option value="">— Keine Einträge vorhanden —</option>`;
      }

      function confirmDeleteContent() {
        const type = document.getElementById("deleteContentType").value;
        const chapSel = document.getElementById("deleteChapterSelect");
        const itemSel = document.getElementById("deleteItemSelect");
        const targetId = chapSel ? chapSel.value : "";
        const idx = type === "chapter" ? 0 : parseInt(itemSel.value, 10);

        if (!targetId || (type !== "chapter" && isNaN(idx))) {
          return showToast("Kein Eintrag zum Löschen vorhanden.");
        }

        if (!deleteArmed) {
          const chapLabel =
            chapSel.options[chapSel.selectedIndex]?.text || targetId;
          const itemLabel =
            type === "chapter"
              ? chapLabel
              : itemSel.options[itemSel.selectedIndex]?.text || "";
          document.getElementById("deleteConfirmText").textContent =
            type === "chapter"
              ? `Möchten Sie das komplette Kapitel „${chapLabel}“ inkl. aller Regeln, Fragen und Shortcuts wirklich endgültig löschen?`
              : `Möchten Sie „${itemLabel}“ aus „${chapLabel}“ wirklich endgültig löschen?`;
          document
            .getElementById("deleteConfirmBox")
            .classList.remove("hidden");
          document.getElementById("confirmDeleteBtnLabel").textContent =
            "Ja, endgültig löschen";
          deleteArmed = true;
          return;
        }

        resetDeleteConfirm();
        if (type === "chapter") return confirmDeleteFullChapter();

        if (type === "shortcut") {
          if (!shortcutsBank[targetId] || !shortcutsBank[targetId][idx]) return;
          const shortcutToDelete = shortcutsBank[targetId][idx];
          if (shortcutToDelete._linkId) {
            Object.keys(shortcutsBank).forEach((bucket) => {
              if (Array.isArray(shortcutsBank[bucket])) {
                shortcutsBank[bucket] = shortcutsBank[bucket].filter((item) => item._linkId !== shortcutToDelete._linkId);
              }
            });
          } else {
            shortcutsBank[targetId].splice(idx, 1);
          }
          saveShortcutsBank();
          closeDeleteChapterModal();
          renderMainViewport();
          return showToast("Shortcut erfolgreich gelöscht!");
        }

        const ch = bookData.find((c) => c.id === targetId);
        const prop = {
          rule: "rules",
          structure: "structures",
          dialogue: "dialogues",
        }[type];
        if (!ch || !Array.isArray(ch[prop]) || ch[prop][idx] === undefined)
          return;

        if (type === "rule") {
          if (window.SPEKTRUM_DICTIONARY_MANAGER?.removeRule) window.SPEKTRUM_DICTIONARY_MANAGER.removeRule(targetId, idx);
          let placementsChanged = false;
          Object.keys(shortcutsBank || {}).forEach((bucket) => {
            (shortcutsBank[bucket] || []).forEach((shortcut) => {
              const raw = shortcut.chapterPlacements && shortcut.chapterPlacements[targetId];
              if (raw === undefined) return;
              const placements = Array.isArray(raw) ? raw : [raw];
              const updated = placements.reduce((result, placement) => {
                const match = typeof placement === "string" ? placement.match(/^rule:(\d+)$/) : null;
                if (!match) result.push(placement);
                else {
                  const linkedIndex = Number(match[1]);
                  if (linkedIndex < idx) result.push(placement);
                  else if (linkedIndex > idx) result.push("rule:" + (linkedIndex - 1));
                }
                return result;
              }, []);
              const nextPlacements = updated.length ? updated : ["after_grammar"];
              if (JSON.stringify(nextPlacements) !== JSON.stringify(placements)) placementsChanged = true;
              shortcut.chapterPlacements = { ...(shortcut.chapterPlacements || {}), [targetId]: nextPlacements };
            });
          });
          if (placementsChanged) saveShortcutsBank();
        }
        ch[prop].splice(idx, 1);
        if (type === "rule") ch.rules.forEach((r, i) => (r.num = i + 1));

        if (customChapterHTML[ch.id]) {
          delete customChapterHTML[ch.id];
          try {
            localStorage.setItem(
              EDITED_HTML_CHAPS_KEY,
              JSON.stringify(customChapterHTML),
            );
          } catch (e) {}
        }
        saveBookData();
        closeDeleteChapterModal();
        renderSidebarChapters();
        renderMainViewport();
        showToast("Eintrag erfolgreich gelöscht!");
      }

      function confirmDeleteFullChapter() {
        const sel = document.getElementById("deleteChapterSelect");
        const targetId = sel ? sel.value : null;
        if (!targetId) return;

        if (window.SPEKTRUM_DICTIONARY_MANAGER?.removeChapter) window.SPEKTRUM_DICTIONARY_MANAGER.removeChapter(targetId);
        bookData = bookData.filter((c) => c.id !== targetId);
        if (customChapterHTML && customChapterHTML[targetId]) {
          delete customChapterHTML[targetId];
          try {
            localStorage.setItem(
              EDITED_HTML_CHAPS_KEY,
              JSON.stringify(customChapterHTML),
            );
          } catch (e) {}
        }
        if (quizBank && quizBank[targetId]) {
          delete quizBank[targetId];
          saveQuizBank();
        }
        if (shortcutsBank) {
          Object.keys(shortcutsBank).forEach((bucket) => {
            if (!Array.isArray(shortcutsBank[bucket])) return;
            shortcutsBank[bucket] = shortcutsBank[bucket].filter((item) => {
              if (!Array.isArray(item.chapterIds)) return bucket !== targetId;
              item.chapterIds = item.chapterIds.filter((chapterId) => chapterId !== targetId);
              if (item.chapterPlacements) delete item.chapterPlacements[targetId];
              return item.chapterIds.length > 0 || !!item.isGeneral;
            });
          });
          delete shortcutsBank[targetId];
          saveShortcutsBank();
        }

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(bookData));
        } catch (e) {}

        const fallbackId = bookData[0] ? bookData[0].id : "";
        currentChapterId = fallbackId;
        if (selectedQuizChapter === targetId) selectedQuizChapter = fallbackId;

        closeDeleteChapterModal();
        refreshChapterSelectDropdowns();
        renderSidebarChapters();
        renderMainViewport();
        showToast("Kapitel inkl. Fragen und Shortcuts vollständig gelöscht!");
      }

      function ensureDeleteQuestionsModalExists() {
        if (document.getElementById("deleteQuestionsModalBackdrop")) return;

        const modalHTML = `
      <div id="deleteQuestionsModalBackdrop" class="no-print fixed inset-0 bg-black/60 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4">
        <div class="bg-white dark:bg-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div class="px-6 py-4 bg-red-600 text-white flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i class="fa-solid fa-trash-can text-white text-lg"></i>
              <h3 class="font-extrabold text-base sm:text-lg">Einzelne oder mehrere Fragen löschen</h3>
            </div>
            <button type="button" onclick="closeDeleteQuestionsModal()" class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="p-6 overflow-y-auto flex-1 space-y-4 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <div class="flex items-center gap-2 flex-1 min-w-[200px]">
                <label class="font-bold whitespace-nowrap text-slate-700 dark:text-slate-200">Kapitel wählen:</label>
                <select id="delQChapterSelect" onchange="renderDeleteQuestionsList()" class="w-full p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold text-xs text-slate-800 dark:text-slate-100"></select>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" onclick="toggleSelectAllQuestionsForDelete(true)" class="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-xs font-bold text-slate-800 dark:text-slate-100">Alle auswählen</button>
                <button type="button" onclick="toggleSelectAllQuestionsForDelete(false)" class="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-xs font-bold text-slate-800 dark:text-slate-100">Auswahl aufheben</button>
              </div>
            </div>

            <div id="deleteQuestionsListContainer" class="space-y-2 max-h-[50vh] overflow-y-auto pr-1"></div>

            <div class="pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span id="selectedQCountBadge" class="text-xs font-extrabold text-red-600 dark:text-red-400">Ausgewählt: 0 Fragen</span>
              <div class="flex items-center gap-2">
                <button type="button" onclick="closeDeleteQuestionsModal()" class="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs">Schließen</button>
                <button type="button" id="confirmBulkDeleteBtn" onclick="confirmDeleteSelectedQuestions()" class="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs shadow flex items-center gap-1.5 transition">
                  <i class="fa-solid fa-trash-can"></i>
                  <span>Ausgewählte Fragen sofort löschen</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>`;

        document.body.insertAdjacentHTML("beforeend", modalHTML);
      }

      window.openDeleteQuestionsModal = function () {
        ensureDeleteQuestionsModalExists();

        const sel = document.getElementById("delQChapterSelect");
        if (sel && typeof bookData !== "undefined") {
          sel.innerHTML = bookData
            .map(
              (ch) =>
                `<option value="${ch.id}">${ch.code} - ${ch.titleDe}${ch.titleAr ? " (" + ch.titleAr + ")" : ""}</option>`,
            )
            .join("");
          if (
            typeof selectedQuizChapter !== "undefined" &&
            selectedQuizChapter !== "ALL"
          ) {
            sel.value = selectedQuizChapter;
          } else if (typeof currentChapterId !== "undefined") {
            sel.value = currentChapterId;
          }
        }

        renderDeleteQuestionsList();
        document
          .getElementById("deleteQuestionsModalBackdrop")
          .classList.remove("hidden");
      };

      window.closeDeleteQuestionsModal = function () {
        const modal = document.getElementById("deleteQuestionsModalBackdrop");
        if (modal) modal.classList.add("hidden");
      };

      window.renderDeleteQuestionsList = function () {
        const sel = document.getElementById("delQChapterSelect");
        const chapId = sel ? sel.value : bookData[0] ? bookData[0].id : "k1";
        const listContainer = document.getElementById(
          "deleteQuestionsListContainer",
        );
        if (!listContainer) return;

        const questions =
          typeof quizBank !== "undefined" && quizBank[chapId]
            ? quizBank[chapId]
            : [];

        if (questions.length === 0) {
          listContainer.innerHTML = `<div class="p-6 text-center text-slate-400 font-bold">In diesem Kapitel gibt es derzeit keine Fragen.</div>`;
          updateSelectedQuestionsCount();
          return;
        }

        listContainer.innerHTML = questions
          .map((item, idx) => {
            const qText = item.q || item.question || `Frage Nr. ${idx + 1}`;
            return `
          <div class="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 hover:border-red-400 transition">
            <label class="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
              <input type="checkbox" value="${idx}" onchange="updateSelectedQuestionsCount()" class="del-q-checkbox mt-1 w-4 h-4 rounded text-red-600 shrink-0">
              <div class="min-w-0 flex-1">
                <span class="text-xs font-extrabold text-brand-700 dark:text-amber-400 ml-1">#${idx + 1}</span>
                <span class="de-text font-semibold text-xs sm:text-sm text-slate-800 dark:text-slate-100 break-words">${qText}</span>
              </div>
            </label>
            <button type="button" onclick="deleteSingleQuestionNow('${chapId}', ${idx})" class="px-2.5 py-1 rounded-lg bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-300 hover:bg-red-600 hover:text-white text-xs font-bold shrink-0 transition">
              <i class="fa-solid fa-trash-can"></i> Löschen
            </button>
          </div>
        `;
          })
          .join("");

        updateSelectedQuestionsCount();
      };

      window.updateSelectedQuestionsCount = function () {
        const checked = document.querySelectorAll(
          ".del-q-checkbox:checked",
        ).length;
        const badge = document.getElementById("selectedQCountBadge");
        if (badge) badge.textContent = `Ausgewählt: ${checked} Fragen`;
      };

      window.toggleSelectAllQuestionsForDelete = function (selectAll) {
        document
          .querySelectorAll(".del-q-checkbox")
          .forEach((cb) => (cb.checked = selectAll));
        updateSelectedQuestionsCount();
      };

      window.deleteSingleQuestionNow = function (chapId, qIdx) {
        if (!quizBank || !quizBank[chapId]) return;
        quizBank[chapId].splice(qIdx, 1);

        if (typeof saveQuizBank === "function") saveQuizBank();
        else {
          try {
            localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(quizBank));
          } catch (e) {}
        }

        if (typeof resetCurrentQuiz === "function") resetCurrentQuiz();
        renderDeleteQuestionsList();
        if (typeof renderSidebarChapters === "function")
          renderSidebarChapters();
        if (typeof renderMainViewport === "function") renderMainViewport();
        if (typeof showToast === "function")
          showToast("Frage erfolgreich gelöscht!");
      };

      window.confirmDeleteSelectedQuestions = function () {
        const sel = document.getElementById("delQChapterSelect");
        const chapId = sel ? sel.value : null;
        if (!chapId || !quizBank[chapId]) return;

        const checkedBoxes = Array.from(
          document.querySelectorAll(".del-q-checkbox:checked"),
        );
        if (checkedBoxes.length === 0) {
          if (typeof showToast === "function")
            showToast("Bitte zuerst mindestens eine Frage auswählen!");
          return;
        }

        const indicesToRemove = checkedBoxes
          .map((cb) => parseInt(cb.value, 10))
          .sort((a, b) => b - a);
        indicesToRemove.forEach((idx) => {
          quizBank[chapId].splice(idx, 1);
        });

        if (typeof saveQuizBank === "function") saveQuizBank();
        else {
          try {
            localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(quizBank));
          } catch (e) {}
        }

        if (typeof resetCurrentQuiz === "function") resetCurrentQuiz();
        renderDeleteQuestionsList();
        if (typeof renderSidebarChapters === "function")
          renderSidebarChapters();
        if (typeof renderMainViewport === "function") renderMainViewport();
        if (typeof showToast === "function")
          showToast(`${indicesToRemove.length} Fragen erfolgreich gelöscht!`);
      };

      window.deleteQuizQuestion = function (chapId, qIdx) {
        if (!quizBank || !quizBank[chapId]) return;
        quizBank[chapId].splice(qIdx, 1);

        if (typeof saveQuizBank === "function") saveQuizBank();
        else {
          try {
            localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(quizBank));
          } catch (e) {}
        }

        if (typeof resetCurrentQuiz === "function") resetCurrentQuiz();
        if (typeof renderSidebarChapters === "function")
          renderSidebarChapters();
        if (typeof renderMainViewport === "function") renderMainViewport();
        if (typeof showToast === "function")
          showToast("Frage erfolgreich gelöscht!");
      };

      // ==================== ADD CONTENT MODAL (GENERAL SHORTCUT + ORDER + JSON/TEXT) ====================
      function insertAtPosition(arr, item, posValue) {
        if (!Array.isArray(arr)) return;
        if (posValue === "START") {
          arr.unshift(item);
          return;
        }
        if (posValue === "END" || posValue === "" || posValue === undefined) {
          arr.push(item);
          return;
        }
        const idx = parseInt(posValue, 10);
        if (!isNaN(idx) && idx >= 0 && idx <= arr.length) {
          arr.splice(idx, 0, item);
        } else {
          arr.push(item);
        }
      }

      function refreshAddTargetSelectForType() {
        const type = document.getElementById("addContentType").value;
        const select = document.getElementById("addTargetChapterSelect");
        const label = document.getElementById("addTargetChapterLabel");
        const currentVal = select.value;

        // توليد خيارات الفصول دائماً
        const chapterOptions = bookData
          .map(
            (ch) =>
              `<option value="${ch.id}">${ch.code} – ${ch.titleDe}</option>`,
          )
          .join("");

        if (type === "shortcut") {
          if (label) label.textContent = "القسم المستهدف (Allgemein أو درس):";
          select.innerHTML =
            `<option value="general">🌐 Allgemein (عام - غير مرتبط بدرس)</option>` +
            chapterOptions;
          if (
            currentVal === "general" ||
            bookData.some((c) => c.id === currentVal)
          ) {
            select.value = currentVal;
          } else {
            select.value = "general";
          }
        } else {
          if (label) label.textContent = "الدرس المستهدف (Ziel-Kapitel):";
          select.innerHTML = chapterOptions;
          if (bookData.some((c) => c.id === currentVal)) {
            select.value = currentVal;
          } else if (
            currentChapterId &&
            bookData.some((c) => c.id === currentChapterId)
          ) {
            select.value = currentChapterId;
          } else if (bookData[0]) {
            select.value = bookData[0].id;
          }
        }
        refreshAddPositionOptions();
      }

      function refreshAddPositionOptions() {
        const type = document.getElementById("addContentType").value;
        const targetId = document.getElementById(
          "addTargetChapterSelect",
        ).value;
        const posSel = document.getElementById("addInsertPositionSelect");
        if (!posSel) return;

        let count = 0;
        if (type === "shortcut") {
          count = (shortcutsBank[targetId] || []).length;
        } else {
          const ch = bookData.find((c) => c.id === targetId);
          const prop = {
            rule: "rules",
            structure: "structures",
            dialogue: "dialogues",
          }[type];
          count = ch && Array.isArray(ch[prop]) ? ch[prop].length : 0;
        }

        let opts = `
        <option value="END">في النهاية (بعد ${count})</option>
        <option value="START">في البداية (قبل الجميع - #1)</option>
      `;
        for (let i = 0; i < count; i++) {
          opts += `<option value="${i}">قبل العنصر رقم ${i + 1} (ليصبح #${i + 1})</option>`;
        }
        posSel.innerHTML = opts;
        posSel.value = "END";
      }

      function insertSubItemTemplate(kind, fmt) {
        if (kind === "shortcut") {
          const ta = document.getElementById("rawShortcutJsonText");
          ta.value =
            fmt === "json"
              ? JSON.stringify(
                  [
                    {
                      title: "Artikel-Trick (-ung, -heit, -keit)",
                      body: "Nomen mit den Endungen -ung, -heit, -keit, -schaft, -tät sind immer feminin (die).",
                      ex: "die Wohnung, die Freiheit, die Möglichkeit",
                    },
                  ],
                  null,
                  2,
                )
              : `TITLE: Artikel-Trick (-ung, -heit)\nBODY: Nomen mit -ung, -heit, -keit sind immer feminin (die).\nEX: die Wohnung, die Freiheit`;
          return;
        }
        // باقي الكود الخاص بـ rule و structure و dialogue كما هو ...
        if (kind === "rule") {
          const ta = document.getElementById("rawRuleJsonText");
          ta.value =
            fmt === "json"
              ? JSON.stringify(
                  {
                    titleDe: "Verben mit Präpositionen",
                    titleAr: "الأفعال التي تأتي مع حروف جر",
                    deExplanation:
                      "Viele Verben verlangen eine feste Präposition mit Akkusativ oder Dativ.",
                    arExplanation:
                      "بعض الأفعال الألمانية ترتبط بحرف جر ثابت يحدد حالة الإعراب (أكوزاتيف أو داتيف).",
                    satzbau: "Subjekt + Verb + Präposition + Objekt",
                    shortcut: "احفظ الفعل وحرف الجر معاً كوحدة واحدة!",
                    exDe: "Ich warte auf meinen Freund.",
                    exAr: "أنا أنتظر صديقي.",
                  },
                  null,
                  2,
                )
              : `TITLE_DE: Verben mit Präpositionen\nTITLE_AR: الأفعال بحروف الجر\nEXP: بعض الأفعال ترتبط بحرف جر ثابت (Akkusativ أو Dativ).\nSHORTCUT: احفظ الفعل وحرف الجر معاً.\nEX: Ich warte auf dich. | أنا أنتظرك.`;
        } else if (kind === "structure") {
          const ta = document.getElementById("rawStructureJsonText");
          ta.value =
            fmt === "json"
              ? JSON.stringify(
                  [
                    {
                      de: "einen Vorschlag machen",
                      ar: "تقديم اقتراح",
                      ex: "Darf ich einen Vorschlag machen?",
                    },
                  ],
                  null,
                  2,
                )
              : `- einen Vorschlag machen | تقديم اقتراح | Darf ich einen Vorschlag machen?\n- Rücksicht nehmen auf + Akk | مراعاة / أخذ في الاعتبار | Wir müssen Rücksicht auf andere nehmen.`;
        } else if (kind === "dialogue") {
          const ta = document.getElementById("rawDialogueJsonText");
          ta.value =
            fmt === "json"
              ? JSON.stringify(
                  {
                    title: "Im Reisebüro",
                    de: "Kunde: Ich möchte eine Reise nach Berlin buchen.\nBerater: Gerne, wann möchten Sie fahren?",
                    ar: "العميل: أود حجز رحلة إلى برلين.\nالمستشار: بكل سرور، متى ترغب في السفر؟",
                  },
                  null,
                  2,
                )
              : `TITLE: Im Reisebüro\nDE:\nKunde: Ich möchte eine Reise nach Berlin buchen.\nBerater: Gerne, wann möchten Sie fahren?\nAR:\nالعميل: أود حجز رحلة إلى برلين.\nالمستشار: بكل سرور، متى ترغب في السفر؟`;
        }
      }

      function normalizeMarkdownImport(rawInput, kind) {
        let raw = String(rawInput || "").replace(/\r/g, "").trim();
        const fencedJson = raw.match(/```(?:json|javascript|js)?\s*([\s\S]*?)```/i);
        if (fencedJson && /^[\s]*[\[{]/.test(fencedJson[1])) return fencedJson[1].trim();
        raw = raw.replace(/^```(?:markdown|md|text|txt)?\s*/i, "").replace(/\s*```$/i, "");
        raw = raw.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, "");
        raw = raw.replace(/^\s{0,3}#{1,6}\s*/gm, "");
        raw = raw.replace(/^\s*[-*+]\s+(?=[A-Z_]+\s*:)/gim, "");
        raw = raw.replace(/^\s*>\s?/gm, "");
        raw = raw.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1").replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1").replace(/`([^`]+)`/g, "$1");
        raw = raw.replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, "");
        if (kind === "lesson") {
          raw = raw.replace(/^\s*(?:RULES|GRAMMAR|GRAMMATIK|القواعد|قواعد)\s*$/gim, "=== RULES ===")
            .replace(/^\s*(?:DIALOGUES|DIALOGE|DIALOG|الحوارات|الحوار)\s*$/gim, "=== DIALOGUES ===")
            .replace(/^\s*(?:STRUCTURES|REDEMITTEL|التعبيرات|العبارات)\s*$/gim, "=== STRUCTURES ===")
            .replace(/^\s*(?:QUESTIONS|QUIZ|FRAGEN|الأسئلة)\s*$/gim, "=== QUESTIONS ===");
        }
        if (kind === "rule") raw = raw.replace(/^([^\n:][^\n]*)$/m, "TITLE_DE: $1")
          .replace(/^\s*(?:EXPLANATION|ERKLÄRUNG|الشرح|شرح)\s*$/gim, "AR_EXP:")
          .replace(/^\s*(?:GERMAN EXPLANATION|DEUTSCHE ERKLÄRUNG|الشرح الألماني)\s*$/gim, "DE_EXP:")
          .replace(/^\s*(?:EXAMPLES|BEISPIELE|أمثلة)\s*$/gim, "EX:")
          .replace(/^\s*(?:SHORTCUT|MERKTIPP|تلميح)\s*$/gim, "SHORTCUT:")
          .replace(/^\s*(?:شرح|EXPLANATION)\s*:/gim, "AR_EXP:");
        if (kind === "rule") raw = raw.replace(/^(DE_EXP|SHORTCUT|EX):\s*\n([^\n]+)/gim, "$1: $2");
        if (kind === "shortcut") raw = raw.replace(/^EX:\s*\n([^\n]+)/gim, "EX: $1").replace(/^([^\n:][^\n]*)$/m, "TITLE: $1")
          .replace(/^\s*(?:BODY|CONTENT|TEXT|INHALT|المحتوى|النص)\s*$/gim, "BODY:")
          .replace(/^\s*(?:EXAMPLE|BEISPIEL|مثال)\s*$/gim, "EX:")
          .replace(/^\s*(?:BODY|CONTENT|المحتوى)\s*:/gim, "BODY:");
        if (kind === "dialogue") raw = raw.replace(/^([^\n:][^\n]*)$/m, "TITLE: $1")
          .replace(/^\s*(?:GERMAN|DEUTSCH|الألمانية)\s*$/gim, "DE:")
          .replace(/^\s*(?:ARABIC|العربية)\s*$/gim, "AR:");
        if (kind === "structure") raw = raw.split("\n").map(line => line.trim().startsWith("|") ? line.trim().replace(/^\|/,"").replace(/\|$/,"").replace(/\s*\|\s*/g," | ") : line).join("\n");
        return raw.trim();
      }
      function handleAdminImportFile(event, targetId) {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          const target = document.getElementById(targetId);
          if (!target) return showToast("تعذر تحديد حقل الاستيراد.");
          target.value = String(reader.result || "");
          if (targetId === "rawShortcutJsonText") previewShortcutJson();
          if (targetId === "dictionaryImportInput" && typeof previewDictionaryImport === "function") previewDictionaryImport();
          showToast("تمت قراءة الملف. راجع المعاينة ثم اضغط تطبيق/استيراد.");
        };
        reader.onerror = function () { showToast("تعذر قراءة الملف."); };
        reader.readAsText(file);
        event.target.value = "";
      }

      (function installMarkdownQuestionImport() {
        const original = window.parseAndImportBulkQuestions;
        if (typeof original !== "function" || original.__markdownCompat) return;
        const wrapped = function () {
          const input = document.getElementById("bulkQuestionsInput");
          if (input) input.value = normalizeMarkdownImport(input.value, "questions")
            .replace(/^\s*[-*+]\s+(?=[ABC]\s*[).:-])/gim, "")
            .replace(/^\s*#{1,6}\s*/gm, "");
          return original.apply(this, arguments);
        };
        wrapped.__markdownCompat = true;
        window.parseAndImportBulkQuestions = wrapped;
      })();
      function parseRawSubItems(kind, rawInput) {
        let raw = normalizeMarkdownImport(rawInput, kind);
        if (!raw) return [];
        raw = raw
          .replace(/^```(?:json|js|javascript|text|txt)?\s*/i, "")
          .replace(/\s*```$/, "")
          .trim();

        if (raw.startsWith("{") || raw.startsWith("[")) {
          const parsed = JSON.parse(raw);
          const arr = Array.isArray(parsed) ? parsed : [parsed];

          if (kind === "shortcut") {
            return arr
              .map((item) => ({
                ...item,
                title: String(item.title || item.titleDe || item.titel || "").trim(),
                body: typeof item.body === "string" ? item.body.trim() : (typeof item.text === "string" ? item.text.trim() : typeof item.desc === "string" ? item.desc.trim() : typeof item.content === "string" ? item.content.trim() : ""),
                ex: String(item.ex || item.example || "").trim(),
                type: item.type || (Array.isArray(item.content) ? "hybrid" : "text"),
                content: Array.isArray(item.content) ? item.content : [],
              }))
              .filter((item) => item.title && (item.body || item.content.length));
          }
          if (kind === "rule") {
            return arr
              .map((item) => ({
                titleDe: (item.titleDe || item.title || "").trim(),
                titleAr: (item.titleAr || "").trim(),
                deExplanation: (item.deExplanation || "").trim(),
                arExplanation: (
                  item.arExplanation ||
                  item.explanation ||
                  item.exp ||
                  item.titleAr ||
                  ""
                ).trim(),
                satzbau: (item.satzbau || "").trim(),
                shortcut: (item.shortcut || "").trim(),
                examples:
                  Array.isArray(item.examples) && item.examples.length
                    ? item.examples
                    : item.exDe || item.ex
                      ? [
                          {
                            de: (item.exDe || item.ex || "").trim(),
                            ar: (item.exAr || "").trim(),
                          },
                        ]
                      : [],
              }))
              .filter((r) => r.titleDe && r.arExplanation);
          }
          if (kind === "structure") {
            return arr
              .map((item) => ({
                de: (item.de || item.structure || "").trim(),
                ar: (item.ar || item.translation || "").trim(),
                ex: (item.ex || item.example || "").trim(),
              }))
              .filter((s) => s.de);
          }
          if (kind === "dialogue") {
            return arr
              .map((item) => ({
                title: (item.title || "Dialog").trim(),
                de: (item.de || "").trim(),
                ar: (item.ar || "").trim(),
              }))
              .filter((d) => d.title && d.de);
          }
        }

        if (kind === "shortcut") {
          const blocks = raw
            .split(/\n\s*\n|(?=^TITLE:)/im)
            .map((b) => b.trim())
            .filter(Boolean);
          return blocks
            .map((b) => {
              const title = (b.match(/^TITLE:\s*(.+)$/im) || [])[1] || "";
              const body =
                (b.match(/^BODY:\s*([\s\S]*?)(?=^EX:|$)/im) || [])[1] || "";
              const ex = (b.match(/^EX:\s*(.+)$/im) || [])[1] || "";
              return { title: title.trim(), body: body.trim(), ex: ex.trim() };
            })
            .filter((s) => s.title && s.body);
        }

        if (kind === "rule") {
          const blocks = raw
            .split(/\n\s*\n|(?=^TITLE_DE:)/im)
            .map((b) => b.trim())
            .filter(Boolean);
          return blocks
            .map((b) => {
              const titleDe =
                (b.match(/^TITLE_DE:\s*(.+)$/im) ||
                  b.match(/^TITLE:\s*(.+)$/im) ||
                  [])[1] || "";
              const titleAr = (b.match(/^TITLE_AR:\s*(.+)$/im) || [])[1] || "";
              const exp =
                (b.match(
                  /^EXP:\s*([\s\S]*?)(?=^(?:DE_EXP|SHORTCUT|EX):|$)/im,
                ) ||
                  b.match(
                    /^AR_EXP:\s*([\s\S]*?)(?=^(?:DE_EXP|SHORTCUT|EX):|$)/im,
                  ) ||
                  [])[1] || "";
              const deExp = (b.match(/^DE_EXP:\s*(.+)$/im) || [])[1] || "";
              const shortcut = (b.match(/^SHORTCUT:\s*(.+)$/im) || [])[1] || "";
              const exLine = (b.match(/^EX:\s*(.+)$/im) || [])[1] || "";
              const exParts = exLine.split("|");
              return {
                titleDe: titleDe.trim(),
                titleAr: titleAr.trim(),
                deExplanation: deExp.trim(),
                arExplanation: exp.trim() || titleAr.trim(),
                satzbau: "",
                shortcut: shortcut.trim(),
                examples:
                  exParts[0] && exParts[0].trim()
                    ? [{ de: exParts[0].trim(), ar: (exParts[1] || "").trim() }]
                    : [],
              };
            })
            .filter((r) => r.titleDe && r.arExplanation);
        }

        if (kind === "structure") {
          return raw
            .split(/\r?\n/)
            .map((line) => {
              const clean = line.replace(/^[-*•\d.)]+\s*/, "").trim();
              if (!clean) return null;
              const parts = clean.split("|");
              return {
                de: (parts[0] || "").trim(),
                ar: (parts[1] || "").trim(),
                ex: (parts[2] || "").trim(),
              };
            })
            .filter((s) => s && s.de);
        }

        if (kind === "dialogue") {
          const title = (raw.match(/^TITLE:\s*(.+)$/im) || [])[1] || "Dialog";
          const dePart = (raw.match(/DE:\s*([\s\S]*?)(?=^AR:|$)/im) || [])[1];
          const arPart = (raw.match(/^AR:\s*([\s\S]*)$/im) || [])[1] || "";
          const finalDe = (
            dePart !== undefined
              ? dePart
              : raw.replace(/^TITLE:\s*.+\r?\n?/im, "")
          ).trim();
          if (!finalDe) return [];
          return [{ title: title.trim(), de: finalDe, ar: arPart.trim() }];
        }

        return [];
      }

      function handleShortcutFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (e) {
          document.getElementById("rawShortcutJsonText").value =
            e.target.result;
          showToast("تمت قراءة ملف الاختصارات بنجاح!");
        };
        reader.readAsText(file);
      }

      function applyRawSubItemToForm(kind) {
        try {
          if (kind === "shortcut") {
            const items = parseRawSubItems(
              "shortcut",
              document.getElementById("rawShortcutJsonText").value,
            );
            if (!items.length)
              return showToast("تعذر قراءة بيانات الاختصار من JSON/Text.");
            const first = items[0];
            document.getElementById("addScTitle").value = first.title;
            document.getElementById("addScBody").value = first.body;
            document.getElementById("addScEx").value = first.ex;
            showToast("تم تعبئة حقول الاختصار بنجاح.");
            return;
          }
          if (kind === "rule") {
            const items = parseRawSubItems(
              "rule",
              document.getElementById("rawRuleJsonText").value,
            );
            if (!items.length)
              return showToast("تعذر قراءة بيانات القاعدة من JSON/Text.");
            const first = items[0];
            document.getElementById("addRuleTitleDe").value = first.titleDe;
            document.getElementById("addRuleTitleAr").value = first.titleAr;
            document.getElementById("addRuleExp").value = first.arExplanation;
            document.getElementById("addRuleShortcut").value = first.shortcut;
            document.getElementById("addRuleExDe").value =
              (first.examples[0] && first.examples[0].de) || "";
            document.getElementById("addRuleExAr").value =
              (first.examples[0] && first.examples[0].ar) || "";
            showToast("تم تعبئة حقول القاعدة بنجاح.");
          } else if (kind === "structure") {
            const items = parseRawSubItems(
              "structure",
              document.getElementById("rawStructureJsonText").value,
            );
            if (!items.length)
              return showToast("تعذر قراءة بيانات Redemittel من JSON/Text.");
            const first = items[0];
            document.getElementById("addStructDe").value = first.de;
            document.getElementById("addStructAr").value = first.ar;
            document.getElementById("addStructEx").value = first.ex;
            showToast("تم تعبئة حقول Redemittel بنجاح.");
          } else if (kind === "dialogue") {
            const items = parseRawSubItems(
              "dialogue",
              document.getElementById("rawDialogueJsonText").value,
            );
            if (!items.length)
              return showToast("تعذر قراءة بيانات Dialog من JSON/Text.");
            const first = items[0];
            document.getElementById("addDlgTitle").value = first.title;
            document.getElementById("addDlgDe").value = first.de;
            document.getElementById("addDlgAr").value = first.ar;
            showToast("تم تعبئة حقول Dialog بنجاح.");
          }
        } catch (e) {
          showToast("خطأ في صيغة JSON أو النص!");
        }
      }
      function syncChapterSlotSelection() {
        const slotSel = document.getElementById("addChapterSlotSelect");
        const textarea = document.getElementById("newLessonDataInput");
        if (!slotSel || !textarea || !textarea.value.trim()) return;
        const num = parseInt(slotSel.value, 10) || 1;
        try {
          const obj = JSON.parse(textarea.value);
          if (obj && !Array.isArray(obj)) {
            obj.id = `k${num}`;
            obj.code = `K${num}`;
            textarea.value = JSON.stringify(obj, null, 2);
          }
        } catch (e) {}
      }

      function setContentModalMode(isEditing) {
        const heading = document.querySelector("#addLessonModalBackdrop h3");
        const submit = document.querySelector("#addLessonModalBackdrop button[onclick='submitAddContent()']");
        if (heading) heading.textContent = isEditing ? "تعديل المحتوى" : "Neuen Inhalt hinzufügen";
        if (submit) submit.innerHTML = isEditing
          ? '<i class="fa-solid fa-floppy-disk"></i> حفظ التعديلات'
          : '<i class="fa-solid fa-check-double"></i> Speichern &amp; hinzufügen';
        document.querySelectorAll(".edit-json-hint").forEach((hint) => hint.classList.toggle("hidden", !isEditing));
      }

      function openEditContentModal(type, chapterId, index) {
        const isShortcut = type === "shortcut";
        const ch = bookData.find((item) => item.id === chapterId);
        const prop = { rule: "rules", structure: "structures", dialogue: "dialogues" }[type];
        const list = isShortcut ? (shortcutsBank[chapterId] || []) : ((ch && ch[prop]) || []);
        const item = list[index];
        if (!item) return showToast("العنصر المطلوب تعديله غير موجود.");
        openAddLessonModal();
        editingContentTarget = { type: type, chapterId: chapterId, index: index };
        document.getElementById("addContentType").value = type;
        refreshAddTargetSelectForType();
        document.getElementById("addTargetChapterSelect").value = chapterId;
        toggleAddContentType();
        const rawId = { rule: "rawRuleJsonText", structure: "rawStructureJsonText", dialogue: "rawDialogueJsonText", shortcut: "rawShortcutJsonText" }[type];
        const originalJson = JSON.stringify(item, null, 2);
        document.getElementById(rawId).value = originalJson;
        editingContentTarget.originalJson = originalJson;
        if (type === "rule") {
          document.getElementById("addRuleTitleDe").value = item.titleDe || "";
          document.getElementById("addRuleTitleAr").value = item.titleAr || "";
          document.getElementById("addRuleExp").value = item.arExplanation || "";
          document.getElementById("addRuleShortcut").value = item.shortcut || "";
          const firstExample = (item.examples || [])[0] || {};
          document.getElementById("addRuleExDe").value = firstExample.de || "";
          document.getElementById("addRuleExAr").value = firstExample.ar || "";
        } else if (type === "structure") {
          document.getElementById("addStructDe").value = item.de || "";
          document.getElementById("addStructAr").value = item.ar || "";
          document.getElementById("addStructEx").value = item.ex || "";
        } else if (type === "dialogue") {
          document.getElementById("addDlgTitle").value = item.title || "";
          document.getElementById("addDlgDe").value = item.de || "";
          document.getElementById("addDlgAr").value = item.ar || "";
        } else if (type === "shortcut") {
          document.getElementById("addScTitle").value = item.title || "";
          document.getElementById("addScBody").value = item.body || "";
          document.getElementById("addScEx").value = item.ex || "";
          const chapterSelect = document.getElementById("shortcutLinkedChapters");
          const chapterIds = Array.isArray(item.chapterIds) && item.chapterIds.length ? item.chapterIds : [chapterId];
          if (chapterSelect) Array.from(chapterSelect.options).forEach((option) => option.selected = chapterIds.includes(option.value));
          const generalToggle = document.getElementById("shortcutIsGeneral");
          if (generalToggle) generalToggle.checked = !!item.isGeneral;
          window.__editingShortcutPlacements = {};
          renderShortcutGrammarPlacementControls();
          Object.entries(item.chapterPlacements || {}).forEach(([linkedChapterId, rawPlacement]) => {
            const placement = document.getElementById("shortcutPlacement_" + linkedChapterId);
            if (!placement) return;
            const values = Array.isArray(rawPlacement) ? rawPlacement : [rawPlacement];
            Array.from(placement.options).forEach((option) => option.selected = values.includes(option.value));
          });
          window.__editingShortcutPlacements = item.chapterPlacements || {};
        }
        setContentModalMode(true);
      }

      function openDeleteSpecificContent(type, chapterId, index) {
        openDeleteChapterModal();
        document.getElementById("deleteContentType").value = type;
        onDeleteTypeChange();
        document.getElementById("deleteChapterSelect").value = chapterId;
        renderDeleteItemOptions();
        document.getElementById("deleteItemSelect").value = String(index);
        resetDeleteConfirm();
      }

      function openAddLessonModal() {
        editingContentTarget = null;
        window.__editingShortcutPlacements = {};
        ["dictionaryLinkedChapters", "dictionaryLinkedRules", "shortcutLinkedChapters"].forEach((id) => {
          const select = document.getElementById(id);
          if (select) Array.from(select.options).forEach((option) => option.selected = false);
        });
        ["dictionaryIsGeneral", "shortcutIsGeneral"].forEach((id) => {
          const toggle = document.getElementById(id);
          if (toggle) toggle.checked = false;
        });
        setContentModalMode(false);
        document.getElementById("addContentType").value = "chapter";
        refreshAddTargetSelectForType();
        toggleAddContentType();

        const slotSel = document.getElementById("addChapterSlotSelect");
        if (slotSel) {
          const nextSlot = Math.min(12, bookData.length + 1);
          slotSel.value = String(nextSlot);
        }

        document
          .getElementById("addLessonModalBackdrop")
          .classList.remove("hidden");
      }

      function closeAddLessonModal() {
        document
          .getElementById("addLessonModalBackdrop")
          .classList.add("hidden");
        editingContentTarget = null;
        setContentModalMode(false);
      }

      function handleLessonFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (e) {
          document.getElementById("newLessonDataInput").value = e.target.result;
          showToast(
            "Datei erfolgreich gelesen! Klicken Sie auf Importieren, um sie hinzuzufügen.",
          );
        };
        reader.readAsText(file);
      }

      function insertLessonTemplate(type) {
        const nextNum = bookData.length + 1;
        const textarea = document.getElementById("newLessonDataInput");
        if (type === "json") {
          textarea.value = JSON.stringify(
            {
              id: `k${nextNum}`,
              code: `K${nextNum}`,
              titleDe: `Kapitel ${nextNum}: Titel auf Deutsch`,
              titleAr: `Kapitel ${nextNum}: Zusatztitel (optional)`,
              curriculumTopics: "Thema 1 – Thema 2 – Thema 3",
              introAr: "Kurze Einleitung zum Kapitel (optional).",
              rules: [
                {
                  num: 1,
                  titleDe: "Name der Grammatikregel",
                  titleAr: "Zusatztitel der Regel (optional)",
                  deExplanation: "Erklärung auf Deutsch...",
                  arExplanation: "Ausführliche Erklärung der Regel...",
                  satzbau: "Subjekt + Verb (Pos. 2) + ... + Ende",
                  shortcut: "Kurzfassung für die Prüfung!",
                  table: {
                    headers: ["Pronomen", "Konjugation", "Beispiel"],
                    rows: [
                      ["ich", "...", "..."],
                      ["du", "...", "..."],
                    ],
                  },
                  examples: [
                    {
                      de: "Beispielsatz auf Deutsch.",
                      ar: "Zusätzliche Erläuterung (optional).",
                    },
                  ],
                },
              ],
              dialogues: [
                {
                  title: "Titel des Dialogs",
                  de: "Person A: Hallo!\nPerson B: Guten Tag!",
                  ar: "Person A: Hallo!\nPerson B: Guten Tag!",
                },
              ],
              structures: [
                {
                  de: "eine Entscheidung treffen",
                  ar: "eine Entscheidung treffen",
                  ex: "Ich muss eine Entscheidung treffen.",
                },
              ],
              questions: [
                {
                  q: "Ich ___ gestern ins Kino gegangen.",
                  options: ["habe", "bin", "war"],
                  correct: 1,
                  explain:
                    "Das Verb gehen drückt eine Bewegung aus und bildet das Perfekt mit sein.",
                },
              ],
            },
            null,
            2,
          );
        } else {
          textarea.value = `ID: k${nextNum}
CODE: K${nextNum}
TITLE_DE: Kapitel ${nextNum}: Titel auf Deutsch
TITLE_AR: Kapitel ${nextNum}: Zusatztitel (optional)
TOPICS: Thema 1 – Thema 2
INTRO: Kurze Einleitung zum Kapitel (optional)...

=== RULES ===
RULE: Name der Grammatikregel
DE_EXP: Erklärung auf Deutsch...
AR_EXP: Ausführliche Erklärung...
SATZBAU: Subjekt + Verb + ...
SHORTCUT: Kurzfassung für die Prüfung
EX: Ich lerne jeden Tag Deutsch. | Ich lerne jeden Tag Deutsch.

=== DIALOGUES ===
TITLE: Titel des Dialogs
DE:
A: Guten Tag!
B: Hallo, wie geht es Ihnen?
AR:
A: Guten Tag!
B: Hallo, wie geht es Ihnen?

=== STRUCTURES ===
- eine Frage stellen | eine Frage stellen | Ich stelle eine Frage.
- Hilfe brauchen | Hilfe brauchen | Ich brauche Hilfe.

=== QUESTIONS ===
1. Ich ___ dem Lehrer eine Frage.
A) stelle *
B) gebe
C) mache
Erklärung: Die feste Verbindung ist eine Frage stellen.`;
        }
      }

      function parseStructuredTextLesson(rawText) {
        rawText = normalizeMarkdownImport(rawText, "lesson");
        rawText = normalizeMarkdownImport(rawText, "lesson");
        const nextNum = bookData.length + 1;
        const lesson = {
          id: `k${nextNum}`,
          code: `K${nextNum}`,
          titleDe: `Kapitel ${nextNum}`,
          titleAr: `Kapitel ${nextNum}`,
          curriculumTopics: "",
          introAr: "",
          rules: [],
          dialogues: [],
          structures: [],
          questions: [],
        };

        const idMatch = rawText.match(/^ID:\s*(.+)$/im);
        if (idMatch) lesson.id = idMatch[1].trim().toLowerCase();
        const codeMatch = rawText.match(/^CODE:\s*(.+)$/im);
        if (codeMatch) lesson.code = codeMatch[1].trim().toUpperCase();
        const tDeMatch = rawText.match(/^TITLE_DE:\s*(.+)$/im);
        if (tDeMatch) lesson.titleDe = tDeMatch[1].trim();
        const tArMatch = rawText.match(/^TITLE_AR:\s*(.+)$/im);
        if (tArMatch) lesson.titleAr = tArMatch[1].trim();
        const topMatch = rawText.match(/^TOPICS:\s*(.+)$/im);
        if (topMatch) lesson.curriculumTopics = topMatch[1].trim();
        const introMatch = rawText.match(/^INTRO:\s*(.+)$/im);
        if (introMatch) lesson.introAr = introMatch[1].trim();

        const sections = rawText.split(
          /===\s*(RULES|DIALOGUES|STRUCTURES|QUESTIONS)\s*===/i,
        );
        for (let i = 1; i < sections.length; i += 2) {
          const secType = sections[i].toUpperCase();
          const secBody = (sections[i + 1] || "").trim();

          if (secType === "RULES") {
            const ruleBlocks = secBody
              .split(/(?=^RULE:)/m)
              .filter((b) => b.trim());
            ruleBlocks.forEach((rb, idx) => {
              const titleLine =
                (rb.match(/^RULE:\s*(.+)$/im) || [])[1] || `Regel ${idx + 1}`;
              const deExp = (rb.match(/^DE_EXP:\s*(.+)$/im) || [])[1] || "";
              const arExp = (rb.match(/^AR_EXP:\s*(.+)$/im) || [])[1] || "";
              const satzbau = (rb.match(/^SATZBAU:\s*(.+)$/im) || [])[1] || "";
              const shortcut =
                (rb.match(/^SHORTCUT:\s*(.+)$/im) || [])[1] || "";
              const examples = [];
              const exLines = rb.match(/^EX:\s*(.+)$/gim) || [];
              exLines.forEach((line) => {
                const clean = line.replace(/^EX:\s*/i, "");
                const parts = clean.split("|");
                examples.push({
                  de: (parts[0] || "").trim(),
                  ar: (parts[1] || "").trim(),
                });
              });
              lesson.rules.push({
                num: idx + 1,
                titleDe: titleLine,
                titleAr: "",
                deExplanation: deExp,
                arExplanation: arExp,
                satzbau,
                shortcut,
                examples,
              });
            });
          } else if (secType === "DIALOGUES") {
            const title =
              (secBody.match(/^TITLE:\s*(.+)$/im) || [])[1] || "Dialog";
            const dePart =
              (secBody.match(/DE:\s*([\s\S]*?)(?=AR:|$)/i) || [])[1] || "";
            const arPart = (secBody.match(/AR:\s*([\s\S]*?)$/i) || [])[1] || "";
            if (dePart.trim() || arPart.trim()) {
              lesson.dialogues.push({
                title: title.trim(),
                de: dePart.trim(),
                ar: arPart.trim(),
              });
            }
          } else if (secType === "STRUCTURES") {
            secBody.split("\n").forEach((line) => {
              const clean = line.replace(/^[-*•]\s*/, "").trim();
              if (!clean) return;
              const parts = clean.split("|");
              if (parts.length >= 2) {
                lesson.structures.push({
                  de: parts[0].trim(),
                  ar: parts[1].trim(),
                  ex: (parts[2] || "").trim(),
                });
              }
            });
          } else if (secType === "QUESTIONS") {
            const qBlocks = secBody
              .split(/\n(?=\d+[\.\)\-]\s+)/)
              .filter((b) => b.trim());
            qBlocks.forEach((block) => {
              const lines = block
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean);
              if (lines.length < 2) return;
              const qTitle = lines[0].replace(/^\d+[\.\)\-]\s*/, "");
              const opts = [];
              let correctIdx = 0;
              let explain = "";
              lines.slice(1).forEach((line) => {
                if (/^[ABC][\)\.\-]\s*/i.test(line)) {
                  const isCorrect = line.includes("*");
                  const cleanOpt = line
                    .replace(/^[ABC][\)\.\-]\s*/i, "")
                    .replace(/\*/g, "")
                    .trim();
                  if (isCorrect) correctIdx = opts.length;
                  opts.push(cleanOpt);
                } else if (/^(Antwort|الإجابة|Answer)\s*:/i.test(line)) {
                  const ansChar = line.split(":")[1].trim().toUpperCase();
                  if (ansChar === "A") correctIdx = 0;
                  if (ansChar === "B") correctIdx = 1;
                  if (ansChar === "C") correctIdx = 2;
                } else if (/^(Erklärung|التوضيح|الشرح)\s*:/i.test(line)) {
                  explain = line
                    .replace(/^(Erklärung|التوضيح|الشرح)\s*:\s*/i, "")
                    .trim();
                }
              });
              if (opts.length >= 2) {
                lesson.questions.push({
                  q: qTitle,
                  options: opts,
                  correct: correctIdx,
                  explain,
                });
              }
            });
          }
        }
        return lesson;
      }

      function insertDictionaryTemplate() {
        document.getElementById("dictionaryImportInput").value = JSON.stringify({
          schemaVersion: 1, type: "dictionary-import",
          chapterId: document.getElementById("addTargetChapterSelect").value,
          dictionary: { words: [{ word: "aufnehmen", partOfSpeech: "Verb", meanings: [{ de: "etwas beginnen oder annehmen", ar: "يبدأ أو يتولى شيئًا" }], examples: [{ de: "Sie nimmt eine neue Arbeit auf.", ar: "تبدأ عملاً جديدًا." }] }], synonymGroups: [{ words: ["beginnen", "anfangen"], meaning: "mit etwas starten", ar: "يبدأ شيئًا" }] }
        }, null, 2);
        previewDictionaryImport();
      }
      function insertDictionaryTextTemplate() {
        const chapterId = document.getElementById("addTargetChapterSelect").value;
        document.getElementById("dictionaryImportInput").value =
          "CHAPTER: " + chapterId + "\n" +
          "WORD: aufnehmen\n" +
          "POS: Verb\n" +
          "MEANING: etwas beginnen oder annehmen | يبدأ أو يتولى شيئًا\n" +
          "EXAMPLE: Sie nimmt eine neue Arbeit auf. | تبدأ عملاً جديدًا.\n" +
          "SYNONYM: beginnen, anfangen | mit etwas starten | يبدأ شيئًا";
        previewDictionaryImport();
      }
      function handleDictionaryFileUpload(event) {
        const file = event.target.files && event.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => { document.getElementById("dictionaryImportInput").value = normalizeMarkdownImport(e.target.result || "", "dictionary"); previewDictionaryImport(); };
        reader.onerror = () => showToast("تعذر قراءة الملف.");
        reader.readAsText(file); event.target.value = "";
      }
      function refreshDictionaryChapterOptions(resetSelection) {
        const select = document.getElementById("dictionaryLinkedChapters");
        if (!select) return;
        const previous = resetSelection ? new Set() : new Set(Array.from(select.selectedOptions).map((option) => option.value));
        const target = document.getElementById("addTargetChapterSelect")?.value || "";
        select.innerHTML = bookData.map((chapter) => {
          const selected = previous.size ? previous.has(chapter.id) : chapter.id === target;
          return '<option value="' + chapter.id + '"' + (selected ? " selected" : "") + '>' + (chapter.code || chapter.id) + " — " + (chapter.titleDe || "") + '</option>';
        }).join("");
        refreshDictionaryRuleOptions();
      }

      function refreshDictionaryRuleOptions(resetSelection) {
        const select = document.getElementById("dictionaryLinkedRules");
        if (!select) return;
        const previous = resetSelection ? new Set() : new Set(Array.from(select.selectedOptions).map((option) => option.value));
        const chapterSelect = document.getElementById("dictionaryLinkedChapters");
        const chapterIds = chapterSelect ? Array.from(chapterSelect.selectedOptions).map((option) => option.value) : [];
        const chapters = chapterIds.length ? bookData.filter((chapter) => chapterIds.includes(chapter.id)) : [];
        select.innerHTML = chapters.flatMap((chapter) => (chapter.rules || []).map((rule, index) => {
          const value = chapter.id + "::" + index;
          const label = (chapter.code || chapter.id) + " · " + (rule.titleDe || rule.titleAr || ("Regel " + (index + 1)));
          return '<option value="' + value + '"' + (previous.has(value) ? " selected" : "") + '>' + label + '</option>';
        })).join("");
      }

      function getSelectedDictionaryRuleLinks() {
        const select = document.getElementById("dictionaryLinkedRules");
        return select ? Array.from(select.selectedOptions).map((option) => {
          const parts = option.value.split("::");
          return { chapterId: parts[0], ruleIndex: Number(parts[1]) };
        }).filter((link) => link.chapterId && Number.isInteger(link.ruleIndex) && link.ruleIndex >= 0) : [];
      }

      function refreshShortcutChapterOptions(resetSelection) {
        const select = document.getElementById("shortcutLinkedChapters");
        if (!select) return;
        const previous = resetSelection ? new Set() : new Set(Array.from(select.selectedOptions).map((option) => option.value));
        const target = document.getElementById("addTargetChapterSelect")?.value || "";
        select.innerHTML = bookData.map((chapter) => {
          const selected = previous.size ? previous.has(chapter.id) : chapter.id === target;
          return '<option value="' + chapter.id + '"' + (selected ? " selected" : "") + '>' + (chapter.code || chapter.id) + " — " + (chapter.titleDe || "") + '</option>';
        }).join("");
        renderShortcutGrammarPlacementControls();
      }

      function renderShortcutGrammarPlacementControls() {
        const select = document.getElementById("shortcutLinkedChapters");
        const wrap = document.getElementById("shortcutGrammarPlacementControls");
        if (!select || !wrap) return;
        const selectedIds = Array.from(select.selectedOptions).map((option) => option.value);
        const previous = { ...(window.__editingShortcutPlacements || {}) };
        Array.from(wrap.querySelectorAll("select[id^='shortcutPlacement_']")).forEach((existing) => {
          const chapterId = existing.id.replace("shortcutPlacement_", "");
          previous[chapterId] = Array.from(existing.selectedOptions).map((option) => option.value);
        });
        window.__editingShortcutPlacements = previous;
        wrap.innerHTML = selectedIds.map((chapterId) => {
          const chapter = bookData.find((item) => item.id === chapterId);
          const rules = (chapter && chapter.rules) || [];
          const options = ['<option value="after_grammar">بعد قسم Grammar مباشرةً</option>'].concat(
            rules.map((rule, index) => '<option value="rule:' + index + '">نهاية القاعدة: ' + (rule.titleDe || rule.titleAr || ("Regel " + (index + 1))) + '</option>')
          ).join("");
          return '<label class="block rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-xs"><span class="font-bold block mb-1">' + (chapter?.code || chapterId) + ' — مواضع الظهور (يمكن اختيار أكثر من قاعدة)</span><select multiple size="4" id="shortcutPlacement_' + chapterId + '" class="w-full p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700">' + options + '</select></label>';
        }).join("");
        selectedIds.forEach((chapterId) => {
          const placement = document.getElementById("shortcutPlacement_" + chapterId);
          if (!placement) return;
          const raw = previous[chapterId];
          const values = Array.isArray(raw) ? raw : raw ? [raw] : ["after_grammar"];
          Array.from(placement.options).forEach((option) => option.selected = values.includes(option.value));
        });
      }

      function previewDictionaryImport() {
        const raw = document.getElementById("dictionaryImportInput").value.trim();
        const target = document.getElementById("addTargetChapterSelect").value;
        const preview = document.getElementById("dictionaryImportPreview");
        try {
          const linkedSelect = document.getElementById("dictionaryLinkedChapters");
          const chapterIds = linkedSelect ? Array.from(linkedSelect.selectedOptions).map((option) => option.value) : [target];
          const isGeneral = !!document.getElementById("dictionaryIsGeneral")?.checked;
          const ruleLinks = getSelectedDictionaryRuleLinks();
          const parsed = window.SPEKTRUM_DICTIONARY_MANAGER.parse(raw, target, { chapterIds, isGeneral, ruleLinks });
          const linkedChapters = (window.SPEKTRUM_DICTIONARY.chapters || []).filter((item) => parsed.chapterIds.includes(item.id));
          const existing = new Set(linkedChapters.flatMap((chapter) => (chapter.words || []).map((item) => String(item.word || "").trim().toLocaleLowerCase("de"))));
          const duplicates = parsed.dictionary.words.filter((item) => existing.has(String(item.word || "").trim().toLocaleLowerCase("de"))).length;
          const linkedLabel = parsed.chapterIds.length ? parsed.chapterIds.join("، ") : "بدون درس";
          preview.classList.remove("hidden");
          preview.innerHTML = '<p class="font-extrabold text-emerald-700 dark:text-emerald-300">البيانات سليمة وجاهزة للاستيراد</p><p>الدروس: <b dir="ltr">' + linkedLabel + '</b>' + (parsed.isGeneral ? ' + القسم العام' : '') + '</p><p>القواعد المرتبطة: <b>' + ruleLinks.length + '</b></p><p>كلمات: <b>' + parsed.dictionary.words.length + '</b> — مجموعات مرادفات: <b>' + parsed.dictionary.synonymGroups.length + '</b></p><p>كلمات موجودة مسبقًا: <b>' + duplicates + '</b> — سيتم دمج المعاني والأمثلة الجديدة دون تكرار.</p>';
          return true;
        } catch (error) {
          preview.classList.remove("hidden");
          preview.innerHTML = '<p class="font-extrabold text-red-600">تعذر اعتماد الملف</p><p>' + String(error.message || error) + '</p>';
          return false;
        }
      }
      function addManualDictionaryEntry() {
        const word = document.getElementById("dictionaryManualWord").value.trim();
        const pairs = (id) => document.getElementById(id).value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => { const parts = line.split("|"); return { de: (parts.shift() || "").trim(), ar: parts.join("|").trim() }; });
        const meanings = pairs("dictionaryManualMeanings"), examples = pairs("dictionaryManualExamples");
        if (!word || !meanings.length || meanings.some((item) => !item.de || !item.ar)) return showToast("اكتب الكلمة ومعنى واحدًا على الأقل بالألماني والعربي.");
        const dictionary = { words: [{ word, partOfSpeech: document.getElementById("dictionaryManualPos").value.trim(), meanings, examples }], synonymGroups: [] };
        const synonyms = document.getElementById("dictionaryManualSynonyms").value.split(",").map((item) => item.trim()).filter(Boolean);
        const synonymDe = document.getElementById("dictionaryManualSynonymDe").value.trim(), synonymAr = document.getElementById("dictionaryManualSynonymAr").value.trim();
        if (synonyms.length && (!synonymDe || !synonymAr)) return showToast("مجموعة المرادفات تحتاج معنى ألمانيًا وعربيًا.");
        if (synonyms.length) dictionary.synonymGroups.push({ words: [word, ...synonyms], meaning: synonymDe, ar: synonymAr });

        const input = document.getElementById("dictionaryImportInput");
        let payload = { schemaVersion: 1, type: "dictionary-import", chapterId: document.getElementById("addTargetChapterSelect").value, dictionary: { words: [], synonymGroups: [] } };
        const existingRaw = input.value.trim();
        if (existingRaw) {
          try {
            const parsed = window.SPEKTRUM_DICTIONARY_MANAGER.parse(existingRaw, payload.chapterId);
            payload.chapterId = parsed.chapterId;
            payload.dictionary.words.push(...parsed.dictionary.words);
            payload.dictionary.synonymGroups.push(...parsed.dictionary.synonymGroups);
          } catch (error) {
            return showToast("راجع بيانات المعاينة الحالية قبل إضافة كلمة أخرى: " + (error.message || ""));
          }
        }
        payload.dictionary.words.push(...dictionary.words);
        payload.dictionary.synonymGroups.push(...dictionary.synonymGroups);
        input.value = JSON.stringify(payload, null, 2);
        previewDictionaryImport();
        showToast("اتضافت للمعاينة مع الحفاظ على الكلمات السابقة؛ اضغط حفظ بعد المراجعة.");
      }

      function toggleAddContentType() {
        const type = document.getElementById("addContentType").value;
        const targetWrap = document.getElementById("addTargetChapterWrap");
        const posWrap = document.getElementById("addPositionWrap");
        const panes = [
          "chapter",
          "rule",
          "structure",
          "dialogue",
          "shortcut",
          "dictionary",
          "question",
        ];

        panes.forEach((p) => {
          const el = document.getElementById(`addPane_${p}`);
          if (el) el.classList.add("hidden");
        });
        const activePane = document.getElementById(`addPane_${type}`);
        if (activePane) activePane.classList.remove("hidden");

        if (type === "chapter") {
          targetWrap.classList.add("hidden");
          posWrap.classList.add("hidden");
        } else if (type === "dictionary") {
          targetWrap.classList.remove("hidden");
          posWrap.classList.add("hidden");
          refreshAddTargetSelectForType();
          refreshDictionaryChapterOptions();
        } else if (type === "question") {
          targetWrap.classList.remove("hidden");
          posWrap.classList.add("hidden");
          refreshAddTargetSelectForType();
        } else {
          targetWrap.classList.remove("hidden");
          posWrap.classList.remove("hidden");
          refreshAddTargetSelectForType();
          if (type === "shortcut") refreshShortcutChapterOptions();
        }
      }

      function submitAddContent() {
        const type = document.getElementById("addContentType").value;
        const targetChapterId = document.getElementById(
          "addTargetChapterSelect",
        ).value;
        const posValue =
          document.getElementById("addInsertPositionSelect")?.value || "END";

        if (type === "dictionary") {
          try {
            const chapterSelect = document.getElementById("dictionaryLinkedChapters");
            const chapterIds = chapterSelect ? Array.from(chapterSelect.selectedOptions).map((option) => option.value) : [targetChapterId];
            const isGeneral = !!document.getElementById("dictionaryIsGeneral")?.checked;
            const ruleLinks = getSelectedDictionaryRuleLinks();
            const result = window.SPEKTRUM_DICTIONARY_MANAGER.importText(
              normalizeMarkdownImport(document.getElementById("dictionaryImportInput").value, "dictionary"),
              targetChapterId,
              { chapterIds, isGeneral, ruleLinks }
            );
            closeAddLessonModal();
            if (document.querySelector(".dictionary-page") && typeof window.openDictionaryPage === "function") window.openDictionaryPage();
            else renderMainViewport();
            const destinations = [result.chapterIds.join("، "), result.isGeneral ? "القسم العام" : ""].filter(Boolean).join(" + ");
            showToast("تم استيراد " + result.words + " كلمة و" + result.synonymGroups + " مجموعة مرادفات إلى " + destinations + " وربط " + ruleLinks.length + " قاعدة.");
          } catch (error) { showToast(error.message || "تعذر استيراد بيانات القاموس."); }
          return;
        }

        if (type === "chapter") {
          const raw = normalizeMarkdownImport(document
            .getElementById("newLessonDataInput")
            .value.trim(), "lesson");
          if (!raw) {
            showToast(
              "Bitte zuerst die Kapitel-Daten einfügen oder eine Datei hochladen!",
            );
            return;
          }

          let lessonObj = null;
          if (raw.startsWith("{") || raw.startsWith("[")) {
            try {
              lessonObj = JSON.parse(raw);
            } catch (err) {
              showToast(
                "Fehler im JSON-Format! Prüfen Sie Kommas und Klammern.",
              );
              return;
            }
          } else {
            lessonObj = parseStructuredTextLesson(raw);
          }

          const lessonsArray = (Array.isArray(lessonObj) ? lessonObj : [lessonObj]).map((payload) => {
            if (!payload || typeof payload !== "object" || Array.isArray(payload)) return payload;
            const isLessonPayload = payload.type === "lesson";
            const chapter = isLessonPayload ? (payload.chapter || {}) : {};
            const lesson = isLessonPayload ? (payload.lesson || {}) : payload;
            const dictionary = payload.dictionary || lesson.dictionary || chapter.dictionary;
            return {
              ...chapter,
              ...lesson,
              id: isLessonPayload ? (chapter.id || payload.chapterId || lesson.id) : lesson.id,
              _dictionaryImport: dictionary || null,
            };
          });
          const selectedSlotNum =
            parseInt(
              document.getElementById("addChapterSlotSelect")?.value,
              10,
            ) || bookData.length + 1;

          // Validate every attached dictionary before changing any lesson data.
          try {
            lessonsArray.forEach((item, idx) => {
              if (!item || !item._dictionaryImport) return;
              const slotNum = selectedSlotNum + idx;
              const chapterId = (item.id || `k${slotNum}`).toLowerCase();
              item._validatedDictionary = window.SPEKTRUM_DICTIONARY_MANAGER.parse(
                JSON.stringify({ chapterId, dictionary: item._dictionaryImport }),
                chapterId,
              ).dictionary;
            });
          } catch (error) {
            showToast("بيانات القاموس داخل ملف الدرس غير صالحة: " + (error.message || ""));
            return;
          }

          lessonsArray.forEach((item, idx) => {
            const slotNum = selectedSlotNum + idx;
            const chapId = (item.id || `k${slotNum}`).toLowerCase();
            const chapCode = item.code || `K${slotNum}`;
            const newChap = {
              id: chapId,
              code: chapCode,
              titleDe: item.titleDe || `Kapitel ${slotNum}`,
              titleAr: item.titleAr || `Kapitel ${slotNum}`,
              curriculumTopics: item.curriculumTopics || "",
              introAr: item.introAr || "",
              rules: Array.isArray(item.rules) ? item.rules : [],
              dialogues: Array.isArray(item.dialogues) ? item.dialogues : [],
              structures: Array.isArray(item.structures) ? item.structures : [],
            };

            const existingIdx = bookData.findIndex((c) => c.id === chapId);
            if (existingIdx > -1) {
              bookData[existingIdx] = newChap;
            } else {
              bookData.push(newChap);
            }

            const incomingQuestions = item.questions || item.quiz || [];
            if (
              Array.isArray(incomingQuestions) &&
              incomingQuestions.length > 0
            ) {
              quizBank[chapId] = incomingQuestions.map((q) => ({
                lessonId: chapId,
                q: q.q || q.question || "",
                options: q.options || ["A", "B", "C"],
                correct: typeof q.correct === "number" ? q.correct : 0,
                explain: q.explain || q.explanation || "",
              }));
            } else if (!quizBank[chapId]) {
              quizBank[chapId] = [];
            }
          });

          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(bookData));
          } catch (e) {}
          saveQuizBank();

          let dictionaryImportFailed = false;
          lessonsArray.forEach((item, idx) => {
            if (!item || !item._validatedDictionary) return;
            const slotNum = selectedSlotNum + idx;
            const chapId = (item.id || `k${slotNum}`).toLowerCase();
            try {
              window.SPEKTRUM_DICTIONARY_MANAGER.importLesson(chapId, item._validatedDictionary);
            } catch (error) {
              dictionaryImportFailed = true;
              console.error("Dictionary import failed for " + chapId, error);
            }
          });

          const lastAddedId =
            lessonsArray[lessonsArray.length - 1].id ||
            bookData[bookData.length - 1].id;
          currentChapterId = lastAddedId.toLowerCase();
          selectedQuizChapter = currentChapterId;

          closeAddLessonModal();
          refreshChapterSelectDropdowns();
          renderSidebarChapters();
          renderMainViewport();
          showToast(
            dictionaryImportFailed
              ? "تم استيراد الدرس، لكن تعذر حفظ بعض كلمات القاموس محليًا."
              : "Kapitel mit allen Regeln und Fragen erfolgreich importiert und hinzugefügt!",
          );
          return;
        }

        if (type === "question") {
          selectedQuizChapter = targetChapterId;
          closeAddLessonModal();
          openQuizModal("single");
          return;
        }

        if (editingContentTarget) {
          const target = editingContentTarget;
          if (target.type !== type || target.chapterId !== targetChapterId) return showToast("نوع المحتوى أو الدرس المستهدف غير مطابق.");
          const rawId = { rule: "rawRuleJsonText", structure: "rawStructureJsonText", dialogue: "rawDialogueJsonText", shortcut: "rawShortcutJsonText" }[type];
          let updatedItem;
          const rawValue = document.getElementById(rawId).value.trim();
          if (rawValue !== target.originalJson) {
            try {
              const parsed = JSON.parse(rawValue);
              updatedItem = Array.isArray(parsed) ? parsed[0] : parsed;
              if (!updatedItem || typeof updatedItem !== "object" || Array.isArray(updatedItem)) throw new Error("Invalid item");
            } catch (error) {
              return showToast("راجع صيغة JSON؛ لازم يكون عنصر واحد صحيح.");
            }
          } else {
            const sourceList = type === "shortcut"
              ? (shortcutsBank[target.chapterId] || [])
              : ((bookData.find((item) => item.id === target.chapterId) || {})[{ rule: "rules", structure: "structures", dialogue: "dialogues" }[type]] || []);
            updatedItem = { ...(sourceList[target.index] || {}) };
            if (type === "rule") {
              updatedItem.titleDe = document.getElementById("addRuleTitleDe").value.trim();
              updatedItem.titleAr = document.getElementById("addRuleTitleAr").value.trim();
              updatedItem.arExplanation = document.getElementById("addRuleExp").value.trim();
              updatedItem.shortcut = document.getElementById("addRuleShortcut").value.trim();
              const exDe = document.getElementById("addRuleExDe").value.trim();
              const exAr = document.getElementById("addRuleExAr").value.trim();
              if (exDe) {
                const examples = Array.isArray(updatedItem.examples) ? [...updatedItem.examples] : [];
                if (examples.length) examples[0] = { ...examples[0], de: exDe, ar: exAr };
                else examples.push({ de: exDe, ar: exAr });
                updatedItem.examples = examples;
              }
            } else if (type === "structure") {
              updatedItem.de = document.getElementById("addStructDe").value.trim();
              updatedItem.ar = document.getElementById("addStructAr").value.trim();
              updatedItem.ex = document.getElementById("addStructEx").value.trim();
            } else if (type === "dialogue") {
              updatedItem.title = document.getElementById("addDlgTitle").value.trim();
              updatedItem.de = document.getElementById("addDlgDe").value.trim();
              updatedItem.ar = document.getElementById("addDlgAr").value.trim();
            } else if (type === "shortcut") {
              updatedItem.title = document.getElementById("addScTitle").value.trim();
              updatedItem.body = document.getElementById("addScBody").value.trim();
              updatedItem.ex = document.getElementById("addScEx").value.trim();
            }
          }
          if (!updatedItem || typeof updatedItem !== "object" || Array.isArray(updatedItem)) {
            return showToast("بيانات العنصر غير صالحة.");
          }
          if (type === "shortcut") {
            const list = shortcutsBank[target.chapterId] || [];
            if (!list[target.index]) return showToast("الاختصار لم يعد موجوداً.");
            const previousShortcut = list[target.index];
            const chapterSelect = document.getElementById("shortcutLinkedChapters");
            const chapterIds = chapterSelect ? Array.from(chapterSelect.selectedOptions).map((option) => option.value).filter(Boolean) : (previousShortcut.chapterIds || [target.chapterId]);
            const isGeneral = !!document.getElementById("shortcutIsGeneral")?.checked;
            if (!chapterIds.length && !isGeneral) return showToast("اختر درسًا واحدًا على الأقل أو فعّل الإضافة للقسم العام.");
            const chapterPlacements = {};
            chapterIds.forEach((chapterId) => {
              const placement = document.getElementById("shortcutPlacement_" + chapterId);
              const selectedPlacements = placement ? Array.from(placement.selectedOptions).map((option) => option.value) : [];
              const previousPlacement = (previousShortcut.chapterPlacements || {})[chapterId];
              chapterPlacements[chapterId] = selectedPlacements.length ? selectedPlacements : (Array.isArray(previousPlacement) ? previousPlacement : previousPlacement ? [previousPlacement] : ["after_grammar"]);
            });
            const linkId = previousShortcut._linkId || ("sc_edit_" + Date.now().toString(36));
            updatedItem = { ...updatedItem, _linkId: linkId, chapterIds, isGeneral, chapterPlacements };
            Object.keys(shortcutsBank).forEach((bucket) => {
              if (!Array.isArray(shortcutsBank[bucket])) return;
              shortcutsBank[bucket] = shortcutsBank[bucket].filter((entry) => previousShortcut._linkId ? entry._linkId !== previousShortcut._linkId : !(bucket === target.chapterId && entry === previousShortcut));
            });
            if (isGeneral) {
              if (!Array.isArray(shortcutsBank.general)) shortcutsBank.general = [];
              shortcutsBank.general.push({ ...updatedItem });
            }
            chapterIds.forEach((chapterId) => {
              if (!Array.isArray(shortcutsBank[chapterId])) shortcutsBank[chapterId] = [];
              shortcutsBank[chapterId].push({ ...updatedItem });
            });
            saveShortcutsBank();
          } else {
            const targetChapter = bookData.find((item) => item.id === target.chapterId);
            const prop = { rule: "rules", structure: "structures", dialogue: "dialogues" }[type];
            if (!targetChapter || !Array.isArray(targetChapter[prop]) || !targetChapter[prop][target.index]) return showToast("العنصر المطلوب تعديله لم يعد موجوداً.");
            targetChapter[prop][target.index] = updatedItem;
            if (type === "rule") targetChapter.rules.forEach((rule, idx) => rule.num = idx + 1);
            if (customChapterHTML[target.chapterId]) {
              delete customChapterHTML[target.chapterId];
              try { localStorage.setItem(EDITED_HTML_CHAPS_KEY, JSON.stringify(customChapterHTML)); } catch (error) {}
            }
            saveBookData();
          }
          closeAddLessonModal();
          renderSidebarChapters();
          renderMainViewport();
          if (currentViewMode === "shortcuts") renderShortcutsView();
          return showToast("تم حفظ تعديل العنصر بنجاح.");
        }

        if (type === "shortcut") {
          const rawSc = document.getElementById("rawShortcutJsonText").value.trim();
          const title = document.getElementById("addScTitle").value.trim();
          const body = document.getElementById("addScBody").value.trim();
          const ex = document.getElementById("addScEx").value.trim();
          let shortcutsToAdd = [];
          if (title && body) shortcutsToAdd.push({ title, body, ex });
          else if (rawSc) {
            try { shortcutsToAdd = parseRawSubItems("shortcut", rawSc); }
            catch (error) { return showToast("خطأ في صيغة JSON أو النص للاختصارات!"); }
          }
          if (!shortcutsToAdd.length) return showToast("أدخل عنوان الاختصار ومحتواه أو الصق ملف/كود JSON صالحاً!");
          const chapterSelect = document.getElementById("shortcutLinkedChapters");
          const chapterIds = chapterSelect ? Array.from(chapterSelect.selectedOptions).map((option) => option.value).filter(Boolean) : (targetChapterId ? [targetChapterId] : []);
          const isGeneral = !!document.getElementById("shortcutIsGeneral")?.checked || targetChapterId === "general";
          if (!chapterIds.length && !isGeneral) return showToast("اختر درسًا واحدًا على الأقل أو فعّل الإضافة للقسم العام.");
          const chapterPlacements = {};
          chapterIds.forEach((chapterId) => {
            const placement = document.getElementById("shortcutPlacement_" + chapterId);
            const selectedPlacements = placement ? Array.from(placement.selectedOptions).map((option) => option.value) : [];
            chapterPlacements[chapterId] = selectedPlacements.length ? selectedPlacements : ["after_grammar"];
          });
          shortcutsToAdd.forEach((scItem, index) => {
            const linkId = "sc_" + Date.now().toString(36) + "_" + index + "_" + Math.random().toString(36).slice(2, 7);
            const linkedItem = { ...scItem, _linkId: linkId, isGeneral, chapterIds, chapterPlacements };
            if (isGeneral) {
              if (!Array.isArray(shortcutsBank.general)) shortcutsBank.general = [];
              insertAtPosition(shortcutsBank.general, linkedItem, posValue === "END" ? "END" : posValue === "START" ? String(index) : String(parseInt(posValue, 10) + index));
            }
            chapterIds.forEach((chapterId) => {
              if (!Array.isArray(shortcutsBank[chapterId])) shortcutsBank[chapterId] = [];
              insertAtPosition(shortcutsBank[chapterId], linkedItem, "END");
            });
          });
          saveShortcutsBank();
          document.getElementById("addScTitle").value = "";
          document.getElementById("addScBody").value = "";
          document.getElementById("addScEx").value = "";
          document.getElementById("rawShortcutJsonText").value = "";
          closeAddLessonModal();
          shortcutsTab = isGeneral && !chapterIds.length ? "general" : "chapters";
          if (currentViewMode === "shortcuts") renderShortcutsView();
          const labels = chapterIds.map((id) => {
            const chapter = bookData.find((entry) => entry.id === id);
            return chapter ? (chapter.code || id.toUpperCase()) : id.toUpperCase();
          });
          showToast("تمت إضافة " + shortcutsToAdd.length + " Shortcut إلى " + [labels.join("، "), isGeneral ? "القسم العام" : ""].filter(Boolean).join(" + ") + ".");
          return;
        }

        const ch = bookData.find((c) => c.id === targetChapterId);
        if (!ch) {
          showToast("Ziel-Kapitel nicht gefunden!");
          return;
        }

        if (type === "rule") {
          const rawRule = document
            .getElementById("rawRuleJsonText")
            .value.trim();
          const titleDe = document
            .getElementById("addRuleTitleDe")
            .value.trim();
          const titleAr = document
            .getElementById("addRuleTitleAr")
            .value.trim();
          const exp = document.getElementById("addRuleExp").value.trim();
          const shortcut = document
            .getElementById("addRuleShortcut")
            .value.trim();
          const exDe = document.getElementById("addRuleExDe").value.trim();
          const exAr = document.getElementById("addRuleExAr").value.trim();

          let rulesToAdd = [];
          if (titleDe && exp) {
            rulesToAdd.push({
              titleDe,
              titleAr: titleAr || "",
              deExplanation: "",
              arExplanation: exp,
              satzbau: "",
              shortcut,
              examples: exDe ? [{ de: exDe, ar: exAr }] : [],
            });
          } else if (rawRule) {
            try {
              rulesToAdd = parseRawSubItems("rule", rawRule);
            } catch (e) {
              return showToast("خطأ في صيغة JSON أو النص للقاعدة!");
            }
          }

          if (!rulesToAdd.length) {
            showToast("أدخل عنوان القاعدة وشرحها أو الصق JSON/Text صالحاً!");
            return;
          }

          ch.rules = ch.rules || [];
          const insertStart = posValue === "END"
            ? ch.rules.length
            : posValue === "START"
              ? 0
              : Math.max(0, Math.min(ch.rules.length, parseInt(posValue, 10) || 0));
          const insertedRuleCount = rulesToAdd.length;
          if (window.SPEKTRUM_DICTIONARY_MANAGER?.insertRules) {
            window.SPEKTRUM_DICTIONARY_MANAGER.insertRules(ch.id, insertStart, insertedRuleCount);
          }
          let shortcutPlacementsChanged = false;
          Object.keys(shortcutsBank || {}).forEach((bucket) => {
            (shortcutsBank[bucket] || []).forEach((shortcut) => {
              const raw = shortcut.chapterPlacements && shortcut.chapterPlacements[ch.id];
              if (raw === undefined) return;
              const placements = Array.isArray(raw) ? raw : [raw];
              const shifted = placements.map((placement) => {
                const match = typeof placement === "string" ? placement.match(/^rule:(\d+)$/) : null;
                return match && Number(match[1]) >= insertStart
                  ? "rule:" + (Number(match[1]) + insertedRuleCount)
                  : placement;
              });
              if (JSON.stringify(shifted) !== JSON.stringify(placements)) shortcutPlacementsChanged = true;
              shortcut.chapterPlacements = { ...(shortcut.chapterPlacements || {}), [ch.id]: shifted };
            });
          });
          if (shortcutPlacementsChanged) saveShortcutsBank();
          rulesToAdd.forEach((rItem, i) => {
            insertAtPosition(
              ch.rules,
              {
                num: 1,
                titleDe: rItem.titleDe,
                titleAr: rItem.titleAr || "",
                deExplanation: rItem.deExplanation || "",
                arExplanation: rItem.arExplanation,
                satzbau: rItem.satzbau || "",
                shortcut: rItem.shortcut || "",
                examples: Array.isArray(rItem.examples) ? rItem.examples : [],
              },
              posValue === "END"
                ? "END"
                : posValue === "START"
                  ? String(i)
                  : String(parseInt(posValue, 10) + i),
            );
          });
          ch.rules.forEach((r, idx) => (r.num = idx + 1));

          if (customChapterHTML[ch.id]) {
            delete customChapterHTML[ch.id];
            try {
              localStorage.setItem(
                EDITED_HTML_CHAPS_KEY,
                JSON.stringify(customChapterHTML),
              );
            } catch (e) {}
          }
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(bookData));
          } catch (e) {}
          document.getElementById("rawRuleJsonText").value = "";
          closeAddLessonModal();
          renderSidebarChapters();
          renderMainViewport();
          showToast(`${rulesToAdd.length} قاعدة تمت إضافتها إلى ${ch.code}!`);
          return;
        }

        if (type === "structure") {
          const rawStruct = document
            .getElementById("rawStructureJsonText")
            .value.trim();
          const de = document.getElementById("addStructDe").value.trim();
          const ar = document.getElementById("addStructAr").value.trim();
          const ex = document.getElementById("addStructEx").value.trim();

          let structsToAdd = [];
          if (de) {
            structsToAdd.push({ de, ar, ex });
          } else if (rawStruct) {
            try {
              structsToAdd = parseRawSubItems("structure", rawStruct);
            } catch (e) {
              return showToast("خطأ في صيغة JSON أو النص لـ Redemittel!");
            }
          }

          if (!structsToAdd.length) {
            showToast("أدخل Redemittel أو الصق JSON/Text صالحاً!");
            return;
          }

          ch.structures = ch.structures || [];
          structsToAdd.forEach((sItem, i) => {
            insertAtPosition(
              ch.structures,
              sItem,
              posValue === "END"
                ? "END"
                : posValue === "START"
                  ? String(i)
                  : String(parseInt(posValue, 10) + i),
            );
          });

          if (customChapterHTML[ch.id]) {
            delete customChapterHTML[ch.id];
            try {
              localStorage.setItem(
                EDITED_HTML_CHAPS_KEY,
                JSON.stringify(customChapterHTML),
              );
            } catch (e) {}
          }
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(bookData));
          } catch (e) {}
          document.getElementById("rawStructureJsonText").value = "";
          closeAddLessonModal();
          renderSidebarChapters();
          renderMainViewport();
          showToast(
            `${structsToAdd.length} Redemittel تمت إضافتها إلى ${ch.code}!`,
          );
          return;
        }

        if (type === "dialogue") {
          const rawDlg = document
            .getElementById("rawDialogueJsonText")
            .value.trim();
          const title = document.getElementById("addDlgTitle").value.trim();
          const de = document.getElementById("addDlgDe").value.trim();
          const ar = document.getElementById("addDlgAr").value.trim();

          let dlgsToAdd = [];
          if (title && de) {
            dlgsToAdd.push({ title, de, ar });
          } else if (rawDlg) {
            try {
              dlgsToAdd = parseRawSubItems("dialogue", rawDlg);
            } catch (e) {
              return showToast("خطأ في صيغة JSON أو النص للحوار!");
            }
          }

          if (!dlgsToAdd.length) {
            showToast("أدخل عنوان الحوار ونصه أو الصق JSON/Text صالحاً!");
            return;
          }

          ch.dialogues = ch.dialogues || [];
          dlgsToAdd.forEach((dItem, i) => {
            insertAtPosition(
              ch.dialogues,
              dItem,
              posValue === "END"
                ? "END"
                : posValue === "START"
                  ? String(i)
                  : String(parseInt(posValue, 10) + i),
            );
          });

          if (customChapterHTML[ch.id]) {
            delete customChapterHTML[ch.id];
            try {
              localStorage.setItem(
                EDITED_HTML_CHAPS_KEY,
                JSON.stringify(customChapterHTML),
              );
            } catch (e) {}
          }
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(bookData));
          } catch (e) {}
          document.getElementById("rawDialogueJsonText").value = "";
          closeAddLessonModal();
          renderSidebarChapters();
          renderMainViewport();
          showToast(`${dlgsToAdd.length} حوار تمت إضافته إلى ${ch.code}!`);
        }
      }

      var A1_ADMIN_MENU = (function () {
        var LS_ADMIN = SITE_CONFIG.ID + "_ADMINKEY";
        // Remove any legacy persistent admin key; the current implementation
        // keeps this bearer credential in sessionStorage for this tab only.
        try {
          localStorage.removeItem(LS_ADMIN);
        } catch (e) {}

        function isAuthorized() {
          try {
            return Boolean(sessionStorage.getItem(LS_ADMIN));
          } catch (e) {
            return false;
          }
        }

        function closeAll() {
          var passBox = document.getElementById("adminPasscodeBox");
          var home = document.getElementById("adminMenuContainer");
          if (passBox && home && passBox.parentElement !== home) {
            home.appendChild(passBox);
            passBox.className = "absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 p-4 z-50 text-slate-800 dark:text-slate-100 text-xs space-y-3 hidden";
          }
          var layer = document.getElementById("adminPassModalLayer");
          if (layer) layer.remove();
          ["adminDropdownMenu","adminPasscodeBox"].forEach(function(id){var el=document.getElementById(id);if(el)el.classList.add("hidden");});
        }

        function openMenuOrPass(dropId, passBoxId, errId, inpId, event) {
          if (event) event.stopPropagation();
          var drop = document.getElementById(dropId);
          var passBox = document.getElementById(passBoxId);
          var isOpen =
            (drop && !drop.classList.contains("hidden")) ||
            (passBox && !passBox.classList.contains("hidden"));
          closeAll();
          if (isOpen) return;
          if (isAuthorized()) {
            if (window.SPEKTRUM_ADMIN_PAGE) window.SPEKTRUM_ADMIN_PAGE.open(); else if (drop) drop.classList.remove("hidden");
          } else if (passBox) {
            var layer = document.createElement("div");
            layer.id = "adminPassModalLayer";
            layer.style.cssText = "position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,.62);backdrop-filter:blur(5px);animation:adminLayerFade .15s ease-out";
            var panel = document.createElement("div");
            panel.style.cssText = "width:min(380px,100%);padding:12px;border-radius:20px;background:var(--bg-card,#fff);box-shadow:0 24px 80px rgba(0,0,0,.35);animation:adminPanelPop .2s cubic-bezier(.2,.8,.2,1)";
            layer.appendChild(panel); document.body.appendChild(layer); panel.appendChild(passBox);
            passBox.className = "w-full rounded-2xl p-4 text-slate-800 dark:text-slate-100 text-xs space-y-3";
            layer.addEventListener("click",function(ev){if(ev.target===layer)closeAll();});
            var style=document.getElementById("adminModalMotionStyle");
            if(!style){style=document.createElement("style");style.id="adminModalMotionStyle";style.textContent="@keyframes adminLayerFade{from{opacity:0}to{opacity:1}}@keyframes adminPanelPop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}";document.head.appendChild(style);}
            passBox.classList.remove("hidden");
            var err = document.getElementById(errId);
            if (err) err.classList.add("hidden");
            var inp = document.getElementById(inpId);
            if (inp) {
              inp.value = "";
              setTimeout(function () {
                inp.focus();
              }, 50);
            }
          }
        }

        function verifyWithAbacus(inpId, errId, dropId, okMsg) {
          var inp = document.getElementById(inpId);
          var err = document.getElementById(errId);
          var val = inp ? inp.value.trim() : "";
          if (!val) {
            if (err) err.classList.remove("hidden");
            return;
          }
          if (err) err.classList.add("hidden");

          var curVal =
            parseInt(
              (
                document.getElementById("visitCounterValue").textContent || "0"
              ).replace(/,/g, ""),
              10,
            ) || 0;
          var url =
            "https://abacus.jasoncameron.dev/set/" +
            SITE_CONFIG.COUNTER_NS +
            "/" +
            SITE_CONFIG.COUNTER_KEY +
            "?value=" +
            curVal;

          fetch(url, {
            method: "POST",
            headers: { Authorization: "Bearer " + val },
          })
            .then(function (r) {
              if (!r.ok) throw new Error(r.status);
            })
            .then(function () {
              try {
                sessionStorage.setItem(LS_ADMIN, val);
              } catch (e) {}
              var profileEdit = document.getElementById("adminPageBtn");
              if (profileEdit) profileEdit.style.display = "";
              closeAll();
              if (window.SPEKTRUM_ADMIN_PAGE) window.SPEKTRUM_ADMIN_PAGE.open(); else { var drop = document.getElementById(dropId); if (drop) drop.classList.remove("hidden"); }
              if (typeof showToast === "function") showToast(okMsg);
            })
            .catch(function () {
              if (err) err.classList.remove("hidden");
            });
        }

        var profileEditAtLoad = document.getElementById("adminPageBtn");
        if (profileEditAtLoad) profileEditAtLoad.style.display = "";

        function lockMenu() {
          if (window.SPEKTRUM_ADMIN_PAGE) window.SPEKTRUM_ADMIN_PAGE.close();
          try {
            sessionStorage.removeItem(LS_ADMIN);
          } catch (e) {}
          var profileEdit = document.getElementById("adminPageBtn");
          if (profileEdit) profileEdit.style.display = "";
          closeAll();
          if (typeof showToast === "function")
            showToast("Bearbeitung gesperrt (Besucher-Modus)");
        }

        // Admin Page remains open until the user explicitly closes or locks it.

        return {
          handlePenClick: function (e) {
            openMenuOrPass(
              "adminDropdownMenu",
              "adminPasscodeBox",
              "adminPassError",
              "adminPassInput",
              e,
            );
          },
          verifyPass: function () {
            verifyWithAbacus(
              "adminPassInput",
              "adminPassError",
              "adminDropdownMenu",
              "Bearbeitungsmenü aktiviert ✔",
            );
          },
          lockMenu: lockMenu,
          closeAll: closeAll,
        };
      })();


        function installAdminPage() {
          if (window.SPEKTRUM_ADMIN_PAGE) return;
          var root = document.createElement("section");
          root.id = "spektrumAdminPage";
          root.setAttribute("aria-label","Admin Page");
          root.style.cssText = "display:none;position:fixed;inset:0;z-index:40;background:#f8fafc;color:#0f172a;font-family:inherit";
          root.innerHTML = '<style>#spektrumAdminPage *{box-sizing:border-box}#spektrumAdminPage [hidden]{display:none!important}#spektrumAdminPage .sap-main>.admin-inline-modal{display:block!important}#spektrumAdminPage .sap-main>.admin-inline-modal.hidden{display:none!important}#spektrumAdminPage .admin-inline-modal>div{max-width:none!important;width:100%!important;max-height:none!important;margin:0!important}#spektrumAdminPage .admin-inline-modal>div>div{max-height:none!important}#spektrumAdminPage .sap-layout{display:grid;grid-template-columns:280px minmax(0,1fr);height:100%;min-height:0}#spektrumAdminPage .sap-side{background:#102f2a;color:#fff;padding:18px 14px;overflow:auto}#spektrumAdminPage .sap-main{min-width:0;overflow:auto;padding:clamp(18px,3vw,42px);background:#f8fafc}#spektrumAdminPage .sap-nav{width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:11px 12px;border-radius:12px;color:#e2e8f0;font-weight:700;font-size:13px}#spektrumAdminPage .sap-nav:hover,#spektrumAdminPage .sap-nav[aria-expanded=true]{background:#ffffff1c;color:#fff}#spektrumAdminPage .sap-sub{padding:5px 8px 8px 0;display:grid;gap:4px}#spektrumAdminPage .sap-sub button{width:100%;text-align:right;padding:9px 12px;border-radius:9px;color:#d1fae5;font-size:12px}#spektrumAdminPage .sap-sub button:hover{background:#ffffff18;color:white}#spektrumAdminPage .sap-divider{height:1px;background:#ffffff24;margin:13px 4px}#spektrumAdminPage .sap-close{width:38px;height:38px;border-radius:12px;background:#ffffff1b;color:white;font-size:24px;line-height:1}#spektrumAdminPage .sap-close:hover{background:#dc2626}#spektrumAdminPage .sap-action{width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:12px;border-radius:12px;font-size:13px;font-weight:800}#spektrumAdminPage .sap-action:hover{background:#e2e8f0}#spektrumAdminPage .sap-card{max-width:850px;background:white;border:1px solid #e2e8f0;border-radius:22px;padding:clamp(20px,3vw,34px);box-shadow:0 12px 35px #0f172a0c}#spektrumAdminPage .sap-mobile-head{display:none}@media(max-width:760px){#spektrumAdminPage .sap-layout{grid-template-columns: minmax(0,1fr)}#spektrumAdminPage .sap-side{position:absolute;z-index:2;inset:0 auto 0 0;width:min(300px,86vw);transform:translateX(-105%);transition:transform .2s ease;box-shadow:12px 0 35px #0003}#spektrumAdminPage.sap-sidebar-open .sap-side{transform:translateX(0)}#spektrumAdminPage .sap-mobile-head{display:flex;align-items:center;gap:10px;margin-bottom:20px}#spektrumAdminPage .sap-main{padding:18px}#spektrumAdminPage .sap-mobile-menu{padding:9px 12px;border-radius:10px;background:#e2e8f0;font-weight:800}}</style><div class="sap-layout"><aside class="sap-side"><div class="flex items-center justify-between gap-2 mb-5"><div><div class="text-[10px] uppercase tracking-[.2em] text-emerald-200">Deutsch Spektrum</div><h2 class="text-xl font-black mt-1">Admin Page</h2></div><button type="button" class="sap-close" data-sap-close aria-label="إغلاق صفحة الإدارة">×</button></div><div class="text-[11px] text-emerald-100/70 mb-3">لوحة إدارة المحتوى</div><button class="sap-nav" data-sap-toggle="add" aria-expanded="false"><span>＋</span><span>إضافة</span><span class="mr-auto">⌄</span></button><div class="sap-sub" data-sap-sub="add" hidden><button data-sap-add="chapter">＋ درس جديد</button><button data-sap-add="rule">＋ قاعدة</button><button data-sap-add="structure">＋ Redemittel / Struktur</button><button data-sap-add="dialogue">＋ Dialog</button><button data-sap-add="shortcut">＋ Shortcut</button><button data-sap-add="dictionary">＋ كلمات القاموس</button><button data-sap-add="lesetexte">＋ Lesetexte / كتاب</button></div><button class="sap-nav" data-sap-toggle="delete" aria-expanded="false"><span>⌫</span><span>حذف</span><span class="mr-auto">⌄</span></button><div class="sap-sub" data-sap-sub="delete" hidden><button data-sap-delete="content">حذف محتوى</button><button data-sap-delete="questions">حذف أسئلة</button></div><button class="sap-nav" data-sap-toggle="questions" aria-expanded="false"><span>☷</span><span>إدارة الأسئلة</span><span class="mr-auto">⌄</span></button><div class="sap-sub" data-sap-sub="questions" hidden><button data-sap-question="single">إضافة سؤال واحد</button><button data-sap-question="bulk">استيراد أسئلة من JSON</button><button data-sap-question="delete">حذف أسئلة</button></div><div class="sap-divider"></div><button class="sap-action text-amber-100" data-sap-edit><span>✎</span><span>التعديل المباشر</span></button><button class="sap-action text-emerald-100" data-sap-save><span>↥</span><span>حفظ في GitHub للكل</span></button><button class="sap-action text-emerald-100" data-sap-token><span>⌘</span><span>تغيير GitHub Token</span></button><div class="sap-divider"></div><button class="sap-action text-red-200" data-sap-logout><span>⇥</span><span>خروج من Admin Page</span></button></aside><main class="sap-main"><div class="sap-mobile-head"><button class="sap-mobile-menu" data-sap-mobile-menu>☰ القائمة</button><strong>Admin Page</strong><button type="button" class="sap-close text-slate-900 bg-slate-200 ml-auto" data-sap-close aria-label="إغلاق صفحة الإدارة">×</button></div><div class="sap-card" id="sapWelcome"><div class="text-xs font-bold text-emerald-700 mb-2">ADMIN WORKSPACE</div><h1 class="text-2xl sm:text-3xl font-black mb-3">إدارة Deutsch Spektrum</h1><p class="text-sm leading-7 text-slate-600">اختار العملية من القائمة الجانبية. هتفضل صفحة الإدارة مفتوحة أثناء إضافة المحتوى أو حذفه أو حفظ التعديلات. زر X بيخفي الصفحة فقط، أما «خروج من Admin Page» بينهي جلسة الإدارة ويطلب كلمة السر عند الدخول مرة تانية.</p><div class="grid sm:grid-cols-2 gap-3 mt-6"><div class="rounded-xl bg-emerald-50 p-4"><div class="font-extrabold text-emerald-900 text-sm">الحفظ على GitHub</div><p class="text-xs text-emerald-800 mt-1">استخدم زر الحفظ لرفع كل التغييرات المعلقة.</p></div><div class="rounded-xl bg-amber-50 p-4"><div class="font-extrabold text-amber-900 text-sm">التعديل المباشر</div><p class="text-xs text-amber-800 mt-1">هيفتح الموقع في وضع التعديل، والخروج منه مش هيرجعك للأدمن.</p></div></div></div></main></div>';
          document.body.appendChild(root);
          function closePage(){root.style.display="none";document.body.classList.remove("spektrum-admin-page-open");}
          function openPage(){root.style.display="block";document.body.classList.add("spektrum-admin-page-open");root.classList.remove("sap-sidebar-open");}

          function presentModal(id){
            var modal=document.getElementById(id),main=root.querySelector(".sap-main"),welcome=root.querySelector("#sapWelcome");
            if(!modal||!main)return;
            root.querySelectorAll(".admin-inline-modal").forEach(function(other){if(other!==modal)other.classList.add("hidden");});
            if(modal.parentElement!==main)main.appendChild(modal);
            modal.className="admin-inline-modal w-full";
            modal.style.cssText="position:static;inset:auto;display:block;background:transparent;padding:0;backdrop-filter:none;z-index:auto";
            var panel=modal.firstElementChild;
            if(panel){panel.style.maxWidth="none";panel.style.maxHeight="none";panel.style.width="100%";panel.style.margin="0";panel.style.boxShadow="none";}
            if(welcome)welcome.hidden=true;
            modal.classList.remove("hidden");
          }
          function wrapModalAction(name,id){
            var original=window[name];
            if(typeof original!=="function"||original.__sapInlineWrapped)return;
            var wrapped=function(){var result=original.apply(this,arguments);setTimeout(function(){var modal=document.getElementById(id);if(modal&&!modal.classList.contains("hidden"))presentModal(id);},0);return result;};
            wrapped.__sapInlineWrapped=true;window[name]=wrapped;
          }
          [["openAddLessonModal","addLessonModalBackdrop"],["openDeleteChapterModal","deleteChapterModalBackdrop"],["openDeleteQuestionsModal","deleteQuestionsModalBackdrop"],["openQuizModal","quizModalBackdrop"]].forEach(function(pair){wrapModalAction(pair[0],pair[1]);});
          var inlineObserver=new MutationObserver(function(records){
            records.forEach(function(record){
              if(record.type==="childList")record.addedNodes.forEach(function(node){if(node.nodeType===1&&node.id==="ghTokenModal"&&!node.classList.contains("hidden"))presentModal("ghTokenModal");});
              if(record.type==="attributes"&&record.target.id==="ghTokenModal"&&!record.target.classList.contains("hidden"))presentModal("ghTokenModal");
            });
            var welcome=root.querySelector("#sapWelcome");
            var active=Array.from(root.querySelectorAll(".admin-inline-modal")).some(function(modal){return !modal.classList.contains("hidden");});
            if(welcome)welcome.hidden=active;
          });
          inlineObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
          ["addLessonModalBackdrop","deleteChapterModalBackdrop","deleteQuestionsModalBackdrop","quizModalBackdrop"].forEach(function(id){
            var modal=document.getElementById(id);if(!modal)return;
            new MutationObserver(function(){if(modal.classList.contains("hidden")){var welcome=root.querySelector("#sapWelcome");if(welcome)welcome.hidden=false;}}).observe(modal,{attributes:true,attributeFilter:["class"]});
          });

          function setAdd(type){if(typeof window.openAddLessonModal==="function")window.openAddLessonModal();var select=document.getElementById("addContentType");if(select){select.value=type;if(typeof window.toggleAddContentType==="function")window.toggleAddContentType();}var intro=document.querySelector("#addPane_lesetexte p");if(type==="lesetexte"&&intro)intro.textContent="ارفع ملف JSON، وسيتم التعرف تلقائيًا على Hauptthema وUnterthema وربط النص بالتصنيف المناسب دون اختيار درس أو موضع يدوي.";}
          root.querySelectorAll("[data-sap-close]").forEach(function(b){b.addEventListener("click",closePage);});
          root.querySelectorAll("[data-sap-toggle]").forEach(function(b){b.addEventListener("click",function(){var key=b.getAttribute("data-sap-toggle"),sub=root.querySelector('[data-sap-sub="'+key+'"]'),open=sub.hidden;sub.hidden=!open;b.setAttribute("aria-expanded",String(open));});});
          root.querySelectorAll("[data-sap-add]").forEach(function(b){b.addEventListener("click",function(){setAdd(b.getAttribute("data-sap-add"));root.classList.remove("sap-sidebar-open");});});
          root.querySelectorAll("[data-sap-delete]").forEach(function(b){b.addEventListener("click",function(){if(b.getAttribute("data-sap-delete")==="questions"){if(typeof window.openDeleteQuestionsModal==="function")window.openDeleteQuestionsModal();}else if(typeof window.openDeleteChapterModal==="function")window.openDeleteChapterModal();root.classList.remove("sap-sidebar-open");});});
          root.querySelectorAll("[data-sap-question]").forEach(function(b){b.addEventListener("click",function(){var action=b.getAttribute("data-sap-question");if(action==="delete"){if(typeof window.openDeleteQuestionsModal==="function")window.openDeleteQuestionsModal();}else if(typeof window.openQuizModal==="function")window.openQuizModal(action);root.classList.remove("sap-sidebar-open");});});
          root.querySelector("[data-sap-save]").addEventListener("click",function(){var buttons=document.querySelectorAll("#adminDropdownMenu button");var button=Array.from(buttons).find(function(item){return (item.getAttribute("onclick")||"").indexOf("GH_SYNC.pushChanges")>=0;});if(button)button.click();});
          root.querySelector("[data-sap-token]").addEventListener("click",function(){var button=document.getElementById("changeGithubTokenBtn");if(button)button.click();});
          root.querySelector("[data-sap-edit]").addEventListener("click",function(){closePage();var btn=document.getElementById("editModeBtn");if(btn)btn.click();else if(typeof window.toggleEditMode==="function")window.toggleEditMode();});
          root.querySelector("[data-sap-logout]").addEventListener("click",function(){window.SPEKTRUM_ADMIN_PAGE.close();try{sessionStorage.removeItem(SITE_CONFIG.ID+"_ADMINKEY");}catch(e){}closePage();closeAll();if(typeof showToast==="function")showToast("تم إنهاء جلسة الإدارة. يلزم تسجيل الدخول مرة أخرى.");});
          root.querySelector("[data-sap-mobile-menu]").addEventListener("click",function(){root.classList.toggle("sap-sidebar-open");});
          root.addEventListener("keydown",function(e){if(e.key==="Escape")closePage();});
          window.SPEKTRUM_ADMIN_PAGE={open:openPage,close:closePage,isOpen:function(){return root.style.display!=="none";}};
          var banner=document.getElementById("editModeBanner");
          if(banner){var mo=new MutationObserver(function(){if(!banner.classList.contains("hidden")&&!document.getElementById("sapExitLiveEdit")){var exit=document.createElement("button");exit.id="sapExitLiveEdit";exit.type="button";exit.className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow";exit.textContent="خروج من التعديل المباشر";exit.addEventListener("click",function(){var btn=document.getElementById("editModeBtn");if(btn)btn.click();else if(typeof window.toggleEditMode==="function")window.toggleEditMode();});banner.querySelector(".flex.flex-wrap.items-center.gap-2")?.appendChild(exit);}});mo.observe(banner,{attributes:true,attributeFilter:["class"]});}
        }
        installAdminPage();

      function renderMainViewport() {
        switchViewMode(currentViewMode, true);
      }

      let spektrumAppInitialized = false;
      let authenticatedContentLoading = false;
      let authenticatedContentLoaded = false;
      let publicContentLoading = false;
      let publicContentLoaded = false;

      async function loadPublicVisitorContent() {
        if (publicContentLoading || publicContentLoaded) return;
        publicContentLoading = true;
        try {
          // Reuse the existing local snapshot immediately; refresh it in the
          // background only when online and not inside an active exam.
          const hasCache = hydrateFromCache();
          if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") return;

          if (hasCache && Array.isArray(bookData) && bookData.length) {
            currentChapterId = bookData[0]?.id || null;
            selectedQuizChapter = currentChapterId || "k1";
            refreshChapterSelectDropdowns();
            renderSidebarChapters();
            restoreNavigationState();
            finishAccessAtHome();
            publicContentLoaded = true;

            if (navigator.onLine !== false && currentViewMode !== "quiz" && !isEditMode) {
              const cachedSnapshot = JSON.stringify({ bookData, quizBank, shortcutsBank, customChapterHTML });
              loadBookData().then(() => {
                const latestSnapshot = JSON.stringify({ bookData, quizBank, shortcutsBank, customChapterHTML });
                if (
                  latestSnapshot !== cachedSnapshot &&
                  !isEditMode &&
                  currentViewMode !== "quiz" &&
                  window.SPEKTRUM_AUTH_STATE !== "AUTHENTICATED"
                ) {
                  refreshChapterSelectDropdowns();
                  renderSidebarChapters();
                  const scroller = document.getElementById("mainContentArea");
                  const previousScrollTop = scroller ? scroller.scrollTop : 0;
                  const activeView = currentViewMode;
                  const preserveLesson = activeView === "book" && !isChapterIndexView;
                  switchViewMode(activeView, preserveLesson, true);
                  requestAnimationFrame(() => {
                    const refreshedScroller = document.getElementById("mainContentArea");
                    if (refreshedScroller) refreshedScroller.scrollTop = previousScrollTop;
                    saveNavigationState();
                  });
                }
              }).catch((error) => {
                console.error("Background visitor content refresh failed; cached content remains available:", error);
              });
            }
            return;
          }

          // The existing skeleton is shown only when no usable local content exists.
          renderContentSkeleton();
          const loaded = await loadBookData();
          if (!loaded || !Array.isArray(bookData) || !bookData.length) {
            throw new Error("Public learning content is unavailable.");
          }
          if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") return;
          currentChapterId = bookData[0]?.id || null;
          selectedQuizChapter = currentChapterId || "k1";
          refreshChapterSelectDropdowns();
          renderSidebarChapters();
          restoreNavigationState();
          finishAccessAtHome();
          publicContentLoaded = true;
        } catch (error) {
          console.error("Public visitor content failed to load:", error);
          const viewport = document.getElementById("contentViewport");
          if (viewport) viewport.innerHTML = `
            <section class="max-w-3xl mx-auto my-10 p-6 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
              <h2 class="font-extrabold text-lg mb-2">تعذر تحميل المحتوى</h2>
              <p class="text-sm text-slate-500 dark:text-slate-300 mb-4">تأكد من اتصال الإنترنت ثم أعد المحاولة.</p>
              <button onclick="renderPublicAuthGate('SIGNED_OUT')" class="px-4 py-2 rounded-xl bg-brand-800 text-white text-sm font-bold">إعادة المحاولة</button>
            </section>`;
        } finally { publicContentLoading = false; }
      }

      function renderContentSkeleton() {
        const viewport = document.getElementById("contentViewport");
        if (!viewport) return;
        const cards = Array.from({ length: 6 }, (_, index) => `
          <article class="sp-skeleton-card" aria-hidden="true">
            <div class="sp-skeleton-card-top">
              <span class="sp-skeleton-dot"></span>
              <span class="sp-skeleton-line is-short"></span>
            </div>
            <div class="sp-skeleton-card-lines">
              <span class="sp-skeleton-line is-title"></span>
              <span class="sp-skeleton-line is-long"></span>
              <span class="sp-skeleton-line is-medium"></span>
            </div>
          </article>`).join("");
        viewport.innerHTML = `
          <section class="sp-loading-skeleton" aria-label="Loading content" aria-busy="true">
            <div class="sp-skeleton-hero">
              <span class="sp-skeleton-line is-short"></span>
              <span class="sp-skeleton-line is-title"></span>
              <span class="sp-skeleton-line is-long"></span>
            </div>
            <div class="sp-skeleton-grid">${cards}</div>
          </section>`;
      }

      function renderPublicAuthGate() {
        const sidebar = document.getElementById("sidebarNav");
        const search = document.getElementById("globalSearchInput");
        if (sidebar) sidebar.style.display = "none";
        if (search && search.parentElement) search.parentElement.style.display = "none";
        renderLoginPage();
      }

      const WELCOME_CHOICE_KEY = SITE_CONFIG.ID + "_WELCOME_CHOICE";
      const PRIVACY_CONSENT_KEY = SITE_CONFIG.ID + "_PRIVACY_CONSENT";
      let privacyPolicyReturnToLogin = false;

      function showWelcomePromptOnce() {
        try { if (localStorage.getItem(WELCOME_CHOICE_KEY)) return; } catch (error) {}
        if (document.getElementById("spektrumWelcomeChoice")) return;
        const overlay = document.createElement("div");
        overlay.id = "spektrumWelcomeChoice";
        overlay.className = "fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-4";
        overlay.innerHTML = `
          <section class="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-700 text-center">
            <div class="w-14 h-14 mx-auto mb-4 rounded-2xl bg-brand-50 dark:bg-slate-800 text-brand-700 dark:text-amber-300 flex items-center justify-center text-2xl"><i class="fa-solid fa-book-open"></i></div>
            <h2 class="text-xl font-extrabold mb-3">أهلاً بيك في Spektrum Deutsch</h2>
            <p class="text-sm leading-7 text-slate-600 dark:text-slate-300 mb-6">تقدر تستخدم الموقع بدون حساب. سجّل دخولك عشان تقدمك ونتائجك يتحفظوا على حسابك وتقدر تتابعهم من أي جهاز، أو اختار الحفظ محليًا على المتصفح الحالي فقط.</p>
            <div class="grid gap-3">
              <button type="button" onclick="chooseCloudSaving()" class="w-full px-5 py-3 rounded-xl bg-brand-800 hover:bg-brand-700 text-white font-extrabold"><i class="fa-brands fa-google ml-1"></i> تسجيل الدخول وحفظ التقدم سحابيًا</button>
              <button type="button" onclick="chooseLocalSaving()" class="w-full px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-extrabold">الحفظ محليًا على المتصفح</button>
            </div>
            <p class="text-[11px] text-slate-400 mt-4">الحفظ المحلي لا ينتقل تلقائيًا إلى جهاز أو متصفح آخر.</p>
          </section>`;
        document.body.appendChild(overlay);
      }
      function finishAccessAtHome() {
        if (!window.SPEKTRUM_OPEN_HOME_AFTER_ACCESS) return;
        if (!Array.isArray(bookData) || !bookData.length) return;
        window.SPEKTRUM_OPEN_HOME_AFTER_ACCESS = false;
        // A shared deep link takes priority over the first-visit Home redirect.
        // This lets new visitors keep the exact lesson or section they opened.
        if (typeof getSpektrumHashRoute === "function" && getSpektrumHashRoute()) return;
        currentChapterId = bookData[0]?.id || currentChapterId;
        selectedQuizChapter = currentChapterId || "k1";
        if (typeof window.switchViewMode === "function") window.switchViewMode("home");
        else switchViewMode("home");
        window.scrollTo({ top: 0, behavior: "auto" });
      }

      function chooseLocalSaving() {
        try { localStorage.setItem(WELCOME_CHOICE_KEY, "local"); } catch (error) {}
        document.getElementById("spektrumWelcomeChoice")?.remove();
        window.SPEKTRUM_OPEN_HOME_AFTER_ACCESS = true;
        showToast("هيتم حفظ تقدمك على المتصفح ده فقط.");
        if (spektrumAppInitialized && window.SPEKTRUM_AUTH_STATE !== "AUTHENTICATED") {
          if (publicContentLoaded) finishAccessAtHome();
          else loadPublicVisitorContent();
        }
      }
      function chooseCloudSaving() {
        try { localStorage.setItem(WELCOME_CHOICE_KEY, "cloud"); } catch (error) {}
        document.getElementById("spektrumWelcomeChoice")?.remove();
        renderLoginPage();
      }
      function openLoginPage() {
        try { if (!localStorage.getItem(WELCOME_CHOICE_KEY)) localStorage.setItem(WELCOME_CHOICE_KEY, "cloud"); } catch (error) {}
        renderLoginPage();
      }
      function renderLoginPage() {
        privacyPolicyReturnToLogin = false;
        const viewport = document.getElementById("contentViewport");
        if (!viewport) return;
        viewport.innerHTML = `
          <section class="max-w-xl mx-auto my-8 book-page rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700">
            <div class="text-center mb-6">
              <div class="w-14 h-14 mx-auto mb-3 rounded-2xl bg-brand-50 dark:bg-slate-900 text-brand-700 dark:text-amber-300 flex items-center justify-center text-2xl"><i class="fa-solid fa-book-open"></i></div>
              <h2 class="text-2xl font-extrabold mb-2">أهلاً بيك في ${SITE_CONFIG.TITLE}</h2>
              <p class="text-sm leading-7 text-slate-500 dark:text-slate-300">منصة تفاعلية لتعلّم اللغة الألمانية، تجمع شرح القواعد والمفردات والحوارات والاختبارات في تجربة واحدة منظمة.</p>
            </div>
            <div class="mb-6 p-4 rounded-2xl bg-brand-50/70 dark:bg-slate-800 border border-brand-100 dark:border-slate-700">
              <div class="text-sm font-extrabold text-brand-800 dark:text-amber-300 mb-2">هتلاقي داخل الموقع</div>
              <div class="grid grid-cols-2 gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>• شرح القواعد</span><span>• أمثلة ومفردات</span>
                <span>• حوارات عملية</span><span>• اختبارات وتقييم</span>
              </div>
              <p class="text-xs leading-6 text-slate-500 dark:text-slate-300 mt-3">سجّل الدخول بحساب Google لفتح المحتوى وحفظ تقدمك ونتائجك ومتابعتها من أي جهاز.</p>
            </div>
            <label class="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer mb-4">
              <input id="privacyConsentCheck" type="checkbox" class="mt-1 w-5 h-5 accent-blue-700" onchange="togglePrivacyConsentButton()">
              <span class="text-sm leading-7 text-slate-700 dark:text-slate-200">قرأت <button type="button" onclick="openPrivacyPolicyFromLogin()" class="font-extrabold text-brand-700 dark:text-amber-400 underline">سياسة الخصوصية</button> وأوافق على معالجة بيانات الحساب والتقدم الدراسي وفقًا لما هو موضح فيها.</span>
            </label>
            <button id="loginWithGoogleBtn" type="button" disabled onclick="submitLoginWithConsent()" class="w-full px-5 py-3 rounded-xl bg-slate-300 text-slate-500 cursor-not-allowed font-extrabold"><i class="fa-brands fa-google ml-1"></i> تسجيل الدخول أو إنشاء حساب باستخدام Google</button>
            <button type="button" onclick="chooseLocalSaving();" class="w-full mt-3 px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-extrabold">الدخول كزائر والحفظ على هذا الجهاز</button>
          </section>`;
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      function togglePrivacyConsentButton() {
        const check = document.getElementById("privacyConsentCheck");
        const button = document.getElementById("loginWithGoogleBtn");
        if (!check || !button) return;
        button.disabled = !check.checked;
        button.className = check.checked
          ? "w-full px-5 py-3 rounded-xl bg-brand-800 hover:bg-brand-700 text-white font-extrabold"
          : "w-full px-5 py-3 rounded-xl bg-slate-300 text-slate-500 cursor-not-allowed font-extrabold";
      }
      function submitLoginWithConsent() {
        const check = document.getElementById("privacyConsentCheck");
        if (!check || !check.checked) { showToast("لازم توافق على سياسة الخصوصية قبل تسجيل الدخول."); return; }
        const consent = { version: "1.0", acceptedAt: new Date().toISOString() };
        try { localStorage.setItem(PRIVACY_CONSENT_KEY, JSON.stringify(consent)); } catch (error) {}
        window.SPEKTRUM_OPEN_HOME_AFTER_ACCESS = true;
        const login = window.CLOUD_SYNC?.login;
        if (typeof login !== "function") {
          showToast("خدمة تسجيل الدخول لسه بتجهز. استنى لحظة وحاول تاني.");
          return;
        }
        login();
      }
      function openPrivacyPolicyFromLogin() { privacyPolicyReturnToLogin = true; renderPrivacyPolicyPage(); }
      function returnFromPrivacyPolicy() {
        if (privacyPolicyReturnToLogin) { privacyPolicyReturnToLogin = false; renderLoginPage(); }
        else renderHomeView();
      }
      window.openLoginPage = openLoginPage;
      window.chooseLocalSaving = chooseLocalSaving;
      window.chooseCloudSaving = chooseCloudSaving;
      window.togglePrivacyConsentButton = togglePrivacyConsentButton;
      window.submitLoginWithConsent = submitLoginWithConsent;
      window.openPrivacyPolicyFromLogin = openPrivacyPolicyFromLogin;
      window.returnFromPrivacyPolicy = returnFromPrivacyPolicy;

      async function loadAuthenticatedAppContent() {
        if (!spektrumAppInitialized || window.SPEKTRUM_AUTH_STATE !== "AUTHENTICATED" || authenticatedContentLoading || authenticatedContentLoaded) return;
        authenticatedContentLoading = true;
        const sidebar = document.getElementById("sidebarNav");
        const search = document.getElementById("globalSearchInput");
        if (sidebar) sidebar.style.display = "";
        if (search && search.parentElement) search.parentElement.style.display = "";
        try {
          const hasCache = hydrateFromCache();
          if (hasCache && bookData.length > 0) {
            currentChapterId = bookData[0].id;
            selectedQuizChapter = bookData[0].id;
            refreshChapterSelectDropdowns();
            restoreNavigationState();
            const cachedContentSnapshot = JSON.stringify({
              bookData,
              quizBank,
              shortcutsBank,
              customChapterHTML,
            });
            loadBookData().then(() => {
              const latestContentSnapshot = JSON.stringify({
                bookData,
                quizBank,
                shortcutsBank,
                customChapterHTML,
              });
              const contentChanged = latestContentSnapshot !== cachedContentSnapshot;
              if (contentChanged && !isEditMode && window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
                refreshChapterSelectDropdowns();
                renderSidebarChapters();

                // Refresh whichever page is currently open (including Shortcuts),
                // while preserving the reader's scroll position and selected view.
                const scroller = document.getElementById("mainContentArea");
                const previousScrollTop = scroller ? scroller.scrollTop : 0;
                const activeView = currentViewMode;
                const preserveLesson = activeView === "book" && !isChapterIndexView;
                switchViewMode(activeView, preserveLesson, true);
                requestAnimationFrame(() => {
                  const refreshedScroller = document.getElementById("mainContentArea");
                  if (refreshedScroller) refreshedScroller.scrollTop = previousScrollTop;
                  saveNavigationState();
                });
              }
            }).catch((error) => {
              console.error("Background content refresh failed; cached content remains available:", error);
            });
          } else {
            // Show the loading skeleton only when there is no usable local cache.
            renderContentSkeleton();
            await loadBookData();
            if (window.SPEKTRUM_AUTH_STATE !== "AUTHENTICATED") return;
            if (bookData.length > 0) {
              currentChapterId = bookData[0].id;
              selectedQuizChapter = bookData[0].id;
            }
            refreshChapterSelectDropdowns();
            restoreNavigationState();
          }
          finishAccessAtHome();
          authenticatedContentLoaded = true;
        } catch (error) {
          console.error("Authenticated content loading failed:", error);
          document.getElementById("contentViewport").innerHTML =
            '<div class="p-8 text-center font-bold text-red-600">تعذر تحميل المحتوى. حاول تحديث الصفحة بعد التأكد من اتصال الإنترنت.</div>';
        } finally {
          authenticatedContentLoading = false;
        }
      }

      window.SPEKTRUM_AUTH_STATE = window.SPEKTRUM_AUTH_STATE || "AUTH_CHECKING";
      window.SPEKTRUM_HANDLE_AUTH_CHANGE = function (isAuthenticated) {
        window.SPEKTRUM_AUTH_STATE = isAuthenticated ? "AUTHENTICATED" : "SIGNED_OUT";
        if (!isAuthenticated) {
          authenticatedContentLoaded = false;
          authenticatedContentLoading = false;
          publicContentLoaded = false;
          publicContentLoading = false;
          const sidebar = document.getElementById("sidebarNav");
          const search = document.getElementById("globalSearchInput");
          if (sidebar) sidebar.style.display = "";
          if (search && search.parentElement) search.parentElement.style.display = "";
          if (spektrumAppInitialized) loadPublicVisitorContent();
          return;
        }
        loadAuthenticatedAppContent();
      };

      function moveAccountActionsIntoSidebar() {
        const target = document.getElementById("sidebarAccountActions");
        if (!target) return;
        ["loginBtn", "userBox", "adminMenuContainer"].forEach((id) => {
          const element = document.getElementById(id);
          if (element && element.parentElement !== target) target.appendChild(element);
        });
      }

var QUIZ_ADMIN_MENU = (function () {
      var LS_ADMIN = SITE_CONFIG.ID + '_ADMINKEY';

      function isAuthorized() {
        try { return Boolean(sessionStorage.getItem(LS_ADMIN)); } catch (e) { return false; }
      }

      function closeAll() {
        ['adminDropdownMenu', 'adminPasscodeBox', 'quizDropdownMenu', 'quizPasscodeBox'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.classList.add('hidden');
        });
      }

      function openMenuOrPass(dropId, passBoxId, errId, inpId, event) {
        if (event) event.stopPropagation();
        var drop = document.getElementById(dropId);
        var passBox = document.getElementById(passBoxId);
        var isOpen = (drop && !drop.classList.contains('hidden')) || (passBox && !passBox.classList.contains('hidden'));
        closeAll();
        if (isOpen) return;
        if (isAuthorized()) {
          if (drop) drop.classList.remove('hidden');
        } else if (passBox) {
          passBox.classList.remove('hidden');
          var err = document.getElementById(errId);
          if (err) err.classList.add('hidden');
          var inp = document.getElementById(inpId);
          if (inp) { inp.value = ''; setTimeout(function () { inp.focus(); }, 50); }
        }
      }

      function verifyWithAbacus(inpId, errId, dropId, okMsg) {
        var inp = document.getElementById(inpId);
        var err = document.getElementById(errId);
        var val = inp ? inp.value.trim() : '';
        if (!val) { if (err) err.classList.remove('hidden'); return; }
        if (err) err.classList.add('hidden');

        var curVal = parseInt((document.getElementById('visitCounterValue').textContent || '0').replace(/,/g, ''), 10) || 0;
        var url = 'https://abacus.jasoncameron.dev/set/' + SITE_CONFIG.COUNTER_NS + '/' + SITE_CONFIG.COUNTER_KEY + '?value=' + curVal;

        fetch(url, { method: 'POST', headers: { 'Authorization': 'Bearer ' + val } })
          .then(function (r) { if (!r.ok) throw new Error(r.status); })
          .then(function () {
            try { sessionStorage.setItem(LS_ADMIN, val); } catch (e) { }
            closeAll();
            var drop = document.getElementById(dropId);
            if (drop) drop.classList.remove('hidden');
            if (typeof showToast === 'function') showToast(okMsg);
          })
          .catch(function () {
            if (err) err.classList.remove('hidden');
          });
      }

      function lockMenu() {
        try { sessionStorage.removeItem(LS_ADMIN); } catch (e) { }
        closeAll();
        if (typeof showToast === 'function') showToast('Bearbeitung gesperrt (Besucher-Modus)');
      }

      document.addEventListener('click', function (e) {
        var c1 = document.getElementById('adminMenuContainer');
        var c2 = document.getElementById('quizAdminMenuContainer');
        if ((!c1 || !c1.contains(e.target)) && (!c2 || !c2.contains(e.target))) closeAll();
      });

      return {
        handlePenClick: function (e) { openMenuOrPass('adminDropdownMenu', 'adminPasscodeBox', 'adminPassError', 'adminPassInput', e); },
        handleQuizMenuClick: function (e) { openMenuOrPass('quizDropdownMenu', 'quizPasscodeBox', 'quizPassError', 'quizPassInput', e); },
        verifyPass: function () { verifyWithAbacus('adminPassInput', 'adminPassError', 'adminDropdownMenu', 'Bearbeitungsmenü aktiviert ✔'); },
        verifyQuizPass: function () { verifyWithAbacus('quizPassInput', 'quizPassError', 'quizDropdownMenu', 'Fragenverwaltung geöffnet ✔'); },
        lockMenu: lockMenu,
        closeAll: closeAll
      };
    })();

      async function initApp() {
        moveAccountActionsIntoSidebar();
        document.title = SITE_CONFIG.TITLE;
        document.getElementById("siteTitle").textContent = SITE_CONFIG.TITLE;
        document.getElementById("siteBadge").textContent = SITE_CONFIG.BADGE;
        document.getElementById("siteLogo").textContent = SITE_CONFIG.LOGO;
        document.getElementById("siteSubtitle").textContent = SITE_CONFIG.SUBTITLE;
        try {
          if (localStorage.getItem(SITE_CONFIG.ID + "_THEME") === "dark") {
            document.documentElement.classList.add("dark");
          }
        } catch (e) {}
                spektrumAppInitialized = true;
        installMixedDirectionObserver();
        if (!window.__spektrumOnlineRefreshBound) {
          window.__spektrumOnlineRefreshBound = true;
          window.addEventListener("online", () => {
            if (!spektrumAppInitialized || currentViewMode === "quiz" || isEditMode) return;
            if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
              authenticatedContentLoaded = false;
              loadAuthenticatedAppContent();
            } else {
              publicContentLoaded = false;
              loadPublicVisitorContent();
            }
          });
        }
        if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
          await loadAuthenticatedAppContent();
        } else {
          await loadPublicVisitorContent();
        }
      }

      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initApp);
      } else {
        initApp();
      }
      (function () {
        const headerEl = document.querySelector("header.no-print");
        const sidebarEl = document.getElementById("sidebarNav");
        const sidebarFooterEl = document.getElementById("sidebarFooter");
        const contentScroller = document.getElementById("mainContentArea");
        if (!headerEl || !contentScroller) return;

        let lastScrollY = contentScroller.scrollTop || 0;
        let ticking = false;
        let navSaveTimer = null;
        let chromeHidden = false;

        // Keep the expanded height synchronized with the actual wrapped header.
        // This prevents max-height from clipping the lower part on mobile/iframe views.
        const headerContent = headerEl.firstElementChild;
        function syncHeaderHeight() {
          // scrollHeight remains the full natural content height even while the
          // header's max-height is collapsed, unlike a clipped visual rectangle.
          const measuredHeight = headerContent
            ? Math.max(
                headerContent.scrollHeight,
                headerContent.getBoundingClientRect().height,
              )
            : headerEl.scrollHeight;
          if (measuredHeight > 0) {
            headerEl.style.setProperty(
              "--header-expanded-height",
              Math.ceil(measuredHeight) + "px",
            );
          }
        }
        syncHeaderHeight();
        if (headerContent && "ResizeObserver" in window) {
          const headerResizeObserver = new ResizeObserver(syncHeaderHeight);
          headerResizeObserver.observe(headerContent);
        }
        window.addEventListener("resize", syncHeaderHeight, { passive: true });
        window.addEventListener("orientationchange", syncHeaderHeight, { passive: true });
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(syncHeaderHeight).catch(() => {});
        }

        function hideChrome() {
          if (chromeHidden) return;
          chromeHidden = true;
          headerEl.classList.add("header-hidden");
          if (sidebarEl) sidebarEl.classList.add("sidebar-shifted");
          if (sidebarFooterEl) sidebarFooterEl.classList.add("sidebar-footer-hidden");
        }

        function showChrome() {
          chromeHidden = false;
          headerEl.classList.remove("header-hidden");
          if (sidebarEl) sidebarEl.classList.remove("sidebar-shifted");
          if (sidebarFooterEl) sidebarFooterEl.classList.remove("sidebar-footer-hidden");
          // Re-measure after the collapsed state is removed so the green bar
          // cannot remain partially clipped after returning to the page.
          syncHeaderHeight();
          window.requestAnimationFrame(syncHeaderHeight);
        }

        function updateChromeOnScroll() {
          const currentY = Math.max(0, contentScroller.scrollTop || 0);
          const maxScrollY = contentScroller.scrollHeight - contentScroller.clientHeight;
          const diff = currentY - lastScrollY;

          // Keep the full chrome visible while the mobile drawer is open.
          // Otherwise a background content scroll can collapse the footer while
          // the student is trying to use the chapter list or PDF controls.
          if (
            sidebarEl &&
            !sidebarEl.classList.contains("-translate-x-full") &&
            !window.matchMedia("(min-width: 1024px)").matches
          ) {
            showChrome();
            lastScrollY = currentY;
            ticking = false;
            return;
          }

          // Desktop mode on phones can switch the CSS viewport to >=1024px.
          // Keep the green header permanently visible in desktop layout so it
          // cannot disappear without an accessible mobile menu/restore control.
          if (window.matchMedia("(min-width: 1024px)").matches) {
            showChrome();
            lastScrollY = currentY;
            ticking = false;
            return;
          }

          // Keep the bar visible on a page with no scroll range. Once hidden,
          // do not let the temporary range change caused by collapsing the header
          // force it to reopen and create a hide/show loop.
          if (currentY <= 20 || (maxScrollY <= 2 && !chromeHidden)) {
            showChrome();
          } else if (diff > 8 && currentY > 80) {
            hideChrome();
          } else if (diff < -3) {
            // Reveal as soon as the user starts moving back toward the top.
            showChrome();
          }

          lastScrollY = currentY;
          ticking = false;
        }

        // If the browser switches between mobile and desktop view, restore
        // the full chrome immediately when entering desktop layout.
        window.addEventListener("resize", function () {
          if (window.matchMedia("(min-width: 1024px)").matches) {
            showChrome();
            lastScrollY = Math.max(0, contentScroller.scrollTop || 0);
          }
        }, { passive: true });

        contentScroller.addEventListener(
          "scroll",
          function () {
            if (!ticking) {
              window.requestAnimationFrame(updateChromeOnScroll);
              ticking = true;
            }
            if (window.SPEKTRUM_AUTH_STATE === "AUTHENTICATED") {
              clearTimeout(navSaveTimer);
              navSaveTimer = setTimeout(saveNavigationState, 250);
            }
          },
          { passive: true },
        );

        // Mobile pull-to-refresh for the app's internal scrolling area.
        // It only activates when the content is already at its very top.
        const pullIndicator = document.createElement("div");
        pullIndicator.textContent = "اسحب للتحديث";
        pullIndicator.setAttribute("aria-live", "polite");
        Object.assign(pullIndicator.style, {
          position: "fixed",
          top: "8px",
          left: "50%",
          zIndex: "100",
          transform: "translate(-50%, -64px)",
          opacity: "0",
          padding: "8px 14px",
          borderRadius: "999px",
          background: "#14532d",
          color: "#ffffff",
          fontSize: "13px",
          fontWeight: "700",
          boxShadow: "0 4px 14px rgba(0,0,0,.2)",
          pointerEvents: "none",
          transition: "transform .12s ease, opacity .12s ease",
        });
        document.body.appendChild(pullIndicator);

        let pullStartY = 0;
        let pullDistance = 0;
        let pullTracking = false;
        const pullThreshold = 105;

        contentScroller.addEventListener("touchstart", function (event) {
          if (
            contentScroller.scrollTop > 1 ||
            event.touches.length !== 1 ||
            (event.target.closest &&
              event.target.closest("input, textarea, select, button, a, [contenteditable='true']"))
          ) {
            pullTracking = false;
            return;
          }
          pullStartY = event.touches[0].clientY;
          pullDistance = 0;
          pullTracking = true;
        }, { passive: true });

        contentScroller.addEventListener("touchmove", function (event) {
          if (!pullTracking || event.touches.length !== 1) return;
          if (contentScroller.scrollTop > 1) {
            pullTracking = false;
            pullIndicator.style.opacity = "0";
            return;
          }
          const deltaY = event.touches[0].clientY - pullStartY;
          if (deltaY <= 0) {
            pullDistance = 0;
            pullIndicator.style.opacity = "0";
            return;
          }
          pullDistance = Math.min(deltaY, 135);
          pullIndicator.textContent = pullDistance >= pullThreshold
            ? "اترك للتحديث"
            : "اسحب للتحديث";
          pullIndicator.style.transform =
            "translate(-50%, " + Math.min(pullDistance - 58, 42) + "px)";
          pullIndicator.style.opacity = String(Math.min(pullDistance / 65, 1));
        }, { passive: true });

        contentScroller.addEventListener("touchend", function () {
          if (!pullTracking) return;
          pullTracking = false;
          const shouldReload = pullDistance >= pullThreshold;
          pullDistance = 0;
          if (shouldReload) {
            pullIndicator.textContent = "جاري التحديث...";
            pullIndicator.style.transform = "translate(-50%, 12px)";
            pullIndicator.style.opacity = "1";
            window.location.reload();
            return;
          }
          pullIndicator.style.opacity = "0";
          pullIndicator.style.transform = "translate(-50%, -64px)";
        }, { passive: true });

        contentScroller.addEventListener("touchcancel", function () {
          pullTracking = false;
          pullDistance = 0;
          pullIndicator.style.opacity = "0";
          pullIndicator.style.transform = "translate(-50%, -64px)";
        }, { passive: true });
      })();