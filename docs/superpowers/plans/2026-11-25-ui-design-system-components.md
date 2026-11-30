# UI/UX Design System Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement and standardize the UI design system components across the web application according to the approved Figma specifications (Modal Kalender, Pagination bar with page-size selector, Pop-up Alert Modals, Action Menu popup, Status Banner, and Pill Dropdown filters) with zero layout shifts or runtime errors.

**Architecture:** Create modular, reusable client components in `components/` matching the visual specifications from the 7 reference images. Enhance existing components (`Pagination.tsx`, `CustomDropdown.tsx`, `OverdueAlertView.tsx`, `OverdueInvoiceEditView.tsx`, `app/uploaded-documents/page.tsx`) with backward-compatible APIs so all existing pages continue functioning smoothly while adopting the modern design system.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide React icons, Node.js test runner (`node --test`).

**Spec:** UI/UX Design System screenshots provided by user (`media_1795603297187_f2b17e94.png`, `media_1795603312954_01ee1125.png`, `media_1795603326238_86a3e368.png`, `media_1795603365899_9f3a3c22.png`, `media_1795603387923_b8e36abd.png`, `media_1795603399995_4fa3fa56.png`, `media_1795603414763_f0ad0696.png`).

---

## Global Constraints

- Keep backward compatibility for all existing `Pagination` callers: `currentPage`, `totalPages`, `onPageChange`, `className`.
- Do not break existing automated test assertions in `tests/api-database.test.mjs`, `tests/overdue-polish.test.mjs`, and `tests/navbar-skeleton.test.mjs`.
- Maintain RBAC: Management role cannot edit/delete follow-up logs; Staff role has edit/delete permissions.
- Ensure strict TypeScript typing (`pnpm run typecheck` passes with 0 errors).
- Preserve bilingual support (Indonesian and English) via `useLanguage()` / `LanguageContext`.

---

## Review Focus

1. **Pagination Page-Size Changes:** Changing page size must reset or recalibrate current page if total pages decrease below current page.
2. **Calendar Date Calculations:** Month transitions across leap years or 28/30/31-day months must accurately compute day-of-week offsets and weekend colorings without timezone drift.
3. **Delete Modal Dismissal:** Clicking backdrop, "No" button, or pressing Escape must abort deletion without triggering API mutations.
4. **Dropdown Outside Click:** All dropdowns (Pagination page-size, ActionMenu, CustomDropdown) must close reliably when clicking outside or pressing Escape.
5. **No Layout Shift:** Dynamic popups, dropdowns, and calendar overlays must use fixed/absolute positioning with appropriate z-indices so table rows and headers do not shift.

---

### Task 1: Redesign Pagination Component with Page Size Selector (`components/Pagination.tsx`)

