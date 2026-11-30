# UI Responsiveness & Design System Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve UI collision in pagination showing info, apply the Figma calendar component to all date-picking modals, match the dropdown design to the Figma screenshot across all filter menus, add a confirmation modal on logout, and make the top navbar and sidebar drawer fully responsive with a burger collapse button on mobile.

**Architecture:**
- **Pagination Consolidation:** Integrate the item range ("Showing 1-10 of 260 invoices") and page status ("Page 1 of 26 | per page [10 ∨]") into a single cohesive element inside `<Pagination>`, removing colliding redundant labels from parent views.
- **Universal DatePicker Integration:** Replace remaining raw `<input type="date">` in `InvoiceDetailModal.tsx` and `CustomerAnalyticsDetail.tsx` with `<DatePicker>` from `CalendarModal.tsx`.
- **Dropdown Standardization:** Refine `CustomDropdown.tsx` to match the exact visual specs of the Figma screenshot (muted top label, rounded-2xl panel, active item `#E2E8F0`), and replace native `<select>` filters in `uploaded-documents/page.tsx`.
- **Logout Confirmation Alert:** Add `ConfirmDeleteModal` ("Confirm To Sign Out?") to `sidebar.tsx` before executing session termination.
- **Mobile Navbar & Sidebar Burger:** Hide breadcrumb on small screens (`hidden md:inline`), collapse header account text on small screens (`hidden sm:flex`), and replace the mobile sidebar "X" button with the unified blue burger button.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide React icons, Node.js test runner (`node --test`).

**Spec:** User feedback and uploaded screenshots (`media_1795604769682_7c7bb927.png`, `media_1795605077764_9d00dbae.jpg`, `media_1795605077766_b768d948.jpg`, plus previous design system reference photos).

---

## Global Constraints

- Retain backward compatibility for all existing callers of `Pagination`, `Header`, `HeaderAccount`, and `Sidebar`.
- Do not break existing automated test assertions in `tests/navbar-skeleton.test.mjs`, `tests/api-database.test.mjs`, `tests/overdue-polish.test.mjs`, and `tests/ui-components-design.test.mjs`.
- Maintain RBAC: Management role cannot edit/delete follow-up logs; Staff role has edit/delete permissions.
- Ensure strict TypeScript typing (`pnpm run typecheck` passes with 0 errors).
- Preserve bilingual support (Indonesian and English) via `useLanguage()` / `LanguageContext`.

---

## Review Focus

1. **Mobile Viewport Overflow:** At viewports down to 320px width, ensure Header components (burger, title, language, notif, avatar) fit horizontally without clipping, horizontal scroll, or overlapping.
2. **Mobile Sidebar Toggle:** Tapping the burger button in the mobile drawer must call `closeMobileSidebar` and cleanly dismiss the drawer.
3. **Pagination Combined Label Edge Cases:** Empty data (0 items) or single-page data must format gracefully (e.g. "Showing 0 of 0" or "Showing 1-5 of 5") without NaN or negative ranges.
4. **Logout Cancellation:** Closing or clicking "No" on the logout confirmation modal must abort sign out and keep the user on the current authenticated page.
5. **DatePicker Modal Outside Click & Blur:** Opening the calendar modal from any detail view must lock backdrop focus and close on outside click or date selection without layout shift.

---

### Task 1: Combine Showing Info and Pagination Bar (`components/Pagination.tsx` & Views)

