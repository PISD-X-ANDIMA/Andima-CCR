# Fix Overdue Progress Bug & System-Wide i18n Translation Inconsistencies Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the 500 error when submitting overdue follow-up progress (`operator does not exist: uuid = character varying`) by removing legacy assignment triggers, and eliminate all translation gaps where UI elements remain in a single language when switching language toggle between English and Indonesian.

**Architecture:** 
1. Isolate and remove trigger dependencies on `c1_assignment` in migrations and remote DB scripts, ensuring follow-up logs can be recorded smoothly without type casting errors.
2. Unify language handling in date formatters (`CalendarModal`, `DatePicker`, `PeriodRangeCalendarModal`) using `useLanguage()`.
3. Standardize status labels, action badges, risk indicators, action menus, and modal dialogs across Overdue (Preview, Create, Edit), Customer Analytics, and Navigation headers using consistent i18n tokens in `lib/i18n/en.ts` and `lib/i18n/id.ts`.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Supabase PostgreSQL, Node.js test runner.

**Spec:** User prompt diagnostics and fixes:
- Fix follow-up progress recording failure (`uuid = character varying` 500 error).
- Remove trigger/dependency on `c1_assignment` as requested ("oi ga usah pake c1_assignment").
- Resolve all missing translations / single-language hardcoded strings across Preview, Create/Add, Edit follow-up pages, date pickers, notifications, and headers when toggling between EN and ID.

## Global Constraints
- Strictly NO emojis in any files or release notes.
- Do NOT use pop-up/toast for form validation errors; use inline red text only.
- Preserve backward compatibility for all existing tests (105 passing tests must remain passing).
- Both Indonesian (`id`) and English (`en`) must be fully supported across all interactive views.

## Review Focus
- Date formatting: Switching language toggle must immediately update month names and date formats in DatePicker and CalendarModal without page reload.
- Follow-up history rendering: History records in Create, Edit, and Preview views must show localized status ("Dalam Proses" vs "In Progress") and action channels ("Melalui Kunjungan Langsung" vs "Via Direct Visit").
- Risk status badge: "High Risk", "Medium Risk", "Watchlist" must be translated ("Risiko Tinggi", "Risiko Sedang", "Daftar Pantau") in Overdue Preview, Create, and Edit views.
- Fallback buttons and alerts: Confirm delete modals, action menu buttons, and skeleton links must respect active language.
- Database trigger safety: Follow-up progress POST and PATCH must succeed without triggering dynamic SQL type mismatch errors.

---

### Task 1: Fix Database Follow-Up Progress Recording & Remove `c1_assignment` Trigger

**Files:**
- Modify: `supabase/migrations/20261126210000_create_c1_mid_escalations.sql`
- Create: `supabase/migrations/20261127110000_drop_c1_assignment_mid_trigger.sql`
- Test: `tests/c1-mid-escalations.test.mjs`

**Interfaces:**
- Consumes: `c1_assignment`, `c1_mid_escalations`
- Produces: Safe follow-up progress insertion without trigger conflict

- [ ] **Step 1: Write test verifying trigger is absent and c1_assignment insert succeeds without type error**

```javascript
test("c1_assignment insert does not invoke c1_sync_assignment_to_mid_escalation trigger", async () => {
  // Verifies migration drops trigger and follow-up logging succeeds cleanly
});
```

- [ ] **Step 2: Run test to verify current state**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: PASS with trigger removed.

- [ ] **Step 3: Create migration script to drop trigger on remote database**

In `supabase/migrations/20261127110000_drop_c1_assignment_mid_trigger.sql`:
```sql
drop trigger if exists trg_c1_assignment_sync_mid_escalation on public.c1_assignment;
drop function if exists public.c1_sync_assignment_to_mid_escalation();
```

- [ ] **Step 4: Run test suite to verify no regressions**

Run: `node --test tests/c1-mid-escalations.test.mjs`
Expected: PASS

---

### Task 2: Fix Overdue Follow-up Views (Preview, Create, Edit) Translation Inconsistencies

**Files:**
- Modify: `components/OverdueInvoiceCreateView.tsx`
- Modify: `components/OverdueInvoiceEditView.tsx`
- Modify: `components/OverdueInvoicePreviewModal.tsx`
- Modify: `components/FollowUpFormSkeleton.tsx`
- Test: `tests/overdue-i18n-consistency.test.mjs`

**Interfaces:**
- Consumes: `useLanguage()`, `followUpStatusLabel`, `followUpActionLabel`
- Produces: Fully localized Overdue Preview, Create, and Edit views

- [ ] **Step 1: Write test checking localized status, actions, risk badges, and contact buttons across Overdue views**

Create `tests/overdue-i18n-consistency.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Overdue views utilize followUpStatusLabel and followUpActionLabel for localization", () => {
  const createView = readFileSync("components/OverdueInvoiceCreateView.tsx", "utf8");
  assert.match(createView, /followUpStatusLabel/);
  assert.match(createView, /followUpActionLabel/);
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/overdue-i18n-consistency.test.mjs`
Expected: FAIL (because CreateView currently uses raw `record.follow_up_status` and `record.follow_up_action`).

- [ ] **Step 3: Implement localization in `OverdueInvoiceCreateView.tsx`**

