# PHASE 0 — Deutsch Spektrum Central Admin Plan

**Status:** Planning only — no application code changed  
**Date:** 2026-12-17  
**Scope:** A1, A2, B1 projects on their `website-url` branches  
**Decision:** One central administration interface; one Owner (the project owner) and limited Assistants. Every assistant change requires Owner approval before publication.

---

## 1. Goals and non-goals

### Goals
- Provide one administration dashboard to manage the A1, A2, and B1 content repositories.
- Let the Owner create, edit, delete, restore, approve, reject, and publish content.
- Let Assistants prepare additions and edits as review requests only.
- Keep unapproved changes invisible to students.
- Keep project-specific content, layouts, themes, and features independent.
- Protect GitHub credentials and enforce permissions on the server, not merely by hiding UI controls.
- Keep a traceable audit history and recoverable versions.
- Keep the solution compatible with the existing free Vercel Hobby setup where technically and operationally feasible.

### Non-goals for Phase 0
- No code changes in the three learning apps.
- No changes to GitHub branch protection, Firebase rules, Vercel settings, or production deployments.
- No creation of a new repository or deployment until the repository location and architecture are approved.
- No migration or deletion of existing content.
- No removal of the existing admin interface until a tested replacement is approved.

---

## 2. Confirmed product decisions

1. There is one Owner with full administrative control.
2. Assistants may create and edit supported content, but cannot publish directly.
3. Every assistant addition or edit becomes a pending review request.
4. Only the Owner can approve and publish a request.
5. Only the Owner can permanently delete, archive, restore, manage users, or change roles.
6. The central dashboard provides a project selector for A1, A2, and B1.
7. Existing differences between the three learning projects must be preserved.
8. Work is based on the `website-url` branches. Do not modify `main`, merge, or deploy production without explicit approval.

---

## 3. Current-state findings from the initial inspection

The inspection was read-only and focused on the `website-url` branches.

### Shared findings
- All three projects already have an administration experience embedded in their learning site.
- The existing admin interface includes content-management actions; it is not a blank-slate project.
- The current arrangement does not provide a complete, independently enforced Owner/Assistant role model.
- A browser-side admin gate or hidden buttons alone cannot enforce security.
- Existing content storage paths are not uniform enough to assume that every content type can use one identical save routine.
- Dictionary management needs special attention: the inspected B1 dictionary manager uses browser `localStorage` for its locally managed additions, so those additions are not automatically a shared, central source for all students.
- The existing counter/owner utility in B1 stores its admin key in `sessionStorage` and sends it to the counter service for owner actions. This is separate from a secure authorization system for content publishing.
- Existing GitHub-connected save functionality must be traced end-to-end before replacing it. A browser-held GitHub credential must not be treated as a safe way to implement limited assistant permissions.

### Items that still require verification in Phase 0
- Inventory every add/edit/delete/save function and every content type in A1, A2, and B1.
- Identify all places where content is stored in GitHub files, Firebase, browser storage, or generated HTML.
- Verify the precise GitHub credential flow and every endpoint that can write or delete.
- Inspect Firebase configuration and deployed Firestore rules; do not infer deployed rules from local files alone.
- Check whether existing Vercel projects can host the central dashboard and server-side API without exceeding Hobby plan limits.
- Determine whether the current Firebase project structure can safely hold user roles, review requests, and audit records.
- Identify content schemas and project-specific exceptions before designing a common editor.

---

## 4. Proposed system architecture

### A. Central Admin application
A separate administration interface with:
- Sign-in and sign-out.
- Project selector: A1 / A2 / B1.
- Content navigation: lessons, exams, dictionary, shortcuts, and any other content types confirmed during inventory.
- Review queue with old/new comparison.
- Assistant management (Owner only).
- Audit log and recoverable history (Owner only).
- Clear save, validation, review, approval, and publication statuses.

The central dashboard should not become a fourth student-facing learning app and must not force a redesign of the existing A1/A2/B1 interfaces.

### B. Authentication and authorization
- Use a supported identity provider after confirming the existing Firebase Authentication setup.
- Store each user's role and allowed project scope in a server-controlled record.
- Verify identity and role on every server-side operation.
- Never trust role values supplied by browser JavaScript or local storage.
- Do not expose a GitHub Personal Access Token or other repository write credential to the browser.
- Owner-only actions must be rejected by the server for Assistant accounts, even if an Assistant manually calls the endpoint.

### C. Review and publishing workflow
1. Assistant submits a proposed addition or edit.
2. Server validates the request and stores it as `pending`; the live content remains unchanged.
3. Owner opens the request and sees project, content type, submitter, timestamp, and a meaningful old/new comparison.
4. Owner approves or rejects it.
5. On approval, the server re-checks the current repository version to prevent overwriting a newer change.
6. Server publishes the approved change to the correct project's approved working branch.
7. The system records the result and commit/version reference.
8. Production deployment remains a separate, explicitly approved release step unless a later decision authorizes a different deployment workflow.

### D. Deletion and recovery
- Assistant: no delete or archive permission unless the Owner explicitly changes this policy later.
- Owner: archive, restore, and permanently delete.
- Prefer archive/soft-delete first; permanent deletion requires a separate confirmation.
- Keep a recoverable previous version and audit event before destructive operations.
- Bulk deletion must show the exact affected items before confirmation.

