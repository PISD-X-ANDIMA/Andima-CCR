import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("MID escalation table migration and schema operate without c1_assignment", async () => {
  const migrationPath = new URL("../supabase/migrations/20261126210000_create_c1_mid_escalations.sql", import.meta.url);
  assert.ok(existsSync(migrationPath), "Migration file must exist");
  const migrationSql = readFileSync(migrationPath, "utf8");

  const updateMigrationPath = new URL("../supabase/migrations/20261201040000_update_c1_mid_escalations_schema.sql", import.meta.url);
  assert.ok(existsSync(updateMigrationPath), "Update migration file must exist");
  const updateMigrationSql = readFileSync(updateMigrationPath, "utf8");

  const cleanupMigrationPath = new URL("../supabase/migrations/20261201180000_cleanup_mid_escalations_and_drop_mid_feed.sql", import.meta.url);
  assert.ok(existsSync(cleanupMigrationPath), "Cleanup migration file must exist");
  const cleanupMigrationSql = readFileSync(cleanupMigrationPath, "utf8");

  const statusMigrationPath = new URL("../supabase/migrations/20261201190000_unify_lowercase_statuses.sql", import.meta.url);
  assert.ok(existsSync(statusMigrationPath), "Unified lowercase status migration file must exist");
  const statusMigrationSql = readFileSync(statusMigrationPath, "utf8");

  const db = new PGlite();

  // 1. Setup base schema matching C1 production environment (without relying on c1_assignment)
  await db.exec(`
    create schema if not exists public;

    create table public.a1_customers (
      id uuid primary key default gen_random_uuid(),
      company_code text,
      company_name text not null,
      created_at timestamptz default now(),
      deleted_at timestamptz
    );

    create table public.c1_document_uploads (
      id uuid primary key default gen_random_uuid(),
      file_name text not null default 'test.xlsx',
      document_type text not null default 'OUTSTANDING_REPORT',
      validation_status text not null default 'validated',
      uploader_user_id uuid,
      storage_bucket text default 'c1-document-uploads',
      storage_path text default 'test/path.xlsx',
      created_at timestamptz default now()
    );

    create table public.c1_document_deletion_audit (
      audit_id uuid primary key default gen_random_uuid(),
      document_id uuid,
      file_name text,
      document_type text,
      validation_status text,
      uploader_user_id uuid,
      deleted_by uuid,
      storage_bucket text,
      storage_path text,
      deleted_at timestamptz default now()
    );

    create table public.c1_company_sales_staging_rows (
      id uuid primary key default gen_random_uuid(),
      document_id uuid references public.c1_document_uploads(id) on delete cascade,
      period_month date,
      revenue numeric(18,2) default 0,
      total_cost numeric(18,2) default 0
    );

    create table public.c1_outstanding_staging_rows (
      id uuid primary key default gen_random_uuid(),
      document_id uuid references public.c1_document_uploads(id) on delete cascade,
      invoice_number text not null,
      customer_name text not null,
      customer_id uuid,
      c1_customer_id uuid,
      outstanding_amount numeric(18,2) not null default 0,
      due_date date not null,
      bulk_close_status text,
      created_at timestamptz default now()
    );

    create table public.c1_payment_transactions (
      payment_id uuid primary key default gen_random_uuid(),
      invoice_number text,
      customer_id uuid,
      amount numeric(18,2) default 0,
      payment_date date default current_date
    );

    create table public.c1_macro_metric (
      period_month date primary key,
      revenue numeric(18,2) default 0,
      cost numeric(18,2) default 0,
      total_outstanding numeric(18,2) default 0,
      validation_status text default 'validated',
      updated_at timestamptz default now()
    );

    create table public.c1_overdue_alert (
      invoice_id text primary key,
      customer_id uuid,
      c1_customer_id uuid,
      due_date date not null,
      evaluation_date date not null default current_date,
      days_overdue integer not null default 0,
      overdue_alert boolean not null default false,
      alert_status text not null default 'Watchlist',
      created_at timestamptz default now(),
      updated_at timestamptz default now()
    );

    create table public.c1_follow_up_logs (
      log_id uuid primary key default gen_random_uuid(),
      invoice_id text not null,
      assigned_to text not null default 'STAFF',
      assigned_by uuid,
      assigned_at timestamptz not null default now(),
      follow_up_status text not null default 'IN_PROGRESS',
      notes text,
      follow_up_action text,
      promise_date date,
      attachment_url text,
      updated_by uuid,
      payment_amount numeric(18,2) default 0,
      created_at timestamptz not null default now()
    );
    create table public.c1_mid_feed (
      feed_id uuid primary key default gen_random_uuid(),
      invoice_id text not null
    );
  `);

  // 2. Execute migrations
  await db.exec(migrationSql);
  await db.exec(updateMigrationSql);
  await db.exec(cleanupMigrationSql);
  await db.exec(statusMigrationSql);

  // Verify c1_mid_feed is dropped
  const midFeedCheck = await db.query(`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_name = 'c1_mid_feed';
  `);
  assert.equal(midFeedCheck.rows.length, 0, "c1_mid_feed must be dropped");

  // 3. Verify c1_mid_escalations table structure after cleanup
  const tableCheck = await db.query(`
    select column_name, data_type, is_nullable
    from information_schema.columns
    where table_schema = 'public' and table_name = 'c1_mid_escalations'
    order by ordinal_position;
  `);
  const columns = tableCheck.rows.map((r) => r.column_name);

  // Required active columns
  assert.ok(columns.includes("staff_name"), "Must have staff_name column");
  assert.ok(columns.includes("judul_issue"), "Must have judul_issue column");
  assert.ok(columns.includes("deskripsi_issue"), "Must have deskripsi_issue column");
  assert.ok(columns.includes("date"), "Must have date column");
  assert.ok(columns.includes("priority"), "Must have priority column");
  assert.ok(columns.includes("status"), "Must have status column");
  assert.ok(columns.includes("invoice_id"), "Must have invoice_id column");
  assert.ok(columns.includes("customer_name"), "Must have customer_name column");
  assert.ok(columns.includes("a1_customer_id"), "Must have a1_customer_id column");
  assert.ok(columns.includes("outstanding_amount"), "Must have outstanding_amount column");
  assert.ok(columns.includes("days_overdue"), "Must have days_overdue column");
  assert.ok(columns.includes("follow_up_action"), "Must have follow_up_action column");
  assert.ok(columns.includes("promise_date"), "Must have promise_date column");
  assert.ok(columns.includes("last_notes"), "Must have last_notes column");
  assert.ok(columns.includes("log_id"), "Must have log_id column");

  // Removed columns
  assert.ok(!columns.includes("pic"), "Must not have pic column");
  assert.ok(!columns.includes("c1_customer_id"), "Must not have c1_customer_id column");
  assert.ok(!columns.includes("due_date"), "Must not have due_date column");

  // 4. Test Scenario A: New Overdue Invoice appears (e.g. from document upload)
  await db.exec(`
    insert into public.a1_customers (id, company_name, company_code)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'PT Nusantara Logistik Jaya', 'CMP-001');

    insert into public.c1_document_uploads (id, file_name, document_type, validation_status)
    values ('11111111-1111-1111-1111-111111111111', 'outstanding.xlsx', 'OUTSTANDING_REPORT', 'validated');

    insert into public.c1_outstanding_staging_rows (
      document_id, invoice_number, customer_name, c1_customer_id, outstanding_amount, due_date
    ) values (
      '11111111-1111-1111-1111-111111111111', 'INV-OVERDUE-001', 'PT Nusantara Logistik Jaya',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 15000000, current_date - 45
    );

    insert into public.c1_overdue_alert (
      invoice_id, customer_id, c1_customer_id, due_date, days_overdue, overdue_alert, alert_status
    ) values (
      'INV-OVERDUE-001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      current_date - 45, 45, true, 'Medium Risk'
    );

    -- Execute sync for overdue items
    select public.c1_sync_overdue_to_mid_escalations();
  `);

  // Verify escalation record created with status pending
  const esc1 = await db.query(`select * from public.c1_mid_escalations where invoice_id = 'INV-OVERDUE-001';`);
  assert.equal(esc1.rows.length, 1);
  assert.equal(esc1.rows[0].status, 'pending');
  assert.equal(esc1.rows[0].staff_name, 'Unassigned');
  assert.equal(esc1.rows[0].a1_customer_id, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
  assert.equal(esc1.rows[0].priority, 'Medium');
  assert.match(esc1.rows[0].judul_issue, /INV-OVERDUE-001/);
  assert.equal(esc1.rows[0].customer_name, 'PT Nusantara Logistik Jaya');

  // 5. Test Scenario B: Staff adds follow-up log with in_progress, then updates to promise_to_pay
  await db.exec(`
    insert into public.c1_follow_up_logs (
      invoice_id, assigned_to, follow_up_status, notes, follow_up_action
    ) values (
      'INV-OVERDUE-001', 'Budi Santoso', 'in_progress', 'Sedang dihubungi.', 'CALL'
    );
  `);

  const esc2 = await db.query(`select * from public.c1_mid_escalations where invoice_id = 'INV-OVERDUE-001';`);
  assert.equal(esc2.rows.length, 1);
  assert.equal(esc2.rows[0].status, 'in_progress');
  assert.equal(esc2.rows[0].staff_name, 'Budi Santoso');
  assert.equal(esc2.rows[0].a1_customer_id, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

  await db.exec(`
    update public.c1_follow_up_logs
    set follow_up_status = 'promise_to_pay', notes = 'Customer berjanji bayar minggu depan.', promise_date = current_date + 7
    where invoice_id = 'INV-OVERDUE-001';
  `);

  const esc2b = await db.query(`select * from public.c1_mid_escalations where invoice_id = 'INV-OVERDUE-001';`);
  assert.equal(esc2b.rows[0].status, 'promise_to_pay');
  assert.equal(esc2b.rows[0].deskripsi_issue, 'Customer berjanji bayar minggu depan.');
  assert.ok(esc2b.rows[0].promise_date, 'Must preserve promise_date');

  // 6. Test Scenario C: Staff updates follow-up log to completed and overdue alerts refresh
  await db.exec(`
    update public.c1_follow_up_logs
    set follow_up_status = 'completed', notes = 'Invoice lunas ditransfer customer.'
    where invoice_id = 'INV-OVERDUE-001';

    select public.c1_refresh_overdue_alerts(current_date);
  `);

  const esc3 = await db.query(`select * from public.c1_mid_escalations where invoice_id = 'INV-OVERDUE-001';`);
  assert.equal(esc3.rows.length, 1, "Settled invoice remains visible as completed in MID escalations");
  assert.equal(esc3.rows[0].status, 'completed');
  assert.equal(esc3.rows[0].deskripsi_issue, 'Invoice lunas ditransfer customer.');

  // Assert c1_mid_escalations_status_check rejects obsolete in_review and done
  await assert.rejects(
    db.query(`update public.c1_mid_escalations set status = 'in_review' where invoice_id = 'INV-OVERDUE-001'`),
    /check/i
  );
  await assert.rejects(
    db.query(`update public.c1_mid_escalations set status = 'done' where invoice_id = 'INV-OVERDUE-001'`),
    /check/i
  );

  // 7. Test Scenario D: Uploading a second doc with shared & new invoice syncs automatically
  await db.exec(`
    insert into public.c1_document_uploads (id, file_name, document_type, validation_status)
    values
      ('22222222-2222-2222-2222-222222222222', 'outstanding2.xlsx', 'OUTSTANDING_REPORT', 'validated'),
      ('33333333-3333-3333-3333-333333333333', 'outstanding3.xlsx', 'OUTSTANDING_REPORT', 'validated');

    insert into public.c1_outstanding_staging_rows (
      document_id, invoice_number, customer_name, c1_customer_id, outstanding_amount, due_date
    ) values
      ('22222222-2222-2222-2222-222222222222', 'INV-SHARED-001', 'PT Nusantara Logistik Jaya', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 9000000, current_date - 40),
      ('33333333-3333-3333-3333-333333333333', 'INV-SHARED-001', 'PT Nusantara Logistik Jaya', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 9500000, current_date - 40),
      ('22222222-2222-2222-2222-222222222222', 'INV-DOC2-ONLY', 'PT Nusantara Logistik Jaya', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 4000000, current_date - 35);

    select public.c1_refresh_overdue_alerts(current_date);
  `);

  const doc2Synced = await db.query(`select invoice_id, status from public.c1_mid_escalations where invoice_id in ('INV-SHARED-001', 'INV-DOC2-ONLY') order by invoice_id;`);
  assert.equal(doc2Synced.rows.length, 2, "Both uploaded overdue invoices must sync to MID escalations via refresh");

  // 8. Test Scenario E: Deleting Document 2 deletes INV-DOC2-ONLY from MID escalations, keeps INV-SHARED-001
  await db.exec(`select public.c1_delete_uploaded_document('22222222-2222-2222-2222-222222222222'::uuid, null);`);

  const afterDoc2Delete = await db.query(`select invoice_id from public.c1_mid_escalations where invoice_id in ('INV-SHARED-001', 'INV-DOC2-ONLY');`);
  assert.deepEqual(afterDoc2Delete.rows.map((r) => r.invoice_id), ['INV-SHARED-001']);

  // 9. Test Scenario F: Deleting Document 1 removes INV-OVERDUE-001 from MID escalations and follow-up logs
  await db.exec(`select public.c1_delete_uploaded_document('11111111-1111-1111-1111-111111111111'::uuid, null);`);
  const afterDoc1DeleteEsc = await db.query(`select * from public.c1_mid_escalations where invoice_id = 'INV-OVERDUE-001';`);
  const afterDoc1DeleteLogs = await db.query(`select * from public.c1_follow_up_logs where invoice_id = 'INV-OVERDUE-001';`);
  assert.equal(afterDoc1DeleteEsc.rows.length, 0, "Deleted document invoice must be purged from c1_mid_escalations");
  assert.equal(afterDoc1DeleteLogs.rows.length, 0, "Deleted document invoice must be purged from c1_follow_up_logs");
});

test("Follow-up progress sync function updates c1_mid_escalations directly without c1_assignment", async () => {
  const syncSource = readFileSync(new URL("../lib/midEscalationSync.ts", import.meta.url), "utf8");
  assert.match(syncSource, /export async function syncFollowUpToMidEscalation/);
  assert.match(syncSource, /export async function handleFollowUpLogDeletedFromMid/);
  assert.match(syncSource, /export async function syncPendingOverdueToMidEscalations/);
  assert.match(syncSource, /export async function pruneOrphanedMidEscalations/);
  assert.match(syncSource, /staffName/);
  assert.match(syncSource, /a1CustomerId/);
  assert.doesNotMatch(syncSource, /\bpic\b/);
  const midBlocks = syncSource.match(/prisma\.c1MidEscalation\.\w+\([\s\S]*?\}\);/g) ?? [];
  assert.ok(midBlocks.length >= 3, "Must have at least 3 c1MidEscalation operations");
  for (const block of midBlocks) {
    assert.doesNotMatch(block, /\bdueDate\b|\bc1CustomerId\b|\bpic\b/);
  }
  assert.doesNotMatch(syncSource, /c1_assignment/);

  const overdueApiSource = readFileSync(new URL("../lib/supabaseOverdueApi.ts", import.meta.url), "utf8");
  assert.match(overdueApiSource, /syncFollowUpToMidEscalation/);
  assert.match(overdueApiSource, /handleFollowUpLogDeletedFromMid/);

  const deleteRouteSource = readFileSync(new URL("../app/api/v1/documents/[id]/route.ts", import.meta.url), "utf8");
  assert.match(deleteRouteSource, /pruneOrphanedMidEscalations/);
});

test("MID escalation TypeScript types, open GET API, alias, and docs match spec", async () => {
  const overdueTypes = readFileSync(new URL("../types/overdue.ts", import.meta.url), "utf8");
  assert.match(overdueTypes, /export interface MidEscalationRecord[\s\S]*staff_name:\s*string/);
  assert.match(overdueTypes, /export interface MidEscalationRecord[\s\S]*a1_customer_id\?:\s*string/);
  assert.match(overdueTypes, /judul_issue:\s*string/);
  assert.match(overdueTypes, /deskripsi_issue:\s*string/);
  assert.match(overdueTypes, /date:\s*string/);
  assert.match(overdueTypes, /priority:\s*'High'/);
  assert.match(overdueTypes, /status:\s*'pending'\s*\|\s*'in_progress'\s*\|\s*'promise_to_pay'\s*\|\s*'completed'/);
  assert.doesNotMatch(overdueTypes, /in_review/);
  assert.doesNotMatch(overdueTypes, /export interface MidEscalationRecord\s*\{[^}]*(\bpic:\s*string|due_date:|c1_customer_id\?:)/);

  const routePath = new URL("../app/api/v1/mid/escalations/route.ts", import.meta.url);
  assert.ok(existsSync(routePath), "API route must exist");
  const routeCode = readFileSync(routePath, "utf8");
  assert.match(routeCode, /export async function GET/);
  assert.match(routeCode, /fetchMidEscalationsFromSupabase/);
  assert.doesNotMatch(routeCode, /requireSession|getCcrProfile|canUseCcr/, "MID GET route must be open without login session gate");

  const integrationRoutePath = new URL("../app/api/v1/integrations/mid/escalations/route.ts", import.meta.url);
  assert.ok(existsSync(integrationRoutePath), "Integrations alias route must exist");
  const integrationCode = readFileSync(integrationRoutePath, "utf8");
  assert.match(integrationCode, /@\/app\/api\/v1\/mid\/escalations\/route/);

  const midApiSource = readFileSync(new URL("../lib/supabaseMidApi.ts", import.meta.url), "utf8");
  assert.match(midApiSource, /prisma\.c1MidEscalation/);
  assert.match(midApiSource, /staff_name:\s*item\.staffName/);
  assert.match(midApiSource, /a1_customer_id:\s*item\.a1CustomerId/);
  assert.doesNotMatch(midApiSource, /\bpic\b|due_date|c1_customer_id/);
  assert.doesNotMatch(midApiSource, /c1_assignment/);

  // Verify open GET handler executes without cookies or tokens
  const vm = await import("node:vm");
  const ts = (await import("typescript")).default;
  const exports = {};
  let receivedQuery = null;
  const mocks = {
    "next/server": {
      NextResponse: {
        json: (body, init = {}) => ({ status: init.status ?? 200, headers: init.headers ?? {}, body }),
      },
    },
    "@/lib/server/http": {
      apiError: (message, status, code) => ({ status, body: { error: { code, message } } }),
    },
    "@/lib/supabaseMidApi": {
      fetchMidEscalationsFromSupabase: async (query) => {
        receivedQuery = query;
        return { data: [], total: 0, page: query.page ?? 1, limit: query.limit ?? 20, totalPages: 1 };
      },
    },
  };
  vm.runInNewContext(
    ts.transpileModule(routeCode, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, require: (name) => mocks[name] ?? (() => { throw new Error(`Missing mock: ${name}`); })(), process, console, URL }
  );
  const res = await exports.GET({ url: "http://localhost/api/v1/mid/escalations?status=promise_to_pay&priority=High&page=2&limit=50" });
  assert.equal(res.status, 200);
  assert.equal(receivedQuery.status, "promise_to_pay");
  assert.equal(receivedQuery.priority, "High");
  assert.equal(receivedQuery.page, 2);
  assert.equal(receivedQuery.limit, 50);

  if (existsSync(new URL("../docs", import.meta.url))) {
    const apiDocPath = new URL("../docs/MID_ESCALATIONS_API.md", import.meta.url);
    assert.ok(existsSync(apiDocPath), "MID API documentation must exist in docs/MID_ESCALATIONS_API.md");
    const docText = readFileSync(apiDocPath, "utf8");
    assert.match(docText, /\/api\/v1\/mid\/escalations/);
    assert.match(docText, /\/api\/v1\/integrations\/mid\/escalations/);
    assert.match(docText, /pending/);
    assert.match(docText, /in_progress/);
    assert.match(docText, /promise_to_pay/);
    assert.match(docText, /completed/);
  }
});

test("MID Sales Overview helper parses periods and maps macro + trend metrics", async () => {
  const helperPath = new URL("../lib/server/midSalesOverviewApi.ts", import.meta.url);
  assert.ok(existsSync(helperPath), "lib/server/midSalesOverviewApi.ts must exist");
  const helperCode = readFileSync(helperPath, "utf8");
  assert.match(helperCode, /export function parseMidPeriodRange/);
  assert.match(helperCode, /export async function fetchMidSalesOverviewAnalytics/);
  assert.match(helperCode, /c1_get_sales_overview_analytics/);
  assert.match(helperCode, /profit:\s*Number\(summaryRaw\.sales_profit/);
  assert.match(helperCode, /outstanding:\s*Number\(summaryRaw\.total_outstanding/);
});

test("MID Sales Overview macro and trend GET endpoints + aliases work without login session", async () => {
  const macroRoutePath = new URL("../app/api/v1/mid/sales-overview/macro/route.ts", import.meta.url);
  const macroAliasPath = new URL("../app/api/v1/integrations/mid/sales-overview/macro/route.ts", import.meta.url);
  const trendRoutePath = new URL("../app/api/v1/mid/sales-overview/trend/route.ts", import.meta.url);
  const trendAliasPath = new URL("../app/api/v1/integrations/mid/sales-overview/trend/route.ts", import.meta.url);

  assert.ok(existsSync(macroRoutePath), "macro route must exist");
  assert.ok(existsSync(macroAliasPath), "macro integrations alias must exist");
  assert.ok(existsSync(trendRoutePath), "trend route must exist");
  assert.ok(existsSync(trendAliasPath), "trend integrations alias must exist");

  const macroCode = readFileSync(macroRoutePath, "utf8");
  const trendCode = readFileSync(trendRoutePath, "utf8");
  assert.doesNotMatch(macroCode, /requireSession|getCcrProfile|canUseCcr/);
  assert.doesNotMatch(trendCode, /requireSession|getCcrProfile|canUseCcr/);
  assert.match(readFileSync(macroAliasPath, "utf8"), /@\/app\/api\/v1\/mid\/sales-overview\/macro\/route/);
  assert.match(readFileSync(trendAliasPath, "utf8"), /@\/app\/api\/v1\/mid\/sales-overview\/trend\/route/);

  const vm = await import("node:vm");
  const ts = (await import("typescript")).default;

  const runRoute = (code, url) => {
    const exports = {};
    const mocks = {
      "next/server": {
        NextResponse: {
          json: (body, init = {}) => ({ status: init.status ?? 200, headers: init.headers ?? {}, body }),
        },
      },
      "@/lib/server/http": {
        apiError: (message, status, code) => ({ status, body: { error: { code, message } } }),
      },
      "@/lib/server/midSalesOverviewApi": {
        parseMidPeriodRange: (startParam, endParam) => {
          if (endParam === "bad") return { ok: false, code: "INVALID_PERIOD", message: "end_period must use YYYY-MM format." };
          return { ok: true, startPeriod: startParam ?? "2026-01", endPeriod: endParam ?? "2026-12", startDate: "2026-01-01", endDateExclusive: "2027-01-01" };
        },
        fetchMidSalesOverviewAnalytics: async (startParam, endParam) => ({
          period: { start_period: startParam ?? "2026-01", end_period: endParam ?? "2026-12" },
          summary: { revenue: 1000, cost: 400, profit: 600, outstanding: 250 },
          series: [{ period_month: "2026-11", revenue: 1000, cost: 400, profit: 600, outstanding: 250 }],
        }),
      },
    };
    vm.runInNewContext(
      ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
      { exports, require: (name) => mocks[name] ?? (() => { throw new Error(`Missing mock: ${name}`); })(), process, console, URL }
    );
    return exports.GET({ url });
  };

  const badMacro = await runRoute(macroCode, "http://localhost/api/v1/mid/sales-overview/macro?end_period=bad");
  assert.equal(badMacro.status, 400);
  assert.equal(badMacro.body.error.code, "INVALID_PERIOD");

  const okMacro = await runRoute(macroCode, "http://localhost/api/v1/mid/sales-overview/macro?start_period=2026-01&end_period=2026-12");
  assert.equal(okMacro.status, 200);
  assert.deepEqual(okMacro.body.data.summary, { revenue: 1000, cost: 400, profit: 600, outstanding: 250 });

  const okTrend = await runRoute(trendCode, "http://localhost/api/v1/mid/sales-overview/trend?start_period=2026-01&end_period=2026-12");
  assert.equal(okTrend.status, 200);
  assert.equal(okTrend.body.data.series.length, 1);
  assert.equal(okTrend.body.data.series[0].period_month, "2026-11");
});

test("MID overdue invoices with follow-up logs GET endpoint + alias + docs work without login session", async () => {
  const overdueRoutePath = new URL("../app/api/v1/mid/overdue-invoices/route.ts", import.meta.url);
  const overdueAliasPath = new URL("../app/api/v1/integrations/mid/overdue-invoices/route.ts", import.meta.url);
  assert.ok(existsSync(overdueRoutePath), "overdue-invoices route must exist");
  assert.ok(existsSync(overdueAliasPath), "overdue-invoices integrations alias must exist");

  const routeCode = readFileSync(overdueRoutePath, "utf8");
  assert.doesNotMatch(routeCode, /requireSession|getCcrProfile|canUseCcr/);
  assert.match(routeCode, /fetchMidOverdueInvoicesWithLogs/);
  assert.match(readFileSync(overdueAliasPath, "utf8"), /@\/app\/api\/v1\/mid\/overdue-invoices\/route/);

  const midApiSource = readFileSync(new URL("../lib/supabaseMidApi.ts", import.meta.url), "utf8");
  assert.match(midApiSource, /export async function fetchMidOverdueInvoicesWithLogs/);
  assert.match(midApiSource, /c1_follow_up_logs/);
  assert.match(midApiSource, /b2_register/);

  const vm = await import("node:vm");
  const ts = (await import("typescript")).default;
  const exports = {};
  let receivedQuery = null;
  const mocks = {
    "next/server": {
      NextResponse: {
        json: (body, init = {}) => ({ status: init.status ?? 200, headers: init.headers ?? {}, body }),
      },
    },
    "@/lib/server/http": {
      apiError: (message, status, code) => ({ status, body: { error: { code, message } } }),
    },
    "@/lib/supabaseMidApi": {
      fetchMidOverdueInvoicesWithLogs: async (query) => {
        receivedQuery = query;
        return { data: [], kpiSummary: {}, total: 0, page: query.page ?? 1, limit: query.limit ?? 20, totalPages: 1 };
      },
    },
  };
  vm.runInNewContext(
    ts.transpileModule(routeCode, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, require: (name) => mocks[name] ?? (() => { throw new Error(`Missing mock: ${name}`); })(), process, console, URL }
  );

  const res = await exports.GET({ url: "http://localhost/api/v1/mid/overdue-invoices?status=High+Risk&onlyOverdue30=false&page=2&limit=50" });
  assert.equal(res.status, 200);
  assert.equal(receivedQuery.status, "High Risk");
  assert.equal(receivedQuery.onlyOverdue30, false);
  assert.equal(receivedQuery.page, 2);
  assert.equal(receivedQuery.limit, 50);

  if (existsSync(new URL("../docs", import.meta.url))) {
    const docText = readFileSync(new URL("../docs/MID_ESCALATIONS_API.md", import.meta.url), "utf8");
    assert.match(docText, /\/api\/v1\/mid\/sales-overview\/macro/);
    assert.match(docText, /\/api\/v1\/mid\/sales-overview\/trend/);
    assert.match(docText, /\/api\/v1\/mid\/overdue-invoices/);
    assert.equal((docText.match(/^## 5\./gm) ?? []).length, 1, "MID_ESCALATIONS_API.md must not have duplicate ## 5. headings");
    assert.match(docText, /INVALID_PERIOD/);
    assert.match(docText, /kpiSummary/);
    assert.match(docText, /latest_log/);
  }
});
