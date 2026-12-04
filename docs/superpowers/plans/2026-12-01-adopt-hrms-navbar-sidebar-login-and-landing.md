# Adopt HRMS Navbar, Sidebar, Login, and Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Synchronize the CCR application's navbar, sidebar, login system (with forgot password), and post-login landing page module picker with the design system from `D:\Stev\Kuliah\Sem 5\PISD\Andima-HRMS-Gabungan-D1-D4`, re-enable CRUD popup alerts, and remove the logout confirmation popup alert.

**Architecture:** 
1. Port the glassmorphic login screen styling and add a dedicated `/forgot-password` workflow, routing successful logins to `/` (the enterprise module landing page).
2. Implement `/` using `components/landing/LandingPage.tsx`, featuring a Customer Credit Risk (CCR) card linking to `/sales-overview`.
3. Synchronize `components/sidebar.tsx` and `components/Header.tsx` with the HRMS tribe visual standard: sticky 58px navbar, blue hamburger button, brand logo linking to `/`, collapsible CCR menu items (`/sales-overview`, `/uploaded-documents`, `/customer-analytics`, `/overdue-alert`), and direct logout without confirmation dialog.
4. Set `ENABLE_POPUP_ALERTS: true` in `lib/uiFeedbackConfig.ts` while eliminating the logout confirmation modal from `components/appshell.tsx` and `components/sidebar-context.tsx`.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind CSS 4, Prisma 6, Lucide React, SweetAlert2, Node.js native test runner.

**Spec:** User prompt requirements:
1. Replace sidebar and navbar with the ones from `D:\Stev\Kuliah\Sem 5\PISD\Andima-HRMS-Gabungan-D1-D4`, adapted for CCR requirements (Sales Overview, Upload Document, Customer Analysis, Overdue Alert).
2. Apply the new login system from `D:\Stev\Kuliah\Sem 5\PISD\Andima-HRMS-Gabungan-D1-D4` with forgot password and post-login landing page module picker connected to CCR.
3. Re-enable pop up alerts for CRUD operations across each section, and remove the confirmation alert on logout (direct logout).

## Global Constraints

- Strictly NO EMOJIS in code, comments, plans, commit messages, or responses.
- Single source of truth for C1 remains Neon Serverless Postgres and Neon Object Storage (`c1-document-uploads`).
- The `docs/` folder must remain ignored in `.gitignore` and untracked in Git.
- Desktop sidebar width 250px/260px, navbar height 58px (`h-[58px]`).
- All 130+ unit tests must pass, TypeScript typecheck must pass with 0 errors, and Next.js build must succeed.

## Review Focus

1. Direct logout execution: clicking logout in Sidebar or Landing Page immediately calls `/api/auth/logout`, clears tokens, and redirects to `/login` without triggering any confirmation modal.
2. CRUD popups active: deleting a document in `/uploaded-documents` or saving/deleting follow-up logs in `/overdue-alert` displays the confirmation or success modal.
3. Post-login navigation: successful login redirects to `/`, which displays the Landing Page with the CCR card linking to `/sales-overview`.
4. Logo navigation: clicking the brand logo in the Sidebar navigates the user back to `/` (Landing Page).
5. Forgot password flow: clicking "Forgot Password?" navigates to `/forgot-password` with email submission and return to login link.

---

### Task 1: Re-enable CRUD Popups and Remove Logout Modal

**Files:**
- Modify: `lib/uiFeedbackConfig.ts`
- Modify: `components/appshell.tsx`
- Modify: `components/sidebar-context.tsx`
- Modify: `tests/feedback-suppression.test.mjs`

**Interfaces:**
- Consumes: `UI_FEEDBACK_CONFIG` from `lib/uiFeedbackConfig.ts`
- Produces: `ENABLE_POPUP_ALERTS: true` for all CRUD modals, with `ConfirmDeleteModal` removed from logout.

- [ ] **Step 1: Write the failing test for CRUD active and logout direct**

Update `tests/feedback-suppression.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("UI feedback configuration enables popup alerts and notifications for CRUD", () => {
  const config = readFileSync("lib/uiFeedbackConfig.ts", "utf8");
  assert.match(config, /ENABLE_POPUP_ALERTS:\s*true/);
  assert.match(config, /ENABLE_NOTIFICATIONS:\s*true/);
});

test("appshell does not contain a logout confirmation modal", () => {
  const appshell = readFileSync("components/appshell.tsx", "utf8");
  assert.doesNotMatch(appshell, /isLogoutConfirmOpen/);
  assert.doesNotMatch(appshell, /confirmLogoutTitle/);
});

test("sidebar-context does not manage logout confirmation modal state", () => {
  const sidebarContext = readFileSync("components/sidebar-context.tsx", "utf8");
  assert.doesNotMatch(sidebarContext, /isLogoutConfirmOpen/);
  assert.doesNotMatch(sidebarContext, /requestLogout/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/feedback-suppression.test.mjs`
