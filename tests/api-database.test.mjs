import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
function load(path, mocks = {}, extras = {}) {
  const exports = {};
  const mergedMocks = {
    "@/lib/prisma": { prisma: {} },
    "@/lib/server/neonStorage": {
      uploadStorageFile: async (p) => ({ path: p }),
      getSignedStorageUrl: async () => "https://example.com/signed",
      deleteStorageFile: async () => {},
      deleteStorageFiles: async () => {},
      listStorageFiles: async () => [],
    },
    "@/lib/server/http": {
      requireSession: async () => ({ client: {}, user: { id: user1 }, error: null }),
      checkOrigin: () => null,
      apiError: (message, status, code) => ({
        status,
        json: async () => ({ error: { code, message } }),
        headers: new Map([["Cache-Control", "no-store"]]),
      }),
    },
    "@/lib/server/auth": {
      createSessionToken: async () => "mock_token",
      verifySessionToken: async () => null,
      hashPassword: async (p) => p,
      verifyPassword: async () => true,
    },
    "./midEscalationSync": {
      syncFollowUpToMidEscalation: async () => {},
      handleFollowUpLogDeletedFromMid: async () => {},
      syncPendingOverdueToMidEscalations: async () => 0,
      pruneOrphanedMidEscalations: async () => 0,
    },
    "@/lib/midEscalationSync": {
      syncFollowUpToMidEscalation: async () => {},
      handleFollowUpLogDeletedFromMid: async () => {},
      syncPendingOverdueToMidEscalations: async () => 0,
      pruneOrphanedMidEscalations: async () => 0,
    },
    ...mocks,
  };
  vm.runInNewContext(ts.transpileModule(read(path), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, require: name => { if (name === "server-only") return {}; if (name in mergedMocks) return mergedMocks[name]; throw new Error(`Missing mock: ${name}`); }, process, console, ...extras });
  return exports;
}
const position = "10da1bac-a6a8-472e-a171-e4984ab768d9";
const department = "1653db5f-2b64-418f-b28b-68cb7b9dae8e";
const user1 = "11111111-1111-4111-8111-111111111111";
const user2 = "22222222-2222-4222-8222-222222222222";
const doc1 = "33333333-3333-4333-8333-333333333333";
const doc2 = "44444444-4444-4444-8444-444444444444";
const registration = { full_name: "Andima Test", email: "test@andima.co.id", password: "Testing123!", phone: "08123456789", employment_status: "probation", position_id: position, department_id: department };

test("registration validates types, domain, password, and position/department on the server", () => {
  const { validateRegistration } = load("lib/server/registration.ts", { "./admin": {} });
  assert.equal(validateRegistration(registration).employment_status, "PROBATION");
  for (const bad of [null, {}, { ...registration, phone: 123 }, { ...registration, email: "test@gmail.com" }, { ...registration, password: "weak" }, { ...registration, department_id: user1 }]) assert.equal(validateRegistration(bad), null);
});

test("CCR authorization matrix allows chart access for management and staff", () => {
  const authorization = load("lib/server/authorization.ts", { "@/lib/server/admin": { createAdminClient: () => ({}) } });
  const profiles = [
    ...["CCR-003", "CCR-004", "CCR-005"].map(employee_id => ({ employee_id, resolved_role: "MANAGEMENT", registration_status: "PROVISIONED", is_active: true })),
    ...["CCR-006", "CCR-007", "CCR-008", "CCR-009", "CCR-010", "CCR-011", "CCR-012"].map(employee_id => ({ employee_id, resolved_role: "STAFF", registration_status: "PROVISIONED", is_active: true })),
  ];
  for (const profile of profiles) {
    assert.equal(authorization.canUseCcr(profile), true, profile.employee_id);
    assert.equal(authorization.canManage(profile), profile.resolved_role === "MANAGEMENT", profile.employee_id);
    assert.equal(authorization.canUpload(profile), profile.resolved_role === "STAFF", profile.employee_id);
  }
  for (const invalid of [
    { resolved_role: "STAFF", registration_status: "PENDING", is_active: true },
    { resolved_role: "MANAGEMENT", registration_status: "REJECTED", is_active: true },
    { resolved_role: "STAFF", registration_status: "PROVISIONED", is_active: false },
    { resolved_role: null, registration_status: "PROVISIONED", is_active: true },
  ]) {
    assert.equal(authorization.canUseCcr(invalid), false);
  }
});

test("document uploads require a customer name but allow names outside the A1 customer list", () => {
  const uploadRoute = load("lib/documentUploadValidation.ts", {
    "node:crypto": { createHash: () => ({ update() { return this; }, digest: () => "checksum" }) },
    "node:path": { join: (...parts) => parts.join("/") },
    "node:url": { pathToFileURL: value => ({ toString: () => String(value) }) },
    "next/server": { NextRequest: class {}, NextResponse: responseMock.NextResponse },
    "next/headers": { cookies: async () => ({}) },
    xlsx: { read: () => ({ Sheets: {}, SheetNames: [] }), utils: {} },
    "@/utils/supabase/server": { createClient: () => ({}) },
    "@/lib/server/admin": { createAdminClient: () => ({}) },
    "@/lib/server/http": { checkOrigin: () => null, apiError: () => responseMock.NextResponse.json({}) },
    "@/lib/supabaseOverdueApi": { describeSupabaseError: String, evaluateOverdueAlertsInSupabase: async () => ({}) },
    "@/lib/server/authorization": { getCcrProfile: async () => null, canUpload: () => false },
  });
  const customerMap = new Map([
    ["known co", "customer-known"],
    ["code 42", "customer-by-code"],
  ]);

  const sales = uploadRoute.validateRows([
    ["period", "customer", "customer code", "revenue", "trucking cost", "handling cost", "storage cost", "other operational cost"],
    ["2026-09", "Known Co", "", "100", "10", "20", "30", "40"],
    ["2026-09", "  File Only Co  ", "", "200", "20", "30", "40", "50"],
    ["2026-09", "Different Name", "CODE-42", "300", "30", "40", "50", "60"],
    ["2026-09", "", "", "400", "40", "50", "60", "70"],
  ], "COMPANY_SALES_REPORT", customerMap);
  assert.equal(sales.errors.filter(error => error.field === "customer").length, 1);
  assert.equal(sales.errors.some(error => error.code === "UNKNOWN_CUSTOMER"), false);
  assert.equal(sales.errors.some(error => error.code === "UNKNOWN_CUSTOMER" && error.rawValue === "Different Name"), false);
  assert.equal(sales.errors.some(error => error.code === "REQUIRED" && error.row === 5), true);
  assert.equal(sales.rows.length, 3);
  assert.equal(JSON.stringify(sales.rows[0]), JSON.stringify({
    row_number: 2,
    period_month: "2026-09-01",
    customer_name: "Known Co",
    customer_id: "customer-known",
    revenue: 100,
    trucking_cost: 10,
    handling_cost: 20,
    storage_cost: 30,
    other_operational_cost: 40,
  }));
  assert.equal(sales.rows[1].customer_name, "File Only Co");
  assert.equal(sales.rows[1].customer_id, null);
  assert.equal(sales.rows[2].customer_id, "customer-by-code");
  assert.equal(sales.unmatchedCustomerCount, 0);

  const outstanding = uploadRoute.validateRows([
    ["invoice", "customer", "amount", "due date"],
    ["INV-UNKNOWN", "File Outstanding Co", "500", "2026-10-15"],
  ], "OUTSTANDING_REPORT", customerMap);
  assert.equal(outstanding.errors.length, 0);
  assert.equal(outstanding.rows.length, 1);
  assert.equal(outstanding.rows[0].customer_id, null);
  assert.equal(outstanding.unmatchedCustomerCount, 0);

  const missingCustomerColumn = uploadRoute.validateRows([
    ["period", "revenue", "trucking cost", "handling cost", "storage cost", "other operational cost"],
    ["2026-09", "100", "10", "20", "30", "40"],
  ], "COMPANY_SALES_REPORT", customerMap);
  assert.equal(missingCustomerColumn.errors.length, 1);
  assert.equal(missingCustomerColumn.errors[0].code, "MISSING_HEADER");
  assert.equal(missingCustomerColumn.rows.length, 0);
});

test("upload resolver migration creates and cleans C1 upload customers without requiring A1", () => {
  const migration = read("supabase/migrations/20261024010000_resolve_uploaded_customers_without_a1.sql");
  assert.match(migration, /where lower\(trim\(c\.customer_code\)\) = lower\(item\.customer_code\)/);
  assert.match(migration, /where lower\(trim\(c\.customer_name\)\) = lower\(item\.customer_name\)/);
  assert.match(migration, /source_type, source_document_id\)[\s\S]*'UPLOAD', p_document_id/);
  assert.match(migration, /create or replace function public\.c1_cleanup_unreferenced_upload_customers/);
  assert.match(read("app/api/v1/documents/upload/route.ts"), /c1_resolve_uploaded_customers/);
  assert.match(read("app/api/v1/documents/upload/route.ts"), /c1_cleanup_unreferenced_upload_customers/);
});

