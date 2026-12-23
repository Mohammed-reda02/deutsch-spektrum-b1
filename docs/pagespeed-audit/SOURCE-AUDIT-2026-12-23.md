# Source Audit Findings — 2026-12-23

**Branch:** `V8-audit`  
**Scope:** Read-only inspection of `index.html`, primary JS/CSS assets, Firebase initialization, and service-worker code in A1/A2/B1.  
**No application source has been changed in this inspection.**

## 1. Confirmed PageSpeed-related source findings

### Render-blocking stylesheets

All three sites load these stylesheets from the document head:
- `assets/tailwind.generated.css` (~50–51 KB)
- Google Fonts CSS for ADLaM Display, Cairo, and Inter
- Font Awesome 6.5.1 CSS from cdnjs
- `assets/page-shell.css` (~55–59 KB)
- `assets/spektrum-redesign.css` (~276–316 KB)
- level-specific motion/theme CSS
- `assets/navigation.css` (~67–72 KB)
- `assets/reveal-on-scroll.css`

The Google Fonts and Font Awesome stylesheets are external CSS dependencies and are consistent with the render-blocking opportunities reported by Lighthouse. The app's own large CSS files also remain in the critical stylesheet chain.

### Preconnect inconsistency

- A2 and B1 already preconnect to `fonts.googleapis.com`, `fonts.gstatic.com`, and `cdnjs.cloudflare.com`.
- A1 does not currently include those preconnect hints.

This is a safe candidate to normalize, but it is not expected to solve the main render-blocking issue by itself.

### Script-loading inconsistency

The main scripts are near the end of the HTML body, after the main page markup.

- A2 and B1 use `defer` for `dictionary-data.js`, `dictionary-manager.js`, `app-core.js`, `visit-counter.js`, `spektrum-redesign.js`, `student-navigation.js`, and their level-specific motion script.
- A1 currently omits `defer` on `app-core.js`, `visit-counter.js`, `spektrum-redesign.js`, `student-navigation.js`, and `a1-motion-fixes.js`.
- All three currently load `lesetexte.js` without `defer`.
- Firebase is loaded as a JavaScript module; modules are deferred by browser semantics.
- The translation controls and reveal-on-scroll scripts are deferred.

Do not mechanically add/remove `defer`: inspect global dependencies and initialization order first. A1/A2/B1 need a consistent, verified loading contract.

## 2. Asset sizes observed in the source

Approximate uncompressed source bytes (not transfer sizes; Vercel compression changes wire size):

| Asset | A1 | A2 | B1 |
|---|---:|---:|---:|
| `app-core.js` | 276 KB | 273 KB | 273 KB |
| `visit-counter.js` | 136 KB | 136 KB | 136 KB |
| `firebase-init.js` | 55 KB | 56 KB | 55 KB |
| `lesetexte.js` | 62 KB | 62 KB | 61 KB |
| `spektrum-redesign.js` | 49 KB | 49 KB | 49 KB |
| `spektrum-redesign.css` | 316 KB | 279 KB | 276 KB |
| `page-shell.css` | 59 KB | 55 KB | 56 KB |
| `navigation.css` | 70 KB | 72 KB | 67 KB |
| `tailwind.generated.css` | 51 KB | 51 KB | 51 KB |

These are candidate bundles to inspect for code actually needed at first paint. Large source size alone is not proof that a file is removable or that it is responsible for the exact Lighthouse unused-byte estimate.

## 3. Required behavior that constrains optimization

- `app-core.js` contains branch-aware data fetches and GitHub metadata/content requests. Keep the rule that each deployment reads its own branch's data; never hardcode V2 or another branch.
- `firebase-init.js` initializes Firebase Auth/Firestore, sends analytics events to the admin-center endpoint, and installs an auth-state observer. Do not remove or delay required auth, data, or analytics behavior without proving safe initialization and preserving user flows.
- `visit-counter.js` contains visitor counter and owner/admin functionality. Keep it functional.
- `lesetexte.js` fetches the Lesetexte index and topic JSON on demand and installs admin behavior. Preserve lazy content fetching and Admin Page capabilities.
- The service worker uses an app-shell cache and runtime fetch/cache logic. The inline registration code checks for updates on first load, online events, and when the page becomes visible; preserve offline behavior and update-on-open behavior.
- Keep the existing translation, quiz, dictionary, print/PDF, navigation, theme, and responsive behaviors.

## 4. SEO and Best Practices findings

