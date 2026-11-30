# Suppress UI Alerts & Toasts and Connect Customer Codes to Invoices Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve all modal alert and toast notification components in the codebase while suppressing them from the web UI so testing is uninterrupted, and connect the Customer Codes section in Customer Analytics Detail to display customer invoices from both uploaded Sales Report and Outstanding Report documents.

**Architecture:** 
A centralized configuration `lib/uiFeedbackConfig.ts` manages suppression flags (`ENABLE_POPUP_ALERTS = false`, `ENABLE_NOTIFICATIONS = false`) so that actions (logout, document deletion, add/edit/delete logs, SweetAlert confirmations) execute directly without modal popups or toast banners while retaining 100% of their UI components, styles, and handlers for instant re-enabling. In Customer Analytics Detail, a customer transaction query layer aggregates all validated invoice records from `c1_outstanding_staging_rows` (with due dates, amounts, MAWB/Job, and payment statuses) and `c1_company_sales_staging_rows` (with period, revenue, cost, and profit) into the "Customer Codes" section table with search, pagination, and modal detail inspection.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS, SweetAlert2 (`CcrSwal`), PostgreSQL / Supabase, Node.js Test Runner.

**Spec:** User prompt requirements:
1. Simpan pop up alert (logout, add, edit, delete) sehingga tidak muncul saat dicoba di web tetapi komponennya tetap tersimpan.
2. Simpan notifikasi toast (seperti notifikasi hijau "Document deleted.") sehingga tidak muncul saat dicoba di web.
3. Seluruh pop up alert dan notifikasi disimpan secara modular tanpa harus membuat ulang dari awal ketika dibutuhkan kembali.
4. Pada Customer Analytics Detail, bagian "Customer Codes" menampilkan invoice yang dilakukan oleh customer terkait berdasarkan file sales report dan outstanding report yang diunggah.

---

## Global Constraints

- Never delete or destroy existing alert modal and toast components (`AlertModal.tsx`, `CcrSwal`, CSS styles in `app/globals.css`).
- Actions that previously waited on confirmation modals (e.g. logout in sidebar, document delete in uploaded-documents, log delete in overdue) must execute immediately and smoothly when alerts are suppressed.
- All existing 85 tests in `tests/*.test.mjs` must remain passing.
- Customer Analytics Detail must maintain backwards compatibility with existing test selectors in `tests/customer-analysis-ui.test.mjs` (`Customer Code`, `Source Name`, `Customer ID`, `CustomerCodeDetailModal`).
- Database queries must read only validated documents (`validation_status = 'validated'`) and resolve customer identity via `a1_customers`.

---

## Review Focus

1. **Suppression without Action Stalling:** When `ENABLE_POPUP_ALERTS` is false, clicking "Logout" in the sidebar must still log the user out and redirect to `/login` without hanging or waiting for modal confirmation.
2. **Document Delete without Modal or Toast:** Clicking the delete button in `/uploaded-documents` must delete the document directly and refresh the list without showing `ConfirmDeleteModal` or the `Document deleted.` toast notification.
3. **Customer Codes Section Multi-Document Ingestion:** A customer with only Sales Report rows, only Outstanding Report rows, or both must display their invoice/sales transactions in the Customer Codes section table without showing an empty state.
4. **Search and Pagination on Invoices Table:** The search bar in the Customer Codes section must filter across invoice numbers, customer names, job numbers, MAWB, and codes, and page controls must work seamlessly.
5. **Instant Re-enabling:** Setting `ENABLE_POPUP_ALERTS: true` and `ENABLE_NOTIFICATIONS: true` must immediately restore all confirmation popups and toasts without any code regressions.

---

### Task 1: Create Centralized UI Feedback Configuration & Wire Toast/Modal Suppression

**Files:**
- Create: `lib/uiFeedbackConfig.ts`
- Modify: `lib/swal.ts`
- Modify: `components/AlertModal.tsx`
- Modify: `components/appshell.tsx`
- Modify: `app/uploaded-documents/page.tsx`
- Modify: `components/OverdueInvoiceEditView.tsx`
- Test: `tests/feedback-suppression.test.mjs`

**Interfaces:**
- Consumes: `UI_FEEDBACK_CONFIG` from `lib/uiFeedbackConfig.ts`
- Produces: `showToast`, `showConfirm`, `showSuccess`, `showWarning`, `showError` with bypass logic; `ConfirmDeleteModal` and `SuccessAlertModal` with suppression checks; direct logout and document deletion handlers.

