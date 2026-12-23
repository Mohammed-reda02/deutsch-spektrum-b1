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

- The inspected `head` sections have a title but no `meta name="description"`; Lighthouse independently reported the missing description on all three sites. Adding a concise level-specific description is a low-risk candidate.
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