test("uploaded customer resolver prioritizes code, falls back to name, and cleans unused inserts", async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table c1_customer (
      customer_id uuid primary key default gen_random_uuid(), customer_code text, customer_name text not null,
      branch text not null, active_status boolean not null, source_type text not null,
      source_document_id uuid, created_at timestamptz not null default now()
    );
    create table c1_company_sales_staging_rows (c1_customer_id uuid);
    create table c1_outstanding_staging_rows (c1_customer_id uuid);
    create table c1_overdue_alert (c1_customer_id uuid);
    create table c1_customer_monthly_metrics (customer_id uuid);
    insert into c1_customer (customer_code, customer_name, branch, active_status, source_type)
      values ('CODE-1', 'Master Canonical Name', 'Jakarta', true, 'MASTER');`);
  await db.exec(read("supabase/migrations/20261024010000_resolve_uploaded_customers_without_a1.sql"));
  const result = await db.query("select public.c1_resolve_uploaded_customers($1::uuid, $2::jsonb) as resolved", [doc1, JSON.stringify([
    { customer_name: "Different Name", customer_code: "CODE-1" },
    { customer_name: "Master Canonical Name", customer_code: "OTHER-CODE" },
    { customer_name: "Fresh Upload Co", customer_code: null },
  ])]);
  const items = result.rows[0].resolved.items;
  assert.equal(items.find(item => item.requested_customer_code === "CODE-1").customer_name, "Master Canonical Name");
  assert.equal(items.find(item => item.requested_customer_code === "OTHER-CODE").customer_code, "CODE-1");
  assert.equal(items.find(item => item.requested_customer_name === "Fresh Upload Co").customer_code.startsWith("UPLOAD-"), true);
  const cleanup = await db.query("select public.c1_cleanup_unreferenced_upload_customers($1::uuid) as deleted", [doc1]);
  assert.equal(cleanup.rows[0].deleted, 1);
  const remaining = await db.query("select customer_name from c1_customer order by customer_name");
  assert.deepEqual(remaining.rows.map(row => row.customer_name), ["Master Canonical Name"]);
  await db.close();
});

test("document preview exposes all validation findings for client-side paging", () => {
  const source = read("app/api/v1/documents/[id]/preview/route.ts");
  assert.match(source, /prisma\.c1DocumentValidationError\.findMany/);
  assert.doesNotMatch(source, /c1DocumentValidationError\.findMany[\s\S]{0,200}take:\s*500/);
  const panel = read("components/Sales Overview/DocumentsPanel.tsx");
  assert.match(panel, /errorPageSize = 25/);
  assert.match(panel, /Pagination currentPage=\{errorPage\}/);
  assert.match(panel, /Validation Warnings &amp; Errors[\s\S]*Source value/);
});

test("rejected download actions use an error toast and CCR page titles omit the prefix", () => {
  const overview = read("components/Sales Overview/SalesOverview.tsx");
  const documents = read("app/uploaded-documents/page.tsx");
  assert.match(overview, /role="alert"[\s\S]*bg-rose-50[\s\S]*onRejectedDownload/);
  assert.match(documents, /role="alert"[\s\S]*bg-rose-50/);
  assert.match(documents, /File asli tidak tersedia karena dokumen ditolak/);
  assert.match(read("app/customer-analytics/page.tsx"), /<h1[^>]*>Customer Analytics<\/h1>/);
  assert.match(read("components/OverdueAlertView.tsx"), /<h1[^>]*>Overdue Alerts &amp; Receivables Monitoring<\/h1>/);
});

test("upload preflight returns extracted rows and validation findings without persistence", async () => {
  class MockFile {
    constructor(name, type) { this.name = name; this.type = type; this.size = 32; }
  }
  const parsedRows = [
    ["period", "customer", "revenue"],
    ["2026-09", "Valid Co", "100"],
    ["bad-period", "Invalid Co", "200"],
    ["", "", ""],
    ["", "Ignored Co", ""],
  ];
  const route = load("app/api/v1/documents/preview/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { checkOrigin: () => null, requireSession: async () => ({ client: {}, user: { id: user1 }, error: null }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "STAFF", is_active: true, registration_status: "PROVISIONED" }), canUpload: () => true },
    "@/lib/server/documentUploadParser": { parseDocumentRows: async () => parsedRows, parseFailureMessage: () => "Parse failed." },
    "@/lib/documentUploadValidation": { validateRows: () => ({
      rows: [{ row_number: 2, customer_name: "Valid Co" }],
      errors: [{ row: 3, field: "period", code: "INVALID_PERIOD", message: "Period invalid.", rawValue: "bad-period" }],
      warnings: [{ row: 2, field: "customer", code: "CUSTOMER_ALIAS", message: "Alias matched." }],
    }) },
  }, { performance, File: MockFile, Buffer, crypto: { randomUUID: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });
  const file = new MockFile("sales.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const request = { formData: async () => ({ get: key => key === "file" ? file : "COMPANY_SALES_REPORT" }) };
  const response = await route.POST(request);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
  assert.deepEqual(body.data.rows.map(row => row.status), ["valid", "invalid", "ignored"]);
  assert.equal(body.data.errors[0].row, 3);
  assert.equal(body.data.warnings.length, 1);
  assert.equal(body.data.canFinalize, true);
});

test("upload preflight parse failures are non-finalizable and rejected documents return their record id", () => {
  const form = read("components/UploadForm/uploadform.tsx");
  const upload = read("app/api/v1/documents/upload/route.ts");
  assert.match(form, /\/api\/v1\/documents\/preview/);
  assert.match(form, /\/api\/v1\/documents\/upload/);
  assert.match(form, /error\?\.code === "PARSE_FAILED"/);
  assert.match(form, /disabled={!review\?\.canFinalize/);
  assert.match(upload, /"VALIDATION_FAILED", validationErrors, \{ documentId: document\.id \}\)/);
});

test("upload preflight reports parser failure without creating an upload record", async () => {
  class MockFile {
    constructor(name) { this.name = name; this.type = "application/pdf"; this.size = 32; }
  }
  const route = load("app/api/v1/documents/preview/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { checkOrigin: () => null, requireSession: async () => ({ client: {}, user: { id: user1 }, error: null }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "STAFF", is_active: true, registration_status: "PROVISIONED" }), canUpload: () => true },
    "@/lib/server/documentUploadParser": { parseDocumentRows: async () => { throw new Error("PDF_TEXT_NOT_EXTRACTABLE"); }, parseFailureMessage: code => `${code} reason.` },
    "@/lib/documentUploadValidation": { validateRows: () => { throw new Error("must not validate parse failure"); } },
  }, { performance, File: MockFile, crypto: { randomUUID: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });
  const file = new MockFile("scan.pdf");
  const response = await route.POST({ formData: async () => ({ get: key => key === "file" ? file : "OUTSTANDING_REPORT" }) });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.equal(body.error.code, "PARSE_FAILED");
  assert.equal(body.error.errors[0].code, "PDF_TEXT_NOT_EXTRACTABLE");
  assert.equal(body.data, undefined);
});

test("finalizing a validation failure creates a Rejected document without storing the original file", async () => {
  class MockFile {
    constructor(name) { this.name = name; this.type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; this.size = 32; }
    async arrayBuffer() { return new Uint8Array([1, 2, 3]).buffer; }
  }
  let rejectedUpdate = false;
  let storageUploadCalls = 0;
  const prismaMock = {
    a1Customer: { findMany: async () => [] },
    c1DocumentUpload: {
      create: async () => ({ id: doc1 }),
      update: async ({ data }) => { rejectedUpdate ||= data.validationStatus === "rejected"; return { id: doc1 }; },
    },
    c1DocumentValidationError: { createMany: async () => ({ count: 1 }) },
  };
  const route = load("app/api/v1/documents/upload/route.ts", {
    "node:crypto": { createHash: () => ({ update() { return this; }, digest: () => "checksum" }) },
    "next/server": responseMock,
    "@/lib/prisma": { prisma: prismaMock },
    "@/lib/server/neonStorage": { uploadStorageFile: async () => { storageUploadCalls += 1; return { path: "x" }; }, deleteStorageFile: async () => {} },
    "@/lib/server/http": { checkOrigin: () => null, requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/supabaseOverdueApi": { describeSupabaseError: String, evaluateOverdueAlertsInSupabase: async () => ({}) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "STAFF", is_active: true, registration_status: "PROVISIONED" }), canUpload: () => true },
    "@/lib/server/documentUploadParser": { parseDocumentRows: async () => [["period", "customer"], ["2026-09", "Bad Row"]], parseFailureMessage: () => "Parse failed." },
    "@/lib/documentUploadValidation": { normalize: value => String(value).toLowerCase(), validateRows: () => ({ rows: [], errors: [{ row: 2, field: "revenue", code: "INVALID_NUMBER", message: "Invalid number." }], warnings: [] }) },
  }, { performance, File: MockFile, Buffer, crypto: { randomUUID: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });
  const file = new MockFile("bad-sales.xlsx");
  const response = await route.POST({ formData: async () => ({ get: key => key === "file" ? file : "COMPANY_SALES_REPORT" }) });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.equal(body.error.code, "VALIDATION_FAILED");
  assert.equal(body.error.documentId, doc1);
  assert.equal(rejectedUpdate, true);
  assert.equal(storageUploadCalls, 0);
});

test("validateRows accepts exact document columns Sub Total, VAT, PPH 23, Others, DIP IATA", () => {
  const uploadRoute = load("lib/documentUploadValidation.ts");
  const result = uploadRoute.validateRows([
    ["Period", "Customer", "Revenue", "Sub Total", "VAT", "PPH 23", "Others", "DIP IATA", "Job Number", "MAWB"],
    ["2026-07", "PT CEVA AIR OCEAN INDONESIA", "348334", "348334", "0", "0", "1000", "2000", "BLR/2607/01380", "S07193585"],
  ], "COMPANY_SALES_REPORT", new Map());

  assert.equal(result.errors.length, 0);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].customer_name, "PT CEVA AIR OCEAN INDONESIA");
  assert.equal(result.rows[0].trucking_cost, 348334);
  assert.equal(result.rows[0].handling_cost, 0);
  assert.equal(result.rows[0].storage_cost, 0);
  assert.equal(result.rows[0].other_operational_cost, 3000);
});

test("upload parse failure creates a Rejected document in c1_document_uploads with error details", async () => {
  class MockFile {
    constructor(name) { this.name = name; this.type = "application/pdf"; this.size = 32; }
    async arrayBuffer() { return new Uint8Array([1, 2, 3]).buffer; }
  }
  let insertedDoc = null;
  let insertedError = null;
  const prismaMock = {
    a1Customer: { findMany: async () => [] },
    c1DocumentUpload: {
      create: async ({ data }) => { insertedDoc = data; return { id: doc1 }; },
    },
    c1DocumentValidationError: {
      create: async ({ data }) => { insertedError = data; return data; },
    },
  };
  const route = load("app/api/v1/documents/upload/route.ts", {
    "node:crypto": { createHash: () => ({ update() { return this; }, digest: () => "checksum" }) },
    "next/server": responseMock,
    "@/lib/prisma": { prisma: prismaMock },
    "@/lib/server/neonStorage": { uploadStorageFile: async () => { throw new Error("must not store bad file"); }, deleteStorageFile: async () => {} },
    "@/lib/server/http": { checkOrigin: () => null, requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/supabaseOverdueApi": { describeSupabaseError: String, evaluateOverdueAlertsInSupabase: async () => ({}) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "STAFF", is_active: true, registration_status: "PROVISIONED" }), canUpload: () => true },
    "@/lib/server/documentUploadParser": { parseDocumentRows: async () => { throw new Error("PDF_TEXT_NOT_EXTRACTABLE"); }, parseFailureMessage: () => "PDF unreadable." },
    "@/lib/documentUploadValidation": { normalize: value => String(value).toLowerCase(), validateRows: () => ({ rows: [], errors: [], warnings: [] }) },
  }, { performance, File: MockFile, Buffer, crypto: { randomUUID: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });

  const file = new MockFile("corrupt.pdf");
  const response = await route.POST({ formData: async () => ({ get: key => key === "file" ? file : "COMPANY_SALES_REPORT" }) });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.equal(body.error.code, "VALIDATION_FAILED");
  assert.equal(body.error.documentId, doc1);
  assert.equal(insertedDoc.validationStatus, "rejected");
  assert.equal(insertedDoc.errorSummary, "PDF unreadable.");
  assert.equal(insertedError.errorCode, "PDF_TEXT_NOT_EXTRACTABLE");
});

test("cascade deletion migration removes payment transactions and unreferenced upload customers", async () => {
  const db = new PGlite();
  const orphanCustomer = "aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa";
  const keptCustomer = "bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbbb";
  const testDoc = "cccccccc-3333-4ccc-8ccc-cccccccccccc";
  const otherDoc = "dddddddd-4444-4ddd-8ddd-dddddddddddd";
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table c1_document_uploads (
        id uuid primary key, file_name text not null, document_type text not null,
        validation_status text not null, uploader_user_id uuid not null,
        storage_bucket text not null default 'c1-document-uploads', storage_path text not null
      );
      create table c1_document_deletion_audit (
        audit_id uuid primary key default gen_random_uuid(), document_id uuid not null, file_name text not null,
        document_type text not null, validation_status text not null, uploader_user_id uuid,
        deleted_by uuid not null, storage_bucket text not null, storage_path text not null
      );
      create table c1_customer (
        customer_id uuid primary key, customer_name text, customer_code text, source_type text not null, source_document_id uuid
      );
      create table c1_company_sales_staging_rows (
        id uuid primary key default gen_random_uuid(), document_id uuid not null references c1_document_uploads(id) on delete cascade,
        row_number integer not null, period_month date not null, revenue numeric not null, total_cost numeric not null, c1_customer_id uuid,
        trucking_cost numeric default 0, handling_cost numeric default 0, storage_cost numeric default 0, other_operational_cost numeric default 0,
        sub_total numeric default 0, vat numeric default 0, pph_23 numeric default 0, others numeric default 0, dip_iata numeric default 0
      );
      create table c1_outstanding_staging_rows (
        id uuid primary key default gen_random_uuid(), document_id uuid not null references c1_document_uploads(id) on delete cascade,
        invoice_number text not null, due_date date not null, outstanding_amount numeric not null, c1_customer_id uuid
      );
      create table c1_payment_transactions (
        id uuid primary key default gen_random_uuid(), invoice_number text not null, customer_id uuid
      );
      create table c1_assignment (
        id uuid primary key default gen_random_uuid(), invoice_number text not null
      );
      create table c1_overdue_alert (c1_customer_id uuid);
      create table c1_macro_metric (
        period_month date primary key, revenue numeric not null, cost numeric not null, total_outstanding numeric not null,
        validation_status text not null, updated_at timestamptz not null default now()
      );
      create function c1_refresh_overdue_alerts(date) returns void language plpgsql as $$ begin end; $$;

      insert into c1_document_uploads(id, file_name, document_type, validation_status, uploader_user_id, storage_path) values
        ('${testDoc}', 'outstanding_to_delete.xlsx', 'OUTSTANDING_REPORT', 'validated', '${user1}', 'path1'),
        ('${otherDoc}', 'outstanding_keep.xlsx', 'OUTSTANDING_REPORT', 'validated', '${user1}', 'path2');
      insert into c1_customer(customer_id, customer_name, source_type, source_document_id) values
        ('${orphanCustomer}', 'Orphan Co', 'UPLOAD', '${testDoc}'),
        ('${keptCustomer}', 'Kept Co', 'UPLOAD', '${otherDoc}');
      insert into c1_outstanding_staging_rows(document_id, invoice_number, due_date, outstanding_amount, c1_customer_id) values
        ('${testDoc}', 'INV-DELETE-001', '2026-11-01', 500000, '${orphanCustomer}'),
        ('${otherDoc}', 'INV-KEEP-002', '2026-11-15', 700000, '${keptCustomer}');
      insert into c1_payment_transactions(invoice_number, customer_id) values
        ('INV-DELETE-001', '${orphanCustomer}'),
        ('INV-KEEP-002', '${keptCustomer}');
      insert into c1_assignment(invoice_number) values
        ('INV-DELETE-001'),
        ('INV-KEEP-002');
    `);

    const migration = read("supabase/migrations/20261118223000_cascade_c1_document_deletion.sql");
    await db.exec(migration);

    // Now delete the test document
    await db.query("select public.c1_delete_uploaded_document($1::uuid, $2::uuid)", [testDoc, user1]);

    // Verify document deleted
    assert.equal((await db.query("select count(*)::int as c from c1_document_uploads where id = $1", [testDoc])).rows[0].c, 0);
    // Verify invoice payment transaction was cascaded and deleted
    assert.equal((await db.query("select count(*)::int as c from c1_payment_transactions where invoice_number = 'INV-DELETE-001'")).rows[0].c, 0);
    assert.equal((await db.query("select count(*)::int as c from c1_payment_transactions where invoice_number = 'INV-KEEP-002'")).rows[0].c, 1);
    // Verify assignment was deleted
    assert.equal((await db.query("select count(*)::int as c from c1_assignment where invoice_number = 'INV-DELETE-001'")).rows[0].c, 0);
    assert.equal((await db.query("select count(*)::int as c from c1_assignment where invoice_number = 'INV-KEEP-002'")).rows[0].c, 1);
    // Verify orphan customer was purged, while keptCustomer remains
    assert.equal((await db.query("select count(*)::int as c from c1_customer where customer_id = $1", [orphanCustomer])).rows[0].c, 0);
    assert.equal((await db.query("select count(*)::int as c from c1_customer where customer_id = $1", [keptCustomer])).rows[0].c, 1);
  } finally {
    await db.close();
  }
});

