# V8-audit Progress Log

## 2026-12-23 — Initial setup, baseline, source audit, first safe fixes

### Branch setup
- Created `V8-audit` from `main` in:
  - `Mohammed-reda02/spektrum-deutsch-a1`
  - `Mohammed-reda02/spektrum-deutsch-a2`
  - `Mohammed-reda02/deutsch-spektrum-b1`
- Verified each branch is exactly at the `main` base before audit commits.
- Verified the branch did not already exist before creation.
- Current comparison after audit commits: each branch is 4 commits ahead of `main`, 0 behind.
- No merge to `main`.

### Saved project documents
- `PLAN.md` — overall scope, safeguards, work phases, acceptance criteria.
- `BASELINE-2026-12-23.md` — initial six-case PageSpeed baseline and caveats.
- `SOURCE-AUDIT-2026-12-23.md` — source findings and implementation constraints.

### Initial PageSpeed baseline
- A1 Performance: Mobile 83 / Desktop 94.
- A2 Performance: Mobile 84 / Desktop 94.
- B1 Performance: Mobile 86 / Desktop category scores not captured; desktop lab metrics were FCP 522 ms, LCP 1,208 ms, Speed Index 1,001 ms, TBT 0 ms, CLS 0.06.
- Captured Accessibility: 95–100; Best Practices: 96 (B1 Mobile 96); SEO: 90.
- CrUX field data unavailable for all six reports.
- Largest recurring performance opportunities: render-blocking CSS, unused JS, unused CSS, and font loading.

### Source audit
- Confirmed the head stylesheet chain includes Google Fonts, Font Awesome CDN, Tailwind output, site redesign CSS, page shell, navigation, and level-specific CSS.
- Confirmed A1 lacked the three preconnect hints already present in A2/B1.
- Confirmed the A1 classic script tags have inconsistent defer usage compared with A2/B1; `lesetexte.js` is non-deferred in all three. Do not change script order without dependency tracing.
- Confirmed large shared candidate assets: `app-core.js` (~273–276 KB), `visit-counter.js` (~136 KB), `spektrum-redesign.css` (~276–316 KB), and `navigation.css` (~67–72 KB).
- Confirmed Firebase Auth/Firestore, analytics, dictionary fetches, and PWA update/offline logic are present and must be preserved.
- Confirmed the HTML head lacked meta descriptions in all three levels.

### Implemented (source change)
- Added accurate level-specific `meta name="description"` values to A1, A2, and B1.
- Added the existing A2/B1 preconnect pattern to A1 for Google Fonts, Google Fonts static assets, and cdnjs.
- No JS, CSS, Firebase, service worker, content, or feature behavior changed in this batch.
- Verified all three branch HTML files contain the intended meta description and all three preconnects.

### Commits
- A1: `407a5c8f38cefbb75049fbf2c4da05cd0efbe3dc` — SEO description + preconnects.
- A2: `b0e1d5c28f04dadc69517fa28eafeee7bcc825a1` — SEO description.
- B1: `c7f88b37cdce08a30561c2dd28c8247da7d4460b` — SEO description.

### Deployment boundary
- Checked Vercel deployment history for branch `V8-audit` across all three projects; no deployment was listed at the time of the check.
- No production deployment, merge, or production-site modification was initiated.

### Next actions
1. Inspect the exact Lighthouse diagnostics/console issues behind Best Practices 95–96.
2. Trace app initialization and global dependencies before deciding whether additional scripts can be deferred or loaded on demand.
3. Inspect CSS usage and the Tailwind build pipeline before splitting, minifying, or removing styles.
4. Evaluate safe non-blocking/local delivery for Font Awesome and Google Fonts, preserving icon rendering and typography.
5. Build and functionally validate each batch before the six-run PageSpeed re-test.

### CI / build validation
- Found that the Tailwind workflow originally excluded `V8-audit`; it only ran for `mobile-performance` and `v8-redemittel-edition`.
- Added `V8-audit` to the branch filter in all three repositories so this audit branch receives the existing JavaScript syntax checks and Tailwind build.
- GitHub Actions completed successfully in A1, A2, and B1:
  - JavaScript syntax validation: success.
  - Tailwind CSS compilation: success.
  - Generated CSS commit step: success.
- The workflow regenerated `assets/tailwind.generated.css` in all three repos. Its source size is 61 bytes smaller than the `main` version in each repo (A1 50,661 → 50,600; A2 51,277 → 51,216; B1 51,270 → 51,209). This small generated-file delta is recorded, not claimed as a meaningful performance improvement.
- After the workflow commits, each `V8-audit` branch is 7 commits ahead of `main`, 0 behind.

### Deployment check
- Re-checked Vercel deployment history for `V8-audit` after the CI runs; no Vercel deployment was listed for the branch.


