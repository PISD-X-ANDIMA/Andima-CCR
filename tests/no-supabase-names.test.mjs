import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|mjs)$/.test(name) ? [path] : [];
  });
}

test("runtime source has no Supabase-named files, identifiers, or messages", () => {
  const files = [...sourceFiles("app"), ...sourceFiles("lib"), ...sourceFiles("components"), "proxy.ts"];
  const offenders = files.filter((file) => /supabase/i.test(file) || /supabase/i.test(readFileSync(file, "utf8")));
  assert.deepEqual(offenders, []);
});

test("neutral data-access modules replace the old supabase* modules", () => {
  for (const file of ["lib/customerApi.ts", "lib/midApi.ts", "lib/overdueApi.ts"]) {
    assert.ok(existsSync(file), `${file} must exist`);
  }
  for (const file of ["lib/supabaseApi.ts", "lib/supabaseMidApi.ts", "lib/supabaseOverdueApi.ts"]) {
    assert.ok(!existsSync(file), `${file} must be removed`);
  }
});
