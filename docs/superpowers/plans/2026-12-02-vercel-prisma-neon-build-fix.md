# Vercel Prisma Build & Neon Connection Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix Vercel build failures and `prisma:error Error in PostgreSQL connection: Error { kind: Closed, cause: None }` by guaranteeing `prisma generate` during Vercel install/build, bundling the `rhel-openssl-3.0.x` engine binary, hardening Neon `-pooler` connection parameters in `lib/prisma.ts`, and adding explicit Vercel build configuration.

**Architecture:** `package.json` adds `postinstall` and prepends `prisma generate` to `build` so cached Vercel installs never lack a generated Prisma Client. `prisma/schema.prisma` adds `binaryTargets = ["native", "rhel-openssl-3.0.x"]`. `lib/prisma.ts` normalizes Neon `-pooler` URLs at runtime (`pgbouncer=true`, `connect_timeout=15`, `pool_timeout=15`, omitting `channel_binding` on pooled endpoints) and preserves singleton reuse in serverless warm containers without throwing at module evaluation when `DATABASE_URL` is absent. `vercel.json` pins `pnpm run build` cleanly.

**Tech Stack:** Next.js 16, Prisma 6.19.3, Neon Serverless Postgres (PgBouncer pooler), Vercel, Node.js native test runner (`node --test`).

**Spec:** Inline user report from conversation (2026-12-02): Vercel build error + `prisma:error Error in PostgreSQL connection: Error { kind: Closed, cause: None }`.

## Global Constraints

- Strictly no emojis in code, comments, tests, or commit messages.
- Never log, print, or commit `.env` or secret connection strings.
- Do not break existing `PrismaClient` imports or mocks in `tests/api-database.test.mjs` (`"@/lib/prisma": { prisma: {} }`).
- Keep `docs/` ignored by Git (commit only source, config, schema, and test files).

## Review Focus

- Missing `DATABASE_URL` during `next build` static analysis: `lib/prisma.ts` must handle `undefined` `DATABASE_URL` gracefully at import time without throwing `Invalid URL`.
- Neon `-pooler` + `channel_binding=require` + missing `pgbouncer=true`: Prisma's Rust engine throws `Error { kind: Closed, cause: None }` on Neon PgBouncer transaction-mode connections when `pgbouncer=true` is omitted or `channel_binding=require` is set; Task 2 pins this exact normalization.
- Direct (non-pooler) `DIRECT_URL` / localhost Postgres URLs: `normalizeNeonPoolerUrl` must leave non-pooler URLs untouched so migrations and direct connections keep their original parameters.
- Vercel `node_modules` caching skipping `prisma generate`: adding both `postinstall` and `prisma generate && next build` guarantees fresh client generation even on cached builds.
- Dual lockfiles (`pnpm-lock.yaml` and `package-lock.json`) in repo root: explicit `vercel.json` `buildCommand: "pnpm run build"` prevents npm/pnpm mismatch during Vercel build.

---

### Task 1: Configure Prisma Binary Targets and Vercel Build Scripts

**Files:**
- Modify: `package.json:9-13`
- Modify: `prisma/schema.prisma:1-3`
- Test: `tests/prisma-schema.test.mjs`

**Interfaces:**
- Produces: `package.json` `postinstall` (`"prisma generate"`) and `build` (`"prisma generate && next build"`), plus `prisma/schema.prisma` `binaryTargets = ["native", "rhel-openssl-3.0.x"]`.

- [ ] **Step 1: Write the failing test**

Add assertions to `tests/prisma-schema.test.mjs` verifying `prisma/schema.prisma` specifies `rhel-openssl-3.0.x` and `package.json` runs `prisma generate` in both `postinstall` and `build`:

```js
test("Prisma schema and package.json are configured for Vercel serverless builds", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  assert.match(schema, /binaryTargets\s*=\s*\["native",\s*"rhel-openssl-3.0\.x"\]/);

  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  assert.equal(pkg.scripts.postinstall, "prisma generate");
  assert.match(pkg.scripts.build, /^prisma generate\s*&&\s*next build$/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/prisma-schema.test.mjs`
Expected: FAIL on missing `binaryTargets` and missing `postinstall` script.

- [ ] **Step 3: Update `prisma/schema.prisma` and `package.json`**