## 2026-12-23 — B1 Desktop baseline completed

- Ran a dedicated Google PageSpeed Insights Desktop analysis for the deployed B1 URL: `https://deutsch-spektrum-b1.vercel.app/`.
- Lighthouse 13.9.0 results: Performance 94, Accessibility 96, Best Practices 96, SEO 90.
- Lab metrics: FCP 0.5 s, LCP 1.5 s, Speed Index 1.1 s, TBT 80 ms, CLS 0.017.
- Total network payload: 1,311 KiB. CrUX field data remains unavailable.
- Captured opportunities: render-blocking CSS (260 ms estimated), font-display (40 ms), unused JS (110 KiB), unused CSS (53 KiB), JS minification (50 KiB), CSS minification (10 KiB), plus forced reflow, 3 long tasks, and 3 non-composited animations.
- Accessibility diagnostics: one contrast issue and 10 manual-review items. Best Practices diagnostics include console errors and CSP/security-header checks. SEO again flags missing meta description on the currently deployed response.
- Updated `BASELINE-2026-12-23.md` with the completed B1 Desktop row and detailed follow-up. The meta-description finding is expected because the production deployment has not received the unmerged `V8-audit` source fix.
- No source code or deployed site was changed by this measurement. No merge or deployment performed.
- Next: inspect the B1-specific desktop opportunities and console/security diagnostics alongside source dependencies before making any loading changes.


## 2026-12-23 — Controlled script scheduling batch

- Traced the dependency boundary between `app-core.js`, `lesetexte.js`, `visit-counter.js`, Firebase module initialization, navigation scripts, and the inline PWA registration.
- Confirmed Lesetexte exposes its global API before DOMContentLoaded and accesses `PROGRESS_APP` when its user-facing functions run. The script's existing document position after `app-core.js` and translation controls was preserved.
- Added `defer` to `assets/lesetexte.js` in A1/A2/B1.
- A1 also now defers `app-core.js`, `visit-counter.js`, `spektrum-redesign.js`, `student-navigation.js`, and `a1-motion-fixes.js`, matching the existing A2/B1 pattern without reordering any script tags.
- Kept synchronous head `site-config.js` and all Firebase, analytics, dictionary, PWA, admin, navigation, and print code unchanged.
- No CSS loading-mode changes were made: external Google Fonts and Font Awesome remain render-blocking pending a safe strategy that avoids FOUC/icon flash and CLS.
- This change addresses parser-blocking execution, not bundle size; no PageSpeed improvement is claimed until measured.
- GitHub Actions validation was triggered by these commits. Browser verification requires a preview; no Vercel deployment, merge, or production change was performed.


### CI verification for script scheduling batch
- GitHub Actions workflow completed successfully for the index/script scheduling change.
- Run: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51343939130
- Tested commit: `d8f3ddd7073779cf23f9488187a1971bc5888fe2`
- Outcome: JavaScript syntax checks and Tailwind CSS build passed. This validates build/syntax only; browser behavior and performance remain unverified until a preview is available.


## 2026-12-23 — Second-stage JavaScript payload audit

- Re-inspected the external script order and the largest classic scripts in A1/A2/B1. The `defer` change affects scheduling, not download size or parsing cost.
- Confirmed `app-core.js` remains a broad application runtime (book data, navigation/state restoration, rendering, search, quizzes, print, dictionary/shortcuts, and history). Splitting it safely requires a dependency map and browser regression tests; no split was attempted.
- Confirmed `visit-counter.js` is not just a counter: it includes owner/admin CRUD and import flows plus public/authenticated app initialization and online refresh. Deferring the whole file or loading it only on an admin click would risk core startup and admin behavior; no such change was made.
- Added a build-only Terser comparison stage for the existing classic external scripts. It writes separate `.min.js` artifacts, validates their syntax, and leaves the original source files untouched. The HTML does not reference these artifacts yet, so this stage does not change runtime behavior.
- `firebase-init.js` remains a module and is excluded from this first comparison pass.
- The generated copies are for size comparison only. No performance improvement is claimed until their sizes are measured and the served versions are later verified in an approved preview.
- No merge, deployment, production change, or browser automation was performed.


### Minification workflow correction
- The first workflow attempt exposed a shell line-continuation escaping error in the generated loop before any minification or application build step ran.
- Corrected the YAML shell block to use single line-continuation characters and pushed the fix to `V8-audit`.
- The corrected CI run is being checked separately; no generated minified files have been switched into the live HTML.


