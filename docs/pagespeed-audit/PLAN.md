# V8-audit — PageSpeed & Performance Improvement Plan

**Created:** 2026-12-23  
**Branch:** `V8-audit`  
**Repositories:** A1, A2, B1  
**Status:** In progress — safe source optimizations and local comparison complete; official PSI and full functional validation pending.

## 1. Objective

Improve the real-world loading experience and Lighthouse/PageSpeed results on mobile and desktop across all three Deutsch Spektrum sites, while preserving all existing learning features, visual design, offline/PWA behavior, Firebase functionality, and branch-specific content loading.

## 2. Scope and safety boundaries

- Work only on the `V8-audit` branch in all three repositories.
- Use each repository's `main` as the starting point for this audit branch.
- Do not modify `main`, `v8-redemittel-edition`, `v7`, or any other branch.
- Do not merge or deploy without the user's separate, explicit approval.
- Keep A1/A2/B1 behavior and configuration differences intact; share a fix only where source inspection proves it is safe.
- Do not remove or defer Firebase, analytics, dictionary, or other functionality merely to improve a score. First identify what is required, when it is needed, and whether loading can safely be deferred.
- Avoid broad rewrites, duplicated CSS overrides, hardcoded theme colors, and unnecessary `!important` rules. Prefer small, reusable, evidence-based changes.

## 3. Baseline — initial PageSpeed run (23 Dec 2026)

Google PageSpeed Insights / Lighthouse 13.9.0 was run for all three production URLs on mobile and desktop. The full captured report is stored in `BASELINE-2026-12-23.md`.

Initial captured Performance scores:
- A1: Mobile 83, Desktop 94.
- A2: Mobile 84, Desktop 94.
- B1: Mobile 86; Desktop category scores were not captured before the browser run's step budget ended (lab metrics were captured).

Other initial findings:
- Accessibility: 95–100 in captured runs.
- Best Practices: 95–96.
- SEO: 90.
- Lab CLS: approximately 0.06–0.07.
- CrUX field data (LCP/INP/CLS) was unavailable for all six runs.
- Largest repeated opportunities: render-blocking CSS (especially Font Awesome CDN and site CSS), unused JavaScript, unused CSS, and font-display tuning.
- SEO reports flagged a missing meta description. Best Practices reports flagged console/CSP-related diagnostics.
- A1 mobile LCP was particularly variable (roughly 2.7–4.1 seconds across repeated captures); treat individual Lighthouse runs as lab samples, not stable field data.

## 4. Work phases

### Phase 1 — Repository and deployment audit
1. Inspect each repository's current branch head and project structure.
2. Identify shared entry points, CSS/JS bundles, fonts, icon loading, Firebase initialization, analytics, dictionary requests, service worker, and PWA update behavior.
3. Compare A1/A2/B1 to distinguish genuinely shared code from level-specific configuration.
4. Record findings and relevant file paths before editing.

### Phase 2 — Diagnose and prioritize
1. Map Lighthouse opportunities to actual source files and network requests.
2. Prioritize by mobile impact, estimated savings, confidence, and regression risk.
3. Separate safe shared improvements from site-specific changes.
4. Record proposed changes and expected validation for each item before implementation.

### Phase 3 — Implement in controlled batches
1. Address render-blocking resources and critical CSS loading without causing an unstyled flash or delaying essential content.
2. Reduce unused JavaScript/CSS only after verifying actual usage and feature dependencies.
3. Optimize font loading and fallback behavior while preserving the site's typography and Arabic/German rendering.
4. Add/fix SEO metadata and resolve Best Practices issues based on the actual Lighthouse diagnostics.
5. Preserve Firebase auth/data behavior, admin tools, dictionary, lesson interactions, print/PDF, translation, navigation, offline cache, and online update behavior.
6. Keep changes minimal and reusable; do not accumulate override layers.

### Phase 4 — Validation
For every affected repository:
- Run available build/type/lint checks.
- Check desktop, mobile, and responsive layouts.
- Verify navigation/sidebar states and active-page behavior.
- Verify lesson/topic loading, vocabulary, quizzes, translation, and PDF/print.
- Verify Admin Page operations and Firebase-dependent flows where test access permits.
- Verify PWA/offline cache and online update-on-open behavior.
- Verify the site reads content/config from its own deployment branch.
- Inspect console/network errors and confirm no new blocking requests or visual regressions.

