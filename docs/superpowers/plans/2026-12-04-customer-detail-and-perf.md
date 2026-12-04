# Customer Detail UI, Oldest Overdue Card & Performance Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix Customer Invoices row click to open only `InvoiceDetailModal`, add a payment-status filter dropdown, move `Customer ID` (`a1_customers.company_code`) next to `Invoice Number`, replace the `Payment Cycle` KPI card with `Oldest Overdue`, add table-only skeleton loading on searchbar input, and reduce Customer Detail LCP/CLS/INP latency.

**Architecture:** Enrich `CustomerTransactionItem` in `lib/customerApi.ts` with `customer_code` (`a1_customers.companyCode`), update `CustomerAnalyticsDetail.tsx` table columns, click handler, status `CustomDropdown`, search skeleton, and `Oldest Overdue` KPI card, and align `CustomerDetailFullSkeleton` in `FullContentSkeletons.tsx` to match the updated column order.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Prisma + Neon Postgres, Tailwind CSS v4.

## Global Constraints

- **DO NOT** run `db:seed`, re-seed data, or run database migrations.
- **DO NOT** modify existing user records in `users` or `b2_register`.
- Keep searchbar typing rendering **only** the table body (`<tbody>`) skeleton while keeping the page header, searchbar, and status dropdown mounted.
- Keep `en` and `id` translations consistent.

## Review Focus

- **Single Modal on Row Click:** Clicking any row in Customer Invoices opens **only** `InvoiceDetailModal` (never `CustomerCodeDetailModal` + `InvoiceDetailModal` simultaneously).
- **Column Placement & Value:** `Customer ID` column sits immediately to the right of `Invoice Number` and renders `a1_customers.company_code` (not UUID).
- **Oldest Overdue Card:** The 5th KPI card shows the customer's oldest overdue days + due date / invoice reference (or `"0 days"` / `"No overdue"` when none).
- **Searchbar Table Loading:** Typing in `codeSearchInput` shows a `<tbody>` skeleton during debounce and filters smoothly with zero CLS.

---

### Task 1: Expose `company_code` (`customer_code`) on Customer Transactions

**Files:**
- Modify: `types/customer.ts` (add `customer_code?: string | null` to `CustomerTransactionItem`)
- Modify: `lib/customerApi.ts:643-780`

**Interfaces:**
- Produces: `CustomerTransactionItem.customer_code` populated from `a1_customers.companyCode`

- [ ] **Step 1: Add `customer_code` to `CustomerTransactionItem` in `types/customer.ts`**

Add `customer_code?: string | null;` to `CustomerTransactionItem`.

- [ ] **Step 2: Populate `customer_code` in `fetchCustomerTransactions` (`lib/customerApi.ts`)**

Map `canonical.members` (`id -> customer_code`) and attach `customer_code` to every `OUTSTANDING_REPORT` and `COMPANY_SALES_REPORT` transaction item.

---

### Task 2: Update Customer Invoices Table, Click Behavior, Status Filter, Search Skeleton & Oldest Overdue Card

**Files:**
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `components/skeletons/FullContentSkeletons.tsx` (`CustomerDetailFullSkeleton` column widths)
- Modify: `lib/i18n/en.ts`, `lib/i18n/id.ts` (add `oldestOverdue` & `allStatuses` keys)

**Interfaces:**
- Consumes: `CustomDropdown` from `@/components/CustomDropdown`, `CustomerTransactionItem.customer_code`

- [ ] **Step 1: Fix row click to open only `InvoiceDetailModal` (`components/CustomerAnalyticsDetail.tsx`)**

Remove `setSelectedCode(row.code)` from the `<tr>` `onClick` handler so clicking an invoice row opens **only** `InvoiceDetailModal` (`setSelectedInvoiceDetail(...)`).

- [ ] **Step 2: Add payment status `CustomDropdown` and table-only search skeleton**

Add `statusFilter` (`"ALL" | "UNPAID" | "PARTIAL" | "PAID" | "CLOSED" | "SALES"`) with `<CustomDropdown variant="pill" ... />`, and add `isCodeSearching` state active during `codeSearchInput` debounce so `<tbody>` renders a 5-row skeleton while typing.

- [ ] **Step 3: Move `Customer ID` next to `Invoice Number` and display `company_code`**

Reorder `<thead>` and `<td>` cells to: `No` | `Invoice Number` | `Customer ID` | `Source Name` | `Amount` | `Date / Period` | `Status`, rendering `row.customer_code || customer.customer_code || "-"` in `Customer ID`.

- [ ] **Step 4: Replace `Payment Cycle` KPI card with `Oldest Overdue`**

Compute `oldestOverdue` via `useMemo` from `invoices` (max `daysOverdue`, earliest `due_date`, `invoice_number`) and render it in place of `Payment Cycle`.

- [ ] **Step 5: Align `CustomerDetailFullSkeleton` and verify LCP/CLS/INP**

Update `CustomerDetailFullSkeleton` header/column skeleton widths to match the new column order and status dropdown, and verify `tsc`, `lint`, tests, and `npm run build` pass cleanly.