### Minification comparison results
- Corrected the workflow's shell continuation and generated-asset commit checks. The final audit run completed successfully: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51350015924
- Original JavaScript syntax checks, minified-copy syntax checks, and Tailwind CSS compilation all passed.
- Across the 11 classic external scripts compared: 640,874 raw UTF-8 bytes original versus 426,019 bytes minified; 214,855 bytes saved (33.5%). These are source asset bytes before HTTP compression, not measured transfer savings.
- The minified files remain comparison artifacts only. index.html still points to the original scripts, so this experiment has not changed what the sites serve.
- No browser regression test or PageSpeed re-measurement was possible because Preview access remained behind Vercel SSO. No merge or production deployment.


### CSS minification comparison results
- Added a controlled Clean-CSS comparison stage for local stylesheets; final CI run succeeded: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51351098664
- CSS source totals: 430,178 raw UTF-8 bytes original → 343,961 bytes minified; 86,217 bytes saved (20.0%).
- Combined with the 11-script JavaScript comparison, raw source savings are approximately 301,072 bytes for this site. These are pre-compression source bytes, not measured network-transfer savings.
- B1 includes its additional b1-theme.css stylesheet in the comparison.
- The generated minified CSS/JS copies remain unreferenced by index.html. No runtime change or PageSpeed gain is claimed. Browser QA remains blocked by Vercel SSO; no merge or production deployment.
- Before switching any references, the matching sw.js APP_SHELL entries and CACHE_NAME must also be updated so offline installation and update behavior remain correct.


### Minified assets activated on V8-audit
- Updated index.html to serve 11 minified classic JavaScript files and 6 minified local stylesheets. The synchronous site-config.js, Firebase module, and already-minified Tailwind output retain their existing handling.
- Updated sw.js APP_SHELL to use the exact new asset URLs and incremented the cache version to v28. Static verification found no local script/stylesheet URL missing from APP_SHELL.
- Final CI run passed: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51351570810 (source JS checks, minified JS syntax checks, CSS minification, and Tailwind compilation).
- Relevant commits: index.html d0810b767001f481e860c0d12baba184d68f028a; sw.js b8601dad71b4db9b68a834e08613b9a053ce0ed2.
- Browser functional checks and fresh PageSpeed measurements are still pending because Vercel Preview access is behind SSO. No merge, production deployment, or production-site change.


### Final source/worker validation and branch boundary
- Added sw.js to the CI trigger paths and node --check sw.js to the JavaScript syntax validation step.
- Final CI run passed, including service-worker syntax, original/minified JavaScript syntax, minification generation, and Tailwind compilation: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51351898571
- Compared V8-audit with main: branch is 35 commits ahead and 0 behind. All intended changes remain confined to V8-audit; main was not modified and no merge was performed.
- Remaining acceptance gate: browser smoke tests for startup, login/auth, navigation, dictionary, Lesetexte, print, admin editing, and online/offline/update flows, followed by six PageSpeed re-measurements. Preview access is still blocked by Vercel SSO, so no score improvement is claimed.


## 2026-12-23 — Follow-up render-blocking CSS and font audit

- Re-inspected the current V8-audit HTML after minified assets were activated. Google Fonts is requested with `display=swap`; the three preconnects (Google Fonts, Google static font host, and cdnjs) are present across A1/A2/B1. No duplicate preconnect or missing font-display hint was found.
- The Google Fonts request currently includes ADLaM Display, Cairo (400/600/700/800), and Inter (400/500/600/700/800). ADLaM Display is referenced by the site's CSS, so removing it without a complete font-usage replacement would change the intended typography.
- Font Awesome 6.5.1 is still loaded as the full external `all.min.css` stylesheet and remains a render-blocking candidate. Initial HTML contains multiple Font Awesome icon classes; dynamically generated/admin content may use more. Do not replace it with a narrow subset until the full runtime icon inventory and a safe fallback are verified.
- Local CSS remains in the critical stylesheet chain (Tailwind output, page shell, redesign, level-specific motion/theme, navigation, reveal-on-scroll). Minification reduces bytes but does not remove render blocking.
- Initial HTML contains only the account-photo `img` element; no large hero/content image was found in the initial document markup. The account image has explicit 40x40 dimensions and async decoding. Image optimization is therefore not the first mobile bottleneck visible from the initial HTML.
- No CSS loading-mode change was made. Making the stylesheets asynchronous without browser coverage risks FOUC, icon flash, and CLS. No PageSpeed improvement is claimed from this read-only audit.
- Next: inspect the full dynamic icon/font usage and the exact CSS unused-byte evidence; then choose a reversible, testable critical-style/font strategy. Browser regression and six PageSpeed re-runs remain blocked until an approved, accessible preview/testing route exists. TinyFish/browser-login automation is not part of this project path.


## 2026-12-23 — Font Awesome CSS subset implementation