test("C1 upload exposes only spreadsheet and PDF formats", () => {
  const uploadSource = read("app/api/v1/documents/upload/route.ts");
  const formSource = read("components/UploadForm/uploadform.tsx");
  assert.match(uploadSource, /new Set\(\[\"xlsx\", \"xls\", \"pdf\"\]\)/);
  assert.doesNotMatch(uploadSource, /\"csv\"/);
  assert.match(formSource, /const ACCEPT = \"\.xlsx,\.xls,\.pdf\"/);
  assert.doesNotMatch(formSource, /\.csv/);
});

test("managed document listing forwards filters, pagination, and keeps Overview capped at five", async () => {
  let rpcArgs;
  const route = load("app/api/v1/documents/recent/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/prisma": {
      prisma: {
        $queryRawUnsafe: async (_sql, p_search, p_document_type, p_file_type, p_page, p_page_size) => {
          rpcArgs = { p_search, p_document_type, p_file_type, p_page, p_page_size };
          return [{ data: { data: [], summary: { total: 12, validated: 10, rejected: 2 }, pagination: { page: p_page, page_size: p_page_size, total_items: 12, total_pages: 2 } } }];
        },
      },
    },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "PROVISIONED" }), canUseCcr: () => true, canUpload: () => false },
  }, { performance });
  const managedResponse = await route.GET({ nextUrl: new URL("https://app.test/api/v1/documents/recent?search=acme&document_type=outstanding&file_type=pdf&page=2&limit=10") });
  assert.equal(managedResponse.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(rpcArgs)), { p_search: "acme", p_document_type: "OUTSTANDING_REPORT", p_file_type: "pdf", p_page: 2, p_page_size: 10 });
  assert.equal((await managedResponse.json()).permissions.can_manage_documents, false);

  await route.GET({ nextUrl: new URL("https://app.test/api/v1/documents/recent?view=overview&limit=5") });
  assert.equal(rpcArgs.p_page_size, 5);

  const notReadyRoute = load("app/api/v1/documents/recent/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/prisma": { prisma: { $queryRawUnsafe: async () => { const e = new Error("function c1_list_managed_documents not found"); e.code = "42883"; throw e; } } },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "PROVISIONED" }), canUseCcr: () => true, canUpload: () => false },
  }, { performance });
  const notReady = await notReadyRoute.GET({ nextUrl: new URL("https://app.test/api/v1/documents/recent") });
  assert.equal(notReady.status, 503);
  assert.equal((await notReady.json()).error.code, "DOCUMENT_MANAGEMENT_NOT_READY");
});

