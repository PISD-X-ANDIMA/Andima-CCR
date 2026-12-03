import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Root layout, sweetalert CSS, and next.config optimize critical path and tree-shaking", () => {
  const nextConfig = fs.readFileSync("next.config.ts", "utf8");
  assert.match(nextConfig, /optimizePackageImports/);
  assert.match(nextConfig, /lucide-react/);
  assert.match(nextConfig, /recharts/);

  const layout = fs.readFileSync("app/layout.tsx", "utf8");
  assert.doesNotMatch(layout, /sweetalert2\/dist\/sweetalert2\.min\.css/);
  assert.match(layout, /display:\s*"swap"/);
  assert.doesNotMatch(layout, /"300".*"800"/);

  const swal = fs.readFileSync("lib/swal.ts", "utf8");
  assert.match(swal, /sweetalert2\/dist\/sweetalert2\.min\.css/);
});