- Audited the initial HTML, all external JavaScript bundles, Firebase initialization, and the available A1 content JSON files for Font Awesome classes. The inventory includes the dynamic Firebase loading indicator (`fa-circle-notch fa-spin`), regular bookmark, brand icons, and the solid icons used by the app/admin/navigation/Lesetexte flows.
- Replaced the full Font Awesome 6.5.1 CDN CSS (≈102,641 raw bytes) with a local 3,899-byte subset stylesheet containing 71 valid icon mappings plus the required spin animation and reduced-motion behavior. This is a 96.2% reduction in stylesheet source bytes; it is not a measured network-transfer or PageSpeed gain. The three WOFF2 font files remain on the same cdnjs host and use `font-display:swap`.
- One existing class, `fa-layer-plus`, is not provided by the official Font Awesome Free 6.5.1 stylesheet, so it was not included; it was already unsupported by the previous full CDN CSS and was not changed as part of this performance batch.
- Replaced the external `all.min.css` reference in `index.html` with `assets/fontawesome-subset.min.css?v=20261223-fa-subset-r1` in all three sites.
- Added the subset stylesheet to each service-worker APP_SHELL and incremented the cache version (A1 v29, A2 v30, B1 v29). Verified each index uses the local file, no longer requests the full Font Awesome CSS, and the exact file is included in APP_SHELL.
- Updated the GitHub Actions workflow in all three repositories so changes to this subset trigger CI and Clean-CSS validates the subset stylesheet.
- CI passed for all three sites, including JS syntax, minified JS generation/validation, CSS minification, Font Awesome subset CSS validation, Tailwind compilation, and generated-asset commit step:
  - A1: https://github.com/Mohammed-reda02/spektrum-deutsch-a1/actions/runs/51353974575
  - A2: https://github.com/Mohammed-reda02/spektrum-deutsch-a2/actions/runs/51353991574
  - B1: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51354000299
- No browser rendering test or PageSpeed re-measurement was possible because the Vercel Preview access wall remains in place. No merge or deployment was performed.
- Branch comparison after this batch: A1 39 ahead / 0 behind; A2 38 ahead / 0 behind; B1 42 ahead / 0 behind relative to `main`.


## 2026-12-23 — Final unused-JavaScript dependency check

- Re-traced the largest scripts before attempting any further deferral. `app-core.js` owns the main router, lesson/quiz/progress rendering, printing, and GitHub content synchronization; it is core startup code and is not a safe lazy-load candidate as a whole.
- `dictionary-data.js` creates the global `SPEKTRUM_DICTIONARY`; `dictionary-manager.js` immediately consumes that global, merges local additions, and exposes methods used by app-core during remote dictionary synchronization and Admin CRUD. Their current order is intentional; deferring either one alone would create startup/data-sync regressions.
- `visit-counter.js` includes owner/admin CRUD, content import, authenticated startup, and online refresh in addition to the counter. It is not safe to defer based on its filename.
- `lesetexte.js` does more than render the reading page: its DOM-ready hook installs the Lesetexte Admin pane and wraps the existing Admin add-content handlers. Removing it from initial loading without first redesigning the Admin hook lifecycle would break content management. It also already fetches its topic JSON on demand.
- No further JavaScript lazy-loading or feature splitting was made in this phase. This is an intentional safety decision, not an indication that the unused-JS opportunity is fully resolved. A deeper modularization can be handled as a separate architecture phase later, after the current PageSpeed work and its browser regression tests.
- The existing minified assets and deferred loading remain in place; Firebase, Admin, dictionary, lesson, quiz, print, translation, and PWA behavior were not altered by this dependency review.


## 2026-12-23 — Local Lighthouse branch comparison

- Added `.github/workflows/pagespeed-audit.yml` on `V8-audit`. It uses public GitHub Actions runners, Chrome stable, Lighthouse 13.9.0, a local HTTP/1.1 + gzip static server, and the same simulated throttling mode as PSI. It compares `main` (read-only checkout) with `V8-audit` in a matrix; it never writes to `main` and does not deploy.
- All six matrix jobs completed successfully (main and V8-audit, mobile and desktop, for A1/A2/B1). Reports are retained as workflow artifacts for 14 days.
- Results and caveats are recorded in `docs/pagespeed-audit/LOCAL-LIGHTHOUSE-COMPARISON-2026-12-23.md` in each repository. In this local comparison, V8-audit improved FCP/Speed Index across all three and desktop Performance across all three; mobile Performance scores were mixed and TBT varied. These are directional only, not production PSI results.
- The local B1 simulated LCP was an outlier (14–17s while observed trace LCP was below 0.6s), so local LCP scores are not accepted as production measurements. The local environment also lacks Vercel edge/CDN and production HTTP/2/3 behavior.
- The reports show substantial unused-code estimates on the initial home view, but no JavaScript/CSS was removed from those estimates because the relevant scripts also support Admin, Firebase, dictionary, and Lesetexte flows. The larger content-splitting architecture remains deferred per the agreed order.
- Original PageSpeed acceptance remains pending: fresh PSI against a reachable V8-audit preview and functional browser regression checks. No TinyFish, login automation, merge, production deploy, or Vercel setting changes were used.


