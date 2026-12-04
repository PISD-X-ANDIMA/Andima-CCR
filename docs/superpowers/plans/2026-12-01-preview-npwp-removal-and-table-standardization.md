# Preview Overdue NPWP Removal and Table Standardization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove `"NPWP: -"` from the overdue invoice preview modal, strip `"Showing X-Y of Z"` data count text across table footers while keeping all other table/pagination elements intact, add a localized `"No"` row-number column (`EN` and `ID`) across application tables, and standardize default pagination size to `10` items per page across all paginated tables.

**Architecture:** The preview cleanup targets the customer card inside `OverdueInvoicePreviewModal`. Removing `"Showing ..."` centralizes cleanly in the shared `Pagination` component plus two manual footer blocks (`CustomerAnalyticsDetail` and `CustomTable`). Row numbering introduces a dedicated `common.colNo` i18n key (`"No."` in `en.ts`, `"No"` in `id.ts`) without colliding with confirmation `common.no` (`"No"` / `"Tidak"`), using `(page - 1) * pageSize + index + 1` on paginated tables and `index + 1` on unpaginated tables. Finally, all tables using the configurable `Pagination` component are aligned to default `10` rows per page matching `pageSizeOptions = [10, 20, 50, 100, 150]`.

**Tech Stack:** Next.js 16 (App Router, React 19, TypeScript), Tailwind CSS, custom `useLanguage` i18n (`lib/i18n/en.ts`, `lib/i18n/id.ts`), Node.js native test runner (`node --test`).

**Spec:** Inline user specification from conversation (2026-12-01).

## Global Constraints

- Strictly no emojis in code, comments, tests, or commit messages.
- Do not overwrite or repurpose existing `common.no` (`"No"` in `en.ts`, `"Tidak"` in `id.ts`), which is bound to Yes/No confirmation modals; add `common.colNo` instead.
- Remove `"Showing ..."` (`Menampilkan ...`) data count summaries while leaving all other table elements (headers, sorting, filters, page pills, page-size selector, `Page X of Y`) intact.
- Preserve existing `colSpan` parity and table skeleton columns whenever prepending the `"No"` column to avoid layout shifts.
- Standardize default page size to `10` across tables with selectable pagination without altering fixed preview modals (`DocumentPreviewModal` `errorPageSize = 25` tested in `tests/api-database.test.mjs`) or the 5-item Recent Documents overview cap (`view=overview`).
- Keep `docs/` ignored by Git (commit only source and test changes).

## Review Focus

- Existing `common.no` collision: changing `common.no` would translate table headers to `"Tidak"` in Indonesian or break Delete confirmation dialogs; Task 3 pins `common.colNo` separately from `common.no`.
- Multi-page row numbering continuity: page 2 with `pageSize = 10` must start at `11` rather than resetting to `1`; Task 3 tests pin `(page - 1) * pageSize + index + 1` on paginated tables.
- Empty/loading/error state `colSpan` and skeletons: adding a leading `No` column without incrementing `colSpan` or skeleton `<td>` count leaves a gap at the right edge of the table; Task 3 verifies updated `colSpan` and skeleton cells.
- `Pagination` without `"Showing"` text when `totalItems` is passed vs omitted: `Pagination` must still render `Page {currentPage} of {totalPages}` and the per-page dropdown in both branches without layout breakage; Task 2 pins this in `tests/ui-components-design.test.mjs`.
- Search filtering edge cases (`empty` / `0` rows) and default page-size selector sync: when `pageSize` defaults to `10`, the first option in `Pagination`'s `pageSizeOptions` (`10`) highlights immediately and filtered `0`-row states span all columns cleanly; Tasks 3 and 5 pin both.

---

### Task 1: Remove NPWP Line from Overdue Invoice Preview Modal

**Files:**
- Modify: `components/OverdueInvoicePreviewModal.tsx:169-178`
- Test: `tests/overdue-polish.test.mjs`

**Interfaces:**
- Consumes: `OverdueInvoiceItem` props passed into `OverdueInvoicePreviewModal`
- Produces: Preview customer card displaying only customer label and `invoice.customer_name` (without `NPWP: ...`)