- All three `V8-audit` index files now contain a concise level-specific `meta name="description"`. The original production Lighthouse runs still report the missing description because the audit branch has not been deployed; re-measure after an approved preview/deployment.
- Lighthouse reported Best Practices at 95–96 and mentioned console/CSP-related diagnostics. Source inspection alone does not identify the exact failing diagnostic. Re-check the full Lighthouse diagnostics/console output before changing CSP or suppressing errors.

## 5. Decisions before implementation

1. Prioritize verified changes, not score-chasing.
2. Add accurate, level-specific meta descriptions after checking the exact head markup in each repo.
3. Normalize A1 preconnect hints to the already-used A2/B1 pattern if no conflict is found.
4. Investigate whether Font Awesome can be made non-render-blocking or served locally without icon flash/layout shift. Do not switch loading mode blindly.
5. Trace dependencies before changing script execution order or lazy-loading large JS bundles.
6. Audit CSS usage and build/minification workflow before splitting or removing CSS.
7. Do not change Firebase, PWA, branch selection, or admin behavior as a side effect of performance work.

## 6. Change log

| Date | Repo | Change / decision | Result |
|---|---|---|---|
| 2026-12-23 | A1/A2/B1 | Read-only source audit of HTML, JS, CSS, Firebase, and service worker. | Confirmed stylesheet chain, script-loading inconsistency, large candidate bundles, A1 preconnect gap, and missing meta descriptions. No application code modified. |


## 7. Follow-up source trace and first loading change — 2026-12-23

### Dependency trace
- `app-core.js` defines the core progress API and view-routing functions. It references `window.LESETEXTE` only from runtime rendering/navigation functions, not as an unconditional top-level dependency. The Lesetexte script registers its ready callback and exposes `window.LESETEXTE` before `DOMContentLoaded`.
- `lesetexte.js` uses `window.PROGRESS_APP` when its functions run and waits for DOM readiness before installing admin hooks. Its current position after `app-core.js` and `lesson-translation-controls.js` is retained.
- `visit-counter.js` uses the core app globals and DOM controls; it must remain after `app-core.js`. The visitor counter, owner/admin controls, auth-state bridge, online refresh, and pull-to-refresh logic are preserved.
- Firebase initialization is a module and consumes globals supplied by the core scripts; it remains in its existing position after the classic app scripts.
- The service-worker registration is inline at the end of the document and relies on the load event; deferred scripts still execute before that event. No service-worker code or cache strategy was changed.

### First controlled change
- Added `defer` to `lesetexte.js` in A1/A2/B1, preserving its position after `app-core.js` and translation controls.
- In A1, also added `defer` to `app-core.js`, `visit-counter.js`, `spektrum-redesign.js`, `student-navigation.js`, and `a1-motion-fixes.js` to match the already-deferred A2/B1 loading pattern. Their document order was not changed.
- Kept `site-config.js` synchronous in the head because theme/config initialization needs it early.
- Did not change Firebase, analytics, CSS delivery, dictionary data fetching, PWA update logic, or any feature code.

### Validation boundary
- This is a scheduling change only; it does not reduce JavaScript bytes downloaded. It is intended to remove parser-blocking execution and must be verified in browser before being considered accepted.
- GitHub Actions syntax/build validation has been triggered by the index updates. Browser flow checks and PageSpeed re-measurement require a preview URL; no deployment was initiated.


## 8. Second-stage JavaScript payload audit — 2026-12-23

### Findings across A1/A2/B1
- `app-core.js` is approximately 273–276 KB of source and contains the core book/data loader, navigation and route restoration, rendering, search, quiz/exam, print, dictionary/shortcut, and history behavior. It is a broad runtime dependency, not an isolated optional feature bundle.
- `visit-counter.js` is approximately 136 KB in each project. Despite its filename, it also contains owner/admin content CRUD, import parsers, login/public/authenticated content initialization, and online refresh. Its full removal or admin-only lazy loading is unsafe without first separating the visitor counter and startup/auth responsibilities.
- Both files are already deferred in the HTML. `defer` prevents parser-blocking execution but does not reduce their transfer bytes or parsing work.
- The architecture and large-file sizes are materially similar across all three levels; the level-specific motion-fix script remains separate.

