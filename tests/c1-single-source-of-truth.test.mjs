import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function collectSourceFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test("Runtime code (app, components, lib) has zero queries/references to c2_* tables or vw_c2_* views", () => {
  const dirs = ["app", "components", "lib"];
  const violations = [];
  for (const dir of dirs) {
    for (const file of collectSourceFiles(path.join(root, dir))) {
      const content = fs.readFileSync(file, "utf8");
      const match = content.match(/prisma\.c2_|vw_c2_|public\.c2_|c2_monthly_cost_records|c2_upload_history_logs|c2_period_validations|c2_upload_drafts|c2_validation_audit_logs|c2_report_history/);
      if (match) {
        violations.push(`${path.relative(root, file)}: ${match[0]}`);
      }
    }
  }
  assert.deepEqual(violations, [], `Found C2 table/view references:\n${violations.join("\n")}`);
});