### E. Dictionary and browser-local data
- The dictionary's existing browser-local additions must be inventoried and migrated carefully if central shared editing is approved.
- Do not silently discard existing local entries.
- Define a one-time import/reconciliation procedure and conflict handling before migration.
- Keep visitor/local student progress storage separate from shared learning content and admin review data.

---

## 5. Permission matrix

| Capability | Owner | Assistant |
|---|---:|---:|
| View admin content | Yes | Yes |
| Create content draft | Yes | Yes |
| Edit content draft | Yes | Yes |
| Submit a change for review | Yes | Yes |
| Approve/reject assistant request | Yes | No |
| Publish approved content | Yes | No |
| Archive content | Yes | No |
| Restore archived content | Yes | No |
| Permanently delete content | Yes | No |
| Manage assistants and roles | Yes | No |
| View full audit log | Yes | No |
| Change system/repository settings | Yes | No |

The Owner may edit and publish directly. Assistant changes always require approval.

---

## 6. Data model to validate before implementation

The following is a logical model, not a final database schema:

- **AdminUser:** identity UID, display name, role, active/disabled status, allowed project scope, created/updated timestamps.
- **ReviewRequest:** project ID, content type, target content ID, operation (create/update), proposed payload, base content version, submitter UID, status, timestamps.
- **AuditEvent:** actor UID, project ID, action, target ID, request ID, before/after version references, timestamp, outcome.
- **ContentVersion:** project ID, content type, target ID, repository commit/blob reference, version metadata.
- **AdminSettings:** approved project mappings and server-side configuration references; never store repository secrets in browser-readable settings.

The exact storage provider and Firestore collection layout must be decided after reviewing the current Firebase projects, authentication configuration, rules, and Vercel limits.

---

## 7. Conflict and safety rules

- Every edit must include the version it was based on.
- If the source content changed after an Assistant opened it, block silent overwrite and ask for a refresh/reconciliation.
- Validate required fields, IDs, references, and content structure before accepting a request.
- Prevent duplicate IDs and accidental cross-project writes.
- Keep A1/A2/B1 content mappings explicit; never infer a destination repository from a user-editable field.
- Log failed as well as successful publish attempts without logging secrets.
- Do not store GitHub tokens in localStorage, sessionStorage, HTML, or client-side JavaScript.
- Keep student progress and personal data out of the shared content publishing workflow.

---

## 8. Phase 0 work plan and deliverables

### Step 0.1 — Repository and content inventory
For each `website-url` branch:
- List all editable content types and their source files.
- Trace add, edit, delete, and save entry points.
- Record whether each content type is GitHub-backed, Firebase-backed, browser-local, or mixed.
- Record schema differences and project-specific behavior.

**Deliverable:** A1/A2/B1 content and save-path inventory.

### Step 0.2 — Security and identity audit
- Trace the current admin gate and credential lifecycle.
- Identify every client-side write/delete credential and direct API call.
- Review Firebase Auth and Firestore rules.
- Identify the minimum server-side checks required for Owner and Assistant roles.

**Deliverable:** Security gap report and proposed server-side authorization boundary.

### Step 0.3 — Hosting and cost feasibility
- Review current Vercel project settings and Hobby constraints.
- Review Firebase services already in use and their free-tier constraints.
- Compare the smallest viable implementation options.
- Do not enable billing or add paid services.

**Deliverable:** Free-tier-compatible architecture recommendation with limitations clearly stated.

### Step 0.4 — Central dashboard structure
- Decide the central dashboard repository/location.
- Define project configuration mapping for A1/A2/B1.
- Define navigation and shared UI boundaries.
- Keep student-facing apps unchanged in this phase.

**Deliverable:** Dashboard structure and repository plan.

### Step 0.5 — Migration and rollout plan
- Define how existing admin workflows will coexist during testing.
- Define safe migration for dictionary-local data.
- Define test cases for Owner, Assistant, unauthorized requests, conflicts, rejection, approval, archive, restore, and rollback.
- Define preview-only validation and an explicit production approval gate.

**Deliverable:** Phased implementation plan, test checklist, rollback plan, and list of files/services to be changed.

---

## 9. Acceptance criteria before Phase 1

Phase 0 is complete only when:
- Every editable content type in A1/A2/B1 has a documented source and save path.
- The current credential exposure and write paths are fully mapped.
- The Owner/Assistant rules are enforced by a defined server-side design.
- The dashboard's repository and hosting location are decided.
- Firebase and Vercel feasibility is confirmed without assuming paid features.
- Existing student progress and content are protected from accidental migration or deletion.
- The user has reviewed and explicitly approved the Phase 1 implementation plan.

---

## 10. Explicit approval gates

No implementation starts until the Owner approves the Phase 0 findings and Phase 1 plan.

The following require separate explicit approval:
- Creating a new GitHub repository.
- Adding or changing Firebase Authentication providers, collections, or security rules.
- Adding Vercel environment variables or changing project settings.
- Changing any existing student app code.
- Changing branch protection or publishing content to a student-facing branch.
- Merging to `main`.
- Production deployment.
- Enabling any paid service or billing.

**Current state:** Documentation/planning only. No application code, Firebase rules, Vercel configuration, production content, or deployment has been changed.