- [ ] **Step 1: Write the failing test**

Add an assertion in `tests/overdue-polish.test.mjs` inside the `OverdueInvoicePreviewModal` test verifying `NPWP:` is absent from `components/OverdueInvoicePreviewModal.tsx`:

```js
assert.doesNotMatch(previewModal, /NPWP:/);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/overdue-polish.test.mjs`
Expected: FAIL on `assert.doesNotMatch(previewModal, /NPWP:/)` referencing `components/OverdueInvoicePreviewModal.tsx:176`.

- [ ] **Step 3: Remove `<p ...>NPWP: {invoice.npwp || "-"}</p>` from `components/OverdueInvoicePreviewModal.tsx:176`**

Delete line 176 inside the `colCustomer` card (`<p className="text-[10px] text-slate-400 font-mono mt-0.5">NPWP: {invoice.npwp || "-"}</p>`) while preserving `invoice.customer_name` and all surrounding elements.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/overdue-polish.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add components/OverdueInvoicePreviewModal.tsx tests/overdue-polish.test.mjs
git commit -m "fix(overdue): remove NPWP line from invoice preview modal"
```

---

### Task 2: Remove "Showing ..." Data Count Summary from Pagination and Tables

**Files:**
- Modify: `components/Pagination.tsx:87-121`
- Modify: `components/CustomerAnalyticsDetail.tsx:100-107,303-321`
- Modify: `components/CustomTable.tsx:178-197`
- Test: `tests/ui-components-design.test.mjs:53-59`

**Interfaces:**
- Consumes: Existing `PaginationProps` (`currentPage`, `totalPages`, `pageSize`, `onPageSizeChange`, `totalItems`, `itemLabel`, `showPageSize`)
- Produces: Standardized table footers showing `Page X of Y | per page [dropdown]` and capsule page pills without `"Showing X-Y of Z"` text

- [ ] **Step 1: Write the failing test**

Replace the `Showing` assertion in `tests/ui-components-design.test.mjs:53-58` and assert `Showing` is removed across `Pagination.tsx`, `CustomerAnalyticsDetail.tsx`, and `CustomTable.tsx`:

```js
test("Pagination and table footers omit Showing count text while keeping page controls", () => {
  const content = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.doesNotMatch(content, /common\.showing|showingStart|showingEnd|Showing/);
  assert.match(content, /common\.page/);
  assert.match(content, /totalPages/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.doesNotMatch(detail, /common\.showing/);

  const customTable = fs.readFileSync("components/CustomTable.tsx", "utf8");
  assert.doesNotMatch(customTable, /Showing\s*</);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL because `components/Pagination.tsx`, `components/CustomerAnalyticsDetail.tsx`, and `components/CustomTable.tsx` still contain `Showing` / `common.showing`.

- [ ] **Step 3: Remove `"Showing ..."` blocks from `Pagination.tsx`, `CustomerAnalyticsDetail.tsx`, and `CustomTable.tsx`**

- In `components/Pagination.tsx:88-119`: remove `showingStart`, `showingEnd`, keep `totalItems` and `itemLabel` props for backwards compatibility (mark unused cleanly if needed by lint), and remove the `{t("common.showing", ...)} {showingStart}-{showingEnd} {t("common.of", ...)} {totalItems}` prefix so the left block renders `{t("common.page", "Page")} {currentPage} {t("common.of", "of")} {totalPages} | {perPageLabel}` plus the page-size dropdown.
- In `components/CustomerAnalyticsDetail.tsx:105-106,303-321`: remove unused `startCodeIndex` and `endCodeIndex`, and remove the `<span>{t("common.showing", "Showing")} ...</span>` element above `<Pagination />` (render the footer container when `totalCodePages > 1` so `<Pagination />` sits cleanly without empty vertical space).
- In `components/CustomTable.tsx:180-185`: remove the `<div className="text-xs text-slate-500 font-medium">Showing ... entries</div>` block, leaving `<Pagination ... />` as the footer element.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: PASS (all assertions in `tests/ui-components-design.test.mjs` pass).

- [ ] **Step 5: Commit**

```bash
git add components/Pagination.tsx components/CustomerAnalyticsDetail.tsx components/CustomTable.tsx tests/ui-components-design.test.mjs
git commit -m "refactor(tables): remove showing data range summary from pagination and table footers"
```

---

### Task 3: Add Localized "No" Column (EN/ID) to Main Data Tables

**Files:**
- Modify: `lib/i18n/en.ts:43-50`
- Modify: `lib/i18n/id.ts:43-50`
- Modify: `components/OverdueAlertView.tsx:493-585,669-705`
- Modify: `app/customer-analytics/page.tsx:137-180,209-230`
- Modify: `app/uploaded-documents/page.tsx:179-197,310-320`
- Modify: `components/CustomerAnalyticsDetail.tsx:217-297`
- Modify: `components/Sales Overview/DocumentsPanel.tsx:136-176`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces: `common.colNo` i18n key (`"No."` in `lib/i18n/en.ts`, `"No"` in `lib/i18n/id.ts`) while keeping `common.no` untouched (`"No"` / `"Tidak"`).
- Consumes: `common.colNo` via `t("common.colNo", "No")` as the leading `<th>` and 1-based row index `<td>` in all 5 main tables.

- [ ] **Step 1: Write the failing test**

Append a test to `tests/ui-components-design.test.mjs` checking `common.colNo` in both i18n files (`common.no` unchanged) and the `No` column + pagination-aware numbering across the 5 main tables:

```js
test("i18n defines common.colNo in EN and ID without colliding with common.no, and main tables include No column", () => {
  const en = fs.readFileSync("lib/i18n/en.ts", "utf8");
  const id = fs.readFileSync("lib/i18n/id.ts", "utf8");
  assert.match(en, /"colNo":\s*"No\."/);
  assert.match(id, /"colNo":\s*"No"/);
  assert.match(en, /"no":\s*"No"/);
  assert.match(id, /"no":\s*"Tidak"/);

  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /common\.colNo/);
  assert.match(overdue, /\(currentPage - 1\) \* pageSize \+ index \+ 1/);
  assert.match(overdue, /colSpan=\{7\}/);

  const analytics = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analytics, /common\.colNo/);
  assert.match(analytics, /\(currentPage - 1\) \* itemsPerPage \+ index \+ 1/);
  assert.match(analytics, /colSpan=\{2\}/);

  const docs = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(docs, /common\.colNo/);
  assert.match(docs, /\(page - 1\) \* pageSize \+ index \+ 1/);
  assert.match(docs, /colSpan=\{8\}/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /common\.colNo/);
  assert.match(detail, /\(codePage - 1\) \* codePageSize \+ index \+ 1/);

  const panel = fs.readFileSync("components/Sales Overview/DocumentsPanel.tsx", "utf8");
  assert.match(panel, /common\.colNo/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL on missing `"colNo"` and `common.colNo`.

- [ ] **Step 3: Add `common.colNo` to `lib/i18n/en.ts` and `lib/i18n/id.ts`, and add leading `No` column to the 5 main tables**

- In `lib/i18n/en.ts` under `"common"`: add `"colNo": "No.",`.
- In `lib/i18n/id.ts` under `"common"`: add `"colNo": "No",`.
- In `components/OverdueAlertView.tsx`: add `<th className="w-12 px-3 py-3 text-center">{t("common.colNo", "No")}</th>`, render `(currentPage - 1) * pageSize + index + 1` in `invoices.map((invoice, index) => ...)`, update empty/error `colSpan` from `6` to `7`, and prepend a `<td>` skeleton cell to `InvoiceTableSkeleton`.
- In `app/customer-analytics/page.tsx`: add `<th className="w-14 px-4 py-3.5 text-center">{t("common.colNo", "No")}</th>`, render `(currentPage - 1) * itemsPerPage + index + 1` in `customers.map((customer, index) => ...)`, update empty `colSpan` from `1` to `2`, and adjust `CustomerTableSkeleton` first `<td>` to a narrow row-number placeholder (`<td className="px-4 py-4 text-center"><div className="mx-auto h-4 w-6 rounded bg-slate-200" /></td>`) followed by the company skeleton `<td>`.
- In `app/uploaded-documents/page.tsx`: prepend `t("common.colNo", "No")` to `tableHeaders`, render `(page - 1) * pageSize + index + 1` in `rows.map((row, index) => ...)`, update empty `colSpan` from `7` to `8`, and prepend a `<div key="no" className="mx-auto h-4 w-6 rounded bg-slate-100" />` skeleton cell to `DocumentTableSkeleton`.
- In `components/CustomerAnalyticsDetail.tsx`: prepend `<th className="w-12 px-4 py-3 text-center">{t("common.colNo", "No")}</th>` and `<td className="px-4 py-3 text-center font-medium text-slate-500">{(codePage - 1) * codePageSize + index + 1}</td>` in `paginatedCodeRows.map((row, index) => ...)`.
- In `components/Sales Overview/DocumentsPanel.tsx`: prepend `<th className="w-12 px-5 py-3 text-center">{t("common.colNo", "No")}</th>` and `<td className="whitespace-nowrap px-5 py-3 text-center text-xs font-medium text-slate-500">{index + 1}</td>` in `documents.map((document, index) => ...)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: PASS (all assertions pass).

- [ ] **Step 5: Commit**

```bash
git add lib/i18n/en.ts lib/i18n/id.ts components/OverdueAlertView.tsx app/customer-analytics/page.tsx app/uploaded-documents/page.tsx components/CustomerAnalyticsDetail.tsx "components/Sales Overview/DocumentsPanel.tsx" tests/ui-components-design.test.mjs
git commit -m "feat(tables): add localized No row-number column across main tables"
```

---

### Task 4: Add "No" Column to Detail Modal Tables

**Files:**
- Modify: `components/CustomerCodeDetailModal.tsx:116-182`
- Modify: `components/CustomerPaymentTrendChart.tsx:267-300`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `common.colNo` via `t("common.colNo", "No")`
- Produces: Consistent `No` leading column (`index + 1`) across detail modal tables

- [ ] **Step 1: Write the failing test**

Append assertions to `tests/ui-components-design.test.mjs`:

```js
test("Detail modal tables include localized No column", () => {
  const codeModal = fs.readFileSync("components/CustomerCodeDetailModal.tsx", "utf8");
  const colNoMatches = codeModal.match(/common\.colNo/g) ?? [];
  assert.equal(colNoMatches.length, 2, "Both sales and outstanding tables in CustomerCodeDetailModal must include common.colNo");

  const trendModal = fs.readFileSync("components/CustomerPaymentTrendChart.tsx", "utf8");
  assert.match(trendModal, /common\.colNo/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL because neither modal includes `common.colNo` yet.

- [ ] **Step 3: Add leading `No` column (`index + 1`) to `CustomerCodeDetailModal.tsx` and `CustomerPaymentTrendChart.tsx`**

- In `components/CustomerCodeDetailModal.tsx`: prepend `t("common.colNo", "No")` to both header arrays (Sales Report rows table and Outstanding Report rows table) and prepend `<td className="whitespace-nowrap px-3 py-3 text-center font-medium text-slate-600">{index + 1}</td>` in both `.map((row, index) => ...)` bodies.
- In `components/CustomerPaymentTrendChart.tsx`: prepend `<th className="w-12 px-4 py-3 text-center">{t("common.colNo", "No")}</th>` and `<td className="px-4 py-3 text-center font-medium text-slate-500">{index + 1}</td>` in `recentPayments.map((p, index) => ...)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: PASS (all assertions pass).

- [ ] **Step 5: Commit**

```bash
git add components/CustomerCodeDetailModal.tsx components/CustomerPaymentTrendChart.tsx tests/ui-components-design.test.mjs
git commit -m "feat(tables): add localized No column to detail modal tables"
```

---

### Task 5: Standardize Default Page Size to 10 Across Paginated Tables and Run Full Verification

**Files:**
- Modify: `components/OverdueAlertView.tsx:50,93`
- Modify: `components/CustomerAnalyticsDetail.tsx:34,100`
- Modify: `components/Sales Overview/SalesOverview.tsx:246`
- Modify: `components/CustomTable.tsx:45`
- Modify: `app/api/v1/customers/analytics/route.ts:38-40`
- Verify (already `10`): `components/Pagination.tsx:25`, `app/customer-analytics/page.tsx:27`, `app/uploaded-documents/page.tsx:53`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `Pagination` (`pageSize = 10`, `pageSizeOptions = [10, 20, 50, 100, 150]`)
- Produces: Unified default `10` rows per page across every table/list with pagination controls

- [ ] **Step 1: Write the failing test**

Append a test to `tests/ui-components-design.test.mjs` verifying all paginated tables/API defaults use `10`:

```js
test("All tables with selectable pagination default to 10 items per page", () => {
  const overdue = fs.readFileSync("components/OverdueAlertView.tsx", "utf8");
  assert.match(overdue, /const PAGE_SIZE = 10;/);
  assert.match(overdue, /const \[pageSize, setPageSize\] = useState\(10\);/);

  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(detail, /const \[codePageSize, setCodePageSize\] = useState\(10\);/);

  const sales = fs.readFileSync("components/Sales Overview/SalesOverview.tsx", "utf8");
  assert.match(sales, /const \[pageSize, setPageSize\] = useState\(10\);/);

  const customTable = fs.readFileSync("components/CustomTable.tsx", "utf8");
  assert.match(customTable, /itemsPerPage = 10,/);

  const analyticsPage = fs.readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.match(analyticsPage, /const \[itemsPerPage, setItemsPerPage\] = useState\(10\);/);

  const uploadsPage = fs.readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(uploadsPage, /const \[pageSize, setPageSize\] = useState\(10\);/);

  const pagination = fs.readFileSync("components/Pagination.tsx", "utf8");
  assert.match(pagination, /pageSize = 10,/);

  const analyticsApi = fs.readFileSync("app/api/v1/customers/analytics/route.ts", "utf8");
  assert.match(analyticsApi, /searchParams\.get\('limit'\)\s*\|\|\s*'10'/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL on `OverdueAlertView.tsx` (`8`), `CustomerAnalyticsDetail.tsx` (`5`), `SalesOverview.tsx` (`5`), `CustomTable.tsx` (`5`), and `app/api/v1/customers/analytics/route.ts` (`'5'`).

- [ ] **Step 3: Update default page sizes from `8` / `5` to `10`**

- In `components/OverdueAlertView.tsx:50,93`: change `const PAGE_SIZE = 8;` -> `const PAGE_SIZE = 10;` and `useState(8)` -> `useState(10)`.
- In `components/CustomerAnalyticsDetail.tsx:34,100`: change `const [codePageSize, setCodePageSize] = useState(5);` -> `useState(10);` and remove unused `const CODE_PAGE_SIZE = 10;`.
- In `components/Sales Overview/SalesOverview.tsx:246`: change `const [pageSize, setPageSize] = useState(5);` -> `useState(10);`.
- In `components/CustomTable.tsx:45`: change `itemsPerPage = 5,` -> `itemsPerPage = 10,`.
- In `app/api/v1/customers/analytics/route.ts:38-40`: change `'5'` -> `'10'` and `: 5` fallback -> `: 10`.

- [ ] **Step 4: Run full test suite, typecheck, and production build**

Run sequentially:
- `node --env-file=.env --test tests/*.test.mjs` (Expected: 0 failures)
- `npm run typecheck` (Expected: exit code 0)
- `npm run build` (Expected: exit code 0)

- [ ] **Step 5: Commit**

```bash
git add components/OverdueAlertView.tsx components/CustomerAnalyticsDetail.tsx "components/Sales Overview/SalesOverview.tsx" components/CustomTable.tsx app/api/v1/customers/analytics/route.ts tests/ui-components-design.test.mjs
git commit -m "feat(pagination): standardize default page size to 10 across all tables"
```
