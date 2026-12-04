# A1 Customers Audit Against PDF Reports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract all customer/company records across 6 local PDF documents (Company Sales Reports May/June/July 2026, Wulan Sales Report 2026, Aida Sales Report 2026, Outstanding Report) and audit them against the Supabase `a1_customers` table.

**Architecture:** Utilize `pdfjs-dist` to perform coordinate-based tabular extraction matching the production parser (`lib/server/documentUploadParser.ts`), query the Supabase `a1_customers` table via service client, and execute normalized company name matching to verify complete coverage and detect any missing entities.

**Tech Stack:** Node.js (ESM), `pdfjs-dist`, `@supabase/supabase-js`, TypeScript / JavaScript.

**Spec:** User request to cross-reference all companies in the 6 specified PDF report files against the `a1_customers` database table.

## Global Constraints
- Target PDF files:
  - `C:\Users\steva\Downloads\company_sales_report_2026-05 (1).pdf`
  - `C:\Users\steva\Downloads\company_sales_report_2026-06 (1).pdf`
  - `C:\Users\steva\Downloads\company_sales_report_2026-07 (1).pdf`
  - `C:\Users\steva\Downloads\wulan_sales_report_2026 (1).pdf`
  - `C:\Users\steva\Downloads\aida_sales_report_2026 (1).pdf`
  - `C:\Users\steva\Downloads\outstanding_report (1).pdf`
- Database table to inspect: `a1_customers` (public schema).
- No production database mutations; audit is read-only.
- Normalization must handle Indonesian corporate prefixes (`PT`, `PT.`, `CV`, etc.), whitespace, punctuation, and multi-line wrapping in PDF table layouts.

## Review Focus
1. Multi-line wrapped company names in narrow PDF table columns (e.g. `PT SHIPCO TRANSPORT` / `INDONESIA`, `PT.GEODIS FREIGHT` / `FORWARDING` / `INDONESIA`).
2. Exact vs. normalized matching variations (`PT.` with dot vs without dot, spacing).
3. Correct column coordinate bounding (`x >= 75 && x < 150` for Sales Reports, `x >= 295 && x < 410` for Outstanding Report).
4. Edge cases where header or total rows might be mistakenly classified as company names.
5. Verification of total row count integrity per PDF file.

---

### Task 1: Audit Script Implementation & PDF Extraction

**Files:**
- Create: `scripts/check-a1-customers.mjs`
- Test: `tests/customer-audit.test.mjs`

**Interfaces:**
- Consumes: Supabase credentials from `.env`, PDF binary buffers from local paths.
- Produces: `runCustomerAudit(files)` returning `{ a1List, report, allEncountered }`.

- [ ] **Step 1: Write the automated test for normalization and parsing logic**

```javascript
// tests/customer-audit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCompanyName } from '../scripts/check-a1-customers.mjs';

test('normalizeCompanyName removes PT, punctuation, and handles case', () => {
  assert.equal(normalizeCompanyName('PT. CEVA FREIGHT INDONESIA'), 'CEVAFREIGHTINDONESIA');
  assert.equal(normalizeCompanyName('PT CEVA FREIGHT INDONESIA'), 'CEVAFREIGHTINDONESIA');
  assert.equal(normalizeCompanyName('PT.GEODIS FREIGHT FORWARDING INDONESIA'), 'GEODISFREIGHTFORWARDINGINDONESIA');
});
```

- [ ] **Step 2: Run test to verify it passes**

Run: `node --test tests/customer-audit.test.mjs`
Expected: PASS

- [ ] **Step 3: Implement extraction and Supabase cross-referencing in `scripts/check-a1-customers.mjs`**

Implement `parsePdfCustomers`, `normalizeCompanyName`, and `runCustomerAudit`.
Connect to Supabase using `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
Read all 6 PDF files and compare extracted names against `a1_customers`.

- [ ] **Step 4: Execute the audit script and verify results**

Run: `node --env-file=.env scripts/check-a1-customers.mjs`
Expected: Return 20 unique companies with 100% matched status in `a1_customers`.

- [ ] **Step 5: Document findings and present audit report**

Generate summary breakdown for user review with per-document and per-company status.
