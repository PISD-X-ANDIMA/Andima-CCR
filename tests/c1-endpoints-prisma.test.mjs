import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { PrismaClient } from "@prisma/client";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

const source = readFileSync(new URL("../lib/server/neonStorage.ts", import.meta.url), "utf8");
const transpiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const moduleExports = {};
const context = {
  module: { exports: moduleExports },
  exports: moduleExports,
  require: (name) => {
    if (name === "server-only") return {};
    if (name === "files-sdk") return { Files };
    if (name === "files-sdk/neon") return { neon };
    return {};
  },
  process,
  Buffer,
  Map,
};

vm.runInNewContext(transpiled, context);
const { uploadStorageFile, getSignedStorageUrl, deleteStorageFile } = moduleExports;

test("C1 endpoints and functions work seamlessly with Prisma and Neon", async () => {
  const prisma = new PrismaClient();

  try {
    // 1. Check document upload row exists
    const doc = await prisma.c1DocumentUpload.findFirst({
      where: { validationStatus: "validated" },
      orderBy: { uploadedAt: "desc" },
    });
    assert.ok(doc, "Found at least one validated document in Neon");
    assert.ok(doc.storagePath, "Document has storagePath");

    // 2. Generate signed URL for document from Neon storage
    const signedUrl = await getSignedStorageUrl(doc.storagePath, 300, doc.storageBucket || "c1-document-uploads");
    assert.match(signedUrl, /^https:\/\//, "Generated valid https presigned URL from Neon storage");

    // 3. Test c1_get_sales_overview_analytics RPC function on Neon
    const salesOverview = await prisma.$queryRawUnsafe(
      "SELECT public.c1_get_sales_overview_analytics('2026-01-01'::date, '2026-12-31'::date) as data"
    );
    assert.ok(salesOverview[0]?.data, "c1_get_sales_overview_analytics returned data");
    assert.ok(Array.isArray(salesOverview[0].data.series), "series is an array");
    assert.ok(Array.isArray(salesOverview[0].data.alerts), "alerts is an array");

    // 4. Test c1_get_customer_analytics RPC function on Neon
    const customerAnalytics = await prisma.$queryRawUnsafe(
      "SELECT public.c1_get_customer_analytics(null, '', '', 'sales_profit', 'desc', 1, 5) as data"
    );
    assert.ok(customerAnalytics[0]?.data, "c1_get_customer_analytics returned data");
    assert.ok(Array.isArray(customerAnalytics[0].data.customers), "customers is an array");
    assert.ok(customerAnalytics[0].data.kpi, "kpi exists in customer analytics");

    // 5. Test c1_refresh_overdue_alerts on Neon
    const refreshRes = await prisma.$queryRawUnsafe(
      "SELECT public.c1_refresh_overdue_alerts('2026-11-30'::date) as result"
    );
    assert.ok(refreshRes[0]?.result, "c1_refresh_overdue_alerts returned result");
    assert.equal(typeof refreshRes[0].result.evaluated, "number", "evaluated count is number");

    // 6. Test storage upload, signed URL, and delete roundtrip in Neon
    const testKey = `test-endpoint-verify-${Date.now()}.txt`;
    await uploadStorageFile(testKey, "endpoint test file content", "text/plain", "c1-document-uploads");
    const testUrl = await getSignedStorageUrl(testKey, 60, "c1-document-uploads");
    assert.match(testUrl, /^https:\/\//);
    await deleteStorageFile(testKey, "c1-document-uploads");
  } finally {
    await prisma.$disconnect();
  }
});