## 2026-12-23 — Google Fonts non-blocking load

- Applied on `V8-audit` only across A1/A2/B1: Google Fonts CSS is preloaded and promoted to a stylesheet on load, with a `noscript` fallback. Existing font families/weights, preconnects, and swap behavior remain unchanged.
- All three build/Tailwind workflows and all six Lighthouse matrix jobs (main + V8-audit, mobile + desktop) completed successfully. Run links and interpretation are recorded in `SOURCE-AUDIT-2026-12-23.md` section 14.
- The comparison is main versus the current audit branch, not an isolated A/B test of this one change. Mobile Performance remains mixed: A1 57 vs 52, A2 54 vs 52, B1 47 vs 55. B1 mobile TBT reached 804ms and is a priority diagnostic. Desktop V8 scores were higher in this run. These local simulated results do not replace PSI.
- Local CLS remained low; however, font swap and visual appearance still require real browser QA. No performance gain is attributed specifically to the font-link change.
- No merge, deploy, production changes, TinyFish, or login automation.


## 2026-12-23 — B1 JavaScript long-task / forced-layout follow-up

- Scoped this batch to B1 only, on `V8-audit`.
- Source review found repeated reveal-on-scroll scans after DOM mutations, per-element computed-style reads interleaved with class writes, and a geometry read (`getBoundingClientRect`) used only to reject zero-height candidates. The mutation observer could rescan overlapping inserted subtrees.
- Updated reveal registration to collect unique candidates, batch style reads before class writes, aggregate mutation roots, and perform one deduplicated scan per animation frame. Removed the unnecessary geometry read; hidden/fixed/sticky exclusions remain.
- Removed synchronous `offsetWidth` forced-reflow animation restarts in page/search transitions and progress completion. Animation classes now reapply across animation frames.
- Preserved the reveal selector/exclusions, IntersectionObserver behavior, navigation/search callbacks, progress state, and all app features.
- CI is expected to regenerate the corresponding `.min.js` assets from source. No CSS/font work, bundle splitting, feature removal, merge, or deployment was included.
- Validation gate: CI syntax/minification checks and service-worker/app-shell consistency; browser interaction and Lighthouse re-measurement still require an approved accessible preview. No performance gain is claimed before measurement.


## 2026-12-23 — Self-hosted font delivery

- Switched Cairo, Inter and ADLaM Display from Google Fonts to the repository's local `fonts/` assets using `fonts/fonts.css`; existing family names and variable weight ranges are retained, with `font-display: swap`.
- Removed Google Fonts stylesheet/preconnect requests; retained the cdnjs preconnect for Font Awesome.
- Added the local font stylesheet and all three font binaries to the PWA app shell and incremented the cache from v29 to v30.
- Added the upstream SIL Open Font License texts for all three font families in `fonts/OFL-LICENSES.txt`.
- Static checks: index uses the local stylesheet and contains no Google Fonts host references; service-worker app shell contains the stylesheet and all font files. Browser rendering/offline QA and new PageSpeed measurements remain outstanding; no score gain is claimed.


## 2026-12-23 — User-approved exam and offline architecture; implementation started

- Confirmed Model 6: select one or more lessons and choose 10/20/30/40/50/60/70 questions; 70 is the hard maximum.
- Confirmed there are no general questions: every question belongs to a lesson.
- Models 1–5 will use dynamic per-lesson allocations, split into five disjoint model sets as evenly as possible. Remainders rotate between models; no question duplication or cross-lesson substitution. Lessons with fewer than five questions will be flagged as insufficient rather than hidden.
- Confirmed background download of the entire level dataset for both ordinary browser visits and installed PWA first launch. The active lesson/rule is fetched and stored first; all remaining datasets then download gradually at low priority and resume on a later visit after interruption.
- Approved storage split: Cache Storage for shell/static assets, IndexedDB for structured learning content, LocalStorage for small preferences/UI state.
- Confirmed full-corpus scope: lessons, question banks, dictionary, shortcuts, Redemittel, dialogues, Lesetexte, and every other configured learning dataset.
- Existing Admin remains the only editor; its selectors and CRUD writes must become manifest-driven. B1 test fixture data must remain byte-for-byte unchanged.
- Added the detailed contract and implementation order in `docs/data-architecture/IMPLEMENTATION-DECISIONS-2026-12-23.md`.
- This commit records decisions only. Runtime migration starts after schema and rollback format are finalized; no main/other branch changes, merge, or deployment.


## 2026-12-23 — First exam-engine implementation batch