**Files:**
- Modify: `components/Pagination.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes:
  ```ts
  export interface PaginationProps {
    currentPage?: number;
    totalPages?: number;
    onPageChange?: (page: number) => void;
    className?: string;
    pageSize?: number;
    pageSizeOptions?: number[];
    onPageSizeChange?: (size: number) => void;
    showPageSize?: boolean;
    totalItems?: number;
  }
  ```
- Produces: Enhanced `Pagination` component rendering:
  - Left section (Image 3): `Page 1 of 10 | per halaman [ 10 ∨ ]` with active dropdown (Image 4) for `10, 20, 50, 100, 150`.
  - Right section (Image 3): Pill capsule container (`rounded-full border border-slate-200 bg-white px-3 py-1 flex items-center gap-1.5`) enclosing `<` prev button, active page blue circle (`bg-[#1D60FF] text-white w-6 h-6 rounded-full`), inactive page numbers, and `>` next button.

- [ ] **Step 1: Write the failing test for Pagination component**
```javascript
// tests/ui-components-design.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Pagination implements Figma spec: page-size dropdown and capsule pill page navigation", () => {
  const content = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.match(content, /pageSizeOptions/);
  assert.match(content, /rounded-full border border-slate-200/);
  assert.match(content, /bg-\[#1D60FF\]|bg-blue-600/);
  assert.match(content, /per halaman|per page/i);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL (file or regex match fails)

- [ ] **Step 3: Implement redesigned `Pagination` in `components/Pagination.tsx`**
Implement the unified layout with left side `Page 1 of 10 | per halaman [ 10 ∨ ]`, dropdown popup matching Image 4 with `[10, 20, 50, 100, 150]`, and right side pill capsule matching Image 3. Support both full-width mode and compact mode.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

- [ ] **Step 5: Integrate Pagination into views (`components/OverdueAlertView.tsx`, `app/customer-analytics/page.tsx`, `app/uploaded-documents/page.tsx`)**
Pass `pageSize={10}`, `onPageSizeChange`, and `totalItems` where applicable so table footers reflect the new Figma pagination layout.

---

### Task 2: Create Calendar & DatePicker Component (`components/CalendarModal.tsx`)

**Files:**
- Create: `components/CalendarModal.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces:
  ```ts
  export interface CalendarProps {
    value?: string | Date;
    onChange?: (dateString: string) => void;
    className?: string;
  }

  export interface CalendarModalProps extends CalendarProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
  }
  ```
  - Header: Month and Year e.g. "October 2026" with `<` and `>` chevron arrows on the right (Image 2).
  - Days of Week: `Sun`, `Mon`, `Tue`, `Wed`, `Thu`, `Fri`, `Sat` with `Sun` and `Sat` highlighted in red (`text-[#EF4444]`).
  - Day Grid: 7-column grid where Sunday and Saturday dates are colored in red (`text-[#EF4444]`), weekday dates in slate, and selected date in a solid blue rounded squircle/pill (`bg-[#2563EB] text-white font-bold`).

- [ ] **Step 1: Write the failing test for CalendarModal component**
```javascript
test("CalendarModal implements Figma spec: month navigation, weekend red styling, and blue active date pill", () => {
  const content = fs.readFileSync("components/CalendarModal.tsx", "utf8");
  assert.match(content, /text-\[#EF4444\]|text-red-500/);
  assert.match(content, /bg-\[#2563EB\]|bg-blue-600/);
  assert.match(content, /Sun/);
  assert.match(content, /Sat/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL with "no such file or directory components/CalendarModal.tsx"

- [ ] **Step 3: Implement `Calendar` and `CalendarModal` in `components/CalendarModal.tsx`**
Create the calendar logic: generate month grid, calculate offset from first day of month, style Sunday and Saturday columns with coral red, style weekdays with slate, render month/year header with arrow navigation, and emit ISO date string (`YYYY-MM-DD`) on click.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

- [ ] **Step 5: Integrate CalendarModal into Date selection inputs**
Integrate with date fields in `InvoiceDetailModal.tsx` (Payment Date) and `OverdueInvoiceCreateView.tsx` / `OverdueInvoiceEditView.tsx` (Promise to Pay Date) with a calendar button trigger that opens `CalendarModal`.

---

### Task 3: Create Pop-up Alert Modals (`components/AlertModal.tsx`)

**Files:**
- Create: `components/AlertModal.tsx`
- Modify: `app/uploaded-documents/page.tsx`, `components/OverdueInvoiceEditView.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces:
  ```ts
  export interface SuccessAlertModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    message?: string;
    buttonText?: string;
  }

  export interface ConfirmDeleteModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    loading?: boolean;
  }
  ```
  - **SuccessAlertModal** (Image 1 Left): Soft mint-green circular badge (`bg-[#D1FAE5]`) with emerald checkmark (`text-[#059669]`), centered title ("Pendaftaran Berhasil"), centered description, and solid blue "Yes" button (`bg-[#1D60FF]`).
  - **ConfirmDeleteModal** (Image 1 Right): Modal with 2px solid red border (`border-2 border-[#DC2626]`), large red circle with question mark (`border-4 border-[#DC2626]` and `?` icon), bold title ("Confirm To Delete?"), and two buttons side-by-side: "Yes" (blue `bg-[#1D60FF]`) and "No" (red `bg-[#DC2626]`).

- [ ] **Step 1: Write the failing test for AlertModal**
```javascript
test("AlertModal implements Figma spec: SuccessAlertModal (green check, blue Yes) and ConfirmDeleteModal (red border, question mark, Yes/No buttons)", () => {
  const content = fs.readFileSync("components/AlertModal.tsx", "utf8");
  assert.match(content, /SuccessAlertModal/);
  assert.match(content, /ConfirmDeleteModal/);
  assert.match(content, /border-2 border-\[#DC2626\]|border-red-600/);
  assert.match(content, /bg-\[#D1FAE5\]|bg-emerald-100/);
  assert.match(content, /bg-\[#1D60FF\]|bg-blue-600/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL with "no such file or directory components/AlertModal.tsx"

- [ ] **Step 3: Implement `SuccessAlertModal` and `ConfirmDeleteModal` in `components/AlertModal.tsx`**
Implement both modals with accessibility tags (`role="alertdialog"`, `aria-modal="true"`, focus trap/esc listener), exact styling from Image 1, and smooth fade-in animations.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

- [ ] **Step 5: Integrate `ConfirmDeleteModal` in `uploaded-documents/page.tsx` and `OverdueInvoiceEditView.tsx`**
Replace the old inline dialogs with `ConfirmDeleteModal`, preserving existing test contract (`deleteTarget.file_name`, `handleDeleteLog`, etc.).

---

### Task 4: Action Menu Popup & Status Banner Component (`components/ActionMenu.tsx` & `components/StatusBanner.tsx`)

**Files:**
- Create: `components/ActionMenu.tsx`
- Create: `components/StatusBanner.tsx`
- Modify: `components/OverdueAlertView.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces:
  - `ActionMenu`: Card popup matching Image 5 (`rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden min-w-[110px]`), top item "Edit" with `#E2E8F0` / dark text, bottom item "Delete" with red `#DC2626` text and top border.
  - `StatusBanner`: Inline or toast alert banner matching Image 6 (`rounded-2xl border border-[#6EE7B7] bg-[#ECFDF5] p-4`, uppercase bold header "SUCCEED" in `#065F46`, and green message body `#047857`).

- [ ] **Step 1: Write the failing test for ActionMenu and StatusBanner**
```javascript
test("ActionMenu and StatusBanner match Figma design specifications", () => {
  const actionContent = fs.readFileSync("components/ActionMenu.tsx", "utf8");
  assert.match(actionContent, /text-\[#DC2626\]|text-red-600/);
  assert.match(actionContent, /bg-\[#E2E8F0\]|bg-slate-200/);
  const bannerContent = fs.readFileSync("components/StatusBanner.tsx", "utf8");
  assert.match(bannerContent, /bg-\[#ECFDF5\]/);
  assert.match(bannerContent, /SUCCEED/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL with "no such file or directory"

- [ ] **Step 3: Implement `ActionMenu` and `StatusBanner`**
Create `components/ActionMenu.tsx` with Edit and Delete items, and `components/StatusBanner.tsx` with the SUCCEED green banner.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

- [ ] **Step 5: Integrate into `OverdueAlertView.tsx` and `app/uploaded-documents/page.tsx`**
Update table action styling in `OverdueAlertView.tsx` and replace status notice banner in `uploaded-documents/page.tsx` with `StatusBanner`.

---

### Task 5: Enhance CustomDropdown with Pill Variant & Menu Styling (`components/CustomDropdown.tsx`)

**Files:**
- Modify: `components/CustomDropdown.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `variant?: "default" | "pill"`, `items`, `placeholder`, `value`, `onChange`
- Produces:
  - Pill trigger button (`rounded-full border border-slate-300 bg-white px-4 py-1.5`) with dropdown chevron (Image 7).
  - Dropdown panel (`rounded-2xl border border-slate-100 bg-white shadow-xl py-1`) with muted header `text-slate-400 font-bold text-xs`, active item background `bg-[#E2E8F0]` with dark bold text, and hover item styling.

- [ ] **Step 1: Write the failing test for CustomDropdown pill variant**
```javascript
test("CustomDropdown supports pill variant and Figma menu styling", () => {
  const content = fs.readFileSync("components/CustomDropdown.tsx", "utf8");
  assert.match(content, /rounded-full/);
  assert.match(content, /rounded-2xl border border-slate-100/);
  assert.match(content, /bg-\[#E2E8F0\]/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implement pill variant and updated panel styling in `components/CustomDropdown.tsx`**
Add `variant?: "default" | "pill"` support while retaining backward compatibility with existing dropdown usage.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

- [ ] **Step 5: Apply pill variant to filters in `components/OverdueAlertView.tsx`**
Update Aging Bucket and Risk Status dropdowns in `OverdueAlertView.tsx` to use the pill variant.

---

### Task 6: System Integration, Verification & Zero Regression Validation

**Files:**
- Modify: (as needed for smooth integration)
- Test: All test suites (`tests/*.test.mjs`)

- [ ] **Step 1: Run TypeScript typecheck**
Run: `pnpm run typecheck`
Expected: 0 Errors / 0 Warnings

- [ ] **Step 2: Run complete automated test suite**
Run: `pnpm test`
Expected: All 65+ tests pass (100% pass rate)

- [ ] **Step 3: Verify no layout shifts or regressions in UI integration**
Check all modified components render cleanly without shifting headers or overlapping table rows.

- [ ] **Step 4: Commit changes**
Run:
```bash
git add components/ tests/ app/ docs/
git commit -m "feat(design-system): implement Figma UI/UX components (Pagination, CalendarModal, AlertModal, ActionMenu, CustomDropdown)"
```
