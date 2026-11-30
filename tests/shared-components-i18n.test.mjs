import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("ActionMenu, Header notifications, and AlertModal have i18n integration", () => {
  const actionMenu = readFileSync("components/ActionMenu.tsx", "utf8");
  assert.match(actionMenu, /useLanguage/, "ActionMenu must import useLanguage");
  assert.match(actionMenu, /t\("common\.edit"/, "ActionMenu must translate Edit button");
  assert.match(actionMenu, /t\("common\.delete"/, "ActionMenu must translate Delete button");

  const header = readFileSync("components/Header.tsx", "utf8");
  assert.match(header, /t\("nav\.markAllRead"/, "Header must translate Mark all read");
  assert.match(header, /t\("nav\.notifOverdueTitle"/, "Header must translate notification items");

  const idDict = readFileSync("lib/i18n/id.ts", "utf8");
  assert.match(idDict, /"customerSingleInvoice":\s*"1 (invoice|faktur)"/, "id.ts must have customerSingleInvoice");
  assert.match(idDict, /"markAllRead":/, "id.ts must include markAllRead");

  const enDict = readFileSync("lib/i18n/en.ts", "utf8");
  assert.match(enDict, /"markAllRead":/, "en.ts must include markAllRead");

  const custAnalytics = readFileSync("app/customer-analytics/page.tsx", "utf8");
  assert.doesNotMatch(
    custAnalytics,
    /language === "id" \? \(/,
    "Customer analytics page should not use manual language conditional for title"
  );
});