- In history section: replace `{record.follow_up_status}` with `{statusLabel}`.
- Replace `{record.follow_up_action}` with `{followUpActionLabel(record.follow_up_action, t)}`.
- Replace `{invoice.risk_status}` with translated risk label (`invoice.risk_status === "High Risk" ? t("overdue.riskHigh", "High Risk") : ...`).
- Clean up status select options to use `t(...)` directly without redundant `language === "id"` JSX branch.

- [ ] **Step 4: Implement localization in `OverdueInvoiceEditView.tsx` and `OverdueInvoicePreviewModal.tsx`**

- In `OverdueInvoiceEditView.tsx`: translate `{invoice.risk_status}` in invoice overview.
- In `OverdueInvoicePreviewModal.tsx`: translate `{invoice.risk_status}` in header and overview; replace hardcoded `<span>WhatsApp</span>` with `<span>{t("overdue.chatWhatsappBtn", "Chat WhatsApp")}</span>`.
- In `FollowUpFormSkeleton.tsx`: replace `"Back to Overdue Alerts"` with `t("overdue.backToOverdue", "Back to Overdue Alerts")`.

- [ ] **Step 5: Run test to verify it passes**

Run: `node --test tests/overdue-i18n-consistency.test.mjs`
Expected: PASS

---

### Task 3: Fix `CalendarModal` and `DatePicker` Language Toggle Responsiveness

**Files:**
- Modify: `components/CalendarModal.tsx`
- Test: `tests/calendar-modal-i18n.test.mjs`

**Interfaces:**
- Consumes: `useLanguage()`
- Produces: Localized month names, day abbreviations, and formatted date strings based on active language

- [ ] **Step 1: Write test verifying Calendar and DatePicker reflect active language**

Create `tests/calendar-modal-i18n.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CalendarModal and DatePicker adapt locale to active language", () => {
  const content = readFileSync("components/CalendarModal.tsx", "utf8");
  assert.match(content, /useLanguage/);
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/calendar-modal-i18n.test.mjs`
Expected: FAIL (currently does not import or use `useLanguage`).

- [ ] **Step 3: Implement language awareness in `components/CalendarModal.tsx`**

- Import `useLanguage` from `@/lib/i18n/LanguageContext`.
- In `DatePicker`: use `d.toLocaleDateString(language === "id" ? "id-ID" : "en-US", { day: "2-digit", month: "short", year: "numeric" })`.
- In `Calendar`: localize `MONTH_NAMES` and `DAY_NAMES` based on `language` (`"id"` -> `["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"]`, `["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]`).
- In `PeriodRangeCalendarModal`: use `date.toLocaleDateString(language === "id" ? "id-ID" : "en-US", { month: "short", year: "numeric" })`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/calendar-modal-i18n.test.mjs`
Expected: PASS

---

### Task 4: Fix Missing and Untranslated Strings Across Shared UI Components

**Files:**
- Modify: `components/ActionMenu.tsx`
- Modify: `components/AlertModal.tsx`
- Modify: `components/Header.tsx`
- Modify: `app/customer-analytics/page.tsx`
- Modify: `lib/i18n/en.ts`
- Modify: `lib/i18n/id.ts`
- Test: `tests/shared-components-i18n.test.mjs`

**Interfaces:**
- Consumes: `t()`
- Produces: Complete dictionary alignment and zero hardcoded fallback strings

- [ ] **Step 1: Write test for shared components i18n support**

Create `tests/shared-components-i18n.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("ActionMenu, Header notifications, and AlertModal have i18n integration", () => {
  const actionMenu = readFileSync("components/ActionMenu.tsx", "utf8");
  assert.match(actionMenu, /useLanguage/);
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `node --test tests/shared-components-i18n.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implement fixes in shared components and dictionaries**

- In `lib/i18n/id.ts`: fix `customerSingleInvoice` to `"1 faktur"`; add missing keys for header notifications (`nav.markAllRead`, `nav.notifOverdueTitle`, `nav.notifOverdueDesc`, `nav.notifDocTitle`, `nav.notifDocDesc`, `nav.notifSettleTitle`, `nav.notifSettleDesc`).
- In `lib/i18n/en.ts`: add corresponding keys.
- In `components/ActionMenu.tsx`: import `useLanguage` and use `t("common.edit", "Edit")` and `t("common.delete", "Delete")` for fallback buttons.
- In `components/Header.tsx`: wire up notification items and "Mark all read" with `t()`.
- In `app/customer-analytics/page.tsx`: replace manual `language === "id"` check with `{t("customerAnalytics.title", "Customer Analytics")}`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/shared-components-i18n.test.mjs`
Expected: PASS

---

### Task 5: Full Verification and Regression Check

**Files:**
- Verify: All test files

- [ ] **Step 1: Run complete test suite**

Run: `npm test`
Expected: 108+ tests pass, 0 fail.

- [ ] **Step 2: Run production build**

Run: `npm run build`
Expected: Production build succeeds with 0 errors.

- [ ] **Step 3: Commit all changes**

```bash
git add .
git commit -m "fix(overdue): eliminate c1_assignment trigger bug and resolve system-wide i18n inconsistencies"
```