### Controlled minification experiment
- Added a build-only Terser stage for classic external scripts, producing sibling `.min.js` files while retaining all original sources.
- Minification uses compression and local-scope mangling only; top-level names are not mangled, preserving globals referenced by inline HTML and other classic scripts.
- The generated files are syntax-checked in CI and are not referenced by `index.html` in this experiment. Therefore this step does not change runtime behavior.
- `firebase-init.js` is a module and is intentionally excluded from this first pass.
- Next decision depends on actual source/minified byte comparisons and successful CI. No claim of PageSpeed improvement is made before an approved browser preview and fresh PSI measurements.


## 9. JavaScript minification comparison results — 2026-12-23

- Generated minified copies for 11 classic external scripts with Terser 5.39.0 (--compress --mangle, without top-level name mangling). Original source files were retained.
- UTF-8 byte comparison for this repository: **640,874 bytes original → 426,019 bytes minified**, a raw source reduction of **214,855 bytes (33.5%)**.
- All generated minified files passed node --check; the existing JavaScript checks and Tailwind build also passed in the final CI run.
- These figures are uncompressed source bytes. Actual HTTP transfer savings will be smaller/different after Brotli or gzip, and runtime performance has not been measured.
- The generated files are not referenced by index.html yet. This comparison therefore does not alter application runtime. Switching the script references is a separate controlled implementation step requiring browser regression checks and a fresh PageSpeed run.


## 10. CSS minification comparison results — 2026-12-23

- Generated minified copies of local render-blocking stylesheets using Clean-CSS CLI 5.6.3. Original CSS files were retained.
- CSS byte comparison for this repository: **430,178 bytes original → 343,961 bytes minified**, saving **86,217 bytes (20.0%)**.
- Combined raw source reduction from the 11 classic JS files and local CSS files is **301,072 bytes**. This is not the same as HTTP transfer savings because Vercel may apply gzip/Brotli compression.
- The B1 comparison includes the additional b1-theme.css stylesheet; A1/A2 do not have that file in their stylesheet chain.
- Minified copies remain comparison artifacts and are not linked by index.html. No runtime or PageSpeed improvement is claimed until references are switched, browser behavior is verified, and PSI is re-run.
- Important PWA constraint: sw.js pre-caches the exact original JS/CSS URLs in APP_SHELL and versions the cache with CACHE_NAME. Any later switch to minified filenames must update APP_SHELL and increment CACHE_NAME in each level; otherwise offline install/cache behavior could regress.


## 11. Minified assets switched on in V8-audit — 2026-12-23

- Updated index.html to load the generated minified versions of all 11 classic external scripts and 6 local stylesheets. site-config.js remains synchronous and unchanged; firebase-init.js remains the original module; tailwind.generated.css remains unchanged.
- Updated the service-worker APP_SHELL list to contain the exact minified URLs and incremented CACHE_NAME to v28. A static cross-check confirmed every local script and stylesheet URL referenced by index.html is represented in APP_SHELL.
- The generated copies remain derived from the original source files. Terser was run without top-level name mangling; Clean-CSS output stays at the same relative asset paths, preserving relative url() resolution.
- CI passed: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51351570810. This validates source/minified JS syntax, minification commands, and Tailwind compilation, but does not replace browser testing.
- Browser regression tests and PageSpeed re-measurement remain outstanding due to the Vercel SSO access wall. The change exists only on V8-audit; it has not been merged or deployed to production.


## 12. Font Awesome subset — 2026-12-23

- The original full Font Awesome 6.5.1 stylesheet was replaced on `V8-audit` by `assets/fontawesome-subset.min.css` (3,899 raw bytes versus approximately 102,641 bytes for the upstream full stylesheet).
- The subset contains 71 valid icon mappings found in the initial HTML, app scripts, navigation, Lesetexte, and Firebase initialization. It includes the regular bookmark, Google/GitHub brand glyphs, and the `fa-circle-notch fa-spin` loading indicator used by Firebase. The spin animation respects `prefers-reduced-motion`.
- The original stylesheet referenced three font families/weights. The subset declares the same Font Awesome 6.5.1 solid, regular, and brands WOFF2 files from cdnjs with `font-display:swap`; the font files themselves remain external and are not claimed as eliminated payload.
- `fa-layer-plus` appears in existing markup but is not defined by the official Font Awesome Free 6.5.1 CSS. It was therefore already unsupported before this change and remains outside the subset; no visual substitute was guessed.
- The local subset stylesheet is linked from `index.html`, included in the service-worker APP_SHELL, and the cache version was incremented. The full external `all.min.css` link is absent from the current index.
- GitHub Actions now explicitly validates the subset CSS with Clean-CSS and triggers when this file changes. All three V8-audit workflows passed. Browser QA and fresh PageSpeed runs remain pending due to Vercel Preview SSO access restrictions.