- Updated `assets/app-core.js` on `V8-audit` only.
- Models 1–5 now build their sets per lesson rather than filtering the flattened global list. Each lesson's questions are assigned to five disjoint model buckets with floor/ceil-balanced counts; remainder rotation spreads extra questions across models. No question is duplicated and no question is sourced outside its owning lesson.
- Model 6 now allows one or more selected lessons and an explicit 10/20/30/40/50/60/70 question count. The picker calculates availability from selected lessons, disables counts that cannot be met, and shows the available/maximum count.
- Model 6 selection round-robins across the selected lesson pools, redistributing a short lesson's share only among other selected lessons. It never pulls from unselected lessons. The final question sequence is shuffled and answer/explanation metadata is retained.
- The selected lesson IDs and requested count are included in the exam route, so reload/restore keeps the selected configuration. Legacy Model 6 routes without an explicit count remain readable using the prior 40/60 default as a compatibility fallback.
- Static distribution simulation against the current data yielded these model totals:
  - A1: 74, 74, 73, 73, 73 (380 total; every question assigned exactly once).
  - A2: 74, 74, 73, 73, 73 (402 total; every question assigned exactly once).
  - B1: 74, 74, 73, 73, 73 (367 total; every question assigned exactly once). B1 k1 has only two fixture questions, so only two of the five models can receive one from k1; fixture content was not modified.
- GitHub Actions build validation passed (JS syntax, minified JS validation, CSS validation, and Tailwind build). Build run: 51383067388.
- Source commit: b870b0c678c6230f5982fcad39ae98f6e0f7971e.
- Browser interaction, exam restore/answer submission, and fresh PageSpeed tests are not yet completed. No merge, deployment, or main-branch write.

## 2026-12-23 — Schema draft and legacy-data dry-run validation

- Added three versioned JSON Schema definitions under docs/data-architecture/schemas/: book-index.schema.json, lesson.schema.json, and questions.schema.json.
- Defined the manifest projection with explicit lesson order, current index-visible metadata, and separate content/question paths. Lesson and question payloads retain the existing field shapes and allow extra lesson/question fields so imports and level-specific content are not discarded.
- Ran a read-only migration-shape validation against the current legacy JSON files; no repository data files were rewritten:
  - A1: 12 lessons, 380 questions, no orphan question banks, no malformed question records.
  - A2: 12 lessons, 402 questions, no orphan question banks, no malformed question records.
  - B1: 12 lessons, 367 questions, no orphan question banks, no malformed question records. The two-question k1 fixture remains unchanged.
- All current lessons contain the required index/content fields and the expected rules/dialogues/structures arrays. Every question has a valid prompt, at least two options, and a correct-answer index within range.
- The dry-run produced the expected data/book/lessons/<lessonId>.json and data/quiz/lessons/<lessonId>.json path map in memory only. No new runtime data files have been written yet.
- A1's five unreferenced Lesetexte topic files are still pending exact path enumeration and consumer checks; they have not been deleted.

## 2026-12-23 — Exam engine hardening and PWA cache invalidation

- Added duplicate lesson-ID protection to Model 6 route validation, availability counting, and question-pool construction so a crafted/stale route cannot count or serve the same lesson twice.
- Versioned the changed app-core.min.js URL to 20261223-exam-r2 in both index.html and sw.js.
- Incremented the PWA shell cache versions to A1 v32, A2 v33, and B1 v32 so installed clients install the updated service worker and cache the matching exam-engine asset.
- Confirmed the generated assets/app-core.min.js in all three repositories contains the new Model 6 picker, per-lesson model allocator, round-robin selector, and duplicate-ID guard.
- Latest build jobs passed JavaScript syntax, minified-JS syntax, Font Awesome CSS validation, and Tailwind compilation. The final generated-asset push step was rejected with fetch first because concurrent workflow/API commits advanced the same branch during the run. This is a Git synchronization race, not a syntax/build failure; rerun validation after the branch settles.
- No browser-based interaction test has been performed yet. No merge, deployment, or main-branch write.

## 2026-12-23 — Exam snapshot compatibility and A1 Lesetexte cleanup

- Added exam algorithm versioning to prevent old Models 1–6 active attempts from restoring answers onto a newly distributed question set.
- Legacy model exam drafts without the new algorithm version are preserved under a separate legacy key and are not reused for the new algorithm. Historical completed attempts remain stored with their original question snapshots.
- Kept individual lesson quiz drafts on their legacy algorithm version (1), so this exam-model change does not unnecessarily invalidate an in-progress lesson quiz.
- All three repositories now serve app-core.min.js with URL version 20261223-exam-r4 and updated service-worker cache names: A1 v34, A2 v35, B1 v34.
- Final reruns of the build workflows succeeded in A1/A2/B1, including source JS checks, generated minified-JS syntax checks, Font Awesome CSS validation, and Tailwind compilation. Generated app-core.min.js files were confirmed to include the new exam picker, quota allocator, Model 6 selection, and attempt-version compatibility.
- The local Lighthouse main-vs-V8-audit matrix completed successfully for all three repositories. These are local directional checks, not fresh production PSI measurements; no PageSpeed score improvement is claimed.