- [ ] **Step 1: Write the failing test for feedback suppression**
Create `tests/feedback-suppression.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("UI feedback configuration exists and defaults to suppressed for web testing", () => {
  const config = readFileSync("lib/uiFeedbackConfig.ts", "utf8");
  assert.match(config, /ENABLE_POPUP_ALERTS:\s*false/);
  assert.match(config, /ENABLE_NOTIFICATIONS:\s*false/);
});

test("swal functions respect UI feedback configuration", () => {
  const swal = readFileSync("lib/swal.ts", "utf8");
  assert.match(swal, /UI_FEEDBACK_CONFIG/);
  assert.match(swal, /if\s*\(!UI_FEEDBACK_CONFIG\.ENABLE_NOTIFICATIONS\)/);
  assert.match(swal, /if\s*\(!UI_FEEDBACK_CONFIG\.ENABLE_POPUP_ALERTS\)/);
});

test("appshell handles logout directly when alert popups are disabled", () => {
  const appshell = readFileSync("components/appshell.tsx", "utf8");
  assert.match(appshell, /UI_FEEDBACK_CONFIG/);
});

test("uploaded-documents deletes directly when alert popups are disabled", () => {
  const page = readFileSync("app/uploaded-documents/page.tsx", "utf8");
  assert.match(page, /UI_FEEDBACK_CONFIG/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/feedback-suppression.test.mjs`
Expected: FAIL ("Cannot find module ... lib/uiFeedbackConfig.ts")

- [ ] **Step 3: Implement `lib/uiFeedbackConfig.ts`**
Create `lib/uiFeedbackConfig.ts`:
```typescript
/**
 * Global UI Feedback Configuration.
 * 
 * Controls visibility of modal alerts (confirmations, success popups)
 * and toast notifications across the web application.
 * 
 * Set to `false` during testing so workflows are clean and non-disruptive.
 * Set to `true` to re-enable all original modal popups and toasts instantly.
 */
export const UI_FEEDBACK_CONFIG = {
  /** Suppress modal alert dialogs (logout confirmation, delete confirmation, success alert modals) */
  ENABLE_POPUP_ALERTS: false,
  /** Suppress toast banner notifications (e.g. "Document deleted.") */
  ENABLE_NOTIFICATIONS: false,
} as const;
```

- [ ] **Step 4: Update `lib/swal.ts` to respect `UI_FEEDBACK_CONFIG`**
In `lib/swal.ts`:
- In `showToast`: If `!UI_FEEDBACK_CONFIG.ENABLE_NOTIFICATIONS`, return a resolved promise immediately without calling `Swal.fire`.
- In `showConfirm`: If `!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS`, return `Promise.resolve(true)` immediately.
- In `showSuccess` / `showWarning`: If `!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS`, return `Promise.resolve({ isConfirmed: true } as SweetAlertResult)`.
- In `showError`: If `!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS`, log to `console.error` and return `Promise.resolve({ isConfirmed: true } as SweetAlertResult)`.

- [ ] **Step 5: Update `components/AlertModal.tsx`, `components/appshell.tsx`, and `app/uploaded-documents/page.tsx`**
- In `components/AlertModal.tsx`:
  Guard `SuccessAlertModal` and `ConfirmDeleteModal` with `if (!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS) return null;`.
- In `components/appshell.tsx`:
  When `isLogoutConfirmOpen` is triggered and `!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS`, trigger `handleSignOut()` directly in a `useEffect` or bypass without rendering the modal, ensuring logout happens instantly.
- In `app/uploaded-documents/page.tsx`:
  When the trash icon is clicked:
  If `!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS`, execute `deleteDocumentDirectly(row)` directly instead of opening the confirmation dialog.
  Ensure `showToast` is suppressed by the updated `lib/swal.ts`.
- In `components/OverdueInvoiceEditView.tsx`:
  When deleting a follow-up log, execute delete directly when `!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS`.

- [ ] **Step 6: Run test to verify it passes**
Run: `node --test tests/feedback-suppression.test.mjs`
Expected: PASS

- [ ] **Step 7: Commit**
```bash
git add lib/uiFeedbackConfig.ts lib/swal.ts components/AlertModal.tsx components/appshell.tsx app/uploaded-documents/page.tsx components/OverdueInvoiceEditView.tsx tests/feedback-suppression.test.mjs
git commit -m "feat: suppress alert popups and notifications for seamless testing while preserving components"
```

