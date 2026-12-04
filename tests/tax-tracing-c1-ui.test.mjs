import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("app/tax-tracing/page.tsx uses C1 shared components (Header, CustomDropdown, Pagination, Skeleton)", () => {
  const page = read("app/tax-tracing/page.tsx");
  assert.match(page, /from "@\/components\/Header"/);
  assert.match(page, /from "@\/components\/CustomDropdown"/);
  assert.match(page, /from "@\/components\/Pagination"/);
  assert.match(page, /from "@\/components\/ui\/Skeleton"/);
  assert.match(page, /bg-slate-50/);
  assert.match(page, /bg-\[#3B6FF5\]/);
  assert.match(page, /font-heading/);
  assert.doesNotMatch(page, /from "@\/components\/c2-workspace"/);
  assert.doesNotMatch(page, /#087ebd/);
});
