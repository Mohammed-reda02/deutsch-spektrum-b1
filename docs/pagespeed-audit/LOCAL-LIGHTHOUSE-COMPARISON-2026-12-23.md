# Local Lighthouse comparison — 2026-12-23

## Purpose

A read-only, same-run comparison of `main` versus `V8-audit` was added because Vercel Preview pages remain behind SSO. The workflow runs locally on GitHub Actions; it does not deploy, merge, change Vercel settings, or write to `main`.

## Method

- Chrome stable + Lighthouse 13.9.0.
- Local static server: `http-server@14.1.1`, HTTP/1.1, gzip enabled, cache disabled.
- Mobile and desktop audits use Lighthouse's `simulate` throttling method, matching the default measurement approach used by PageSpeed Insights.
- The matrix checks out `main` read-only and `V8-audit` separately in the same workflow. The workflow definition itself remains on `V8-audit`.
- Reports are retained as GitHub Actions artifacts for 14 days.
- Runs:
  - A1: https://github.com/Mohammed-reda02/spektrum-deutsch-a1/actions/runs/51356109191
  - A2: https://github.com/Mohammed-reda02/spektrum-deutsch-a2/actions/runs/51356118356
  - B1: https://github.com/Mohammed-reda02/deutsch-spektrum-b1/actions/runs/51356130038

## Mobile results

| Site | Ref | Performance | FCP | LCP | Speed Index | TBT | CLS |
|---|---|---:|---:|---:|---:|---:|---:|
| A1 | main | 56 | 7.66s | 8.71s | 7.66s | 135ms | 0.060 |
| A1 | V8-audit | 55 | 3.92s | 6.77s | 4.13s | 477ms | 0.060 |
| A2 | main | 53 | 4.82s | 7.22s | 4.82s | 413ms | 0.060 |
| A2 | V8-audit | 64 | 3.76s | 6.01s | 4.53s | 229ms | 0.060 |
| B1 | main | 59 | 4.66s | 17.05s | 5.10s | 215ms | 0.000 |
| B1 | V8-audit | 53 | 3.62s | 14.83s | 3.91s | 522ms | 0.060 |

## Desktop results

| Site | Ref | Performance | FCP | LCP | Speed Index | TBT | CLS |
|---|---|---:|---:|---:|---:|---:|---:|
| A1 | main | 77 | 1.41s | 2.98s | 1.41s | 0ms | 0.061 |
| A1 | V8-audit | 84 | 0.77s | 2.65s | 1.09s | 0ms | 0.070 |
| A2 | main | 82 | 0.89s | 2.76s | 1.12s | 1ms | 0.073 |
| A2 | V8-audit | 85 | 0.73s | 2.51s | 1.02s | 0ms | 0.073 |
| B1 | main | 82 | 0.93s | 2.83s | 1.14s | 0ms | 0.069 |
| B1 | V8-audit | 86 | 0.73s | 2.40s | 1.02s | 0ms | 0.069 |

## Interpretation and limits

- In this local run, V8-audit improved FCP and Speed Index on all three sites, and improved desktop Performance on all three.
- Mobile Performance scores are mixed: A2 improved, A1 was approximately flat, and B1 decreased. Mobile TBT also varied, with regressions in A1 and B1. Do not treat this single run as proof that the mobile target has been reached.
- The B1 simulated LCP is an outlier: the trace's observed LCP was below 0.6s while the simulated metric was 14–17s. This demonstrates a limitation of the local simulation for this page.
- These localhost results are **directional diagnostics only**, not production PageSpeed results. The local server does not reproduce Vercel's CDN, HTTP/2/3, edge caching, production headers, or field conditions. They must not be compared numerically with the original PSI baseline as if they were the same environment.
- Lighthouse reports show substantial unused-code candidates on the initial home view (roughly 330–360 KiB unused CSS and 360–530 KiB unused JavaScript, depending on site/run). These estimates include other feature flows and Firebase/Admin dependencies. No code was removed based on this audit; the dependency review documented why those bundles are not safe to split in this phase.
- The Font Awesome subset is requested locally and the full external `all.min.css` is no longer part of the V8-audit HTML. The font files remain external.

## Status

- All six matrix jobs (main + V8-audit × mobile + desktop across three sites) completed successfully.
- No production deploy, merge, Vercel protection change, or write to `main` occurred.
- The original production PageSpeed baseline remains the only valid PSI baseline. Final acceptance still requires a fresh PSI run against the V8-audit code on a reachable preview and functional browser regression checks. TinyFish and browser-login automation are not used.
