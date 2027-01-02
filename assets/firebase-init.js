      import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
      import {
        getAuth,
        GoogleAuthProvider,
        signInWithPopup,
        signOut,
        deleteUser,
        reauthenticateWithPopup,
        onAuthStateChanged,
        setPersistence,
        browserLocalPersistence,
      } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
      const firebaseConfig = {
        apiKey: "AIzaSyCoRm0rv_jhVD3Ztsi3yPVpZDifL13hNCQ",
        authDomain: "deutsche-spektrum-b1.firebaseapp.com",
        projectId: "deutsche-spektrum-b1",
        storageBucket: "deutsche-spektrum-b1.firebasestorage.app",
        messagingSenderId: "566127443159",
        appId: "1:566127443159:web:78512e7c02a9b4c45f0492",
        measurementId: "G-CDHRTCN68T",
      };
      const app = initializeApp(firebaseConfig);
      const auth = getAuth(app);

      // Central learning analytics: no secrets or exam answers are sent.
      let analyticsPageViewSent = false;
      function getAnalyticsVisitorId() {
        const key = SITE_CONFIG.ID + "_ANALYTICS_VISITOR";
        try {
          let value = localStorage.getItem(key);
          if (!value) {
            value = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "_" + Math.random().toString(36).slice(2));
            localStorage.setItem(key, value);
          }
          return value;
        } catch {
          return "session_" + Date.now().toString(36);
        }
      }
      window.SPEKTRUM_TRACK_ANALYTICS = async (type, metadata = {}, eventUser = user) => {
        try {
          const siteId = String(SITE_CONFIG.ID || "").toLowerCase();
          const project = siteId.startsWith("a1") ? "A1" : siteId.startsWith("a2") ? "A2" : siteId.startsWith("b1") ? "B1" : ""; 
          if (!project) return;
          const payload = {
            project, type, visitorId: getAnalyticsVisitorId(),
            path: location.pathname + location.hash,
            ...(metadata && typeof metadata === "object" ? metadata : {})
          };
          const headers = { "Content-Type": "application/json" };
          if (eventUser) headers.Authorization = "Bearer " + await eventUser.getIdToken();
          await fetch("https://deutsch-admin-center-reda-ae55.vercel.app/api/analytics/events", {
            method: "POST", headers, body: JSON.stringify(payload),
            keepalive: true, credentials: "omit"
          });
        } catch (error) {
          console.debug("Analytics event skipped:", error?.message || "unavailable");
        }
      };
      // Per-tab authenticated session tracking for the central dashboard.
      let analyticsSessionId = null;
      let analyticsSessionUser = null;
      let analyticsHeartbeatTimer = null;
      async function endAnalyticsSession() {
        const sessionId = analyticsSessionId;
        const sessionUser = analyticsSessionUser;
        if (!sessionId || !sessionUser) return;
        analyticsSessionId = null;
        analyticsSessionUser = null;
        if (analyticsHeartbeatTimer) clearInterval(analyticsHeartbeatTimer);
        analyticsHeartbeatTimer = null;
        try { await window.SPEKTRUM_TRACK_ANALYTICS?.("session_end", { sessionId }, sessionUser); }
        catch (_) { /* Best-effort; the server expires stale heartbeats. */ }
      }
      function sendAnalyticsHeartbeat() {
        if (!analyticsSessionId || !analyticsSessionUser || document.visibilityState === "hidden") return;
        void window.SPEKTRUM_TRACK_ANALYTICS?.("session_heartbeat", { sessionId: analyticsSessionId }, analyticsSessionUser);
      }
      function startAnalyticsHeartbeat() {
        if (analyticsHeartbeatTimer) clearInterval(analyticsHeartbeatTimer);
        analyticsHeartbeatTimer = null;
        if (!analyticsSessionId || document.visibilityState === "hidden") return;
        sendAnalyticsHeartbeat();
        analyticsHeartbeatTimer = setInterval(sendAnalyticsHeartbeat, 60_000);
      }
      async function startAnalyticsSession(sessionUser) {
        if (!sessionUser) return;
        if (analyticsSessionId && analyticsSessionUser?.uid === sessionUser.uid) {
          startAnalyticsHeartbeat();
          return;
        }
        await endAnalyticsSession();
        const sessionId = typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : (() => {
              const bytes = new Uint8Array(16);
              crypto.getRandomValues(bytes);
              return "s_" + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
            })();
        analyticsSessionId = sessionId;
        analyticsSessionUser = sessionUser;
        try { sessionStorage.setItem(SITE_CONFIG.ID + "_ANALYTICS_SESSION", sessionId); } catch (_) {}
        await window.SPEKTRUM_TRACK_ANALYTICS?.("session_start", { sessionId }, sessionUser);
        startAnalyticsHeartbeat();
      }
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          if (analyticsHeartbeatTimer) clearInterval(analyticsHeartbeatTimer);
          analyticsHeartbeatTimer = null;
        } else {
          startAnalyticsHeartbeat();
        }
      });
      window.addEventListener("pagehide", () => { void endAnalyticsSession(); });
      window.addEventListener("pageshow", () => {
        if (auth.currentUser && !analyticsSessionId) void startAnalyticsSession(auth.currentUser);
      });

      // Set persistent auth before the user taps the Google button. Awaiting
      // setPersistence inside the click handler can consume mobile user activation
      // and cause the browser/PWA to block the Google popup.
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch (persistenceError) {
        console.warn("Could not set Firebase browser persistence:", persistenceError);
      }
      let db = null;
      let doc, getDoc, setDoc, collection, getDocs, deleteDoc, onSnapshot;
      let firestoreApiPromise = null;

      // Visitors do not need Firestore. Load the cloud database SDK only
      // after Firebase confirms that a student is signed in.
      async function ensureFirestore() {
        if (!firestoreApiPromise) {
          firestoreApiPromise = import("https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js")
            .then((firestore) => {
              ({ doc, getDoc, setDoc, collection, getDocs, deleteDoc, onSnapshot } = firestore);
              db = firestore.getFirestore(app);
              return db;
            })
            .catch((error) => {
              firestoreApiPromise = null;
              throw error;
            });
        }
        return firestoreApiPromise;
      }

      const readStorageKey = (key) => {
        try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; }
        catch (error) { return {}; }
      };
      const hasProgressData = (data) => !!(data && (
        (Array.isArray(data.completedChapters) && data.completedChapters.length) ||
        Object.keys(data.quizResults || {}).length ||
        (Array.isArray(data.bookmarks) && data.bookmarks.length) ||
        (data.lesetexteState && (
          (Array.isArray(data.lesetexteState.completed) && data.lesetexteState.completed.length) ||
          (Array.isArray(data.lesetexteState.bookmarks) && data.lesetexteState.bookmarks.length) ||
          (Array.isArray(data.lesetexteState.sentenceBookmarks) && data.lesetexteState.sentenceBookmarks.length) ||
          Object.keys(data.lesetexteState.attempts || {}).length
        )) ||
        data.lastChapter
      ));
      const progressStamp = (data) => Math.max(
        Number(data?.updatedAt) || 0,
        Number(data?.completedChaptersUpdatedAt) || 0,
        Number(data?.bookmarksUpdatedAt) || 0,
        Number(data?.lastChapterUpdatedAt) || 0,
        Number(data?.lesetexteStateUpdatedAt) || 0,
        Number(data?.lesetexteState?.completedUpdatedAt) || 0,
        ...Object.values(data?.quizResults || {}).map((item) => Number(item?.updatedAt) || 0)
      );
      const progressSummary = (data) => {
        const last = data?.lastChapter;
        const quizCount = Object.keys(data?.quizResults || {}).length;
        return {
          completed: Array.isArray(data?.completedChapters) ? data.completedChapters.length : 0,
          last: last ? (last.title || last.titleDe || last.id || "درس محفوظ") : "لا يوجد",
          quizzes: quizCount
        };
      };
      const formatSyncDate = (stamp) => stamp
        ? new Date(stamp).toLocaleString("ar-EG", { dateStyle:"medium", timeStyle:"short" })
        : "وقت التحديث غير متاح";
      const stableProgressValue = (value) => {
        if (Array.isArray(value)) return value.map(stableProgressValue);
        if (value && typeof value === "object") {
          return Object.keys(value).sort().reduce((result, key) => {
            if (value[key] !== undefined) result[key] = stableProgressValue(value[key]);
            return result;
          }, {});
        }
        return value;
      };
      const progressComparable = (data = {}) => {
        const completedChapters = [...new Set(
          (Array.isArray(data.completedChapters) ? data.completedChapters : []).map(String)
        )].sort();
        const bookmarks = (Array.isArray(data.bookmarks) ? data.bookmarks : [])
          .map(stableProgressValue)
          .sort((a, b) => String(a?.key || JSON.stringify(a)).localeCompare(String(b?.key || JSON.stringify(b))));
        const quizResults = Object.fromEntries(
          Object.entries(data.quizResults || {}).sort(([a], [b]) => a.localeCompare(b))
        );
        return stableProgressValue({
          completedChapters,
          completedChaptersUpdatedAt: Number(data.completedChaptersUpdatedAt) || 0,
          lastChapter: data.lastChapter || null,
          lastChapterUpdatedAt: Number(data.lastChapterUpdatedAt) || 0,
          quizResults,
          quizResultsResetAt: Number(data.quizResultsResetAt) || 0,
          bookmarks,
          bookmarksUpdatedAt: Number(data.bookmarksUpdatedAt) || 0,
          lesetexteState: stableProgressValue(data.lesetexteState || {}),
          lesetexteStateUpdatedAt: Number(data.lesetexteStateUpdatedAt) || 0,
        });
      };
      async function chooseProgressSource(localData, cloudData) {
        const localStamp = progressStamp(localData);
        const cloudStamp = progressStamp(cloudData);
        const localSummary = progressSummary(localData);
        const cloudSummary = progressSummary(cloudData);
        const overlay = document.createElement("div");
        overlay.id = "spektrumSyncConflict";
        overlay.dir = "rtl";
        overlay.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:16px";
        const panel = document.createElement("div");
        panel.style.cssText = "width:min(720px,100%);max-height:90dvh;overflow:auto;background:var(--sp-card,#fff);color:var(--sp-text,inherit);border:1px solid var(--sp-border,#ddd);border-radius:18px;padding:20px;box-shadow:0 24px 80px #0005;font-family:inherit";
        const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char]));
        panel.innerHTML = `
          <h2 style="font-size:19px;font-weight:800;margin:0 0 8px">وجدنا نسختين مختلفتين من تقدمك</h2>
          <p style="margin:0 0 16px;opacity:.78;line-height:1.7">بيانات محفوظة على هذا الجهاز وبيانات مرتبطة بحسابك. اختار النسخة التي تريد اعتمادها. لن نحذف النسخة الأخرى من الجهاز.</p>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
            <section style="border:1px solid var(--sp-border,#ddd);border-radius:12px;padding:13px">
              <b>بيانات هذا الجهاز</b>
              <p style="font-size:12px;opacity:.7;margin:6px 0 10px">آخر تحديث: ${safe(formatSyncDate(localStamp))}</p>
              <div style="line-height:1.9;font-size:14px">الدروس المكتملة: <b>${localSummary.completed}</b><br>آخر درس: <b>${safe(localSummary.last)}</b><br>اختبارات مسجلة: <b>${localSummary.quizzes}</b></div>
              <button type="button" data-sync-choice="local" style="margin-top:12px;width:100%;padding:11px;border-radius:10px;background:#2563eb;color:white;font-weight:700">اعتماد بيانات الجهاز</button>
            </section>
            <section style="border:1px solid var(--sp-border,#ddd);border-radius:12px;padding:13px">
              <b>بيانات حسابك</b>
              <p style="font-size:12px;opacity:.7;margin:6px 0 10px">آخر تحديث: ${safe(formatSyncDate(cloudStamp))}</p>
              <div style="line-height:1.9;font-size:14px">الدروس المكتملة: <b>${cloudSummary.completed}</b><br>آخر درس: <b>${safe(cloudSummary.last)}</b><br>اختبارات مسجلة: <b>${cloudSummary.quizzes}</b></div>
              <button type="button" data-sync-choice="cloud" style="margin-top:12px;width:100%;padding:11px;border-radius:10px;background:#0f766e;color:white;font-weight:700">اعتماد بيانات الحساب</button>
            </section>
          </div>
          <button type="button" data-sync-choice="merge" style="margin-top:12px;width:100%;padding:11px;border-radius:10px;border:1px solid var(--sp-border,#ddd);background:transparent;color:inherit;font-weight:700">دمج البيانات من النسختين</button>
        `;
        overlay.appendChild(panel);
        document.body.appendChild(overlay);
        return await new Promise((resolve) => {
          panel.querySelectorAll("[data-sync-choice]").forEach((button) => {
            button.addEventListener("click", () => {
              const choice = button.dataset.syncChoice;
              overlay.remove();
              resolve(choice);
            }, { once:true });
          });
        });
      }

      const getLSKey = () => window.SPEKTRUM_PROGRESS_STORAGE_KEY || (SITE_CONFIG.ID + "_STUDENT_PROGRESS_GUEST");
      let inFlight = null;
      let user = null,
        ready = false,
        timer = null,
        pending = null,
        saving = false,
        retryDelay = 3000;
      let unsubscribeProgressSnapshot = null;
      let unsubscribeExamAttemptsSnapshot = null;
      let unsubscribeActiveExamsSnapshot = null;

      const $ = (id) => document.getElementById(id);
      const setStatus = (t) => {
        const el = $("syncStatus");
        if (el) el.textContent = t;
      };
      const ref = () => doc(db, "users", user.uid, "data", "progress");

      window.SPEKTRUM_SAVE_EXAM_ATTEMPT = async (attempt) => {
        if (!user || !attempt?.id) return false;
        await ensureFirestore();
        await setDoc(doc(db, "users", user.uid, "examAttempts", String(attempt.id)), { ...attempt, updatedAt: Date.now() }, { merge: true });
        return true;
      };
      window.SPEKTRUM_SAVE_ACTIVE_EXAM = async (attempt) => {
        if (!user || !attempt?.examKey) return false;
        await ensureFirestore();
        const key = encodeURIComponent(String(attempt.examKey));
        await setDoc(doc(db, "users", user.uid, "activeExams", key), { ...attempt, status:"in_progress", updatedAt:Date.now() }, { merge:true });
        return true;
      };
      window.SPEKTRUM_CLEAR_ACTIVE_EXAM = async (examKey) => {
        if (!user || !examKey) return false;
        await ensureFirestore();
        await setDoc(doc(db, "users", user.uid, "activeExams", encodeURIComponent(String(examKey))), { examKey:String(examKey), status:"completed", updatedAt:Date.now() }, { merge:true });
        return true;
      };
      window.SPEKTRUM_SYNC_EXAM_DATA = async () => {
        if (!user) return;
        await ensureFirestore();
        const activeKey = window.SPEKTRUM_EXAM_ACTIVE_STORAGE_KEY;
        const attemptsKey = typeof window.SPEKTRUM_GET_EXAM_ATTEMPTS_STORAGE_KEY === "function"
          ? window.SPEKTRUM_GET_EXAM_ATTEMPTS_STORAGE_KEY()
          : window.SPEKTRUM_EXAM_ATTEMPTS_STORAGE_KEY;
        if (!activeKey || !attemptsKey) return;
        const readObject = (key) => {
          try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (error) { return {}; }
        };
        const localActive = readObject(activeKey);
        const activeSnap = await getDocs(collection(db, "users", user.uid, "activeExams"));
        const cloudActive = {};
        activeSnap.forEach((entry) => {
          const item = entry.data();
          if (item?.examKey) cloudActive[String(item.examKey)] = item;
        });
        const activeMerged = { ...localActive };
        const stamp = (item) => Math.max(Number(item?.updatedAt)||0, Number(item?.savedAt)||0, Number(item?.startedAt)||0);
        const activeKeys = new Set([...Object.keys(localActive), ...Object.keys(cloudActive)]);
        for (const key of activeKeys) {
          const localItem = localActive[key];
          const cloudItem = cloudActive[key];
          if (cloudItem?.status === "in_progress" && (!localItem || stamp(cloudItem) > stamp(localItem))) {
            activeMerged[key] = cloudItem;
          } else if (localItem && localItem.status === "in_progress" && (!cloudItem || stamp(localItem) > stamp(cloudItem))) {
            await setDoc(doc(db, "users", user.uid, "activeExams", encodeURIComponent(String(key))), { ...localItem, examKey:String(key), updatedAt:stamp(localItem) || Date.now() }, { merge:true });
          } else if (cloudItem?.status === "completed" && (!localItem || stamp(cloudItem) >= stamp(localItem))) {
            delete activeMerged[key];
          }
        }
        localStorage.setItem(activeKey, JSON.stringify(activeMerged));

        const localAttempts = readObject(attemptsKey);
        const guestAttemptsKey = typeof window.SPEKTRUM_GET_GUEST_EXAM_ATTEMPTS_KEY === "function" ? window.SPEKTRUM_GET_GUEST_EXAM_ATTEMPTS_KEY() : null;
        const legacyAttemptsKey = typeof window.SPEKTRUM_GET_LEGACY_EXAM_ATTEMPTS_KEY === "function" ? window.SPEKTRUM_GET_LEGACY_EXAM_ATTEMPTS_KEY() : null;
        for (const sourceKey of [guestAttemptsKey, legacyAttemptsKey]) {
          if (!sourceKey || sourceKey === attemptsKey) continue;
          const source = readObject(sourceKey);
          for (const [examKey, list] of Object.entries(source)) {
            if (!Array.isArray(localAttempts[examKey])) localAttempts[examKey] = [];
            const ids = new Set(localAttempts[examKey].map((item) => String(item?.id)));
            for (const item of (Array.isArray(list) ? list : [])) {
              if (item?.id && !ids.has(String(item.id))) {
                localAttempts[examKey].push(item);
                ids.add(String(item.id));
              }
            }
          }
        }
        const cloudAttemptsSnap = await getDocs(collection(db, "users", user.uid, "examAttempts"));
        const attemptsById = new Map();
        cloudAttemptsSnap.forEach((entry) => {
          const item = entry.data();
          if (item?.id) attemptsById.set(String(item.id), item);
        });
        for (const [examKey, list] of Object.entries(localAttempts)) {
          if (!Array.isArray(list)) continue;
          for (const item of list) {
            if (!item?.id) continue;
            const previous = attemptsById.get(String(item.id));
            if (!previous || stamp(item) > stamp(previous)) {
              const cloudItem = { ...item, examKey:String(item.examKey || examKey), updatedAt:stamp(item) || Date.now() };
              await setDoc(doc(db, "users", user.uid, "examAttempts", String(item.id)), cloudItem, { merge:true });
              attemptsById.set(String(item.id), cloudItem);
            }
          }
        }
        const attemptsMerged = {};
        for (const item of attemptsById.values()) {
          const key = String(item.examKey || "unknown");
          if (!Array.isArray(attemptsMerged[key])) attemptsMerged[key] = [];
          attemptsMerged[key].push(item);
        }
        Object.values(attemptsMerged).forEach((list) => list.sort((a,b) => Number(b.finishedAt||b.startedAt||0)-Number(a.finishedAt||a.startedAt||0)));
        localStorage.setItem(attemptsKey, JSON.stringify(attemptsMerged));
      };

      function refreshProgressIfVisible() {
        window.renderSidebarChapters?.();
        if (document.querySelector(".exam-chart-wrap")) window.renderProgressView?.();
      }
      function startCloudListeners(uid, userProgressKey) {
        unsubscribeProgressSnapshot?.();
        unsubscribeExamAttemptsSnapshot?.();
        unsubscribeActiveExamsSnapshot?.();
        const userProgressRef = doc(db, "users", uid, "data", "progress");
        unsubscribeProgressSnapshot = onSnapshot(userProgressRef, (snapshot) => {
          if (!user || user.uid !== uid || !snapshot.exists()) return;
          const cloudData = snapshot.data(), localData = readLocal(), hasPendingLocal = !!pending || saving;
          const next = hasPendingLocal ? { ...cloudData, ...merge(localData, cloudData) } : cloudData;
          if (JSON.stringify(progressComparable(next)) === JSON.stringify(progressComparable(localData))) return;
          try {
            localStorage.setItem(userProgressKey, JSON.stringify(next));
            localStorage.setItem(getLSKey(), JSON.stringify(next));
          } catch (error) { console.error("Could not cache cloud progress update:", error); }
          if (hasPendingLocal) window.CLOUD_SYNC?.push(next);
          refreshProgressIfVisible();
        }, (error) => console.error("Live progress sync failed:", error));
        const attemptsKey = typeof window.SPEKTRUM_GET_EXAM_ATTEMPTS_STORAGE_KEY === "function"
          ? window.SPEKTRUM_GET_EXAM_ATTEMPTS_STORAGE_KEY() : window.SPEKTRUM_EXAM_ATTEMPTS_STORAGE_KEY;
        const activeKey = window.SPEKTRUM_EXAM_ACTIVE_STORAGE_KEY;
        if (attemptsKey) {
          unsubscribeExamAttemptsSnapshot = onSnapshot(collection(db, "users", uid, "examAttempts"), (snapshot) => {
            if (!user || user.uid !== uid) return;
            let local = {};
            try { local = JSON.parse(localStorage.getItem(attemptsKey) || "{}") || {}; } catch (error) {}
            const byId = new Map();
            const stamp = (item) => Math.max(Number(item?.updatedAt)||0, Number(item?.finishedAt)||0, Number(item?.startedAt)||0);
            for (const [examKey, list] of Object.entries(local)) {
              if (!Array.isArray(list)) continue;
              for (const item of list) if (item?.id) byId.set(String(item.id), { ...item, examKey:String(item.examKey || examKey) });
            }
            snapshot.forEach((entry) => {
              const item = entry.data();
              if (!item?.id) return;
              const id = String(item.id), previous = byId.get(id);
              if (!previous || stamp(item) >= stamp(previous)) byId.set(id, item);
            });
            const grouped = {};
            for (const item of byId.values()) {
              const key = String(item.examKey || "unknown");
              if (!Array.isArray(grouped[key])) grouped[key] = [];
              grouped[key].push(item);
            }
            Object.values(grouped).forEach((list) => list.sort((a,b) => Number(b.finishedAt||b.startedAt||0)-Number(a.finishedAt||a.startedAt||0)));
            const nextRaw = JSON.stringify(grouped);
            if (nextRaw !== JSON.stringify(local)) {
              try { localStorage.setItem(attemptsKey, nextRaw); }
              catch (error) { console.error("Could not cache cloud exam history:", error); }
              refreshProgressIfVisible();
            }
          }, (error) => console.error("Live exam-history sync failed:", error));
        }
        if (activeKey) {
          unsubscribeActiveExamsSnapshot = onSnapshot(collection(db, "users", uid, "activeExams"), (snapshot) => {
            if (!user || user.uid !== uid) return;
            let local = {};
            try { local = JSON.parse(localStorage.getItem(activeKey) || "{}") || {}; } catch (error) {}
            const next = { ...local };
            const stamp = (item) => Math.max(Number(item?.updatedAt)||0, Number(item?.savedAt)||0, Number(item?.startedAt)||0);
            snapshot.forEach((entry) => {
              const item = entry.data(), key = String(item?.examKey || entry.id), previous = next[key];
              if (item?.status === "completed") {
                if (!previous || stamp(item) >= stamp(previous)) delete next[key];
              } else if (item?.status === "in_progress" && (!previous || stamp(item) >= stamp(previous))) next[key] = item;
            });
            try { localStorage.setItem(activeKey, JSON.stringify(next)); }
            catch (error) { console.error("Could not cache cloud active exam:", error); }
          }, (error) => console.error("Live active-exam sync failed:", error));
        }
      }

      const readLocal = () => {
        try {
          return JSON.parse(localStorage.getItem(getLSKey()) || "{}");
        } catch (e) {
          return {};
        }
      };
      const arr = (x) => (Array.isArray(x) ? x : []);

      function merge(a = {}, b = {}) {
        const arr = (x) => (Array.isArray(x) ? x : []);
        const time = (x) => Number(x) || 0;

        function mergeSnapshotArray(field, stampField, uniqueByKey = false) {
          const aTime = time(a[stampField]);
          const bTime = time(b[stampField]);
          let values;
          let updatedAt = Math.max(aTime, bTime);

          if (aTime || bTime) {
            values = bTime > aTime ? arr(b[field]) : arr(a[field]);
          } else {
            // Legacy records have no deletion timestamp. Preserve both sides
            // once during the transition; all future edits use timestamped snapshots.
            values = [...arr(a[field]), ...arr(b[field])];
          }

          if (uniqueByKey) {
            const map = new Map();
            values.forEach((item) => {
              if (item && item.key && !map.has(item.key)) map.set(item.key, item);
            });
            values = [...map.values()];
          } else {
            values = [...new Set(values)];
          }

          if (!updatedAt && values.length) updatedAt = Date.now();
          return { values, updatedAt };
        }

        const completed = mergeSnapshotArray(
          "completedChapters",
          "completedChaptersUpdatedAt",
        );
        const bookmarks = mergeSnapshotArray(
          "bookmarks",
          "bookmarksUpdatedAt",
          true,
        );

        const leseA = a.lesetexteState || {};
        const leseB = b.lesetexteState || {};
        const leseACompletedAt = time(leseA.completedUpdatedAt);
        const leseBCompletedAt = time(leseB.completedUpdatedAt);
        const leseCompleted = leseACompletedAt || leseBCompletedAt
          ? (leseBCompletedAt > leseACompletedAt ? arr(leseB.completed) : arr(leseA.completed))
          : [...new Set([...arr(leseA.completed), ...arr(leseB.completed)])];
        const mergeLeseList = (left, right, keyOf) => {
          const map = new Map();
          [...arr(left), ...arr(right)].forEach((item) => { if (item) map.set(keyOf(item), item); });
          return [...map.values()];
        };
        // The newer save list wins, otherwise a removed bookmark returns from the other copy.
        const leseASavedAt = time(leseA.bookmarksUpdatedAt);
        const leseBSavedAt = time(leseB.bookmarksUpdatedAt);
        const leseSaved = leseASavedAt || leseBSavedAt ? (leseBSavedAt > leseASavedAt ? leseB : leseA) : null;
        // ponytail: whole-list last write wins; per-item tombstones if two devices save at once.
        const leseBookmarks = leseSaved ? arr(leseSaved.bookmarks) : mergeLeseList(leseA.bookmarks, leseB.bookmarks, (x) => x.key || (x.topicId + ":" + x.textId));
        const leseSentenceBookmarks = leseSaved ? arr(leseSaved.sentenceBookmarks) : mergeLeseList(leseA.sentenceBookmarks, leseB.sentenceBookmarks, (x) => x.topicId + ":" + x.textId + ":" + x.blockId);
        const leseAttempts = {};
        for (const source of [leseA.attempts || {}, leseB.attempts || {}]) {
          for (const [key, attempts] of Object.entries(source)) {
            leseAttempts[key] = mergeLeseList(leseAttempts[key], attempts, (x) => String(x.createdAt || "") + ":" + String(x.correct) + ":" + String(x.total));
            leseAttempts[key].sort((x, y) => time(x.createdAt) - time(y.createdAt));
          }
        }
        const lesetexteState = {
          completed: leseCompleted,
          completedUpdatedAt: Math.max(leseACompletedAt, leseBCompletedAt),
          bookmarks: leseBookmarks,
          sentenceBookmarks: leseSentenceBookmarks,
          bookmarksUpdatedAt: Math.max(leseASavedAt, leseBSavedAt),
          attempts: leseAttempts,
        };
        const lesetexteStateUpdatedAt = Math.max(time(a.lesetexteStateUpdatedAt), time(b.lesetexteStateUpdatedAt));

        const resetAt = Math.max(
          time(a.quizResultsResetAt),
          time(b.quizResultsResetAt),
        );
        const quiz = {};
        for (const source of [a.quizResults || {}, b.quizResults || {}]) {
          for (const [key, result] of Object.entries(source)) {
            if (resetAt && time(result?.updatedAt) <= resetAt) continue;
            const previous = quiz[key];
            if (!previous) {
              quiz[key] = result;
              continue;
            }
            const newer =
              time(result.updatedAt) > time(previous.updatedAt)
                ? result
                : previous;
            quiz[key] = {
              ...newer,
              bestPercent: Math.max(
                previous.bestPercent || 0,
                result.bestPercent || 0,
              ),
            };
          }
        }

        const aLastTime =
          time(a.lastChapterUpdatedAt) || time(a.lastChapter?.updatedAt);
        const bLastTime =
          time(b.lastChapterUpdatedAt) || time(b.lastChapter?.updatedAt);
        let lastChapter;
        let lastChapterUpdatedAt = Math.max(aLastTime, bLastTime);
        if (aLastTime || bLastTime) {
          lastChapter = bLastTime > aLastTime
            ? (b.lastChapter || null)
            : (a.lastChapter || null);
        } else {
          const la = a.lastChapter;
          const lb = b.lastChapter;
          lastChapter = !la
            ? lb || null
            : !lb
              ? la
              : time(lb.updatedAt) > time(la.updatedAt)
                ? lb
                : la;
          lastChapterUpdatedAt = time(lastChapter?.updatedAt);
        }

        return {
          completedChapters: completed.values,
          completedChaptersUpdatedAt: completed.updatedAt,
          lastChapter,
          lastChapterUpdatedAt,
          quizResults: quiz,
          quizResultsResetAt: resetAt,
          bookmarks: bookmarks.values,
          bookmarksUpdatedAt: bookmarks.updatedAt,
          lesetexteState,
          lesetexteStateUpdatedAt,
        };
      }

      async function flush() {
        if (!user || !ready || !pending) return true;

        if (saving) {
          if (inFlight) await inFlight;
          return pending ? flush() : true;
        }

        if (timer) {
          clearTimeout(timer);
          timer = null;
        }

        const data = pending;
        pending = null;
        saving = true;
        setStatus("جاري الحفظ...");

        inFlight = (async () => {
          try {
            await setDoc(ref(), { ...data, updatedAt: Date.now() }, { merge: true });
            retryDelay = 3000;
            return true;
          } catch (e) {
            console.error(e);
            // Retain the latest full snapshot locally if cloud saving fails.
            if (!pending) pending = data;
            setStatus("⚠ تعذر الحفظ — ستتم إعادة المحاولة تلقائيًا");
            retryDelay = Math.min(retryDelay * 2, 30000);
            return false;
          }
        })();

        const succeeded = await inFlight;
        saving = false;
        inFlight = null;

        if (succeeded) {
          setStatus(pending ? "جاري مزامنة آخر التعديلات..." : "✓ تم الحفظ");
          if (pending && !timer) {
            timer = setTimeout(() => {
              timer = null;
              flush();
            }, 250);
          }
        } else if (!timer) {
          timer = setTimeout(() => {
            timer = null;
            flush();
          }, retryDelay);
        }

        return succeeded;
      }

      async function flushPendingBeforeLogout() {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        while (saving && inFlight) await inFlight;
        while (pending) {
          const succeeded = await flush();
          if (!succeeded) return false;
          while (saving && inFlight) await inFlight;
        }
        return true;
      }

      let profileMenuHome = null;
      let profileMenuAnchor = null;
      function getProfileMenuTrigger() {
        const userBox = document.getElementById("userBox");
        const signedIn = userBox && getComputedStyle(userBox).display !== "none";
        return signedIn
          ? document.getElementById("userPhotoButton")
          : document.getElementById("loginBtn");
      }
      function positionProfileMenu() {
        const menu = document.getElementById("profileDropdownMenu");
        const button = getProfileMenuTrigger();
        if (!menu || !button || menu.classList.contains("hidden")) return;
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const viewportHeight = window.innerHeight;
        const margin = 8;
        const menuWidth = Math.max(1, Math.min(288, viewportWidth - margin * 2));
        menu.style.cssText = "position:fixed;z-index:2147483647;width:" + menuWidth +
          "px;max-width:calc(100vw - 16px);max-height:calc(100dvh - 16px);overflow-x:hidden;overflow-y:auto;left:0;top:0;right:auto;bottom:auto;box-sizing:border-box";
        const rect = button.getBoundingClientRect();
        const menuHeight = Math.min(menu.scrollHeight, Math.max(1, viewportHeight - margin * 2));
        const rightSpace = viewportWidth - rect.right - margin;
        const leftSpace = rect.left - margin;
        let left = rightSpace >= menuWidth + 8 ? rect.right + 8
          : leftSpace >= menuWidth + 8 ? rect.left - menuWidth - 8
          : Math.max(margin, Math.min(rect.left, viewportWidth - menuWidth - margin));
        let top = rect.bottom + 8;
        if (top + menuHeight > viewportHeight - margin) top = rect.top - menuHeight - 8;
        top = Math.max(margin, Math.min(top, viewportHeight - menuHeight - margin));
        left = Math.max(margin, Math.min(left, viewportWidth - menuWidth - margin));
        menu.style.left = left + "px";
        menu.style.top = top + "px";
      }
      window.addEventListener("resize", positionProfileMenu);
      window.addEventListener("scroll", positionProfileMenu, true);
      window.visualViewport?.addEventListener("resize", positionProfileMenu);
      window.visualViewport?.addEventListener("scroll", positionProfileMenu);

      window.toggleProfileMenu = function(event) {
        event?.stopPropagation();
        const menu = document.getElementById("profileDropdownMenu");
        const button = getProfileMenuTrigger();
        if (!menu || !button) return;
        if (!menu.classList.contains("hidden")) { window.closeProfileMenu(); return; }
        profileMenuHome = menu.parentElement;
        profileMenuAnchor = menu.nextSibling;
        document.body.appendChild(menu);
        menu.classList.remove("hidden");
        positionProfileMenu();
        button.setAttribute("aria-expanded", "true");
      };
      window.closeProfileMenu = function() {
        const menu = document.getElementById("profileDropdownMenu");
        const userButton = document.getElementById("userPhotoButton");
        const loginButton = document.getElementById("loginBtn");
        if (menu) {
          menu.classList.add("hidden");
          menu.removeAttribute("style");
          if (profileMenuHome) profileMenuHome.insertBefore(menu, profileMenuAnchor);
        }
        userButton?.setAttribute("aria-expanded", "false");
        loginButton?.setAttribute("aria-expanded", "false");
      };
      document.addEventListener("click", (event) => {
        const menu = document.getElementById("profileDropdownMenu");
        const userButton = document.getElementById("userPhotoButton");
        const loginButton = document.getElementById("loginBtn");
        const clickedTrigger = userButton?.contains(event.target) || loginButton?.contains(event.target);
        if (menu && !menu.contains(event.target) && !clickedTrigger) window.closeProfileMenu();
      });

      const siteFontBaseSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const siteFontScales = {1:"0.70",2:"0.80",3:"0.90",4:"1",5:"1.10",6:"1.20"};
      window.setSiteFontSize = function(level) {
        const chosen = siteFontScales[Number(level)] ? Number(level) : 4;
        try {
          localStorage.setItem("SPEKTRUM_FONT_SIZE", String(chosen));
          localStorage.setItem("SPEKTRUM_FONT_SIZE_VERSION", "2");
        } catch (_) {}
        document.documentElement.style.fontSize = (siteFontBaseSize * Number(siteFontScales[chosen])) + "px";
        document.documentElement.style.setProperty("--sp-font-scale", siteFontScales[chosen]);
        document.querySelectorAll("#profileDropdownMenu [data-font-level]").forEach((button) => {
          const active = Number(button.dataset.fontLevel) === chosen;
          button.classList.toggle("is-active", active);
          button.setAttribute("aria-pressed", String(active));
        });
      };
      (function initSiteFontSize() {
        let level = 4;
        try {
          const storedLevel = Number(localStorage.getItem("SPEKTRUM_FONT_SIZE") || 3);
          if (localStorage.getItem("SPEKTRUM_FONT_SIZE_VERSION") === "2") {
            level = storedLevel;
          } else {
            const legacyLevels = {1:3,2:3,3:4,4:5};
            level = legacyLevels[storedLevel] || 4;
            localStorage.setItem("SPEKTRUM_FONT_SIZE_VERSION", "2");
          }
        } catch (_) {}
        window.setSiteFontSize(level);
      })();

      window.showDeleteAccountConfirm=function(onConfirm){
        let layer=document.getElementById("accountDeleteConfirmLayer");
        if(!layer){layer=document.createElement("div");layer.id="accountDeleteConfirmLayer";layer.className="fixed inset-0 flex items-center justify-center p-4";layer.style.cssText="z-index:2147483647;background:rgba(2,6,23,.68);backdrop-filter:blur(5px);animation:accountConfirmFade .16s ease-out";
          layer.innerHTML='<section role="alertdialog" aria-modal="true" style="width:min(440px,100%);background:var(--bg-card,#fff);color:var(--text-main,#0f172a);border:1px solid var(--border-color,#cbd5e1);border-radius:20px;padding:24px;box-shadow:0 24px 80px rgba(0,0,0,.35);animation:accountConfirmPop .2s cubic-bezier(.2,.8,.2,1)"><div style="font-size:28px;color:#dc2626;text-align:center"><i class="fa-solid fa-triangle-exclamation"></i></div><h2 style="font-size:18px;font-weight:900;text-align:center;margin:10px 0">هل تريد حذف الحساب بالكامل من الموقع؟</h2><p style="font-size:14px;line-height:1.8;text-align:center;margin-bottom:20px">سيتم حذف بياناتك بالكامل وتقدمك وبيانات المزامنة السحابية، ولا يمكن استرجاعها مرة أخرى.</p><div style="display:flex;gap:10px"><button type="button" data-cancel style="flex:1;padding:11px;border-radius:12px;background:#64748b;color:white;font-weight:800">إلغاء</button><button type="button" data-confirm style="flex:1;padding:11px;border-radius:12px;background:#dc2626;color:white;font-weight:900">نعم، احذف الحساب</button></div></section>';
          document.body.appendChild(layer);layer.querySelector("[data-cancel]").onclick=()=>layer.remove();}
        const b=layer.querySelector("[data-confirm]");b.disabled=false;b.textContent="نعم، احذف الحساب";b.onclick=async()=>{b.disabled=true;b.textContent="جارٍ حذف الحساب والبيانات...";try{await onConfirm();layer.remove();}catch(e){b.disabled=false;b.textContent="إعادة المحاولة";if(window.showToast)window.showToast(e?.message||"تعذر حذف الحساب.");}};
      };
      const accountConfirmStyle=document.createElement("style");accountConfirmStyle.textContent="@keyframes accountConfirmFade{from{opacity:0}to{opacity:1}}@keyframes accountConfirmPop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}";document.head.appendChild(accountConfirmStyle);
      let accountHoldTimer = null;
      let accountHoldButton = null;
      let accountHoldAction = null;
      window.startAccountHold = function(action, event) {
        event?.preventDefault();
        if (accountHoldTimer) clearTimeout(accountHoldTimer);
        const button = event?.currentTarget;
        if (!button || button.classList.contains("is-busy")) return;
        accountHoldButton = button;
        accountHoldAction = action;
        button.classList.add("is-holding");
        button.style.setProperty("--hold-duration", action === "delete" ? "2000ms" : "1000ms");
        accountHoldTimer = setTimeout(async () => {
          const target = accountHoldButton;
          const selectedAction = accountHoldAction;
          accountHoldTimer = null;
          if (!target) return;
          target.classList.remove("is-holding");
          target.classList.add("is-busy");
          const label = target.querySelector("span.font-bold");
          const oldLabel = label?.textContent || "";
          if (label) label.textContent = selectedAction === "delete" ? "جارٍ حذف الحساب والبيانات..." : "جارٍ تسجيل الخروج...";
          const icon = target.querySelector("i");
          if (icon) icon.className = "fa-solid fa-circle-notch fa-spin w-5 text-center";
          try {
            if (selectedAction === "delete") {
              window.closeProfileMenu();
              window.showDeleteAccountConfirm(async () => { await window.CLOUD_SYNC?.deleteAccount(); });
              if (label) label.textContent = oldLabel;
              if (icon) icon.className = "fa-solid fa-user-xmark w-5 text-center";
              target.classList.remove("is-busy");
              return;
            } else {
              const ok = await window.CLOUD_SYNC?.logout();
              if (!ok) throw new Error("تعذر تسجيل الخروج. راجع حالة المزامنة وحاول مرة أخرى.");
            }
            window.closeProfileMenu();
          } catch (error) {
            console.error("Account action failed:", error);
            if (typeof window.showToast === "function") window.showToast(error?.message || "تعذر إتمام العملية.");
            if (label) label.textContent = oldLabel;
            if (icon) icon.className = selectedAction === "delete" ? "fa-solid fa-user-xmark w-5 text-center" : "fa-solid fa-right-from-bracket w-5 text-center";
            target.classList.remove("is-busy");
          } finally {
            accountHoldButton = null;
            accountHoldAction = null;
          }
        }, action === "delete" ? 2000 : 1000);
      };
      window.endAccountHold = function() {
        if (!accountHoldTimer) return;
        clearTimeout(accountHoldTimer);
        accountHoldTimer = null;
        accountHoldButton?.classList.remove("is-holding");
        accountHoldButton = null;
        accountHoldAction = null;
      };

      window.CLOUD_SYNC = {
        push(data) {
          if (!user || !ready) return;
          pending = data;
          clearTimeout(timer);
          timer = setTimeout(() => {
            timer = null;
            flush();
          }, 1500);
        },
        async login() {
          if (!localStorage.getItem(SITE_CONFIG.ID + "_PRIVACY_CONSENT")) {
            window.openLoginPage?.();
            return;
          }
          try {
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: "select_account" });
            // Start the popup synchronously from the tap/click before awaiting anything.
            const credential = await signInWithPopup(auth, provider);
            const signedInUser = credential.user || auth.currentUser;
            if (signedInUser) window.SPEKTRUM_TRACK_ANALYTICS?.("login", {}, signedInUser);
          } catch (error) {
            console.error("Google sign-in failed:", error);
            const messages = {
              "auth/popup-blocked": "المتصفح منع نافذة Google. اسمح بالنوافذ المنبثقة للموقع وحاول مرة أخرى.",
              "auth/popup-closed-by-user": "تم إغلاق نافذة Google قبل اكتمال تسجيل الدخول.",
              "auth/unauthorized-domain": "عنوان الموقع غير مضاف إلى النطاقات المسموح بها في Firebase Authentication.",
              "auth/network-request-failed": "تعذر الاتصال بخدمة Google. تحقق من الإنترنت وحاول مرة أخرى.",
              "auth/operation-not-allowed": "تسجيل الدخول باستخدام Google غير مفعّل في إعدادات Firebase لهذا المشروع."
            };
            const message = messages[error?.code] || ("تعذر تسجيل الدخول بحساب Google: " + (error?.code || error?.message || "خطأ غير معروف"));
            setStatus(message);
            window.showToast?.(message);
          }
        },
        async logout() {
          try {
            if (user && ready) {
              const saved = await flushPendingBeforeLogout();
              if (!saved) {
                setStatus("⚠ لم يتم تسجيل الخروج لأن آخر التعديلات لم تُحفظ. تحقق من الاتصال وحاول مرة أخرى.");
                return false;
              }
            }
            await endAnalyticsSession();
            await signOut(auth);
            return true;
          } catch (error) {
            console.error("Logout failed:", error);
            setStatus("تعذر تسجيل الخروج. حاول مرة أخرى.");
            return false;
          }
        },
        async deleteAccount() {
          const account = auth.currentUser;
          if (!account) throw new Error("لا يوجد حساب مسجل حاليًا.");
          if (!navigator.onLine) throw new Error("يلزم الاتصال بالإنترنت لحذف الحساب وبياناته السحابية.");
          if (timer) { clearTimeout(timer); timer = null; }
          if (saving && inFlight) await inFlight;
          if (pending) {
            const saved = await flushPendingBeforeLogout();
            if (!saved) throw new Error("تعذر حفظ آخر التعديلات قبل الحذف. حاول مرة أخرى.");
          }
          await reauthenticateWithPopup(account, new GoogleAuthProvider());
          if (typeof ensureFirestore === "function") await ensureFirestore();
          const uid = account.uid;
          for (const name of ["data", "examAttempts", "activeExams"]) {
            const snapshot = await getDocs(collection(db, "users", uid, name));
            for (const entry of snapshot.docs) await deleteDoc(entry.ref);
          }
          await deleteDoc(doc(db, "users", uid));
          const accountProgressKey = SITE_CONFIG.ID + "_STUDENT_PROGRESS_USER_" + uid;
          const guestProgressKey = SITE_CONFIG.ID + "_STUDENT_PROGRESS_GUEST";
          const accountProgress = readStorageKey(accountProgressKey);
          if (hasProgressData(accountProgress)) {
            const guestProgress = readStorageKey(guestProgressKey);
            const preserved = hasProgressData(guestProgress) ? merge(guestProgress, accountProgress) : accountProgress;
            localStorage.setItem(guestProgressKey, JSON.stringify(preserved));
          }
          localStorage.removeItem(accountProgressKey);
          await deleteUser(account);
          return true;
        },
      };

      // Retry the local/cloud reconciliation when connectivity returns.
      let reconnectSyncRunning = false;
      let reconnectSyncTimer = null;

      async function syncAfterReconnect() {
        if (!user || !ready || !navigator.onLine || reconnectSyncRunning) return;
        if (!db) await ensureFirestore();
        reconnectSyncRunning = true;
        if (reconnectSyncTimer) {
          clearTimeout(reconnectSyncTimer);
          reconnectSyncTimer = null;
        }

        try {
          setStatus("عاد الاتصال — جاري مزامنة التقدّم...");
          const snap = await getDoc(ref());
          const cloudData = snap.exists() ? snap.data() : {};
          const merged = merge(readLocal(), cloudData);

          // Keep the reconciled snapshot locally before attempting cloud write.
          localStorage.setItem(getLSKey(), JSON.stringify(merged));
          pending = merged;

          const saved = await flush();
          try { await window.SPEKTRUM_SYNC_EXAM_DATA?.(); }
          catch (examSyncError) { console.error("Reconnect exam history sync failed:", examSyncError); }
          if (saved) setStatus("✓ تم استكمال المزامنة");
        } catch (error) {
          console.error("Reconnect progress sync failed:", error);
          setStatus("⚠ عاد الاتصال لكن تعذرت المزامنة — ستتم إعادة المحاولة");
          if (navigator.onLine && !reconnectSyncTimer) {
            reconnectSyncTimer = setTimeout(() => {
              reconnectSyncTimer = null;
              syncAfterReconnect();
            }, 5000);
          }
        } finally {
          reconnectSyncRunning = false;
        }
      }

      window.addEventListener("online", syncAfterReconnect);

      onAuthStateChanged(auth, async (u) => {
        unsubscribeProgressSnapshot?.();
        unsubscribeExamAttemptsSnapshot?.();
        unsubscribeActiveExamsSnapshot?.();
        unsubscribeProgressSnapshot = null;
        unsubscribeExamAttemptsSnapshot = null;
        unsubscribeActiveExamsSnapshot = null;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        user = u;
        ready = false;
        if (u) void startAnalyticsSession(u);
        else void endAnalyticsSession();
        if (!analyticsPageViewSent) {
          analyticsPageViewSent = true;
          window.SPEKTRUM_TRACK_ANALYTICS?.("page_view", {}, u || null);
        }
        const guestProgressKey = SITE_CONFIG.ID + "_STUDENT_PROGRESS_GUEST";
        const userProgressKey = u ? SITE_CONFIG.ID + "_STUDENT_PROGRESS_USER_" + u.uid : guestProgressKey;
        const guestProgressData = u ? readStorageKey(guestProgressKey) : {};
        const userProgressData = u ? readStorageKey(userProgressKey) : {};
        window.SPEKTRUM_PROGRESS_STORAGE_KEY = userProgressKey;
        $("loginBtn").style.display = u ? "none" : "";
        $("userBox").style.display = u ? "flex" : "none";
        const profileHeader = $("profileAccountHeader");
        const loginAction = $("profileLoginAction");
        const logoutButton = $("profileLogoutBtn");
        const deleteButton = $("profileDeleteBtn");
        if (profileHeader) profileHeader.classList.toggle("hidden", !u);
        if (loginAction) loginAction.classList.toggle("hidden", !!u);
        if (logoutButton) logoutButton.classList.toggle("hidden", !u);
        if (deleteButton) deleteButton.classList.toggle("hidden", !u);

        if (!u) {
          if (typeof window.SPEKTRUM_HANDLE_AUTH_CHANGE === "function") {
            window.SPEKTRUM_HANDLE_AUTH_CHANGE(false);
          }
          setStatus("");
          return;
        }

        $("userPhoto").src = u.photoURL || "";
        const profileName = $("profileDisplayName");
        const profileEmail = $("profileEmail");
        if (profileName) profileName.textContent = u.displayName || "حساب Google";
        if (profileEmail) profileEmail.textContent = u.email || "";
        const profileEditButton = $("editModeBtn");
        if (profileEditButton) profileEditButton.style.display = sessionStorage.getItem(SITE_CONFIG.ID + "_ADMINKEY") ? "" : "none";

        // Load the reconciled local/cloud snapshot before initializing authenticated content.

        try {
          await ensureFirestore();
          setStatus("جاري المزامنة...");
          const snap = await getDoc(ref());
          const cloudData = snap.exists() ? snap.data() : {};
          const localData = hasProgressData(userProgressData)
            ? userProgressData
            : guestProgressData;
          let merged;
          const localMeaningful = hasProgressData(localData);
          const cloudMeaningful = hasProgressData(cloudData);
          // Compare only student progress fields. Firestore metadata such as
          // privacyConsent/updatedAt must not trigger a false conflict on every reload.
          const hasConflict = localMeaningful && cloudMeaningful &&
            progressStamp(localData) >= progressStamp(cloudData) &&
            JSON.stringify(progressComparable(localData)) !== JSON.stringify(progressComparable(cloudData));
          if (hasConflict) {
            const choice = await chooseProgressSource(localData, cloudData);
            merged = choice === "local" ? localData : choice === "cloud" ? cloudData : merge(localData, cloudData);
          } else {
            merged = localMeaningful ? merge(localData, cloudData) : cloudData;
          }
          merged = { ...merged, updatedAt: Date.now() };
          // Keep the guest copy as a recoverable backup; never clear it on sign-in.
          localStorage.setItem(userProgressKey, JSON.stringify(merged));
          localStorage.setItem(getLSKey(), JSON.stringify(merged));
          let privacyConsent = null;
          try { privacyConsent = JSON.parse(localStorage.getItem(SITE_CONFIG.ID + "_PRIVACY_CONSENT") || "null"); } catch (error) {}
          await setDoc(ref(), {
            ...merged,
            ...(privacyConsent ? { privacyConsent } : {}),
            updatedAt: Date.now(),
          });
          try {
            await window.SPEKTRUM_SYNC_EXAM_DATA?.();
          } catch (examSyncError) {
            console.error("Exam data cloud sync failed; keeping local history:", examSyncError);
          }
          ready = true;
          startCloudListeners(u.uid, userProgressKey);
          renderSidebarChapters();

          // The authenticated app has already rendered from local cache.
          // Avoid rebuilding the whole page after cloud sync; refresh only
          // the progress screen if it is currently open.
          if (currentViewMode === "progress") {
            const progressScroller = document.getElementById("mainContentArea");
            const previousProgressScroll = progressScroller ? progressScroller.scrollTop : 0;
            const previousWindowScroll = window.scrollY;
            renderProgressView();
            requestAnimationFrame(() => {
              const refreshedScroller = document.getElementById("mainContentArea");
              if (refreshedScroller) refreshedScroller.scrollTop = previousProgressScroll;
              window.scrollTo(0, previousWindowScroll);
            });
          }

          setStatus("✓ متزامن");
        } catch (e) {
          // A Firestore/network failure must not turn a valid Firebase session
          // into a signed-out state or clear the locally cached app content.
          console.error("Progress cloud sync failed; keeping authenticated local session:", e);
          // If the cloud is unavailable, keep the guest snapshot available under the signed-in cache too.
          if (hasProgressData(guestProgressData) && !hasProgressData(userProgressData)) {
            try { localStorage.setItem(userProgressKey, JSON.stringify(guestProgressData)); } catch (storageError) {}
          }
          ready = !!db;
          if (db) startCloudListeners(u.uid, userProgressKey);
          setStatus("⚠ تعذر مزامنة التقدّم — النسخة المحلية متاحة");
        }
        if (typeof window.SPEKTRUM_HANDLE_AUTH_CHANGE === "function") {
          window.SPEKTRUM_HANDLE_AUTH_CHANGE(true);
        }
      });