## 13. Unused-JavaScript dependency review — 2026-12-23

- `app-core.js` is the core router/rendering runtime and also owns quizzes, progress, print, and GitHub content synchronization; it is not safe to defer as one bundle.
- `dictionary-data.js` initializes `window.SPEKTRUM_DICTIONARY`; `dictionary-manager.js` consumes it immediately, merges local additions, and supplies APIs used by app-core's remote sync/Admin flows. Preserve their current order.
- `visit-counter.js` also owns owner/admin CRUD, import, authenticated initialization, and online refresh; it cannot be treated as a decorative visitor-counter widget.
- `lesetexte.js` registers the Lesetexte Admin pane and wraps existing Admin add-content handlers at DOM readiness, in addition to rendering the reading section. It already fetches topic JSON on demand. Deferring/removing this script without redesigning its Admin lifecycle would risk Admin functionality.
- No additional script splitting was applied in this PageSpeed batch. The remaining unused-JS opportunity requires a separate modularization and browser regression project; current minification and defer changes are retained.


## 14. Non-blocking Google Fonts stylesheet — 2026-12-23

- Replaced the render-blocking Google Fonts stylesheet link in `index.html` with a style preload that promotes to `rel=stylesheet` on load. Added a `noscript` stylesheet fallback. Existing preconnects, requested families/weights, and `display=swap` are unchanged.
- Applied identically on A1/A2/B1 `V8-audit`; no service-worker change was needed because the font CSS remains a remote resource and the HTML entry point is already revalidated by the app shell.
- Build/Tailwind and Lighthouse workflow runs completed successfully on all three repositories:
  - A1 build: https://github.com/Mohammed-reda02/spektrum-deutsch-a1/actions/runs/51357867283 ; Lighthouse: https://github.com/Mohammed-reda02/spektrum-deutsch-a1/actions/runs/51357866993
  - A2 build: https://github.com/Mohammed-reda02/spektrum-deutsch-a2/actions/runs/51357877518 ; Lighthouse: https://github.com/Mohammed-reda02/spektrum-deutsch-a2/actions/runs/51357877538
  - B1 build: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51357888670 ; Lighthouse: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51357888675
- The Lighthouse workflow still compares `main` with the current `V8-audit` snapshot; it is not a before/after isolation of this font-link change. The results are directional only. Mobile scores remain mixed (A1 V8 57 vs main 52; A2 V8 54 vs main 52; B1 V8 47 vs main 55), while desktop V8 scores were higher (A1 84 vs 77; A2 85 vs 81; B1 85 vs 82). B1 mobile TBT rose to 804ms in this run, so it remains a clear investigation item. Do not attribute these differences specifically to Google Fonts loading.
- CLS stayed low in the local tests (mobile A1/A2/B1: 0.060/0.060/0.000; desktop: 0.064/0.064/0.014). Browser visual QA is still required to check font swap/layout behavior.
- No JavaScript/CSS feature removal, data splitting, merge, deployment, or changes to `main` occurred.


## B1 follow-up — JavaScript scheduling and forced layout

- The B1 reveal-on-scroll mutation observer previously scanned each added element subtree immediately; large render batches could trigger repeated overlapping scans and interleaved computed-style reads/class writes. The scan is now deduplicated and scheduled once per animation frame, with style reads grouped before writes.
- Removed the reveal candidate's `getBoundingClientRect().height` check because it was not required for eligibility and forced a geometry read during registration.
- Removed explicit `offsetWidth` layout flushes from B1 page/search transition replay and progress-completion animation replay. Reapplication is scheduled across animation frames instead.
- These are source-level reductions in avoidable synchronous layout work; they do not prove the Lighthouse long-task count or TBT has improved. Confirm with browser traces and a fresh comparable Lighthouse run.


## 2026-12-23 — Self-hosted fonts (supersedes the earlier Google Fonts loading notes)

- Cairo, Inter and ADLaM Display are served from the repository's `fonts/` directory through `fonts/fonts.css`; font family names and variable weights are retained.
- Removed Google Fonts stylesheet and preconnect references. Font Awesome's cdnjs dependency is unchanged.
- The local CSS and three font binaries are included in the PWA app shell; cache version incremented to v30.
- Added SIL Open Font License texts for Cairo, Inter and ADLaM Display. Static URL/cache checks passed. Browser visual/offline checks and fresh PageSpeed measurements are still required.
