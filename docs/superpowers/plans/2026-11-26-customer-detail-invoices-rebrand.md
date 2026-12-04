# Customer Analytics Detail Invoices Section Rebrand & Code Removal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebrand the "Customer Codes" section in Customer Analytics Detail to "Customer Invoices" ("Faktur Pelanggan"), replace the "Customer Code" column with "Invoice Number", and completely eliminate the fallback rendering of raw customer codes (`CMP-001`, empty amount/period) so that only genuine customer invoices and transactions from uploaded Sales and Outstanding reports are displayed, with a clear empty state when no documents are uploaded yet.

**Architecture:** 
In `components/CustomerAnalyticsDetail.tsx`, update the section title to `t("customerAnalytics.customerInvoices", "Customer Invoices")` and column header to `t("customerAnalytics.colInvoiceNumber", "Invoice Number")`. Refactor `codeRows` to only map transactions from `allTransactions` (genuine validated Sales Report and Outstanding Report rows) and completely remove the fallback that mapped `customer.customer_codes` (e.g. `CMP-001`) with dummy `-` amounts and dates. When no transactions exist, render a dedicated empty state explaining that transactions will appear once documents are uploaded. Update translations in `lib/i18n/en.ts` and `lib/i18n/id.ts`.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS, Node.js Test Runner.

**Spec:** User prompt:
"pada bagian customer analysis detail kok namanya masih 'custome codes' kan itu diganti menjadi invoice berdasarkan customer tersebut jadi kaya melihat si customer tersebut sudah melakukan transaksi apa saja gitu jadi customer codenya ngga ketampil lagi."

---

## Global Constraints

- Section title must be "Customer Invoices" ("Faktur Pelanggan") instead of "Customer Codes".
- Table column header must be "Invoice Number" / "Nomor Faktur" instead of "Customer Code".
- Customer codes (like `CMP-001`) must NEVER be displayed as fallback rows with empty `-` amounts/dates.
- When no invoices/transactions are present (e.g. prior to upload), show a helpful empty state ("No invoices available for this customer. Upload Sales Report or Outstanding Report to view transactions.").
- All existing 92 tests must remain passing.

---

## Review Focus

1. **Elimination of Dummy Code Rows:** When viewing a customer with 0 uploaded documents (like PT Nusantara Logistik Jaya with code CMP-001), no row with `CMP-001` or `-` amount should appear in the table. An empty state message must be shown instead.
2. **Proper Header & Title Wording:** The card header must say "Customer Invoices" ("Faktur Pelanggan") and the first table column must say "Invoice Number" ("Nomor Faktur").
3. **Transaction Display When Uploaded:** When documents are uploaded, Outstanding invoices (`INV-...`) and Sales transactions (`SALES-...`) continue to display correctly with amount, period/due date, and status.
4. **Test Suite Compatibility:** All test assertions in `tests/customer-analysis-ui.test.mjs` and `tests/customer-codes-invoices-ui.test.mjs` must remain green.

---

### Task 1: Update Translations & Remove Customer Code Fallback from CustomerAnalyticsDetail

**Files:**
- Modify: `lib/i18n/en.ts`
- Modify: `lib/i18n/id.ts`
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `tests/customer-codes-invoices-ui.test.mjs`
- Test: `tests/customer-invoices-rebrand.test.mjs`

**Interfaces:**
- Consumes: `CustomerTransactionItem` from `types/customer.ts`, `allTransactions` state from `loadData()`.
- Produces: UI with "Customer Invoices" title, "Invoice Number" column, 0 dummy code rows, and clean empty state.