Expected: FAIL due to `ENABLE_POPUP_ALERTS: false` and presence of `isLogoutConfirmOpen`.

- [ ] **Step 3: Update `lib/uiFeedbackConfig.ts`, `components/appshell.tsx`, and `components/sidebar-context.tsx`**

1. In `lib/uiFeedbackConfig.ts`, set:
   ```typescript
   export const UI_FEEDBACK_CONFIG = {
     ENABLE_POPUP_ALERTS: true,
     ENABLE_NOTIFICATIONS: true,
   } as const;
   ```
2. In `components/sidebar-context.tsx`, remove `isLogoutConfirmOpen`, `requestLogout`, and `closeLogoutConfirm`.
3. In `components/appshell.tsx`, remove `isLogoutConfirmOpen`, `closeLogoutConfirm`, and `<ConfirmDeleteModal />` for logout.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/feedback-suppression.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit changes**

```bash
git add lib/uiFeedbackConfig.ts components/appshell.tsx components/sidebar-context.tsx tests/feedback-suppression.test.mjs
git commit -m "feat(ui): re-enable crud popup alerts and remove logout confirmation modal"
```

---

### Task 2: Synchronize Sidebar and Navbar with HRMS Tribe Standard

**Files:**
- Modify: `components/sidebar.tsx`
- Modify: `components/Header.tsx`
- Modify: `tests/navbar-skeleton.test.mjs`

**Interfaces:**
- Consumes: `useLanguage` from `@/lib/i18n/LanguageContext`, `useSidebar` from `@/components/sidebar-context`, `HeaderAccount` from `@/components/headeraccount`
- Produces: Standardized Tribe Navbar (58px height, blue hamburger button, breadcrumb, language toggle, notification bell, header account) and Sidebar (logo linking to `/`, CCR submenu with Sales Overview, Uploaded Documents, Customer Analytics, Overdue Alert, direct red pill logout).

- [ ] **Step 1: Write the failing test for updated sidebar and header behavior**

Update `tests/navbar-skeleton.test.mjs`:
```javascript
test("Sidebar brand logo links to landing page / and implements direct logout", () => {
  const sidebarContent = fs.readFileSync(path.join(rootDir, "components/sidebar.tsx"), "utf8");
  assert.match(sidebarContent, /href="\/"/);
  assert.match(sidebarContent, /handleSignOut/);
  assert.doesNotMatch(sidebarContent, /requestLogout/);
});

test("Sidebar contains all CCR navigation items", () => {
  const sidebarContent = fs.readFileSync(path.join(rootDir, "components/sidebar.tsx"), "utf8");
  assert.match(sidebarContent, /\/sales-overview/);
  assert.match(sidebarContent, /\/uploaded-documents/);
  assert.match(sidebarContent, /\/customer-analytics/);
  assert.match(sidebarContent, /\/overdue-alert/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/navbar-skeleton.test.mjs`
Expected: FAIL due to `href="/sales-overview"` on the logo and `requestLogout` in sidebar.

- [ ] **Step 3: Implement HRMS styling in `components/sidebar.tsx` and `components/Header.tsx`**

1. In `components/sidebar.tsx`:
   - Change top logo link from `/sales-overview` to `/` (Landing Page).
   - In logout button, invoke `handleSignOut()` directly upon click instead of `requestLogout()`.
   - Ensure the red outlined pill styling matches HRMS: `border-2 border-[#d9364f] text-[#d9364f] hover:bg-[#d9364f] hover:text-white rounded-full`.
   - Maintain CCR items: Sales Overview (`/sales-overview`), Uploaded Documents (`/uploaded-documents`), Customer Analytics (`/customer-analytics`), Overdue Alert (`/overdue-alert`).
2. In `components/Header.tsx`:
   - Ensure header maintains 58px height (`h-[58px]`).
   - Burger button compartment: `#1565d8` background with rounded `[8px]`.
   - Title: `ANDIMA CCR` with separator `|` and breadcrumb.
   - Right side: language toggle (`EN` / `ID`), notification bell, and `HeaderAccount`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/navbar-skeleton.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit changes**

```bash
git add components/sidebar.tsx components/Header.tsx tests/navbar-skeleton.test.mjs
git commit -m "feat(navigation): synchronize sidebar and navbar with hrms tribe standard"
```

---