### Phase 5 — Re-measure and report
1. Re-run PageSpeed Insights for A1/A2/B1 on mobile and desktop (six reports).
2. Compare scores and lab metrics against the baseline; report variance and unavailable CrUX data honestly.
3. Record completed changes, commits, test evidence, remaining issues, and any trade-offs.
4. Stop before merge or deployment and request the user's approval.

## 5. Acceptance criteria

- No changes outside `V8-audit`.
- No deployment or merge without explicit approval.
- No broken existing learning, admin, Firebase, print, translation, navigation, or PWA/offline functionality.
- Measurable improvement to the largest validated performance bottlenecks, especially mobile render-blocking and payload size.
- Before/after PageSpeed results recorded for all six site/device combinations, with missing data clearly marked.
- Every implementation batch and decision documented in the audit log.

## 6. Change log

| Date | Repository | Branch | Change / decision | Validation |
|---|---|---|---|---|
| 2026-12-23 | A1, A2, B1 | `V8-audit` | Created audit branches from `main`; saved this plan before source changes. | Branch existence confirmed. |


## 7. Current status — 2026-12-23

**Overall:** Source-level work is in progress. The controlled optimization batches and local main-vs-audit Lighthouse comparison are complete; official PageSpeed acceptance and full functional browser regression are still pending.

### Completed
- Phase 1 repository/branch/source audit and baseline capture.
- Phase 2 diagnosis and prioritization.
- Phase 3 safe batches: SEO descriptions, aligned preconnects, script defer scheduling, JavaScript/CSS minification, and a local Font Awesome 6.5.1 subset with Firebase spinner support. The subset is in the PWA app shell and Clean-CSS validation is part of CI.
- Phase 4 automated build checks and local Chrome/Lighthouse mobile + desktop comparison of `main` (read-only) versus `V8-audit` in GitHub Actions.
- Documentation of each change, source dependency, and local measurement caveat.

### Intentionally not changed
- No broad CSS asynchronous loading or critical-CSS extraction: without full browser coverage this risks FOUC, icon flash, and CLS.
- No removal or lazy-loading of app-core, visit-counter, dictionary, Firebase, or Lesetexte scripts: source inspection found dependencies on Admin hooks, authentication, synchronization, and core routing.
- The proposed per-lesson/per-exam data splitting and per-section data loading is deferred until this PageSpeed plan is closed, as requested.

### Remaining acceptance gates
1. Full functional browser regression for navigation, lessons, dictionary, quizzes, Lesetexte, print/PDF, Admin/Firebase, translation, PWA/offline, and online update behavior.
2. Fresh official PageSpeed Insights reports for all six A1/A2/B1 mobile/desktop combinations against reachable `V8-audit` preview URLs. Existing Preview URLs are protected by Vercel SSO; no TinyFish, login automation, bypass creation, merge, or deployment is part of the current path.
3. Final before/after report and explicit user approval before any merge or production deployment.

**Branch safety:** all work remains on `V8-audit`; `main` was checked out read-only for comparison and was not modified. No merge or deployment occurred.


## 8. Approved data architecture decisions — 2026-12-23

The exam and offline-loading decisions have now been confirmed by the user. The detailed contract, quota behavior, priority queue, storage layers, PWA first-launch behavior, migration gates, and implementation order are recorded in `docs/data-architecture/IMPLEMENTATION-DECISIONS-2026-12-23.md`.

- Model 6 supports one or more selected lessons and 10–70 questions in increments of 10 (maximum 70).
- All questions belong to lessons; there is no general question pool.
- Models 1–5 use dynamically recalculated, per-lesson, disjoint question allocations across five models.
- Full-corpus background download is required for browser and installed PWA, but the currently open lesson/rule always takes priority.
- IndexedDB is the structured-content store; Cache Storage is for app/static/network assets; LocalStorage is for small state.
- Existing Admin remains the only editor. B1 test data remains untouched.
- This records approved design, not completed runtime implementation. Browser/offline tests remain mandatory.