test("document delete is Staff-only and maps processing status to conflict", async () => {
  let rpcCalls = 0;
  const mocks = {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }), checkOrigin: () => null },
    "@/lib/prisma": { prisma: { $queryRawUnsafe: async () => { rpcCalls += 1; throw new Error("DOCUMENT_PROCESSING"); } } },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "PROVISIONED" }), canUpload: profile => profile.resolved_role === "STAFF" },
    "@/lib/server/documentStorageCleanup": { cleanupDocumentStorage: async () => ({ complete: true }) },
  };
  const route = load("app/api/v1/documents/[id]/route.ts", mocks);
  const denied = await route.DELETE({ method: "DELETE" }, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(denied.status, 403);
  assert.equal(rpcCalls, 0);

  mocks["@/lib/server/authorization"].getCcrProfile = async () => ({ resolved_role: "STAFF", is_active: true, registration_status: "PROVISIONED" });
  const staffRoute = load("app/api/v1/documents/[id]/route.ts", mocks);
  const conflict = await staffRoute.DELETE({ method: "DELETE" }, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error.code, "DOCUMENT_PROCESSING");
  assert.equal(rpcCalls, 1);

  let loggedDetails;
  mocks["@/lib/prisma"].prisma = { $queryRawUnsafe: async () => { throw new Error("foreign key violation"); } };
  const genericFailure = load("app/api/v1/documents/[id]/route.ts", mocks, { console: { error: (_message, details) => { loggedDetails = details; } } });
  const failed = await genericFailure.DELETE({ method: "DELETE" }, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: { code: "DOCUMENT_DELETE_FAILED", message: "Unable to delete document data." } });
  assert.equal(loggedDetails.documentId, doc1);
});