### Task 3: Implement Forgot Password and Enterprise Landing Page

**Files:**
- Create: `app/forgot-password/page.tsx`
- Create: `app/api/auth/forgot-password/route.ts`
- Create: `components/landing/LandingPage.tsx`
- Create: `components/landing/LandingLogoutButton.tsx`
- Modify: `app/login/page.tsx`
- Modify: `app/page.tsx`
- Create: `tests/login-landing-forgot-password.test.mjs`

**Interfaces:**
- Consumes: `prisma.user`, `prisma.b2Register`, `verifySessionToken`, `createClient`
- Produces: `/forgot-password` route, `/` landing page with CCR module card, updated `/login` with forgot password link and redirect to `/`.

- [ ] **Step 1: Write the failing test for forgot password, login redirect, and landing page**

Create `tests/login-landing-forgot-password.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Login page contains Forgot Password link and redirects to /", () => {
  const loginContent = fs.readFileSync("app/login/page.tsx", "utf8");
  assert.match(loginContent, /href="\/forgot-password"/);
  assert.match(loginContent, /Forgot Password\?/i);
  assert.match(loginContent, /router\.replace\([^)]*'\/'/);
});

test("Forgot password page exists with cargo glassmorphic layout", () => {
  const forgotContent = fs.readFileSync("app/forgot-password/page.tsx", "utf8");
  assert.match(forgotContent, /Reset Password/i);
  assert.match(forgotContent, /href="\/login"/);
});

test("Landing page exists and links to CCR module", () => {
  const landingContent = fs.readFileSync("components/landing/LandingPage.tsx", "utf8");
  assert.match(landingContent, /Customer Credit Risk/i);
  assert.match(landingContent, /\/sales-overview/);
  assert.match(landingContent, /LandingLogoutButton/);
});

test("Root page renders LandingPage when authenticated", () => {
  const rootContent = fs.readFileSync("app/page.tsx", "utf8");
  assert.match(rootContent, /LandingPage/);
  assert.match(rootContent, /redirect\("\/login"\)/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/login-landing-forgot-password.test.mjs`
Expected: FAIL due to missing files and missing links.

- [ ] **Step 3: Implement Forgot Password and Landing Page components**

1. Create `app/forgot-password/page.tsx`:
   - Glassmorphic card over cargo ship logistics background matching the login design.
   - Email input, reset password submit button, success/error alert banners, and "Back to Login" link.
2. Create `app/api/auth/forgot-password/route.ts`:
   - POST handler receiving `{ email }`, validating format, checking user existence, and returning JSON response with instructions.
3. Update `app/login/page.tsx`:
   - Add `<Link href="/forgot-password">Forgot Password?</Link>` positioned above or next to the password input.
   - On successful login, set `router.replace(body?.data?.redirect_to || '/');`.
4. Create `components/landing/LandingLogoutButton.tsx`:
   - Button that calls `/api/auth/logout` via POST, clears account state, and redirects to `/login`.
5. Create `components/landing/LandingPage.tsx`:
   - Header with PT. ANDIMA TRANSPORTINDO branding, language toggle, user greeting/role, and `LandingLogoutButton`.
   - Grid of module cards (Customer Credit Risk CCR, MID, Commercial, Human Resources, IT, Finance).
   - CCR module card marked available (`available: true`), with "Masuk Modul" / "Open Module" button linking to `/sales-overview`.
6. Update `app/page.tsx`:
   - Server Component reading session (`auth_token` via `verifySessionToken` or Supabase user).
   - If not authenticated, `redirect("/login")`.
   - If authenticated, resolve user name and role from `prisma.b2Register` / `getCcrProfile`, then render `<LandingPage />`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/login-landing-forgot-password.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit changes**

```bash
git add app/forgot-password/ app/api/auth/forgot-password/ components/landing/ app/login/page.tsx app/page.tsx tests/login-landing-forgot-password.test.mjs
git commit -m "feat(auth): implement forgot password and enterprise landing page with ccr module"
```

---

### Task 4: Full Suite Verification, Typecheck, and Production Build

**Files:**
- Modify: Any files requiring minor type adjustments or test alignment

- [ ] **Step 1: Run full unit test suite**

Run: `node --env-file=.env --test tests/*.test.mjs`
Expected: All tests PASS.

- [ ] **Step 2: Run TypeScript typecheck**

Run: `npm run typecheck`
Expected: 0 errors.

- [ ] **Step 3: Run production build**

Run: `npm run build`
Expected: Next.js build succeeds with static and dynamic pages generated.

- [ ] **Step 4: Commit any remaining adjustments**

```bash
git commit -m "chore: verify test suite, typecheck, and build"
```