**Files:**
- Modify: `components/Pagination.tsx`
- Modify: `components/OverdueAlertView.tsx:645-655`
- Modify: `app/customer-analytics/page.tsx:185-198`
- Modify: `app/uploaded-documents/page.tsx:145-155`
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
    itemLabel?: string;
  }
  ```
- Produces: A unified left-side text block inside `Pagination.tsx` combining both data range and page count:
  `Showing <1-10> of <260> invoices (Page <1> of <26>) | per page [ 10 ∨ ]`
  and eliminating duplicate external `<span>Showing ...</span>` elements from parent views.

- [ ] **Step 1: Write failing test for combined pagination display**
```javascript
// in tests/ui-components-design.test.mjs
test("Pagination combines data range and page count to prevent collision", () => {
  const content = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.match(content, /totalItems !== undefined/);
  assert.match(content, /Showing/);
  assert.match(content, /itemLabel/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL (assertion on `itemLabel` / combined text fails)

- [ ] **Step 3: Implement combined showing range inside `components/Pagination.tsx`**
Update `components/Pagination.tsx` so that when `totalItems` is provided, it calculates `start = (currentPage - 1) * pageSize + 1` and `end = Math.min(currentPage * pageSize, totalItems)` and displays:
`Showing <start>-<end> of <totalItems> {itemLabel} · Page <currentPage> of <totalPages> | {perPageLabel} [ {pageSize} ∨ ]`
within a single `flex flex-wrap items-center gap-2 text-slate-500 font-medium`.

- [ ] **Step 4: Update parent views to remove duplicate external showing labels**
In `OverdueAlertView.tsx`, `customer-analytics/page.tsx`, and `uploaded-documents/page.tsx`, pass `totalItems={...}` and `itemLabel={...}` directly to `<Pagination>` and remove the colliding external `<span>Showing ...</span>`.

- [ ] **Step 5: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

---

### Task 2: Standardize Calendar & DatePicker Across All Modals

**Files:**
- Modify: `components/InvoiceDetailModal.tsx`
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `components/CalendarModal.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `<DatePicker value={...} onChange={...} placeholder={...} label={...} />`
- Produces: All payment and promise date inputs in the app utilize the Figma-designed `DatePicker` with weekend red highlights (`text-[#EF4444]`), month navigation, and blue squircle selected date (`bg-[#2563EB]`).

- [ ] **Step 1: Write failing test verifying DatePicker is used across all payment and detail modals**
```javascript
test("DatePicker is integrated in InvoiceDetailModal and CustomerAnalyticsDetail", () => {
  const invoiceModal = fs.readFileSync("components/InvoiceDetailModal.tsx", "utf8");
  assert.match(invoiceModal, /DatePicker/);
  assert.doesNotMatch(invoiceModal, /type="date"/);

  const customerDetail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(customerDetail, /DatePicker/);
  assert.doesNotMatch(customerDetail, /type="date"/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL (raw `type="date"` found in files)

- [ ] **Step 3: Replace raw date inputs with `<DatePicker>` in `InvoiceDetailModal.tsx` and `CustomerAnalyticsDetail.tsx`**
Import `DatePicker` from `@/components/CalendarModal` and replace the raw `<input type="date">`. Ensure payment date states bind properly.

- [ ] **Step 4: Polish `CalendarModal.tsx` styling**
Ensure calendar grid matches Image 2 from Figma: Sunday and Saturday dates in red `#EF4444`, weekdays in slate, blue pill for active selection, right-aligned chevron arrows next to the month title.

- [ ] **Step 5: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

---

### Task 3: Refine CustomDropdown to Match Figma Screenshot & Replace Native `<select>`

**Files:**
- Modify: `components/CustomDropdown.tsx`
- Modify: `app/uploaded-documents/page.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `CustomDropdown` props (`items`, `value`, `onChange`, `placeholder`, `categoryTitle`)
- Produces: Exact Figma styling for filters:
  - Trigger: Pill capsule `rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 flex items-center justify-between gap-2 shadow-xs`.
  - Dropdown Panel: `rounded-2xl border border-slate-100 bg-white shadow-xl overflow-hidden py-1`.
  - Header: `text-xs font-bold text-slate-400 px-4 pt-2.5 pb-1 select-none font-heading`.
  - Active Item: `bg-[#E2E8F0] text-slate-900 font-bold px-4 py-2 text-xs`.
  - Replaces native `<select>` in `uploaded-documents/page.tsx` for Document Type and File Type filters.

- [ ] **Step 1: Write failing test verifying CustomDropdown matches Figma screenshot and replaces native selects**
```javascript
test("CustomDropdown replaces native selects in uploaded-documents and matches Figma spec", () => {
  const docsPage = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(docsPage, /CustomDropdown/);
  assert.doesNotMatch(docsPage, /<select id="document-filter"/);
  assert.doesNotMatch(docsPage, /<select id="file-filter"/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL (native select matches found)

- [ ] **Step 3: Replace native `<select>` filters in `app/uploaded-documents/page.tsx`**
Use `<CustomDropdown>` for Document Type ("All document types", "Sales", "Outstanding") and File Type ("All file types", ".xlsx", ".xls", ".pdf") with `variant="pill"`.

- [ ] **Step 4: Refine `CustomDropdown.tsx` styling**
Ensure trigger and menu panel typography, padding, and active background match Image 7.

- [ ] **Step 5: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

---

### Task 4: Add Confirmation Pop-up Alert on Logout (`components/sidebar.tsx`)

**Files:**
- Modify: `components/sidebar.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `<ConfirmDeleteModal isOpen={showLogoutModal} onClose={...} onConfirm={...} title={...} message={...} />`
- Produces: Pop-up confirmation alert when user clicks "Logout" / "Sign Out", asking "Confirm To Sign Out?" with Yes (blue) and No (red) action buttons before triggering the logout API.

- [ ] **Step 1: Write failing test for logout confirmation modal**
```javascript
test("Sidebar triggers confirmation alert modal before signing out", () => {
  const sidebar = fs.readFileSync("components/sidebar.tsx", "utf8");
  assert.match(sidebar, /ConfirmDeleteModal/);
  assert.match(sidebar, /showLogoutConfirm/);
  assert.match(sidebar, /Confirm To Sign Out\?|confirmLogout/i);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL (no `showLogoutConfirm` or `ConfirmDeleteModal` in `sidebar.tsx`)

- [ ] **Step 3: Implement logout confirmation flow in `components/sidebar.tsx`**
Add `const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)`. When `#logoutBtn` is clicked, set `setShowLogoutConfirm(true)`. Render `<ConfirmDeleteModal>` with title "Confirm To Sign Out?" and message "Are you sure you want to log out from Andima CCR?". On confirm, execute `handleSignOut()`.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

---

### Task 5: Mobile Responsiveness Fixes for Navbar & Sidebar Burger Collapse

**Files:**
- Modify: `components/Header.tsx`
- Modify: `components/headeraccount.tsx`
- Modify: `components/sidebar.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces:
  - Responsive Navbar (Image 2): On small viewports, breadcrumb is hidden (`hidden md:inline`), user name & role text are hidden (`hidden sm:flex`), and title truncates so the language switcher and notification bell never collide.
  - Responsive Sidebar Drawer (Image 3): The mobile drawer close button is replaced with the signature blue burger button (`bg-[#3B6FF5]` with 3 white bars) matching the navbar burger button.

- [ ] **Step 1: Write failing test for mobile navbar responsiveness and sidebar burger collapse button**
```javascript
test("Header is responsive without collision and Sidebar mobile drawer uses burger collapse button", () => {
  const header = fs.readFileSync("components/Header.tsx", "utf8");
  assert.match(header, /hidden md:inline|hidden sm:inline/);

  const account = fs.readFileSync("components/headeraccount.tsx", "utf8");
  assert.match(account, /hidden sm:flex/);

  const sidebar = fs.readFileSync("components/sidebar.tsx", "utf8");
  assert.match(sidebar, /closeMobileSidebar/);
  assert.match(sidebar, /bg-\[#3B6FF5\]/);
  assert.doesNotMatch(sidebar, /<X size=\{18\} \/>/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: FAIL (sidebar still uses `<X size={18} />`, account doesn't have `hidden sm:flex`)

- [ ] **Step 3: Update `components/Header.tsx` and `components/headeraccount.tsx` for responsive layout**
In `Header.tsx`, add `hidden md:inline` to `#breadcrumbLabel`. In `headeraccount.tsx`, add `hidden sm:flex` to the name/role text stack so on mobile only the compact avatar `AU` renders.

- [ ] **Step 4: Update `components/sidebar.tsx` mobile drawer close button**
Replace `<X size={18} />` with the signature blue burger button (`w-[28px] h-[28px] rounded-[6px] bg-[#3B6FF5] flex flex-col items-center justify-center gap-[3.5px] cursor-pointer shadow-2xs` with 3 white bars).

- [ ] **Step 5: Run test to verify it passes**
Run: `node --test tests/ui-components-design.test.mjs`
Expected: PASS

---

### Task 6: System Integration, Typecheck, & Zero Regression Validation

**Files:**
- Modify: (as needed for smooth integration)
- Test: Complete test suite (`tests/*.test.mjs`)

- [ ] **Step 1: Run TypeScript typecheck**
Run: `pnpm run typecheck`
Expected: 0 Errors / 0 Warnings

- [ ] **Step 2: Run complete automated test suite**
Run: `pnpm test`
Expected: All 70+ tests pass (100% pass rate)

- [ ] **Step 3: Commit all changes**
Run:
```bash
git add components/ app/ tests/ docs/
git commit -m "feat(ui): resolve pagination collision, standardize datepicker and dropdowns, add logout modal, and polish mobile responsiveness"
```
