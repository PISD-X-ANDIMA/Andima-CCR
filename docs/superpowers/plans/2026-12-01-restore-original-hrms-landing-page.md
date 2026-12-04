# Restore Original HRMS Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the exact Landing Page structure, visual design, and module cards from `D:\Stev\Kuliah\Sem 5\PISD\Andima-HRMS-Gabungan-D1-D4\components\landing\LandingPage.tsx`, connecting the Finance module card directly to the CCR system (`/sales-overview`).

**Architecture:**
1. Revert `components/landing/LandingPage.tsx` to replicate the exact code, layout, styling, and 6 enterprise module cards (`mid`, `commercial`, `customer_success`, `hr`, `it`, `finance`) from the HRMS source.
2. Configure the `finance` module card as available (`available: true`) linking to `/sales-overview`, while keeping the other 5 modules locked as unavailable (`copy.unavailable` / "Belum tersedia").
3. Ensure language switching works seamlessly with the existing `LanguageContext` using the HRMS rounded-full toggle pill style.
4. Align tests in `tests/login-landing-forgot-password.test.mjs` to verify the 6 HRMS modules and Finance-to-CCR link.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind CSS 4, Lucide React, Node.js native test runner.

**Spec:** User prompt requirement:
Keep the landing page from `D:\Stev\Kuliah\Sem 5\PISD\Andima-HRMS-Gabungan-D1-D4` unchanged in structure, visual styling, and cards, connecting the Finance module option to CCR (`/sales-overview`).

## Global Constraints

- Strictly NO EMOJIS in code, comments, plans, commit messages, or responses.
- Single source of truth for C1 remains Neon Serverless Postgres and Neon Object Storage (`c1-document-uploads`).
- The `docs/` folder must remain ignored in `.gitignore` and untracked in Git.
- All 134+ tests must pass, `npm run typecheck` must pass with 0 errors, and `npm run build` must succeed.

## Review Focus

1. Visual fidelity: the landing page must present the exact 6 modules with their distinct pastel background colors (`#EFF6FF`, `#E6F9F0`, `#E0F2FE`, `#FEF2F2`, `#FAF5FF`, `#FFF7ED`), border colors, and circular action badges from HRMS.
2. Finance module connectivity: clicking "Open Module" / "Masuk Modul" on the Finance card navigates to `/sales-overview`.
3. Locked modules: MID, Commercial, Customer Success, HR, and IT cards remain disabled with lock icons and "Not available yet" / "Belum tersedia".
4. Direct logout: clicking the logout button on the Landing Page signs out immediately and redirects to `/login`.

---

### Task 1: Replicate Original HRMS LandingPage Component with Finance Connected to CCR

**Files:**
- Modify: `components/landing/LandingPage.tsx`
- Modify: `components/landing/LandingLogoutButton.tsx`
- Modify: `app/page.tsx`
- Modify: `tests/login-landing-forgot-password.test.mjs`

**Interfaces:**
- Consumes: `useLanguage` from `@/lib/i18n/LanguageContext`, `LandingLogoutButton`
- Produces: Exact HRMS landing page layout with Finance linking to `/sales-overview`

- [ ] **Step 1: Write the failing test for the 6 original modules and Finance-to-CCR link**

Update `tests/login-landing-forgot-password.test.mjs`:
```javascript
test("Landing page implements exact HRMS 6 modules and connects Finance to CCR", () => {
  const landingContent = fs.readFileSync("components/landing/LandingPage.tsx", "utf8");
  assert.match(landingContent, /id:\s*"mid"/);
  assert.match(landingContent, /id:\s*"commercial"/);
  assert.match(landingContent, /id:\s*"customer_success"/);
  assert.match(landingContent, /id:\s*"hr"/);
  assert.match(landingContent, /id:\s*"it"/);
  assert.match(landingContent, /id:\s*"finance"/);
  assert.match(landingContent, /Finance, Accounting & Tax/);
  assert.match(landingContent, /\/sales-overview/);
  assert.doesNotMatch(landingContent, /id:\s*"ccr"/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/login-landing-forgot-password.test.mjs`
Expected: FAIL due to previous custom `id: "ccr"`.

- [ ] **Step 3: Update `components/landing/LandingPage.tsx` to match HRMS source**

1. Set `MODULES` to the exact 6 HRMS definitions:
   - `mid`: Management Information Dashboard
   - `commercial`: Commercial Department
   - `customer_success`: Customer Success Department
   - `hr`: Human Capital & Management
   - `it`: Information Security Management
   - `finance`: Finance, Accounting & Tax (`available: true`, `href: "/sales-overview"`)
2. Restore exact card JSX, classes, styles, and badges from `D:\Stev\Kuliah\Sem 5\PISD\Andima-HRMS-Gabungan-D1-D4\components\landing\LandingPage.tsx`.
3. Keep the rounded pill language toggle matching the HRMS header style.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/login-landing-forgot-password.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit changes**

```bash
git add components/landing/LandingPage.tsx tests/login-landing-forgot-password.test.mjs
git commit -m "fix(landing): restore exact hrms landing page design and link finance to ccr"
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

- [ ] **Step 4: Commit any remaining changes**

```bash
git commit -m "chore: verify test suite and build for restored landing page"
```
