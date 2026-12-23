# Data Architecture and Offline Delivery — Approved Decisions

Date: 2026-12-23  
Implementation branch: `V8-audit` only  
Applies to: A1, A2, B1

## 1. Exam models

### Models 1–5
- Every question belongs to exactly one lesson. There is no general/unassigned question bank.
- Each model is comprehensive and receives a per-lesson quota derived dynamically from that lesson's available question count.
- Split each lesson's questions into five disjoint model buckets as evenly as mathematically possible: each lesson contributes `floor(questionCount / 5)` to every model, with its remainder assigned across models using a rotating offset so the same model does not always receive every extra question.
- Do not duplicate questions to make a quota appear complete. If a lesson has fewer than five questions, some models necessarily receive no question from that lesson; surface that shortage in Admin/diagnostics rather than silently substituting questions from another lesson.
- Recalculate the distribution whenever lessons or their questions are added, edited, deleted, or reordered. Preserve stable question identity across reorder/edit operations.

### Model 6
- Student may select one or more lessons.
- Student selects the exam length: 10, 20, 30, 40, 50, 60, or 70 questions; hard maximum is 70.
- Only questions from selected lessons may be used.
- Allocate the requested count as evenly as possible across selected lessons, respecting each lesson's available capacity. If one selected lesson cannot meet its share, redistribute only within the other selected lessons.
- If the combined selected lessons do not contain the requested number, do not fabricate or duplicate questions: explain the maximum available count and offer only feasible 10-question increments.
- Shuffle the assembled question sequence while retaining answer, explanation, lesson ID, and stable question identity.

### Admin
- Keep the existing Admin Page as the sole editor.
- All lesson selectors and slot choices must be generated from the central lesson index, never hard-coded to k1–k12.
- Creating a lesson creates its content file, question file, and index metadata record in one logical Git commit. Editing index-visible metadata updates the index; reorder updates index order; deleting a lesson removes its files and index entry after relationship checks.
- Preserve all existing import/edit/delete flows, dictionary and shortcut relationships, Lesetexte management, local drafts, and explicit GitHub save/branch guard.

## 2. Content storage and loading

- Central lightweight lesson index is the source of truth for lesson identity, display metadata, order, and file references.
- Each lesson has an independent content JSON and independent question JSON.
- Runtime may temporarily rebuild the existing in-memory `bookData` and `quizBank` adapters so current renderers and quizzes continue to work during migration.
- Do not migrate or alter B1 test fixture content as part of architecture work.
- Keep dictionary and shortcuts as shared datasets with relationship-aware lesson/rule links; do not delete shared entries when removing one lesson link.
- Lesetexte stays independent from lessons unless an explicit relationship is later approved.

## 3. Offline and background download

### Storage layers
- Cache Storage: app shell, versioned static assets, and cacheable network responses.
- IndexedDB: lesson records, question banks, dictionary, shortcuts, Redemittel, dialogues, Lesetexte, and other structured learning data.
- LocalStorage: small preferences and lightweight UI state only; not the primary store for the full learning corpus.

### Priority policy
1. On first open from a normal browser URL or installed PWA, load the app shell and the currently requested page's required data first.
2. If a lesson or grammar rule is opened, its owning lesson content and question data have highest priority and must be ready before background prefetch proceeds.
3. After the active view is usable, prefetch all remaining level content gradually: every lesson and question bank, dictionary, shortcuts, Redemittel, dialogues, Lesetexte, and all other learning datasets referenced by the index/config.
4. Use bounded concurrency (initial target: one background data request at a time), idle scheduling, and pause/throttle while the user is actively interacting or the connection is constrained. Active-view requests must pre-empt background work.
5. Persist download progress and resume on the next visit if the browser closes or the device goes offline. Do not rely on a service worker remaining alive after the page closes.
6. The installed PWA follows the same first-launch sequence: app shell is available first, then full content download starts automatically in the background. Do not make the service-worker install event fetch the entire corpus, because a large/failed corpus download must not prevent app installation.
7. Online refresh fetches only changed files using manifest/version metadata. Keep the last known-good local snapshot until the replacement dataset is fully fetched and validated; never replace a working snapshot with a partial one.

### Storage resilience and user experience
- Check available storage with the Storage API where supported; request persistent storage when appropriate, but handle denial/quota limits gracefully.
- Do not claim offline readiness for content that has not completed local storage.
- Provide a compact download state (not intrusive): pending/downloading/ready/paused/needs-space/failed, plus progress if reliably measurable.
- If storage is insufficient or browser policy evicts data, retain app-shell availability and clearly identify which content is not available offline.
- Never let background prefetch compete with active lesson rendering or block navigation.

## 4. Migration and validation gates

- Implement and validate schema + migration tooling before switching runtime reads.
- Keep a reversible legacy-data snapshot and versioned migration marker.
- Fetch and validate the index first; validate every referenced lesson/question file and ID before swapping the active in-memory snapshot.
- Use bounded parallelism for the active view; background corpus prefetch remains low priority.
- Test cold online open, active-lesson priority, complete background download, interrupted/resumed download, warm offline open, PWA first launch, storage quota/eviction, changed-file refresh, partial-download failure, and rollback to the legacy snapshot.
- Test Admin create/edit/reorder/delete/import and all six exam models on A1/A2/B1.
- Keep B1 fixture files byte-for-byte unchanged unless a separate explicit content task requests otherwise.
- No merge, deployment, or changes to `main` without separate explicit approval.

## 5. First implementation order

1. Finalize the manifest/lesson/question schema and migration/rollback format.
2. Audit A1's unreferenced Lesetexte topic files and prove they have no consumers before deletion.
3. Implement the data loader and IndexedDB snapshot adapter behind a compatibility layer.
4. Implement priority-first background prefetch and resumable download queue.
5. Migrate exam distribution and Model 6 selection.
6. Rewire the existing Admin CRUD/GitHub batch writer to the manifest and per-lesson files.
7. Run runtime regression and offline acceptance tests before considering the migration complete.


## Implementation progress — 2026-12-23

Per-lesson data files and the ordered manifest have now been generated from the legacy aggregates. The existing Admin GitHub save path mirrors its current in-memory lesson and question state into the new manifest and per-lesson files in the same batch commit, while retaining legacy writes during migration. A new IndexedDB background downloader prioritizes the active lesson/questions and then downloads the remaining content sequentially; Service Worker caching supports ordinary browser and installed-PWA offline use. Runtime rendering still uses the legacy aggregate loader at this stage; manifest-first runtime reads and browser/offline acceptance tests remain required before migration is considered complete. B1's temporary k1 fixture data was preserved.