test("document deletion recalculates macro metrics without legacy refresh and remains atomic", async () => {
  const db = new PGlite();
  const sharedCustomer = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const unusedCustomer = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const remainingCustomer = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table c1_document_uploads (
        id uuid primary key, file_name text not null, document_type text not null,
        validation_status text not null, uploader_user_id uuid not null,
        storage_bucket text not null default 'c1-document-uploads', storage_path text not null
      );
      create table c1_document_deletion_audit (
        audit_id uuid primary key default gen_random_uuid(), document_id uuid not null, file_name text not null,
        document_type text not null, validation_status text not null, uploader_user_id uuid,
        deleted_by uuid not null, storage_bucket text not null, storage_path text not null
      );
      create table c1_customer (
        customer_id uuid primary key, source_type text not null, source_document_id uuid references c1_document_uploads(id) on delete set null
      );
      create table c1_company_sales_staging_rows (
        id uuid primary key default gen_random_uuid(), document_id uuid not null references c1_document_uploads(id) on delete cascade,
        row_number integer not null, period_month date not null, revenue numeric not null, total_cost numeric not null, c1_customer_id uuid
      );
      create table c1_outstanding_staging_rows (
        id uuid primary key default gen_random_uuid(), document_id uuid not null references c1_document_uploads(id) on delete cascade,
        due_date date not null, outstanding_amount numeric not null, c1_customer_id uuid
      );
      create table c1_overdue_alert (c1_customer_id uuid);
      create table c1_payment_transactions (customer_id uuid);
      create table c1_invoice_detail (customer_id uuid);
      create table c1_customer_monthly_metrics (customer_id uuid);
      create table c1_macro_metric (
        period_month date primary key, revenue numeric not null, cost numeric not null, total_outstanding numeric not null,
        validation_status text not null, updated_at timestamptz not null default now()
      );
      create table overdue_refresh_calls (evaluation_date date);
      create function c1_refresh_overdue_alerts(date) returns void language plpgsql as $$ begin insert into overdue_refresh_calls values ($1); end; $$;
      create function refresh_c1_macro_metrics() returns void language plpgsql as $$ begin raise exception 'legacy refresh must not run'; end; $$;
      insert into c1_document_uploads(id,file_name,document_type,validation_status,uploader_user_id,storage_path) values
        ('${doc1}','company_sales_report_2026-06 (1).pdf','COMPANY_SALES_REPORT','validated','${user1}','target.pdf'),
        ('${doc2}','sales-shared.xlsx','COMPANY_SALES_REPORT','validated','${user1}','shared.xlsx'),
        ('${doc2.replaceAll("4", "5")}','sales-july.xlsx','COMPANY_SALES_REPORT','validated','${user1}','july.xlsx');
      insert into c1_customer(customer_id,source_type,source_document_id) values
        ('${sharedCustomer}','UPLOAD','${doc1}'), ('${unusedCustomer}','UPLOAD','${doc1}'), ('${remainingCustomer}','MASTER',null);
      insert into c1_company_sales_staging_rows(document_id,row_number,period_month,revenue,total_cost,c1_customer_id) values
        ('${doc1}',2,'2026-06-01',1500,300,'${sharedCustomer}'),
        ('${doc1}',3,'2026-06-01',0,0,'${unusedCustomer}'),
        ('${doc2}',2,'2026-06-01',200,40,'${sharedCustomer}'),
        ('${doc2.replaceAll("4", "5")}',2,'2026-07-01',700,100,'${remainingCustomer}');
      insert into c1_macro_metric(period_month,revenue,cost,total_outstanding,validation_status) values
        ('2026-05-01',10,2,0,'validated'), ('2026-06-01',1700,340,0,'validated'), ('2026-07-01',700,100,0,'validated');`);
    const migration = read("supabase/migrations/20261024020000_delete_document_without_legacy_macro_refresh.sql");
    const start = migration.indexOf("create or replace function public.c1_delete_uploaded_document");
    const end = migration.indexOf("$function$;", start) + "$function$;".length;
    await db.exec(migration.slice(start, end));

    const deleted = await db.query("select public.c1_delete_uploaded_document($1::uuid,$2::uuid) as result", [doc1, user1]);
    assert.equal(deleted.rows[0].result.file_name, "company_sales_report_2026-06 (1).pdf");
    assert.equal((await db.query("select count(*)::int as count from c1_document_uploads where id = $1", [doc1])).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from c1_document_deletion_audit where document_id = $1", [doc1])).rows[0].count, 1);
    assert.deepEqual((await db.query("select period_month::text,revenue::float,cost::float,total_outstanding::float from c1_macro_metric order by period_month")).rows, [
      { period_month: "2026-06-01", revenue: 200, cost: 40, total_outstanding: 0 },
      { period_month: "2026-07-01", revenue: 700, cost: 100, total_outstanding: 0 },
    ]);
    assert.deepEqual((await db.query("select customer_id::text from c1_customer order by customer_id")).rows, [{ customer_id: sharedCustomer }, { customer_id: remainingCustomer }]);

    const outstandingDoc = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    await db.exec(`insert into c1_document_uploads(id,file_name,document_type,validation_status,uploader_user_id,storage_path) values ('${outstandingDoc}','outstanding.xlsx','OUTSTANDING_REPORT','validated','${user1}','outstanding.xlsx');
      insert into c1_outstanding_staging_rows(document_id,due_date,outstanding_amount,c1_customer_id) values ('${outstandingDoc}','2026-10-15',80,'${remainingCustomer}');`);
    await db.query("select public.c1_delete_uploaded_document($1::uuid,$2::uuid)", [outstandingDoc, user1]);
    assert.equal((await db.query("select count(*)::int as count from overdue_refresh_calls")).rows[0].count, 1);
    assert.equal((await db.query("select count(*)::int as count from c1_macro_metric where period_month = '2026-10-01'")).rows[0].count, 0);

    const failingDoc = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    await db.exec(`insert into c1_document_uploads(id,file_name,document_type,validation_status,uploader_user_id,storage_path) values ('${failingDoc}','failure.xlsx','COMPANY_SALES_REPORT','validated','${user1}','failure.xlsx');
      insert into c1_company_sales_staging_rows(document_id,row_number,period_month,revenue,total_cost,c1_customer_id) values ('${failingDoc}',2,'2026-08-01',50,5,'${remainingCustomer}');
      create function reject_metric_write() returns trigger language plpgsql as $$ begin raise exception 'metric write rejected'; end; $$;
      create trigger reject_metric_write before insert or update on c1_macro_metric for each row execute function reject_metric_write();`);
    await assert.rejects(db.query("select public.c1_delete_uploaded_document($1::uuid,$2::uuid)", [failingDoc, user1]));
    assert.equal((await db.query("select validation_status from c1_document_uploads where id = $1", [failingDoc])).rows[0].validation_status, "validated");
    assert.equal((await db.query("select count(*)::int as count from c1_document_deletion_audit where document_id = $1", [failingDoc])).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from c1_company_sales_staging_rows where document_id = $1", [failingDoc])).rows[0].count, 1);
  } finally { await db.close(); }
});

test("document manager UI exposes read-only review, Staff actions, filters, paging, and delete confirmation details", () => {
  const page = read("app/uploaded-documents/page.tsx");
  const previewPanel = read("components/Sales Overview/DocumentsPanel.tsx");
  assert.match(page, /canManage && <button[\s\S]*Add Document/);
  assert.match(page, /canManage && row\.validation_status !== "processing"/);
  assert.match(page, /cleanup-pending/);
  assert.match(page, /document_type: documentType, file_type: fileType, page: String\(page\), limit: "10"/);
  assert.match(page, /role="alertdialog"[\s\S]*Delete document\?/);
  assert.match(page, /deleteTarget\.file_name/);
  assert.match(page, /deleteTarget\.document_type === "OUTSTANDING_REPORT"/);
  assert.doesNotMatch(page, /window\.confirm/);
  assert.match(page, /Pending Storage Cleanup/);
  assert.match(page, /min-h-32 rounded-xl border border-slate-100 bg-white p-5 shadow-sm/);
  assert.match(page, /row\.validation_status === "rejected"/);
  assert.match(previewPanel, /The original file was not saved/);
  assert.match(page, /DocumentStatsSkeleton/);
  assert.match(page, /Array\.from\(\{ length: 10 \}/);
  assert.match(page, /aria-busy=\{loading\}/);
  assert.match(page, /Loading uploaded documents/);
});

test("C1 upload rejects CSV before persistence", async () => {
  class MockFile {
    constructor(name, type) {
      this.name = name;
      this.type = type;
      this.size = 32;
    }
  }
  const uploadRoute = load("app/api/v1/documents/upload/route.ts", {
    "node:crypto": { createHash: () => ({ update() { return this; }, digest: () => "checksum" }) },
    "node:path": { join: (...parts) => parts.join("/") },
    "node:url": { pathToFileURL: value => ({ toString: () => String(value) }) },
    "next/server": responseMock,
    "next/headers": { cookies: async () => ({}) },
    xlsx: { read: () => ({ Sheets: {}, SheetNames: [] }), utils: {} },
    "@/lib/server/http": { checkOrigin: () => null, requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/supabaseOverdueApi": { describeSupabaseError: String, evaluateOverdueAlertsInSupabase: async () => ({}) },
    "@/lib/documentUploadValidation": { COMPANY_ALIASES: {}, OUTSTANDING_ALIASES: {}, normalize: value => String(value), numberValue: () => null, dateValue: () => null, periodValue: () => null, validateRows: () => ({ errors: [], warnings: [], rows: [], unmatchedCustomerCount: 0 }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "STAFF", is_active: true, registration_status: "APPROVED" }), canUpload: () => true },
    "@/lib/server/documentUploadParser": { parseDocumentRows: async () => [], parseFailureMessage: () => "Parse failed." },
  }, { performance, File: MockFile });
  const file = new MockFile("sales.csv", "text/csv");
  const response = await uploadRoute.POST({ formData: async () => ({ get: key => key === "file" ? file : "COMPANY_SALES_REPORT" }) });
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "UNSUPPORTED_FORMAT");
});

test("validation detail endpoint enforces CCR access and no-store responses", async () => {
  const unauthorized = load("app/api/v1/documents/[id]/validation/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ error: responseMock.NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 }) }) },
    "@/lib/server/authorization": { getCcrProfile: async () => null, canUseCcr: () => false },
    "@/lib/prisma": { prisma: { c1DocumentUpload: { findUnique: () => { throw new Error("database must not be queried"); } } } },
  }, { performance });
  const unauthorizedResponse = await unauthorized.GET({}, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(unauthorizedResponse.status, 401);
  assert.equal(unauthorizedResponse.headers.get("cache-control"), "no-store, max-age=0");

  let databaseCalls = 0;
  const prismaMock = {
    c1DocumentUpload: {
      findUnique: async () => {
        databaseCalls += 1;
        return {
          id: doc1, fileName: "test.xlsx", documentType: "COMPANY_SALES_REPORT", validationStatus: "rejected",
          rowCount: 1, validRowCount: 0, invalidRowCount: 1, errorSummary: "err",
          uploadedAt: new Date("2026-10-24T00:00:00Z"), processedAt: null,
        };
      },
    },
    c1DocumentValidationError: {
      findMany: async () => {
        databaseCalls += 1;
        return [{ rowNumber: 2, fieldName: "customer", errorCode: "REQUIRED", errorMessage: "Customer wajib diisi." }];
      },
    },
  };
  const authorized = load("app/api/v1/documents/[id]/validation/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "APPROVED" }), canUseCcr: () => true },
    "@/lib/prisma": { prisma: prismaMock },
  }, { performance });
  const authorizedResponse = await authorized.GET({}, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(authorizedResponse.status, 200);
  assert.equal(databaseCalls, 2);
  assert.equal(authorizedResponse.headers.get("cache-control"), "no-store, max-age=0");
  assert.match(authorizedResponse.headers.get("server-timing"), /auth/);
  assert.deepEqual((await authorizedResponse.json()).data.errors[0], { row_number: 2, field_name: "customer", error_code: "REQUIRED", error_message: "Customer wajib diisi." });
});

test("rejected document preview returns validation details without requesting a Storage URL", async () => {
  let signedUrlCalls = 0;
  const doc = {
    id: doc1, fileName: "bad-sales.xlsx", documentType: "COMPANY_SALES_REPORT", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    fileSizeBytes: 1024, storageBucket: "c1-document-uploads", storagePath: "staff/path/bad-sales.xlsx",
    uploadedAt: new Date("2026-10-24T00:00:00Z"), processedAt: new Date("2026-10-24T00:01:00Z"),
    validationStatus: "rejected", rowCount: 1, validRowCount: 0, invalidRowCount: 1, errorSummary: "Validation failed.",
  };
  const validationErrors = [
    { rowNumber: 2, fieldName: "customer", errorCode: "REQUIRED", errorMessage: "Customer is required.", rawValue: null, severity: "ERROR" },
    ...Array.from({ length: 500 }, (_, index) => ({ rowNumber: index + 3, fieldName: "revenue", errorCode: "INVALID_NUMBER", errorMessage: "Revenue is invalid.", rawValue: "x", severity: index % 2 ? "WARNING" : "ERROR" })),
  ];
  const prismaMock = {
    c1DocumentUpload: { findUnique: async () => doc },
    c1DocumentValidationError: { findMany: async () => validationErrors },
    c1CompanySalesStagingRow: { findMany: async () => [] },
    c1OutstandingStagingRow: { findMany: async () => [] },
    a1Customer: { findMany: async () => [] },
  };
  const route = load("app/api/v1/documents/[id]/preview/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "PROVISIONED" }), canUseCcr: () => true },
    "@/lib/prisma": { prisma: prismaMock },
    "@/lib/server/neonStorage": { getSignedStorageUrl: async () => { signedUrlCalls += 1; return "https://storage.test/valid.xlsx"; } },
  }, { performance });
  const response = await route.GET({}, { params: Promise.resolve({ id: doc1 }) });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data.document.validation_status, "rejected");
  assert.equal(body.data.signedUrl, null);
  assert.equal(body.data.errors[0].error_message, "Customer is required.");
  assert.equal(body.data.errors.length, 501);
  assert.equal(signedUrlCalls, 0);

  doc.validationStatus = "validated";
  const validatedResponse = await route.GET({}, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(validatedResponse.status, 200);
  assert.equal((await validatedResponse.json()).data.signedUrl, "https://storage.test/valid.xlsx");
  assert.equal(signedUrlCalls, 1);
});

test("rejected download reports unavailable original and validated missing object reports not found", async () => {
  let signedUrlCalls = 0;
  let storageThrows = true;
  let currentDocument = { storageBucket: "c1-document-uploads", storagePath: "staff/path/rejected.xlsx", validationStatus: "rejected", errorSummary: "Validation failed." };
  const route = load("app/api/v1/documents/[id]/download/route.ts", {
    "next/server": { NextResponse: { ...responseMock.NextResponse, redirect: (url, status) => new Response(null, { status, headers: { Location: String(url) } }) } },
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "PROVISIONED" }), canUseCcr: () => true },
    "@/lib/prisma": { prisma: { c1DocumentUpload: { findUnique: async () => currentDocument } } },
    "@/lib/server/neonStorage": {
      getSignedStorageUrl: async () => {
        signedUrlCalls += 1;
        if (storageThrows) {
          const e = new Error("Object not found");
          e.statusCode = "404";
          throw e;
        }
        return "https://storage.test/valid.xlsx";
      },
    },
  });
  const rejected = await route.GET({}, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(rejected.status, 409);
  assert.equal((await rejected.json()).error.code, "ORIGINAL_FILE_UNAVAILABLE");
  assert.equal(signedUrlCalls, 0);

  currentDocument = { ...currentDocument, validationStatus: "validated", errorSummary: null };
  const missing = await route.GET({}, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, "ORIGINAL_FILE_NOT_FOUND");
  assert.equal(signedUrlCalls, 1);

  storageThrows = false;
  const valid = await route.GET({}, { params: Promise.resolve({ id: doc1 }) });
  assert.equal(valid.status, 302);
  assert.equal(valid.headers.get("location"), "https://storage.test/valid.xlsx");
  assert.equal(signedUrlCalls, 2);
});

test("legacy data upload route redirects to Sales Overview", () => {
  const redirects = [];
  const route = load("app/data-upload/page.tsx", { "next/navigation": { redirect: path => redirects.push(path) } });
  route.default();
  assert.deepEqual(redirects, ["/sales-overview"]);
});

test("Sales Overview quick periods preserve the selected end month", () => {
  const { quickPeriodRange, matchingQuickPeriod, listPeriods } = load("lib/salesOverviewPeriod.ts");
  assert.equal(JSON.stringify(quickPeriodRange("2026-09", 1)), JSON.stringify({ startPeriod: "2026-09", endPeriod: "2026-09" }));
  assert.equal(JSON.stringify(quickPeriodRange("2026-09", 3)), JSON.stringify({ startPeriod: "2026-07", endPeriod: "2026-09" }));
  assert.equal(JSON.stringify(quickPeriodRange("2026-09", 12)), JSON.stringify({ startPeriod: "2025-10", endPeriod: "2026-09" }));
  assert.equal(matchingQuickPeriod("2026-07", "2026-09"), 3);
  assert.equal(matchingQuickPeriod("2026-06", "2026-09"), null);
  assert.equal(JSON.stringify(listPeriods("2026-07", "2026-09")), JSON.stringify(["2026-07", "2026-08", "2026-09"]));
});

test("Sales Overview macro metrics aggregate the range and fill empty months", () => {
  const periods = load("lib/salesOverviewPeriod.ts");
  const { buildMacroSeries, summarizeMacroSeries } = load("lib/salesOverviewMetrics.ts", { "@/lib/salesOverviewPeriod": periods });
  const result = buildMacroSeries("2026-07", "2026-09", [
    { period_month: "2026-07-01", revenue: 1000, total_cost: 300 },
    { period_month: "2026-09-01", revenue: "500", total_cost: "200" },
  ], [
    { due_date: "2026-08-15", outstanding_amount: 700 },
  ]);
  assert.equal(result.hasData, true);
  assert.equal(JSON.stringify(result.series), JSON.stringify([
    { period_month: "2026-07", revenue: 1000, cost: 300, sales_profit: 700, total_outstanding: 0 },
    { period_month: "2026-08", revenue: 0, cost: 0, sales_profit: 0, total_outstanding: 700 },
    { period_month: "2026-09", revenue: 500, cost: 200, sales_profit: 300, total_outstanding: 0 },
  ]));
  assert.equal(JSON.stringify(summarizeMacroSeries(result.series, result.hasData)), JSON.stringify({ revenue: 1500, cost: 500, sales_profit: 1000, total_outstanding: 700 }));
  assert.equal(summarizeMacroSeries(result.series, false), null);
});

test("analytics routes authorize before one RPC and keep no-store responses", async () => {
  let macroRpcCalls = 0;
  const macroRoute = load("app/api/v1/analytics/macro/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }) },
    "@/lib/prisma": { prisma: { $queryRawUnsafe: async () => { macroRpcCalls += 1; return [{ data: { summary: null, series: [], alerts: [] } }]; } } },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "APPROVED" }), canUseCcr: () => true },
  }, { performance });
  const macroResponse = await macroRoute.GET({ nextUrl: new URL("https://app.test/api/v1/analytics/macro?start_period=2026-08&end_period=2026-10") });
  assert.equal(macroRpcCalls, 1);
  assert.equal(macroResponse.headers.get("cache-control"), "no-store, max-age=0");
  assert.match(macroResponse.headers.get("server-timing"), /rpc/);

  const staffMacroRoute = load("app/api/v1/analytics/macro/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user2 }, error: null }) },
    "@/lib/prisma": { prisma: { $queryRawUnsafe: async () => [{ data: { summary: null, series: [], alerts: [] } }] } },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "STAFF", is_active: true, registration_status: "PROVISIONED" }), canUseCcr: () => true },
  }, { performance });
  const staffMacroResponse = await staffMacroRoute.GET({ nextUrl: new URL("https://app.test/api/v1/analytics/macro?start_period=2026-08&end_period=2026-10") });
  assert.equal(staffMacroResponse.status, 200);
  assert.equal((await staffMacroResponse.json()).data.meta.can_upload, true);

  let customerRpcCalls = 0;
  let customerOptions;
  const customerRoute = load("app/api/v1/customers/analytics/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: {}, user: { id: user1 }, error: null }) },
    "@/lib/supabaseApi": { fetchCustomerAnalyticsFromSupabase: async (options) => { customerRpcCalls += 1; customerOptions = options; return { customers: [], kpi: {}, totalItems: 0 }; } },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "APPROVED" }), canUseCcr: () => true },
  }, { performance, URL });
  const customerResponse = await customerRoute.GET({ url: "https://app.test/api/v1/customers/analytics?branch=Jakarta&search=%20Aurora%20&paymentCycle=Overdue%20(%3E%2030%20Hari)&sortBy=cost&sortOrder=asc&page=0&limit=1000" });
  assert.equal(customerRpcCalls, 1);
  assert.equal(JSON.stringify(customerOptions), JSON.stringify({ search: "aurora", paymentCycle: "Overdue (> 30 Hari)", sortBy: "cost", sortOrder: "asc", page: 1, limit: 100 }));
  assert.equal(customerResponse.headers.get("cache-control"), "no-store, max-age=0");
  assert.match(customerResponse.headers.get("server-timing"), /rpc/);

  let forbiddenCalls = 0;
  const forbiddenRoute = load("app/api/v1/customers/analytics/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: {}, user: { id: user1 }, error: null }) },
    "@/lib/supabaseApi": { fetchCustomerAnalyticsFromSupabase: async () => { forbiddenCalls += 1; return { customers: [], kpi: {}, totalItems: 0 }; } },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: null, is_active: true, registration_status: "APPROVED" }), canUseCcr: () => false },
  }, { performance, URL });
  assert.equal((await forbiddenRoute.GET({ url: "https://app.test/api/v1/customers/analytics" })).status, 403);
  assert.equal(forbiddenCalls, 0);

  let detailCalls = 0;
  const detailRoute = load("app/api/v1/customers/[customerId]/analytics/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: {}, user: { id: user1 }, error: null }) },
    "@/lib/supabaseApi": { fetchCustomerAnalyticsItemFromSupabase: async customerId => { detailCalls += 1; return customerId === "cust-1" ? { id: "cust-1", customer_id: "cust-1", customer_name: "Detail Co" } : null; } },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "PROVISIONED" }), canUseCcr: () => true },
  }, { performance });
  const detailResponse = await detailRoute.GET({}, { params: Promise.resolve({ customerId: "cust-1" }) });
  assert.equal(detailResponse.status, 200);
  assert.equal(detailCalls, 1);
  assert.equal(detailResponse.headers.get("cache-control"), "no-store, max-age=0");
  assert.match(detailResponse.headers.get("server-timing"), /db/);
  const missingDetail = await detailRoute.GET({}, { params: Promise.resolve({ customerId: "missing" }) });
  assert.equal(missingDetail.status, 404);
});

test("customer invoice detail is readable by CCR while payment mutation is Staff-only", async () => {
  const invoice = { invoice_id: "row-1", invoice_number: "INV-1", amount: 1000, remaining_amount: 1000, paid_amount: 0, payment_status: "UNPAID", bulk_close_status: "PENDING" };
  const baseMocks = {
    "next/server": responseMock,
    "@/lib/server/http": { checkOrigin: () => null, requireSession: async () => ({ client: {}, user: { id: user1 }, error: null }) },
    "@/lib/supabaseApi": { fetchInvoicesFromSupabase: async () => [invoice], recordPaymentInSupabase: async () => ({ success: true, payment: { payment_id: "p-1", amount: 100 } }) },
  };
  const management = load("app/api/v1/customers/[customerId]/invoices/route.ts", {
    ...baseMocks,
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", registration_status: "PROVISIONED", is_active: true }), canUseCcr: () => true, canUpload: () => false },
  }, { performance, URL });
  const readResponse = await management.GET({ url: "https://app.test/api/v1/customers/cust-1/invoices" }, { params: Promise.resolve({ customerId: "cust-1" }) });
  assert.equal(readResponse.status, 200);
  assert.equal(readResponse.headers.get("cache-control"), "no-store, max-age=0");
  const managementWrite = await management.PATCH({ headers: new Map(), json: async () => ({ action: "RECORD_PAYMENT", invoiceNumber: "INV-1", amount: 100, paymentDate: "2026-10-01", referenceNo: "PAY-1" }) }, { params: Promise.resolve({ customerId: "cust-1" }) });
  assert.equal(managementWrite.status, 403);

  const staff = load("app/api/v1/customers/[customerId]/invoices/route.ts", {
    ...baseMocks,
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "STAFF", registration_status: "PROVISIONED", is_active: true }), canUseCcr: () => true, canUpload: () => true },
  }, { performance, URL });
  const invalidWrite = await staff.PATCH({ headers: new Map(), json: async () => ({ action: "RECORD_PAYMENT", invoiceNumber: "INV-1", amount: 0, paymentDate: "2026-10-01", referenceNo: "PAY-1" }) }, { params: Promise.resolve({ customerId: "cust-1" }) });
  assert.equal(invalidWrite.status, 422);
  const validWrite = await staff.PATCH({ headers: new Map(), json: async () => ({ action: "RECORD_PAYMENT", invoiceNumber: "INV-1", amount: 100, paymentDate: "2026-10-01", referenceNo: "PAY-1" }) }, { params: Promise.resolve({ customerId: "cust-1" }) });
  assert.equal(validWrite.status, 201);
});

test("customer invoices resolve legacy CUST ids and tolerate pre-analytics C1 schema", async () => {
  const canonicalId = "99999999-9999-4999-8999-999999999999";
  const legacyInvoice = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    documentId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    invoiceNumber: "INV-LEGACY-1",
    customerName: "Legacy Company",
    customerId: "a1-company-id",
    c1CustomerId: null,
    outstandingAmount: 500,
    dueDate: new Date("2026-10-20T00:00:00Z"),
    createDate: new Date("2026-10-01T00:00:00Z"),
    jobNumber: "JOB-1",
    mawb: "MAWB-1",
    createdAt: new Date("2026-10-01T00:00:00Z"),
  };
  const prismaMock = {
    a1Customer: { findMany: async () => [{ id: canonicalId, companyName: "Legacy Company", companyCode: "LEG-001" }] },
    c1DocumentUpload: { findMany: async () => [{ id: legacyInvoice.documentId }] },
    c1OutstandingStagingRow: {
      findMany: async ({ where }) => (where?.customerName ? [legacyInvoice] : []),
    },
    c1PaymentTransaction: { findMany: async () => { throw new Error("relation c1_payment_transactions does not exist"); } },
  };
  const api = load("lib/supabaseApi.ts", {
    "@/lib/prisma": { prisma: prismaMock },
    "./customerData": { INITIAL_KPI_SUMMARY: {} },
  });
  const invoices = await api.fetchInvoicesFromSupabase("CUST-0001");
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].customer_id, canonicalId);
  assert.equal(invoices[0].invoice_number, "INV-LEGACY-1");
  assert.equal(invoices[0].payment_status, "UNPAID");
  assert.equal(invoices[0].payments.length, 0);
  assert.equal((await api.fetchInvoicesFromSupabase("CUST-9999")).length, 0);
});

test("customer invoices query handles large alias sets via Prisma in-clause", async () => {
  const primaryId = "11111111-2222-3333-4444-555555555555";
  const customerList = [];
  for (let i = 0; i < 125; i++) {
    const id = `c-${String(i).padStart(4, "0")}-0000-0000-000000000000`;
    customerList.push({
      id: i === 0 ? primaryId : id,
      companyName: `Big Corp Branch ${i}`,
      companyCode: `BC-${i}`,
    });
  }

  const invoice = {
    id: "inv-chunked-1",
    documentId: "doc-chunked-1",
    invoiceNumber: "INV-CHUNKED-1",
    customerName: "Big Corp Branch 0",
    customerId: primaryId,
    c1CustomerId: primaryId,
    outstandingAmount: 1000,
    dueDate: new Date("2026-10-25T00:00:00Z"),
    createDate: new Date("2026-10-01T00:00:00Z"),
    jobNumber: null,
    mawb: null,
    createdAt: new Date("2026-10-01T00:00:00Z"),
  };

  const prismaMock = {
    a1Customer: { findMany: async () => customerList },
    c1DocumentUpload: { findMany: async () => [{ id: "doc-chunked-1" }] },
    c1OutstandingStagingRow: { findMany: async () => [invoice] },
    c1PaymentTransaction: { findMany: async () => [] },
  };

  const api = load("lib/supabaseApi.ts", {
    "@/lib/prisma": { prisma: prismaMock },
    "./customerData": { INITIAL_KPI_SUMMARY: {} },
  });

  const invoices = await api.fetchInvoicesFromSupabase(primaryId);
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].invoice_number, "INV-CHUNKED-1");
});

test("overdue route authorizes before a fresh read and exposes timing headers", async () => {
  let fetchCalls = 0;
  const overdueRoute = load("app/api/v1/overdue-alerts/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }), apiError: (message, status, code) => responseMock.NextResponse.json({ error: { message, code } }, { status }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: "MANAGEMENT", is_active: true, registration_status: "APPROVED" }), canUseCcr: () => true, canManage: () => true },
    "@/lib/supabaseOverdueApi": { fetchOverdueAlertsFromSupabase: async () => { fetchCalls += 1; return { invoices: [], fromDb: true }; }, calculateOverdueKpi: () => ({ affectedInvoicesCount: 0 }), describeSupabaseError: String },
  }, { performance, URL });
  const response = await overdueRoute.GET({ url: "https://app.test/api/v1/overdue?onlyOverdue30=true" });
  assert.equal(response.status, 200);
  assert.equal(fetchCalls, 1);
  assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
  assert.match(response.headers.get("server-timing"), /auth/);
  assert.match(response.headers.get("server-timing"), /db/);

  let forbiddenCalls = 0;
  const forbiddenRoute = load("app/api/v1/overdue-alerts/route.ts", {
    "next/server": responseMock,
    "@/lib/server/http": { requireSession: async () => ({ client: null, user: { id: user1 }, error: null }), apiError: (message, status, code) => responseMock.NextResponse.json({ error: { message, code } }, { status }) },
    "@/lib/server/authorization": { getCcrProfile: async () => ({ resolved_role: null }), canUseCcr: () => false, canManage: () => false },
    "@/lib/supabaseOverdueApi": { fetchOverdueAlertsFromSupabase: async () => { forbiddenCalls += 1; return { invoices: [], fromDb: true }; }, calculateOverdueKpi: () => ({}) },
  }, { performance, URL });
  assert.equal((await forbiddenRoute.GET({ url: "https://app.test/api/v1/overdue" })).status, 403);
  assert.equal(forbiddenCalls, 0);
});

test("overdue invoices resolve C1 customer names and branches in one batch with upload-name fallback", async () => {
  const alerts = [
    { invoiceId: "INV-MASTER", customerId: null, c1CustomerId: "customer-a", dueDate: new Date("2026-08-01T00:00:00Z"), evaluationDate: new Date("2026-10-01T00:00:00Z"), daysOverdue: 61, overdueAlert: true, alertStatus: "LEGAL ESCALATION" },
    { invoiceId: "INV-FALLBACK", customerId: null, c1CustomerId: "customer-missing", dueDate: new Date("2026-08-02T00:00:00Z"), evaluationDate: new Date("2026-10-01T00:00:00Z"), daysOverdue: 60, overdueAlert: true, alertStatus: "HIGH RISK" },
    { invoiceId: "INV-LEGACY", customerId: "legacy-id", c1CustomerId: null, dueDate: new Date("2026-08-03T00:00:00Z"), evaluationDate: new Date("2026-10-01T00:00:00Z"), daysOverdue: 59, overdueAlert: true, alertStatus: "HIGH RISK" },
    { invoiceId: "INV-DUPLICATE", customerId: null, c1CustomerId: null, dueDate: new Date("2026-08-04T00:00:00Z"), evaluationDate: new Date("2026-10-01T00:00:00Z"), daysOverdue: 58, overdueAlert: true, alertStatus: "HIGH RISK" },
  ];
  const staging = [
    { invoiceNumber: "INV-MASTER", customerId: null, c1CustomerId: "customer-a", customerName: "Old Upload Name", outstandingAmount: 100, dueDate: new Date("2026-08-01T00:00:00Z"), createdAt: new Date("2026-09-01T00:00:00Z"), jobNumber: null, mawb: null },
    { invoiceNumber: "INV-FALLBACK", customerId: null, c1CustomerId: "customer-missing", customerName: "Uploaded Fallback Name", outstandingAmount: 200, dueDate: new Date("2026-08-02T00:00:00Z"), createdAt: new Date("2026-09-01T00:00:00Z"), jobNumber: null, mawb: null },
    { invoiceNumber: "INV-LEGACY", customerId: "legacy-id", c1CustomerId: null, customerName: "Legacy Upload Name", outstandingAmount: 300, dueDate: new Date("2026-08-03T00:00:00Z"), createdAt: new Date("2026-09-01T00:00:00Z"), jobNumber: null, mawb: null },
    { invoiceNumber: "INV-DUPLICATE", customerId: null, c1CustomerId: null, customerName: "Duplicate Co", outstandingAmount: 400, dueDate: new Date("2026-08-04T00:00:00Z"), createdAt: new Date("2026-09-01T00:00:00Z"), jobNumber: null, mawb: null },
  ];
  const customerRows = [
    { id: "customer-a", companyName: "Canonical Customer", picName: "A Contact", picPhone: "+62 811 1111" },
    { id: "customer-b", companyName: "Uploaded Fallback Name", picName: "Fallback Contact", picPhone: "+62 822 2222" },
    { id: "customer-c", companyName: "Duplicate Co", picName: "Contact One", picPhone: "0811" },
    { id: "customer-d", companyName: "Duplicate-Co", picName: "Contact Two", picPhone: "0822" },
  ];
  const customerLookups = [];
  const prismaMock = {
    c1OverdueAlert: { findMany: async () => alerts },
    c1Assignment: { findMany: async () => [] },
    c1FollowUpLog: { findMany: async () => [] },
    c1OutstandingStagingRow: { findMany: async () => staging },
    a1Customer: {
      findMany: async ({ where }) => {
        if (where?.id?.in) {
          customerLookups.push(where.id.in);
          return customerRows.filter((r) => where.id.in.includes(r.id));
        }
        return customerRows;
      },
    },
  };
  const api = load("lib/supabaseOverdueApi.ts", { "@/lib/prisma": { prisma: prismaMock } });
  const result = await api.fetchOverdueAlertsFromSupabase({});

  assert.deepEqual(JSON.parse(JSON.stringify(customerLookups)), [["customer-a", "customer-missing"]]);
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-MASTER").customer_name, "Canonical Customer");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-MASTER").branch, "");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-MASTER").npwp, "-");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-MASTER").customer_id, "customer-a");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-MASTER").contact_person.name, "A Contact");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-MASTER").contact_person.phone, "+62 811 1111");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-FALLBACK").customer_name, "Uploaded Fallback Name");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-FALLBACK").contact_person.name, "Fallback Contact");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-FALLBACK").contact_person.phone, "+62 822 2222");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-LEGACY").customer_name, "Legacy Upload Name");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-LEGACY").branch, "");
  assert.equal(result.invoices.find(row => row.invoice_number === "INV-DUPLICATE").contact_person.name, "Contact not available");
});

async function database() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
    create type public.d3_app_role as enum ('EMPLOYEE','HR','MANAGER');
    create table public.d3_departments(id uuid primary key);
    create table public.d3_positions(id uuid primary key);
    create table public.a1_company_list(company_list_id uuid primary key);
    create table if not exists public.a1_customers(id uuid primary key, company_name text, company_code text, deleted_at timestamptz);
    insert into public.d3_departments values ('${department}');
    insert into public.d3_positions values ('${position}');
    insert into auth.users values ('${user1}', 'one@andima.co.id'), ('${user2}', 'two@andima.co.id');`);
  await db.exec(read("supabase/schemas/public/tables/b2_register.sql"));
  const employee = read("supabase/schemas/public/tables/d3_employee.sql");
  const triggerIndex = employee.indexOf("CREATE TRIGGER");
  await db.exec(employee.slice(0, triggerIndex));
  await db.exec(read("supabase/schemas/public/tables/d3_user_access.sql"));
  for (const name of ["d3_current_role", "d3_current_employee_uuid", "d3_audit_employee_profile", "d3_set_employee_updated_at"]) await db.exec(read(`supabase/schemas/public/functions/${name}.sql`));
  await db.exec(read("supabase/schemas/public/tables/d3_employee_audit_log.sql"));
  await db.exec(employee.slice(triggerIndex));
  await db.exec(read("supabase/migrations/20261001000000_create_macro_metric.sql"));
  const ingestion = read("supabase/migrations/20261002000000_create_document_ingestion.sql");
  await db.exec(ingestion.slice(0, ingestion.indexOf("alter table public.c1_document_uploads")));
  await db.exec(ingestion.slice(ingestion.indexOf("create or replace function public.refresh_c1_macro_metrics()")));
  await db.exec(read("supabase/migrations/20261006000000_api_registration.sql"));
  await db.exec(read("supabase/migrations/20261006010000_finalize_document_upload.sql"));
  return db;
}
async function provision(db, user, email) {
  return db.query("select public.provision_app_registration($1, 'Andima Test', $2, '08123456789', 'PROBATION', $3, $4) as profile", [user, email, position, department]);
}

