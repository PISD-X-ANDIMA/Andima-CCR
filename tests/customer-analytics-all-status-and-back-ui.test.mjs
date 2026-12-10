import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("CustomerAnalyticsDetail and en.ts use 'All Status' instead of 'All Statuses'", () => {
  const detail = fs.readFileSync("components/CustomerAnalyticsDetail.tsx", "utf8");
  const en = fs.readFileSync("lib/i18n/en.ts", "utf8");

  assert.doesNotMatch(detail, /All Statuses/, "CustomerAnalyticsDetail must not contain 'All Statuses'");
  assert.doesNotMatch(en, /All Statuses/, "en.ts must not contain 'All Statuses'");
  assert.match(en, /"allStatuses"\s*:\s*"All Status"/, "en.ts allStatuses must be 'All Status'");
});
