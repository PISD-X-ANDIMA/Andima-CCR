# Branch Cleaning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Safely delete stale C1 feature branches (`feat/c1*`, `feature/c1*`, `feature-c1*`, case-insensitive) on local and `origin` whose latest commit is older than 14 days (`< 2026-11-19 17:11:11 +0700`), without touching `main`, `staging`, `development`, active branches (`<= 14 days`), non-C1 branches, `upstream`, or creating any commits.

**Architecture:** Compute the exact cutoff (`2026-11-19 17:11:11 +0700`) via `git for-each-ref`, verify the exact candidate list against the exclusion rules (`main`, `staging`, `development`, `HEAD`, `backup/*`, `upstream/*`, non-C1 branches), delete remote `origin` branches via `git push origin --delete` using the user's configured Git credentials (`Stevanus Immanuel`), delete local branches via `git branch -D`, and prune stale remote-tracking refs with `git fetch --prune origin`.

**Tech Stack:** Git CLI, PowerShell.

**Spec:** User To-Do request `<branch cleaning>`.

## Global Constraints

- NEVER delete `main`, `staging`, `development`, `HEAD` (`feat/C1-Rev-02Des`), or any `upstream/*` branch.
- NEVER delete any branch with latest commit within the last 14 days (`>= 2026-11-19 17:11:11 +0700`).
- ONLY delete branches matching C1 prefixes (`^(feat|feature)[/-]c1` case-insensitive).
- NEVER create commits, amend commits, or touch working-tree files; use only `git branch -D` and `git push origin --delete` with the user's own Git account (`Stevanus Immanuel <stevanusimmanuel545@gmail.com>`).

## Review Focus

- Cutoff boundary (`2026-11-19`): `feat/C1-Rev-10Nov` (`2026-11-19 01:50:16 +0700`) is >14 days old relative to `2026-12-03 17:11:11 +0700`, while `feat/C1-Rev-UploadDocument` (`2026-11-21 22:29:10 +0700`) is <14 days old and MUST be kept.
- Non-C1 branches older than 2 weeks (`feature/B2-login`, `feature/C2-02-form-step-1`, `feat/mergec2&c1`, `backup/*`): MUST NOT be deleted.
- Zero contributor footprint: deleting refs never creates commits or modifies git authorship.

---

### Task 1: Delete Stale `origin` and Local C1 Branches (> 14 Days)

**Files:**
- None (Git ref operations only)

**Target Branches to Delete (Latest commit < `2026-11-19 17:11:11 +0700`):**

Remote (`origin`) — 10 branches:
1. `feat/C1-Rev-10Nov` (`2026-11-19 01:50:16 +0700`)
2. `feat/C1-rev-ToggleBahasa` (`2026-11-18 23:56:57 +0700`)
3. `feat/C1-bugfix` (`2026-11-11 21:31:07 +0700`)
4. `feat/c1-mergefeatc1` (`2026-10-16 17:15:50 +0700`)
5. `feat/c1-membantuwebdev` (`2026-10-14 10:08:02 +0700`)
6. `feature/C1-04-overdue-alert` (`2026-10-08 00:52:25 +0700`)
7. `feature-C1-02-Sales-&-Outstanding-Overview` (`2026-10-02 05:33:43 +0700`)
8. `feature/C1-01-Upload-&-Validation` (`2026-10-02 04:36:17 +0700`)
9. `feature/C1-003-customer-analytics-` (`2026-10-02 03:37:25 +0700`)
10. `feature/C1-02-Sales-&-Outstanding-Overview` (`2026-10-01 21:14:10 +0700`)

Local — 7 branches:
1. `feat/C1-Rev-10Nov` (`2026-11-19 01:50:16 +0700`)
2. `feat/C1-bugfix` (`2026-11-11 21:31:07 +0700`)
3. `feat/c1-mergefeatc1` (`2026-10-16 17:15:50 +0700`)
4. `feature-C1-02-Sales-&-Outstanding-Overview` (`2026-10-02 05:33:43 +0700`)
5. `feature/C1-01-Upload-&-Validation` (`2026-10-02 04:36:17 +0700`)
6. `feature/C1-MergingC1FEAT` (`2026-10-02 04:36:17 +0700`)
7. `feature/c1-mergefeatc1` (`2026-10-02 04:36:17 +0700`)

- [ ] **Step 1: Verify Git identity & current working tree**

Run: `git config user.name; git config user.email; git status -sb`
Expected: `Stevanus Immanuel`, `stevanusimmanuel545@gmail.com`, clean working tree on `feat/C1-Rev-02Des`.

- [ ] **Step 2: Delete the 10 stale C1 branches from `origin`**

Run:
```powershell
git push origin --delete `
  "feat/C1-Rev-10Nov" `
  "feat/C1-rev-ToggleBahasa" `
  "feat/C1-bugfix" `
  "feat/c1-mergefeatc1" `
  "feat/c1-membantuwebdev" `
  "feature/C1-04-overdue-alert" `
  "feature-C1-02-Sales-&-Outstanding-Overview" `
  "feature/C1-01-Upload-&-Validation" `
  "feature/C1-003-customer-analytics-" `
  "feature/C1-02-Sales-&-Outstanding-Overview"
```
Expected: All 10 remote refs deleted cleanly.

- [ ] **Step 3: Delete the 7 stale local C1 branches and prune remote-tracking refs**

Run:
```powershell
git branch -D `
  "feat/C1-Rev-10Nov" `
  "feat/C1-bugfix" `
  "feat/c1-mergefeatc1" `
  "feature-C1-02-Sales-&-Outstanding-Overview" `
  "feature/C1-01-Upload-&-Validation" `
  "feature/C1-MergingC1FEAT" `
  "feature/c1-mergefeatc1"
git fetch --prune origin
```
Expected: All 7 local refs deleted and stale `origin/*` tracking refs pruned.

- [ ] **Step 4: Verify remaining branches**

Run: `git branch -a`
Expected: `main`, `staging`, `development`, all active branches (`<= 14 days`), and non-C1 branches remain intact; zero stale C1 branches (`> 14 days`) remain.
