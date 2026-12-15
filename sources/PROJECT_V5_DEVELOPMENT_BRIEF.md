# Project V5 — Development & Modification Brief

> **Purpose:** A consolidated reference for the decisions, implemented changes, pending work, and engineering rules discussed for Project V5.
>
> **Scope note:** This document summarizes the available Project V5 conversation context and the current B1 `print-fix` work. It is not a complete Git commit history for all three repositories. Status labels distinguish implemented work from pending or visually unverified work.

## 1. Project Overview

Project V5 covers three German-learning applications:

- **Deutsch Spektrum A1**
- **Spektrum Deutsch A2**
- **Deutsch Spektrum B1**

The goal is to keep shared behavior and usability consistent while preserving each level's own visual identity, content structure, and intentional differences.

Repositories referenced in the project:

- `Mohammed-reda02/deutsch-spektrum-a1`
- `Mohammed-reda02/spektrum-deutsch-a2`
- `Mohammed-reda02/deutsch-spektrum-b1`

For the recent B1 work, the active branch is `print-fix`, based on the V5 audit work. Do not assume that this branch is the active branch for A1 or A2.

## 2. Design System and Themes

### 2.1 Color system

- Preserve the distinct palette of each project. A1, A2, and B1 must not be forced into one identical color scheme.
- Use the project's existing theme variables wherever possible instead of hard-coded colors.
- Keep Light Mode and Dark Mode independently readable and visually consistent.
- Remove obsolete colors and conflicting legacy declarations only after tracing the source rule.
- Maintain sufficient contrast for text, controls, cards, tables, and feedback states.

### 2.2 Typography

- Preserve the existing placement and usage of ADLaM.
- Do not apply ADLaM globally or move its existing usage without an explicit request.
- Keep normal German text in the project's regular German font.
- For mixed Arabic/German content, assign direction and typography at the relevant text-run or element level.

### 2.3 Interface principles

- Keep the interface calm, clear, and organized.
- Reuse existing components and styles.
- Avoid duplicate CSS overrides and unnecessary abstractions.
- Fix the original conflicting rule instead of stacking another override on top.

## 3. Navigation and Sidebar

### 3.1 Sidebar rendering

A B1 issue caused the sidebar chapter list to appear empty in an authenticated loading path.

**Implemented fix:** `renderSidebarChapters()` is called after content readiness and before the authenticated content-loading flow is marked complete.

Relevant file:
- `assets/visit-counter.js`

This change was committed on B1 `print-fix`.

### 3.2 Lektionen submenu

The lesson submenu was refined to:

- Give each Kapitel title a readable theme-based color rather than white text on a white background.
- Match the chapter-title color to the corresponding exam chapter-title treatment.
- Reduce excessive title height and spacing.
- Display the counts for Grammatik, Redemittel, and Dialoge beneath the chapter title.
- Group all three counts in one compact badge rather than three large separate boxes.

Relevant files:
- `assets/navigation.css`
- `assets/spektrum-redesign.js`
- `index.html` (stylesheet cache version)

The changes were committed on B1 `print-fix`. Visual confirmation in the deployed site is still required.

### 3.3 Dropdown behavior

Preserve the intended navigation behavior:

- Menus appear above surrounding content.
- Long menus remain scrollable.
- Clicking outside closes the menu.
- Menus remain visually compact, rounded, and usable on smaller screens.

Do not regress lesson or exam scrolling while changing navigation.

## 4. Exams and Quiz System

### 4.1 Existing answer-checking behavior

The current B1 quiz flow already:

- Checks the selected option against the correct answer.
- Marks the correct option.
- Marks the selected wrong option when applicable.
- Disables options after answering.
- Displays feedback below the options.
- Can display an explanation.
- Updates the quiz metrics and records progress.

Relevant implementation:
- `assets/app-core.js`

The feedback DOM is created dynamically after the user answers. Preserve this behavior unless a specific defect requires a change.

### 4.2 Pending improvement: bilingual feedback direction

The feedback area must handle Arabic and German without bidirectional text collisions.

Required behavior:

- Arabic text: **RTL**, right-aligned.
- German text: **LTR**, left-aligned.
- A German correct-answer phrase or option embedded in Arabic feedback must be placed in a separately directed element or text run.
- Arabic explanations must retain RTL direction; German explanations must retain LTR direction.
- Do not rely on a single inherited direction for a mixed-language container.
- Preserve correct punctuation, option labels, and word order.