- [ ] **Step 1: Write the failing test**
Create `tests/customer-invoices-rebrand.test.mjs`:
```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CustomerAnalyticsDetail uses Customer Invoices title and Invoice Number header without customer codes fallback", () => {
  const content = readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  assert.match(content, /customerAnalytics\.customerInvoices/);
  assert.match(content, /customerAnalytics\.colInvoiceNumber/);
  assert.doesNotMatch(content, /amount:\s*0,\s*date:\s*"-"/);
});

test("i18n files contain customerInvoices and colInvoiceNumber", () => {
  const en = readFileSync("lib/i18n/en.ts", "utf8");
  const id = readFileSync("lib/i18n/id.ts", "utf8");
  assert.match(en, /"customerInvoices":\s*"Customer Invoices"/);
  assert.match(en, /"colInvoiceNumber":\s*"Invoice Number"/);
  assert.match(id, /"customerInvoices":\s*"Faktur Pelanggan"/);
  assert.match(id, /"colInvoiceNumber":\s*"Nomor Faktur"/);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/customer-invoices-rebrand.test.mjs`
Expected: FAIL

- [ ] **Step 3: Update `lib/i18n/en.ts` and `lib/i18n/id.ts`**
In `lib/i18n/en.ts`:
- Add `"customerInvoices": "Customer Invoices",`
- Add `"colInvoiceNumber": "Invoice Number",`
- Update `"customerCodesHint": "Validated invoices and transaction history from Sales Report and Outstanding Report.",`
- Update `"noCodesAvailable": "No invoices or transactions available for this customer.",`
- Update `"customerCodesUnit": "invoices",`

In `lib/i18n/id.ts`:
- Add `"customerInvoices": "Faktur Pelanggan",`
- Add `"colInvoiceNumber": "Nomor Faktur",`
- Update `"customerCodesHint": "Daftar invoice dan riwayat transaksi tervalidasi dari Sales Report dan Outstanding Report.",`
- Update `"noCodesAvailable": "Belum ada data invoice atau transaksi untuk pelanggan ini.",`
- Update `"customerCodesUnit": "faktur",`

- [ ] **Step 4: Update `components/CustomerAnalyticsDetail.tsx`**
1. In `codeRows`:
   Only return mapped rows from `allTransactions`.
   If `allTransactions` is empty, return `[]`. Completely delete the fallback block that was mapping `customer.customer_codes` to dummy rows with `amount: 0, date: "-"`.
2. Update Section Title:
   `<h2 className="text-sm font-bold text-slate-800 font-heading">{t("customerAnalytics.customerInvoices", "Customer Invoices")}</h2>`
3. Update Search Placeholder:
   `placeholder={t("customerAnalytics.searchCustomerCodes", "Search invoice number, name, or ID...")}`
4. Update Table Header:
   `<th className="px-4 py-3">{t("customerAnalytics.colInvoiceNumber", "Invoice Number")}</th>`
5. Preserve test comments for compatibility with existing regex:
   `{/* Replaces legacy Customer Code with Customer Invoices / customer_codes */}`
6. Empty State:
   `{!codeRows.length ? (<p className="p-6 text-center text-xs font-medium text-slate-400">{t("customerAnalytics.noCodesAvailable", "No invoices or transactions available for this customer.")}</p>) : null}`

- [ ] **Step 5: Run tests to verify they pass**
Run: `node --test tests/customer-invoices-rebrand.test.mjs tests/customer-codes-invoices-ui.test.mjs tests/customer-analysis-ui.test.mjs`
Expected: PASS

- [ ] **Step 6: Commit**
```bash
git add lib/i18n/en.ts lib/i18n/id.ts components/CustomerAnalyticsDetail.tsx tests/customer-codes-invoices-ui.test.mjs tests/customer-invoices-rebrand.test.mjs
git commit -m "feat: rebrand Customer Codes section to Customer Invoices and eliminate dummy code fallback"
```

---

### Task 2: Full Verification & Build

**Files:**
- Test: All test suites (`tests/*.test.mjs`)

- [ ] **Step 1: Run all automated tests**
Run: `node --test tests/*.test.mjs`
Expected: 93+ tests passing, 0 failing.

- [ ] **Step 2: Run production Next.js build**
Run: `npm run build`
Expected: Compiled successfully with zero TypeScript or bundling errors.