---

### Task 2: Build Customer Invoices & Transactions Data Layer

**Files:**
- Modify: `lib/supabaseApi.ts`
- Modify: `app/api/v1/customers/[customerId]/invoices/route.ts`
- Modify: `types/customer.ts`
- Test: `tests/customer-invoices-data.test.mjs`

**Interfaces:**
- Consumes: `a1_customers`, `c1_outstanding_staging_rows`, `c1_company_sales_staging_rows`, `c1_payment_transactions`, `c1_document_uploads`.
- Produces: `fetchCustomerTransactionsFromSupabase(customerId: string)` returning all invoices and transactions from both validated Sales Report and Outstanding Report documents for that customer.

- [ ] **Step 1: Write the failing test for customer transactions data layer**
Create `tests/customer-invoices-data.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("supabaseApi exports fetchCustomerTransactionsFromSupabase", () => {
  const code = readFileSync("lib/supabaseApi.ts", "utf8");
  assert.match(code, /export async function fetchCustomerTransactionsFromSupabase/);
  assert.match(code, /c1_company_sales_staging_rows/);
  assert.match(code, /c1_outstanding_staging_rows/);
});

test("customer invoices route supports mode=all_transactions", () => {
  const route = readFileSync("app/api/v1/customers/[customerId]/invoices/route.ts", "utf8");
  assert.match(route, /fetchCustomerTransactionsFromSupabase/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/customer-invoices-data.test.mjs`
Expected: FAIL ("assert.match failed")

- [ ] **Step 3: Define transaction types in `types/customer.ts`**
Add:
```typescript
export interface CustomerTransactionItem {
  id: string;
  source: "OUTSTANDING_REPORT" | "COMPANY_SALES_REPORT";
  invoice_number: string;
  customer_name: string;
  customer_id: string;
  code: string;
  amount: number;
  paid_amount?: number;
  remaining_amount?: number;
  date: string; // due_date or period_month
  job_number?: string | null;
  mawb?: string | null;
  status: "PAID" | "PARTIAL" | "UNPAID" | "CLOSED" | "SALES";
  sub_total?: number;
  vat?: number;
  pph_23?: number;
  others_dip?: number;
  total_cost?: number;
  sales_profit?: number;
}
```

- [ ] **Step 4: Implement `fetchCustomerTransactionsFromSupabase` in `lib/supabaseApi.ts`**
Query both `c1_outstanding_staging_rows` and `c1_company_sales_staging_rows` for `customerId`'s canonical member IDs where document validation is validated.
Map:
- Outstanding rows: `source: 'OUTSTANDING_REPORT'`, `invoice_number: row.invoice_number`, `code: row.invoice_number`, `amount: row.outstanding_amount`, `date: row.due_date`, `status: row.bulk_close_status === 'CLOSED' ? 'CLOSED' : (remaining <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID')`, `job_number`, `mawb`.
- Sales rows: `source: 'COMPANY_SALES_REPORT'`, `invoice_number: 'SALES-' + row.period_month.slice(0, 7) + '-' + row.row_number`, `code: row.period_month.slice(0, 7)`, `amount: row.revenue`, `date: row.period_month`, `status: 'SALES'`, `sub_total`, `vat`, `pph_23`, `others_dip`, `total_cost`, `sales_profit`.
Combine, sort by `date` descending, and return.

- [ ] **Step 5: Update `app/api/v1/customers/[customerId]/invoices/route.ts`**
When `mode === 'all'` or `mode === 'transactions'`, call `fetchCustomerTransactionsFromSupabase(customerId)` and return `{ customerId, totalInvoices: transactions.length, invoices: transactions }`.

- [ ] **Step 6: Run test to verify it passes**
Run: `node --test tests/customer-invoices-data.test.mjs`
Expected: PASS

- [ ] **Step 7: Commit**
```bash
git add types/customer.ts lib/supabaseApi.ts app/api/v1/customers/[customerId]/invoices/route.ts tests/customer-invoices-data.test.mjs
git commit -m "feat: add comprehensive customer transactions and invoices data provider"
```

---

### Task 3: Enhance Customer Analytics Detail UI to Display Customer Invoices

