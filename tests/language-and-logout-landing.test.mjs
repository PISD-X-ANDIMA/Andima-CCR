import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("LanguageContext defaults to en language", () => {
  const contextContent = fs.readFileSync("lib/i18n/LanguageContext.tsx", "utf8");
  assert.match(contextContent, /useState<Language>\("en"\)/);
  assert.match(contextContent, /language:\s*"en"/);
});

test("Sidebar logout redirects to landing page / instead of /login", () => {
  const sidebarContent = fs.readFileSync("components/sidebar.tsx", "utf8");
  assert.match(sidebarContent, /router\.replace\("\/"\)/);
  assert.doesNotMatch(sidebarContent, /router\.replace\("\/login"\)/);
});

test("Root landing page metadata defaults to English", () => {
  const rootContent = fs.readFileSync("app/page.tsx", "utf8");
  assert.match(rootContent, /title:\s*"Select Module/);
});

test("Login API route error responses default to English", () => {
  const loginRoute = fs.readFileSync("app/api/auth/login/route.ts", "utf8");
  assert.match(loginRoute, /Account has not been provisioned for CCR access/);
  assert.match(loginRoute, /Invalid email or password/);
});