test("registration SQL allocates distinct IDs, rejects duplicates atomically, and rolls back only owned profiles", async () => {
  const db = await database();
  try {
    const results = await Promise.all([provision(db, user1, "one@andima.co.id"), provision(db, user2, "two@andima.co.id")]);
    assert.deepEqual(results.map(result => result.rows[0].profile.employee_id), ["DIR-FAT-001", "DIR-FAT-002"]);
    await assert.rejects(provision(db, user1, "one@andima.co.id"));
    assert.equal((await db.query("select count(*)::int as count from public.b2_register")).rows[0].count, 2);
    await db.query("select public.rollback_app_registration($1)", [user1]);
    assert.equal((await db.query("select count(*)::int as count from public.d3_employee")).rows[0].count, 1);
    assert.equal((await db.query("select email from public.d3_employee")).rows[0].email, "two@andima.co.id");
    // Fixed director codes stay unique and retain the four-digit AND fallback.
    const director = "0ec333af-8737-413f-adab-841a3067e485";
    await db.query("insert into d3_positions(id) values ($1)", [director]);
    const codes = [];
    for (let index = 3; index <= 6; index++) {
      const user = `${index}${index}${index}${index}${index}${index}${index}${index}-1111-4111-8111-111111111111`;
      const email = `director${index}@andima.co.id`;
      await db.query("insert into auth.users(id,email) values ($1,$2)", [user,email]);
      const result = await db.query("select public.provision_app_registration($1, 'Director Test', $2, '08123456789', 'PROBATION', $3, $4) as profile", [user,email,director,department]);
      codes.push(result.rows[0].profile.employee_id);
    }
    assert.deepEqual(codes, ["DIR-FAT-001", "DIR-COM-001", "DIR-HCC-001", "AND-0001"]);
    const permissions = await db.query("select has_table_privilege('anon','public.b2_register','select') as anon_read, has_function_privilege('authenticated','public.provision_app_registration(uuid,text,text,text,text,uuid,uuid)','execute') as browser_execute");
    assert.equal(permissions.rows[0].anon_read, false); assert.equal(permissions.rows[0].browser_execute, false);
  } finally { await db.close(); }
});

