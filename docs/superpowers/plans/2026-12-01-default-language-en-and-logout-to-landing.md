# Default Language EN and Logout to Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set the application default language to English ("EN") and change the sidebar logout action to navigate back to the post-login Landing Page (`/`) instead of exiting to `/login`.

**Architecture:**
1. In `components/sidebar.tsx`, update `handleSignOut()` to navigate to `/` (the Landing Page) via `router.replace("/")` and `router.refresh()`, preserving the user's active session so they return to the enterprise module selector.
2. Maintain `LandingLogoutButton` on the Landing Page (`/`) for full account termination redirecting to `/login`.
3. In `lib/i18n/LanguageContext.tsx`, ensure English ("en") is the default language across all client components and SSR, and update server route copy (such as `app/api/auth/login/route.ts` and `app/page.tsx` metadata) to English defaults.
4. Add automated tests in `tests/language-and-logout-landing.test.mjs` verifying default language is "en" and sidebar logout directs to `/`.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Lucide React, Node.js native test runner.

**Spec:** User prompt requirements:
1. Default language must be "EN".
2. When clicking "logout" from the sidebar, return to the landing page (`/`) instead of exiting to `/login`.

## Global Constraints

- Strictly NO EMOJIS in code, comments, plans, commit messages, or responses.
- Single source of truth for C1 remains Neon Serverless Postgres and Neon Object Storage (`c1-document-uploads`).
- The `docs/` folder must remain ignored in `.gitignore` and untracked in Git.
- All 135+ tests must pass, `npm run typecheck` must pass with 0 errors, and `npm run build` must succeed.

## Review Focus

1. Sidebar logout redirect: clicking Logout in `components/sidebar.tsx` calls `router.replace("/")` to return to the Landing Page without deleting session cookies.
2. Landing Page logout: clicking Logout in `components/landing/LandingLogoutButton.tsx` terminates the session and redirects to `/login`.
3. Default language: on initial load without existing stored preferences, `language` is `"en"` and UI labels display in English.
4. Language toggle retains functionality: toggling to ID switches labels to Indonesian, and toggling back to EN restores English.

---

### Task 1: Update Sidebar Logout to Return to Landing Page and Set Default Language to EN

**Files:**
- Modify: `components/sidebar.tsx`
- Modify: `lib/i18n/LanguageContext.tsx`
- Modify: `app/page.tsx`
- Modify: `app/api/auth/login/route.ts`
- Create: `tests/language-and-logout-landing.test.mjs`

**Interfaces:**
- Consumes: `useLanguage` from `@/lib/i18n/LanguageContext`, `router.replace`
- Produces: Sidebar logout redirecting to `/`, default language `"en"`

- [ ] **Step 1: Write the failing test for default language EN and sidebar logout to landing**

Create `tests/language-and-logout-landing.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("LanguageContext defaults to en language", () => {
  const contextContent = fs.readFileSync("lib/i18n/LanguageContext.tsx", "utf8");
  assert.match(contextContent, /useState<Language>\("en"\)/);
  assert.match(contextContent, /language:\s*"en"/);
});

test("Sidebar logout redirects to landing page / instead of /login", () => {
  const sidebarContent = fs.readFileSync("components/sidebar.tsx", "utf8");
  assert.match(sidebarContent, /router\.replace\("\/"\)/);
  assert.doesNotMatch(sidebarContent, /router\.replace\("\/login"\)/);
});

test("Root landing page metadata defaults to English", () => {
  const rootContent = fs.readFileSync("app/page.tsx", "utf8");
  assert.match(rootContent, /title:\s*"Select Module/);
});

test("Login API route error responses default to English", () => {
  const loginRoute = fs.readFileSync("app/api/auth/login/route.ts", "utf8");
  assert.match(loginRoute, /Account has not been provisioned for CCR access/);
  assert.match(loginRoute, /Invalid email or password/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/language-and-logout-landing.test.mjs`
Expected: FAIL due to `router.replace("/login")` in `components/sidebar.tsx` and Indonesian error messages in `app/api/auth/login/route.ts`.

- [ ] **Step 3: Implement sidebar logout to `/` and English default copy**

1. In `components/sidebar.tsx`:
   Update `handleSignOut()`:
   ```typescript
   async function handleSignOut() {
     if (onSignOut) {
       onSignOut();
       return;
     }
     setIsInternalSigningOut(true);
     try {
       router.replace("/");
       router.refresh();
     } finally {
       setIsInternalSigningOut(false);
     }
   }
   ```
2. In `app/page.tsx`:
   Update metadata title to `"Select Module - PT Andima Transportindo"` and description to `"Landing page PT Andima Transportindo: select operational module."`.
3. In `app/api/auth/login/route.ts`:
   Update server-side error copy to English defaults:
   - `"Account has not been provisioned for CCR access."`
   - `"Email has not been confirmed."` / `"Invalid email or password."`
   - `"Login could not be processed."`
4. In `lib/i18n/LanguageContext.tsx`:
   Ensure default state is `"en"` and document language defaults to `"en"`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/language-and-logout-landing.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit changes**

```bash
git add components/sidebar.tsx lib/i18n/LanguageContext.tsx app/page.tsx app/api/auth/login/route.ts tests/language-and-logout-landing.test.mjs
git commit -m "feat(navigation): route sidebar logout to landing page and set default language to en"
```

---

### Task 2: Full Suite Verification, Typecheck, and Production Build

**Files:**
- Run checks on entire workspace

- [ ] **Step 1: Run full unit test suite**

Run: `node --env-file=.env --test tests/*.test.mjs`
Expected: All tests pass.

- [ ] **Step 2: Run TypeScript typecheck**

Run: `npm run typecheck`
Expected: 0 errors.

- [ ] **Step 3: Run production build**

Run: `npm run build`
Expected: Build succeeds with code 0.

- [ ] **Step 4: Commit any remaining adjustments**

```bash
git commit -m "chore: verify test suite and build for default en and logout to landing"
```