- In `prisma/schema.prisma` inside `generator client`: add `binaryTargets = ["native", "rhel-openssl-3.0.x"]`.
- In `package.json` `scripts`: add `"postinstall": "prisma generate"` and change `"build"` to `"prisma generate && next build"`.

- [ ] **Step 4: Run test and `prisma validate` to verify pass**

Run: `npx prisma validate; node --env-file=.env --test tests/prisma-schema.test.mjs`
Expected: PASS (`0` failures).

- [ ] **Step 5: Commit**

```bash
git add package.json prisma/schema.prisma tests/prisma-schema.test.mjs
git commit -m "build(prisma): generate client on install/build and include rhel-openssl-3.0.x binaryTarget"
```

---

### Task 2: Harden `lib/prisma.ts` for Neon Pooler Serverless Connections

**Files:**
- Modify: `lib/prisma.ts:1-15`
- Test: `tests/prisma-schema.test.mjs`

**Interfaces:**
- Produces: `export function normalizeNeonPoolerUrl(rawUrl?: string): string | undefined` and production-safe singleton `prisma` in `lib/prisma.ts`.

- [ ] **Step 1: Write the failing test**

Append a test to `tests/prisma-schema.test.mjs` that transpiles `lib/prisma.ts` in a `vm` context (mocking `@prisma/client`) and verifies `normalizeNeonPoolerUrl`:
1. Given `"postgresql://u:p@ep-example-pooler.c-5.aws.neon.tech/neondb?sslmode=require&channel_binding=require"`, returns a URL with `pgbouncer=true`, `connect_timeout=15`, `pool_timeout=15`, `sslmode=require`, and **no** `channel_binding`.
2. Given a non-pooler URL `"postgresql://u:p@ep-example.c-5.aws.neon.tech/neondb?sslmode=require"`, returns it unchanged.
3. Given `undefined` or `""`, returns `undefined`.
4. Asserts `lib/prisma.ts` caches `globalForPrisma.prisma = prisma` unconditionally (not gated behind `NODE_ENV !== "production"`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/prisma-schema.test.mjs`
Expected: FAIL because `normalizeNeonPoolerUrl` is not exported yet.

- [ ] **Step 3: Implement `normalizeNeonPoolerUrl` and singleton reuse in `lib/prisma.ts`**

- Implement `export function normalizeNeonPoolerUrl(rawUrl?: string): string | undefined`:
  - Trim `rawUrl`; return `undefined` if empty.
  - Parse via `new URL(trimmed)` inside `try/catch` (return `trimmed` on parse error).
  - If `url.hostname.includes("-pooler")`: set `pgbouncer=true`, set `connect_timeout=15` if missing, set `pool_timeout=15` if missing, delete `channel_binding`.
  - Return `url.toString()`.
- Pass `datasourceUrl: normalizedUrl` (when defined) into `new PrismaClient(...)` and assign `globalForPrisma.prisma = prisma` unconditionally so warm serverless instances reuse the pool.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --env-file=.env --test tests/prisma-schema.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add lib/prisma.ts tests/prisma-schema.test.mjs
git commit -m "fix(prisma): normalize Neon pooler URL params and cache serverless singleton"
```

---

### Task 3: Add `vercel.json` Build Config and Run Full Verification

**Files:**
- Create: `vercel.json`
- Test: `tests/prisma-schema.test.mjs`

**Interfaces:**
- Produces: `vercel.json` pinning `"framework": "nextjs"` and `"buildCommand": "pnpm run build"`.

- [ ] **Step 1: Write the failing test**

Append assertions to `tests/prisma-schema.test.mjs` verifying `vercel.json` exists and sets `"framework": "nextjs"` and `"buildCommand": "pnpm run build"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/prisma-schema.test.mjs`
Expected: FAIL because `vercel.json` does not exist yet.

- [ ] **Step 3: Create `vercel.json`**

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "buildCommand": "pnpm run build"
}
```

- [ ] **Step 4: Run full verification**

Run sequentially:
- `npx prisma validate` (Expected: valid)
- `npm run typecheck` (Expected: exit code 0)
- `npm run build` (runs `prisma generate && next build`, Expected: exit code 0)
- `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` (Expected: 0 failures)

- [ ] **Step 5: Commit**

```bash
git add vercel.json tests/prisma-schema.test.mjs
git commit -m "chore(vercel): add vercel.json pinning pnpm build command"
```