test("uploaded sales and outstanding aggregate by month; failed finalization leaves charts unchanged", async () => {
  const db = await database();
  try {
    await provision(db, user1, "one@andima.co.id");
    await db.exec(`set app.user_id = '${user1}';
      insert into public.c1_document_uploads(id,file_name,document_type,storage_path,mime_type,file_size_bytes,uploader_user_id,validation_status)
      values ('${doc1}','sales.csv','COMPANY_SALES_REPORT','sales.csv','text/csv',100,'${user1}','processing'), ('${doc2}','outstanding.csv','OUTSTANDING_REPORT','outstanding.csv','text/csv',100,'${user1}','processing');
      insert into public.c1_company_sales_staging_rows(document_id,row_number,period_month,customer_name,revenue,trucking_cost,handling_cost,storage_cost,other_operational_cost)
      values ('${doc1}',2,'2026-09-01','File Sales Company',1000,100,20,30,50), ('${doc1}',3,'2026-09-01','File Sales Company',500,50,10,20,20);
      insert into public.c1_outstanding_staging_rows(document_id,row_number,invoice_number,customer_name,outstanding_amount,due_date)
      values ('${doc2}',2,'INV-1','File Outstanding Company',700,'2026-10-15');`);
    await db.query("select public.finalize_c1_document_upload($1,2)", [doc1]);
    await db.query("select public.finalize_c1_document_upload($1,1)", [doc2]);
    assert.deepEqual((await db.query("select customer_name from c1_company_sales_staging_rows where document_id = $1 order by row_number", [doc1])).rows, [
      { customer_name: "File Sales Company" },
      { customer_name: "File Sales Company" },
    ]);
    assert.deepEqual((await db.query("select customer_name from c1_outstanding_staging_rows where document_id = $1", [doc2])).rows, [
      { customer_name: "File Outstanding Company" },
    ]);
    const macro = await db.query("select period_month::text, revenue::float, cost::float, total_outstanding::float from c1_macro_metric order by period_month");
    assert.deepEqual(macro.rows, [
      { period_month: "2026-09-01", revenue: 1500, cost: 300, total_outstanding: 0 },
      { period_month: "2026-10-01", revenue: 0, cost: 0, total_outstanding: 700 },
    ]);
    // A failed aggregate must also roll back the document status update.
    await db.exec(`update public.c1_document_uploads set validation_status = 'processing' where id = '${doc2}';
      create or replace function public.refresh_c1_macro_metrics() returns void language plpgsql as $$ begin raise exception 'aggregate failure'; end; $$;`);
    await assert.rejects(db.query("select public.finalize_c1_document_upload($1,1)", [doc2]));
    assert.equal((await db.query("select validation_status from c1_document_uploads where id = $1", [doc2])).rows[0].validation_status, "processing");
    assert.deepEqual((await db.query("select period_month::text, revenue::float, cost::float, total_outstanding::float from c1_macro_metric order by period_month")).rows, macro.rows);
    await db.exec(`set app.user_id = '${user2}'`);
    await assert.rejects(db.query("select public.finalize_c1_document_upload($1,1)", [doc2]));
  } finally { await db.close(); }
});