### 4.3 Pending improvement: strong semantic answer colors

The answer states should be visually obvious, not merely translucent.

| State | Required appearance |
|---|---|
| Unanswered option | Neutral project-theme surface |
| Correct option | Clearly visible green background, text, and border |
| Selected wrong option | Clearly visible red background, text, and border |
| Other options after answering | Neutral and visually secondary |

Requirements:

- Use readable green and red states in both Light and Dark Mode.
- Keep the correct and wrong states distinguishable at a glance.
- Do not let generic option styles override the semantic result classes.
- Inspect existing CSS source order and specificity before changing styles.
- Avoid adding another arbitrary override if the original rule can be corrected.

Relevant files to inspect:
- `assets/app-core.js`
- `assets/spektrum-redesign.css`
- `assets/b1-motion-fixes.css`

The current stylesheet already contains semantic selectors for correct/wrong options and feedback. The task is to trace the effective rules and resolve any later conflicting declarations.

### 4.4 Preserve quiz logic

The visual feedback change must not alter:

- Score calculation.
- Question order.
- Option order.
- Exam progress persistence.
- Attempt history.
- Exam completion behavior.
- Reload restoration.
- Navigation between questions.

The current pending change concerns presentation and text direction, not the underlying assessment logic.

## 5. Reload and Navigation Persistence

A B1 issue previously caused reloads to return the user to Quiz K1 even when they had been viewing another page or exam.

**Implemented fix:**

- Separate the last selected exam from the last open application view.
- Do not let `EXAM_LAST_KEY` force navigation to the quiz page.
- Restore the last open view independently.
- Preserve the selected exam without treating it as the mandatory startup page.

Relevant file:
- `assets/app-core.js`

Cache-busting references were also updated in `index.html`.

The user later confirmed that the unwanted return to K1 after reload was resolved. Do not reopen this issue unless it reappears.

## 6. Printing and PDF

Printing is treated as a separate rendering flow from the normal application UI. Changes to print layout should not unintentionally alter the live site.

### 6.1 Cover

- Use the cover image already present in the project.
- Make the cover fill the A4 page as intended.
- Avoid unwanted white margins around the cover.
- Do not introduce a duplicate or extra cover page.
- The cover should not display a page number.

A B1 print-cover adjustment was made in `assets/page-shell.css` using the named cover page margins and a compensating cover margin. Visual verification is still required; if white edges remain, inspect the source image and browser/printer behavior before changing CSS again.

### 6.2 Index

- Remove page-number identification from the index.
- Remove the unused page-number space/column.
- Keep the index compact and easy to scan.
- Avoid unnecessary page calculations that slow rendering.

### 6.3 Page numbering

- Do not number the cover.
- Keep page numbering behavior consistent with the agreed print layout.
- Avoid adding an extra cover or shifting numbering unexpectedly.

### 6.4 Print performance and layout

- Reduce unnecessary work during print preparation.
- Avoid expensive or redundant page-measurement calculations.
- Preserve A4 layout.
- Keep tables readable and prevent important components from splitting awkwardly.
- Preserve the book's original content and structure.
- Do not change the normal site layout as a side effect of print fixes.

### 6.5 Remaining verification

The following need real browser/print preview checks before being called complete:

- Final cover edge-to-edge appearance.
- Full-book render duration.
- Page breaks and table behavior.
- Correct page numbering after the cover and index changes.
- Behavior across supported browsers and devices.

## 7. CSS Audit and Cleanup

A cross-project CSS audit was requested for A1, A2, and B1.

### Audit objectives

1. Find duplicate selectors and declarations.
2. Identify specificity and source-order conflicts.
3. Locate obsolete or unused active rules.
4. Find hard-coded colors bypassing theme variables.
5. Verify Light and Dark Mode independently.
6. Trace each problematic element to the actual controlling rule.

### Required implementation rules

- Investigate before adding CSS.
- Modify or remove the original problematic rule when possible.
- Avoid obsolete active declarations and unnecessary `!important`.
- Keep one authoritative source for each design token.
- Preserve intentional project-specific differences.
- Do not change working layout or typography while fixing colors.
- Do not alter ADLaM placement without an explicit request.

### Priority UI areas

- Header and bottom navigation.
- Sidebar and dropdown menus.
- Cards and panels.
- Tables.
- Grammar components.
- Quiz options and feedback.

## 8. Login, Visitor Mode, and Cloud Sync