### A1-only cleanup
- Confirmed the five files under data/lesetexte/topics/ were empty placeholders (each had texts: []).
- Confirmed data/lesetexte/index.json has topics: [] and none of the five topic IDs are referenced by assets/lesetexte.js, app-core.js, visit-counter.js, or index.html.
- Deleted only those five unreferenced empty files on A1 V8-audit. The Lesetexte index and Admin functionality were left intact.
- No Lesetexte files were removed from A2 or B1.
- No browser-based exam interaction/offline test has been performed yet. No merge, deployment, or main-branch write.

## 2026-12-23 — Per-lesson data generation, IndexedDB prefetch, and Admin dual-write

- Generated the versioned per-lesson data layout from the existing legacy aggregates without deleting or rewriting those aggregates:
  - data/book/index.json (12 ordered lesson records)
  - data/book/lessons/k1..k12.json (12 lesson content files)
  - data/quiz/lessons/k1..k12.json (12 lesson question files)
- The manifest keeps the existing index-card fields, explicit order, and content/questions paths. The generated content and question files preserve the source payload fields; the existing two-question k1 fixture and TEST EDIT marker were preserved exactly.
- Added assets/offline-content.js and its generated minified copy. It downloads the manifest, prioritizes the active/last lesson and its question file, then processes remaining lesson content/questions sequentially with a short delay, followed by shortcuts, dictionary additions, Lesetexte index, and legacy compatibility aggregates.
- The downloader stores parsed JSON in IndexedDB, requests persistent browser storage when supported, and relies on the Service Worker JSON fetch handler to cache the same downloaded data for browser/PWA offline fallback. It is not limited to an installed PWA.
- Added a chapter-render hook to move a newly opened lesson to the front of the remaining background queue.
- Added the downloader to the page script list, the Service Worker app shell, and the build/minification workflow. The Service Worker uses a longer timeout for learning-data JSON requests while keeping normal app-asset requests on the short timeout.
- Updated Admin's GitHub save path to mirror current bookData/quizBank into per-lesson files and refresh the central manifest in the same batch commit. Lesson deletion removes its per-lesson content and question paths. Legacy aggregate files remain writable during the migration period.
- Build workflow succeeded after the changes. Generated minified app-core and offline-content assets are present and linked from index.html; source and generated JS syntax checks passed.
- Important remaining integration gate: the existing runtime loader still reads the legacy aggregate files as its primary in-memory source. The new manifest/per-lesson files are generated, kept in sync by Admin, and prefetched/cached, but the app has not yet switched its visible lesson/exam data reads to manifest-first loading. Next step is to switch the runtime loader to manifest-first while retaining safe legacy fallback, then add route-aware loading gates for exams and aggregate views.
- No browser/device acceptance test has been performed yet. No merge, deployment, or main-branch write.

## 2026-12-23 — CI validation for manifest-based lesson data

- Added a build-time Node validation step that reads data/book/index.json and every referenced per-lesson content/question file.
- CI now rejects missing/duplicate lesson IDs, duplicate or invalid order values, mismatched lesson/question IDs or file types, missing question prompts, invalid options, and out-of-range correct-answer indices.
- The new validation step and the complete build workflow passed in A1, A2, and B1.


## Manifest-first runtime loader — 2026-12-23

- Runtime content loading validates the central lesson manifest and loads every referenced lesson and question file in manifest order, using batches of three lessons.
- A new snapshot is accepted only when every lesson and question payload passes identity and question-shape validation; otherwise the loader falls back to legacy aggregate files and preserves the previous valid snapshot.
- JSON can be read from the offline-content IndexedDB cache when network and Service Worker fetches are unavailable.
- Existing in-memory `bookData` and `quizBank` interfaces remain unchanged for renderers, exams, and Admin. Manifest and per-lesson originals are retained for GitHub dual-write comparisons.
- CI build/minification, JavaScript syntax checks, and manifest/question validation passed on 2026-12-23. Browser interaction, cold/warm offline, and online-refresh acceptance tests remain pending. B1 k1's two-question test fixture remains untouched.


## Model 6 lesson selection parity — 2026-12-23

- B1 now matches A1/A2: Model 6 allows one through four selected lessons, disables additional unchecked lessons at four, and rejects saved routes containing more than four lessons.
- The student still chooses 10–70 questions in increments of ten, constrained by the selected lessons' actual question availability.
- B1 k1's two-question test fixture remains unchanged.
- CI syntax/build validation is pending for this parity fix; browser interaction tests remain pending.