const responseMock = { NextResponse: { json: (body, init) => new Response(JSON.stringify(body), { ...init, headers: { "Content-Type": "application/json", ...init?.headers } }) } };
test("login validates credentials against Neon Postgres and sets HttpOnly session cookie", async () => {
  const cookieCalls = [];
  const route = load("app/api/auth/login/route.ts", {
    "next/server": responseMock,
    "next/headers": { cookies: async () => ({ set: (...args) => cookieCalls.push(args) }) },
    "@/lib/prisma": {
      prisma: {
        user: { findUnique: async ({ where }) => (where.email === "test@andima.co.id" ? { id: user1, email: "test@andima.co.id", passwordHash: "hashed", role: "STAFF", isActive: true } : null) },
        b2Register: { findFirst: async () => ({ employeeId: "CCR-001", fullName: "Andima Test", resolvedRole: "STAFF", registrationStatus: "APPROVED", isActive: true }) },
      },
    },
    "@/lib/server/http": { checkOrigin: () => null, apiError: (message, status, code) => responseMock.NextResponse.json({ error: { message, code } }, { status }) },
  });
  const request = body => ({ json: async () => body });
  assert.equal((await route.POST(request({}))).status, 400);
  assert.equal((await route.POST(request({ email: "missing@andima.co.id", password: "Testing123!" }))).status, 401);
  const result = await route.POST(request({ email: " TEST@ANDIMA.CO.ID ", password: "Testing123!" }));
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { data: { redirect_to: "/", app_role: "STAFF" } });
  assert.equal(cookieCalls[0][0], "auth_token");
  assert.equal(cookieCalls[0][2].httpOnly, true);
  assert.equal(cookieCalls[0][2].sameSite, "lax");
});

test("registration provisions Neon account directly and handles conflicts", async () => {
  let conflict = false;
  const route = load("app/api/auth/register/route.ts", {
    "next/server": responseMock,
    "@/lib/prisma": { prisma: {} },
    "@/lib/server/http": { checkOrigin: () => null, apiError: (message, status, code) => responseMock.NextResponse.json({ error: { message, code } }, { status }) },
    "@/lib/server/registration": {
      RegistrationConflictError: class RegistrationConflictError extends Error {},
      validateRegistration: value => value,
      resolvePositionCcrRole: async () => "STAFF",
      provisionRegistration: async () => {
        if (conflict) throw new (class extends Error {})("conflict");
        return { employee_id: "DIR-FAT-001", app_role: "STAFF" };
      },
    },
  });
  const request = { json: async () => registration, nextUrl: { origin: "https://app.example" } };
  const success = await route.POST(request);
  assert.equal(success.status, 201);
  assert.equal((await success.json()).data.confirmation_required, false);
  conflict = true;
  assert.equal((await route.POST(request)).status, 500);
});

test("logout clears session cookies and returns no tokens", async () => {
  const deleted = [];
  const route = load("app/api/auth/logout/route.ts", {
    "next/server": {
      NextResponse: {
        json: (body, init) => {
          const res = responseMock.NextResponse.json(body, init);
          res.cookies = { delete: name => deleted.push(name) };
          return res;
        },
      },
    },
    "next/headers": { cookies: async () => ({ delete: name => deleted.push(name) }) },
    "@/lib/server/http": { checkOrigin: () => null, apiError: () => { throw new Error("Unexpected error"); } },
  });
  const result = await route.POST({});
  assert.deepEqual(await result.json(), { data: { success: true } });
  assert.equal(deleted.includes("auth_token"), true);
});

test("auth callback redirects safely and blocks external redirect paths", async () => {
  const redirects = [];
  const route = load("app/auth/route.ts", {
    "next/server": {},
    "next/navigation": { redirect: path => { redirects.push(path); throw new Error("REDIRECT"); } },
  }, { URL });
  for (const url of ["https://app.example/auth?next=/sales-overview", "https://app.example/auth?next=https://evil.example"]) {
    await assert.rejects(route.GET({ url }), /REDIRECT/);
  }
  assert.deepEqual(redirects, ["/sales-overview", "/login"]);
});

test("Neon session tokens sign and verify payloads with jose", () => {
  const authSource = read("lib/server/auth.ts");
  assert.match(authSource, /SignJWT/);
  assert.match(authSource, /jwtVerify/);
  assert.match(authSource, /HS256/);
});
