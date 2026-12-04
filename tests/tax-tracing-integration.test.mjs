import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("C1 Sidebar includes Tax Component Tracing link (/tax-tracing)", () => {
  const sidebar = read("components/sidebar.tsx");
  assert.match(sidebar, /href="\/tax-tracing"/);
  assert.match(sidebar, /nav\.taxTracing/);
});

test("app/tax-tracing/page.tsx uses C1 Header and main layout without duplicate sidebar", () => {
  const page = read("app/tax-tracing/page.tsx");
  assert.match(page, /<Header\s+pageName=/);
  assert.doesNotMatch(page, /<Workspace/);
});

test("lib/c2/server.ts supports C1 c1CompanySalesStagingRow fallback in periods and taxTracing", () => {
  const server = read("lib/c2/server.ts");
  assert.match(server, /c1CompanySalesStagingRow\.findMany/);
});