## Manifest loader assignment correction — 2026-12-23

- Corrected the fetched aggregate variables to `let` because the validated manifest path replaces the legacy book and quiz payloads with the loaded per-lesson snapshot before the existing normalization pipeline runs.
- This avoids assignment to a constant at runtime. CI validation is being rerun; browser/offline acceptance remains pending.


## Final CI confirmation — 2026-12-23

- The manifest-first loader and the final payload-variable correction passed the repository build workflow: JavaScript syntax validation, per-lesson manifest/question validation, minification, minified-JS syntax validation, and Tailwind compilation.
- Model 6 supports 1–4 lessons across A1/A2/B1, with 10-question increments up to 70 subject to the selected lessons' available question pool.
- Browser UI checks, real offline cold-start/warm-start checks, and online refresh acceptance remain unverified and are the next validation stage.


## Main-branch CI trigger correction — 2026-12-23

- Added `main` to the `tailwind-build.yml` push branch filter in all three repositories. The existing path filters remain unchanged, including exclusions for generated minified assets, so workflow-generated output does not create a repeat build loop.
- The build still checks out `${{ github.ref_name }}` and commits generated CSS/minified assets back to the branch that triggered it.
- Startup loader audit: `index.html` loads `visit-counter.min.js`; its `DOMContentLoaded` initialization routes public and authenticated startup through `hydrateFromCache()` and then `loadBookData()` when needed, with background refresh when a usable cache exists. No missing startup call was found in this path.
- Browser interaction, real offline cold-start/warm-start, online reconnection, and exam-model acceptance tests remain pending; this static audit does not claim those tests passed.


## Main CI green + exam-data static audit — 2026-12-23

- The `Build production Tailwind CSS` push workflow completed successfully on `main` in all three repositories. Runs: A1 `51409224537`, A2 `51409234684`, B1 `51409246256`.
- Each run passed JavaScript syntax checks, manifest/per-lesson question-bank validation, script/style minification, minified-JS syntax checks, Font Awesome CSS validation, and Tailwind compilation; generated assets were committed successfully.
- Static source-data audit found 12 lessons in each level: A1 has 380 questions, A2 has 402, and B1 has 367 (including the intentionally retained two-question K1 test fixture with its `TEST EDIT:` text).
- Models 1–5 are balanced by the current per-lesson round-robin allocation: A1 = 76/76/76/76/76; A2 = 81/81/80/80/80; B1 = 74/74/73/73/73. Within every lesson, model allocations differ by no more than one question.
- Model 6's static code path enforces 1–4 unique selected lessons, 10–70 questions in increments of ten, availability-based disabling, selection only from chosen lesson pools, and round-robin sampling before final shuffle.
- The Add Content target selector is rebuilt from the loaded `bookData` when the Admin modal opens/type changes; its K1–K11 HTML options are only initial fallback markup, not the active list after refresh.
- These are source/CI checks only. Browser UI, live exam completion, cold/warm offline, and reconnection refresh acceptance remain pending.


## Per-question lesson ID normalization — 2026-12-23

- Added `lessonId` to every question record in the 12 per-lesson question files for A2 (402 records) and B1 (367 records). A1 already had per-question IDs. B1 K1's two-question `TEST EDIT:` fixture was preserved; only the `lessonId` field was added.
- Updated the runtime loader, Admin save/import paths, GitHub dual-write formatting, and exam question projection so newly loaded, added, imported, and saved questions retain the owning lesson ID.
- Strengthened `tailwind-build.yml` to reject any per-lesson question whose `lessonId` does not match its question-bank lesson.
- A2 data re-read confirms 402/402 question records and all 12 bank-level IDs match. B1 re-read and all CI runs are pending.
- Browser UI, offline cold/warm start, reconnection, and live exam acceptance remain pending.


## Final per-question lesson ID CI confirmation — 2026-12-23

- All 1,149 question records across A1/A2/B1 now contain the matching per-question `lessonId`: A1 380, A2 402, B1 367. Each question bank's top-level `lessonId` also matches its manifest lesson.
- The B1 K1 two-question test fixture remains intact, including its original `TEST EDIT:` explanation; only the lesson association field was added.
- Strengthened CI now passes in all three repositories: A1 run `51411181516`, A2 run `51410562588`, B1 run `51410572863`.
- Passing steps include JavaScript syntax, manifest/question identity and per-question lesson-ID validation, script/style minification, minified-JS syntax, Font Awesome CSS validation, Tailwind compilation, and generated-asset commit.
- The earlier A1 run failed because the new validator correctly exposed missing per-question IDs; the data was repaired and the final A1 run above passed.
- Browser interaction, real offline cold/warm start, reconnection refresh, and end-to-end exam-model acceptance remain pending.