**Files:**
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `lib/i18n/en.ts`
- Modify: `lib/i18n/id.ts`
- Test: `tests/customer-codes-invoices-ui.test.mjs`

**Interfaces:**
- Consumes: `/api/v1/customers/[customerId]/invoices?mode=all`
- Produces: Enhanced "Customer Codes" section in `CustomerAnalyticsDetail.tsx` displaying invoices and transactions from both uploaded Sales Report and Outstanding Report documents with search, pagination, and detail inspection modals.

- [ ] **Step 1: Write the failing test for Customer Codes invoice table UI**
Create `tests/customer-codes-invoices-ui.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CustomerAnalyticsDetail displays customer invoices and sales report rows in customer codes section", () => {
  const content = readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(content, /mode=all/);
  assert.match(content, /OUTSTANDING_REPORT/);
  assert.match(content, /COMPANY_SALES_REPORT/);
  assert.match(content, /Customer Code|Kode Customer/);
  assert.match(content, /Source Name|Nama Sumber/);
  assert.match(content, /Customer ID/);
  assert.match(content, /CustomerCodeDetailModal/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/customer-codes-invoices-ui.test.mjs`
Expected: FAIL

- [ ] **Step 3: Update `CustomerAnalyticsDetail.tsx`**
1. Fetch `/api/v1/customers/${encodeURIComponent(customerId)}/invoices?mode=all` in `loadData()`.
2. Populate `codeRows` from the retrieved invoices and sales rows:
   - For each invoice from Outstanding Report:
     - `code`: `invoice.invoice_number`
     - `customer_name`: `invoice.customer_name ?? customer.customer_name`
     - `customer_id`: `customer.id`
     - `source`: `'OUTSTANDING_REPORT'`
     - `amount`: `invoice.amount`
     - `date`: `invoice.due_date`
     - `status`: `invoice.payment_status`
     - `job_number`: `invoice.job_number`
     - `mawb`: `invoice.mawb`
   - For each row from Sales Report:
     - `code`: `row.code || row.period_month`
     - `customer_name`: `customer.customer_name`
     - `customer_id`: `customer.id`
     - `source`: `'COMPANY_SALES_REPORT'`
     - `amount`: `row.revenue`
     - `date`: `row.period_month`
     - `status`: `'SALES'`
   - Fallback to customer aliases / codes if no documents uploaded yet.
3. In the "Customer Codes" table:
   - Maintain headers for backward compatibility: "Customer Code", "Source Name", "Customer ID", plus Amount, Due Date/Period, and Document Type badge.
   - Search filter searches across invoice number, code, customer name, MAWB, and Job number.
   - On click:
     - If Outstanding invoice: opens `InvoiceDetailModal` or `CustomerCodeDetailModal`.
     - If Sales row: opens `CustomerCodeDetailModal` with full sales metrics breakdown.
4. Update translations in `lib/i18n/en.ts` and `lib/i18n/id.ts`.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/customer-codes-invoices-ui.test.mjs`
Expected: PASS

- [ ] **Step 5: Run existing UI tests to verify no regressions**
Run: `node --test tests/customer-analysis-ui.test.mjs`
Expected: PASS (all assertions for CustomerCodeDetailModal, customer_codes, customer_aliases, etc. pass)

- [ ] **Step 6: Commit**
```bash
git add components/CustomerAnalyticsDetail.tsx lib/i18n/en.ts lib/i18n/id.ts tests/customer-codes-invoices-ui.test.mjs
git commit -m "feat: show uploaded sales and outstanding invoices in Customer Codes section"
```

---

### Task 4: Full Suite Verification & Build

**Files:**
- Modify: (None, verification only)
- Test: All test suites (`tests/*.test.mjs`)

- [ ] **Step 1: Run all test suites**
Run: `node --test tests/*.test.mjs`
Expected: 88+ tests passing, 0 failing.

- [ ] **Step 2: Run production Next.js build**
Run: `npm run build`
Expected: Compiled successfully with zero TypeScript or bundling errors.

- [ ] **Step 3: Verification of suppression and instant re-enabling**
Verify that:
1. `UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS === false` suppresses all popup alerts during web testing.
2. `UI_FEEDBACK_CONFIG.ENABLE_NOTIFICATIONS === false` suppresses all toast banners during web testing.
3. Toggling both flags to `true` instantly restores all original Figma-spec alerts and toasts without any extra work.
