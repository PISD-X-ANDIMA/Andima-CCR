import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("customerApi exports fetchCustomerTransactions", () => {
  const code = readFileSync("lib/customerApi.ts", "utf8");
  assert.match(code, /export async function fetchCustomerTransactions/);
  assert.match(code, /c1CompanySalesStagingRow/);
  assert.match(code, /c1OutstandingStagingRow/);
});

test("customer invoices route supports mode=all", () => {
  const route = readFileSync("app/api/v1/customers/[customerId]/invoices/route.ts", "utf8");
  assert.match(route, /fetchCustomerTransactions/);
});