### 8.1 Visitor access

The agreed demo-stage behavior:

- Students can access all learning content without signing in.
- No active paid/license-key gate is used at this stage.
- Google login must not be required just to view learning content.
- Visitor/local mode stores progress on the device without cloud synchronization.

### 8.2 Google sign-in

- Login is primarily for saving and synchronizing progress.
- The privacy-policy consent checkbox is required for Google sign-up.
- The initial login introduction should not repeatedly interrupt the user on every reload.
- If the user remains a visitor, the reminder should reappear only after the agreed delay (approximately 3–4 days).

### 8.3 Local/cloud synchronization

The intended sync experience includes:

- Compare local and cloud progress.
- Show timestamps and progress details for both copies.
- Offer the agreed Merge / Local / Cloud resolution choices.
- Never discard visitor progress merely because the user signs in later.
- Synchronize lesson progress and exam data, including attempts, results, answers, and unfinished exam state.
- Preserve progress when the user changes devices.

### 8.4 Conflict dialog

A previously reported issue caused the conflict dialog to reappear after every reload even after a resolution had been selected.

The required behavior is to persist the user's resolution and show the dialog again only when a genuine new conflict requires a decision.

### 8.5 Firestore rules and protected content

The demo-stage decision is to defer active protected-content gating rather than casually remove the existing architecture. Review duplicate or legacy protected-content rules before changing them. Do not block visitor access to the learning content.

## 9. Branch and Development Workflow

### General rules

- Do not make experimental changes directly on `main`.
- Create or use a clearly named working branch.
- Confirm the branch and current HEAD before editing.
- Do not treat an old audit branch as newer than `main` without comparing them.
- Review differences before merging.
- Do not allow an older `main` state to overwrite newer approved audit fixes.
- Preserve the intentional differences between A1, A2, and B1.

### B1 current working context

Recent B1 changes described in this brief were made on:

- Repository: `Mohammed-reda02/deutsch-spektrum-b1`
- Branch: `print-fix`

The branch HEAD recorded after the latest submenu changes was:

`db1db8506a0e4d3bf31c30b2b79d6e45058df938`

Always re-check the live branch HEAD before the next write; this value is a historical reference, not a guarantee that the branch has not changed since.

## 10. Implemented Work vs Pending Work

### Implemented in the recorded B1 work

- Restored the sidebar chapter rendering in the authenticated loading path.
- Corrected reload restoration so the last exam does not force the quiz view.
- Updated relevant cache-busting references.
- Removed page-number identification from the index as requested in the print work.
- Adjusted the print cover to reduce unwanted white margins.
- Refined the Lektionen chapter title color and compact layout.
- Grouped Grammatik, Redemittel, and Dialoge counts into one compact badge.

### Confirmed by user

- The reload issue that returned the user to Quiz K1 was later confirmed resolved.

### Pending or requiring further verification

- Bilingual RTL/LTR formatting of quiz feedback.
- Strong green correct-answer and red wrong-answer states in both themes.
- Inspection of the effective quiz CSS rules and any cascade conflicts.
- Visual verification of the print cover.
- Full-book print-render performance verification.
- Visual verification of the latest Lektionen submenu in the deployed site.
- Cross-project verification of shared behavior in A1, A2, and B1 where applicable.

## 11. Engineering Rules for All Future Work

1. Inspect the current implementation before editing.
2. Identify the root cause rather than guessing.
3. Choose the smallest safe change.
4. Reuse existing code and components.
5. Do not rewrite working functionality.
6. Do not add dependencies or abstractions without a clear need.
7. Preserve each project's identity and intentional differences.
8. Do not move or globally apply ADLaM without explicit instruction.
9. Check both Light and Dark Mode.
10. Run appropriate syntax or static checks after code changes.
11. Review the final diff and confirm the resulting branch HEAD.
12. Clearly state what was changed and what was not tested.
13. Do not claim browser, print-preview, or deployment verification unless it was actually performed.
14. Do not merge into `main` without clear approval.

## 12. Overall Goal

The overall goal of Project V5 is to maintain three stable, coherent German-learning applications with:

- Distinct but consistent visual identities.
- Reliable navigation and progress persistence.
- Clear bilingual learning and assessment interfaces.
- Correct, readable exam feedback.
- Fast and predictable print/PDF output.
- Safe visitor access and dependable optional cloud synchronization.
- A maintainable CSS and codebase with minimal regressions.
