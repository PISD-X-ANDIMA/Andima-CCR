# Vercel Neon Env Fix and Supabase Env Removal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every Vercel deployment (Production and all Preview branches) connect to Neon through a valid `DATABASE_URL`, add the missing Neon runtime variables, and delete the leftover Supabase variables from the Vercel project without touching the Supabase database itself.

**Architecture:** One small code change hardens `lib/prisma.ts` so a quoted `DATABASE_URL` still works and a malformed one produces a readable log line instead of Prisma's cryptic datasource error. The rest is Vercel project configuration done with Vercel CLI 54.2.0 (already logged in, project `stevanus-projects-4471719d/andima-ccr`, linked via `.vercel/repo.json`), with every secret read from the local `.env` and piped through stdin so no value is ever printed.

**Tech Stack:** Next.js 16, Prisma 6.19.3, Neon Postgres (pooled `-pooler` endpoint), Vercel CLI 54.2.0, Node built-in test runner, pnpm 10.

**Spec:** Inline user report (2026-12-03): every deployment on every branch fails at runtime with `prisma:error Invalid prisma.user.findUnique() invocation: Error validating datasource db: the URL must start with the protocol postgresql:// or postgres://` (schema.prisma line 8, `url = env("DATABASE_URL")`). User asks to move fully to Neon and delete the Supabase connection variables from the Vercel project, but not delete the Supabase database.

## Diagnosis (evidence gathered 2026-12-03)

- All recent deployments build `Ready`. The failure is at runtime, on the first Prisma query (login).
- `vercel env ls` shows: `DATABASE_URL` for Production, Preview, and Preview (staging), created 22 to 59 minutes before diagnosis. All three are Sensitive, so `vercel env pull` returns them empty and their value cannot be read back.
- Local `.env` stores `DATABASE_URL="postgresql://...-pooler..."` with wrapping double quotes. dotenv strips them locally. Vercel stores values literally, so a copy-paste of the quoted value yields a string starting with `"`, which is exactly the reported error. `normalizeNeonPoolerUrl` then fails `new URL(...)` and returns the quoted string unchanged.
- `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_USER`, `POSTGRES_HOST`, `POSTGRES_PASSWORD`, `POSTGRES_DATABASE` (49 days old) point at `db.ufjbbwqaztgkqmpdmcyv.supabase.co`. No code reads any `POSTGRES_*` variable.
- Vercel has no `DIRECT_URL`, `JWT_SECRET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`. `lib/server/auth.ts:5` falls back to a hardcoded JWT secret when `JWT_SECRET` is missing, and `lib/server/neonStorage.ts` (files-sdk Neon adapter) needs the `AWS_*` set.
- No `SUPABASE_*` variable exists on Vercel. The Supabase code paths (`utils/supabase/*`, `lib/supabase*.ts`, login fallback) already cannot work there. Removing that code is the separate plan `docs/superpowers/plans/2026-12-03-pure-neon-remove-supabase.md`, which runs after this one.

## Global Constraints

- Never print, log, echo, or commit any secret value (connection strings, passwords, keys, JWT secret). Read values from `.env` only inside a pipe into `vercel env add`.
- Do not delete, pause, or modify the Supabase project or database. Never run `vercel integration remove` or `vercel integration-resource remove`/`delete`. Only `vercel env rm` or `vercel integration-resource disconnect` are allowed.
- Do not deploy local working-tree code to Production with `vercel --prod`. Production gets new env only through `vercel redeploy` of the current production deployment.
- Strictly no emojis in code, comments, tests, or commit messages.
- `docs/` is git-ignored: commit only source and test files.
- Keep existing exports of `lib/prisma.ts` (`prisma`, default export, `normalizeNeonPoolerUrl`) and the module must not throw at import when `DATABASE_URL` is missing (Next.js build imports it).
- Preview deployments use the same Neon branch as local `.env` (`NEON_BRANCH=production`). One Preview `DATABASE_URL` for all branches, no branch-specific overrides.

## Review Focus

- `DATABASE_URL` pasted with wrapping `"` or `'` quotes: Prisma must still connect. Pinned by Task 1 test `strips wrapping quotes`.
- `DATABASE_URL` unset, blank, an `https://...supabase.co` URL, or a `psql '...'` snippet from the Neon console: module load must not throw, and a single `[prisma] ...` log line must name the variable and the fix without including the value. Pinned by Task 1 tests `getDatabaseUrlProblem` and `logs once without leaking`.
- A branch-specific Preview override (`staging`) shadowing the all-branches Preview value, so one branch keeps the broken URL: Task 2 removes it and its verification step asserts exactly one Preview `DATABASE_URL` with no git branch.
- Removing Supabase variables through an integration that could take the database with it: Task 3 checks integration ownership first and verifies the Supabase resource still exists afterwards.
- Secret leakage through terminal output or git: Task 2 verification greps the session's git diff and staged files for `neon.tech`, `supabase.co`, and `AWS_SECRET`.

---

### Task 1: Tolerate quoted and report malformed `DATABASE_URL` in `lib/prisma.ts`

**Files:**
- Modify: `lib/prisma.ts`
- Test: `tests/prisma-schema.test.mjs:49-92` (existing vm loader) plus one new test

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `export function normalizeNeonPoolerUrl(rawUrl?: string): string | undefined` now also removes one pair of wrapping `"` or `'` after trimming, before any other processing.
  - `export function getDatabaseUrlProblem(rawUrl?: string): string | null` returns exactly:
    - `"DATABASE_URL is not set."` when unset or blank.
    - `"DATABASE_URL must start with postgresql:// or postgres://. Remove any quotes, psql prefix, or non-Postgres URL from the environment variable."` when the quote-stripped value does not start with either protocol.
    - `null` otherwise.
  - At module load, if `getDatabaseUrlProblem(process.env.DATABASE_URL)` is non-null, call `console.error("[prisma] " + problem)` once. Never throw.

- [ ] **Step 1: Write the failing tests**

In the existing test at line 49, add `console: { error: () => {} }` to the vm context so module-level logging cannot crash it. Then add a new test that reuses the same loader (extract a local helper `loadPrismaModule(env)` returning `{ exports, errors }`, where the context's `console.error` pushes its arguments into `errors`):

```js
test("lib/prisma.ts strips wrapping quotes and reports malformed DATABASE_URL without leaking it", async () => {
  const { exports } = await loadPrismaModule({ NODE_ENV: "production" });
  const direct = "postgresql://u:p@ep-x.c-5.aws.neon.tech/neondb?sslmode=require";
  assert.equal(exports.normalizeNeonPoolerUrl(`"${direct}"`), direct);
  assert.equal(exports.normalizeNeonPoolerUrl(`'${direct}'`), direct);
  const pooled = exports.normalizeNeonPoolerUrl('"postgresql://u:p@ep-x-pooler.c-5.aws.neon.tech/neondb?sslmode=require"');
  assert.equal(new URL(pooled).searchParams.get("pgbouncer"), "true");

  assert.equal(exports.getDatabaseUrlProblem(undefined), "DATABASE_URL is not set.");
  assert.equal(exports.getDatabaseUrlProblem("   "), "DATABASE_URL is not set.");
  assert.equal(exports.getDatabaseUrlProblem(`"${direct}"`), null);
  assert.equal(exports.getDatabaseUrlProblem("postgres://u:p@h/db"), null);
  for (const bad of ["https://secretref.supabase.co", "psql 'postgresql://u:s3cret@h/db'"]) {
    const msg = exports.getDatabaseUrlProblem(bad);
    assert.match(msg, /must start with postgresql:\/\/ or postgres:\/\//);
    assert.doesNotMatch(msg, /secretref|s3cret/);
  }
});

test("lib/prisma.ts logs once without leaking when DATABASE_URL is malformed or missing", async () => {
  const missing = await loadPrismaModule({ NODE_ENV: "production" });
  assert.deepEqual(missing.errors, [["[prisma] DATABASE_URL is not set."]]);
  const bad = await loadPrismaModule({ NODE_ENV: "production", DATABASE_URL: "https://secretref.supabase.co" });
  assert.equal(bad.errors.length, 1);
  assert.doesNotMatch(String(bad.errors[0]), /secretref/);
  const good = await loadPrismaModule({ NODE_ENV: "production", DATABASE_URL: '"postgresql://u:p@h/db"' });
  assert.deepEqual(good.errors, []);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/prisma-schema.test.mjs`
Expected: the two new tests FAIL (`normalizeNeonPoolerUrl` returns the quoted string, `getDatabaseUrlProblem` is not a function). The existing tests still PASS.

- [ ] **Step 3: Implement the two changes in `lib/prisma.ts`**

Add a private `stripWrappingQuotes(value: string): string` used by both exported functions. Log via `console.error` at module level after computing `datasourceUrl`.

- [ ] **Step 4: Run tests and typecheck**

Run: `node --test tests/prisma-schema.test.mjs; pnpm run typecheck`
Expected: all tests PASS, typecheck exit code 0.

- [ ] **Step 5: Commit**

```bash
git add lib/prisma.ts tests/prisma-schema.test.mjs
git commit -m "fix(prisma): accept quoted DATABASE_URL and log a readable error for malformed values"
```

---

### Task 2: Replace `DATABASE_URL` and add missing Neon runtime variables on Vercel

**Files:** none in the repo. Vercel project `andima-ccr` only.

**Interfaces:**
- Consumes: local `.env` keys `DATABASE_URL` (pooled), `DIRECT_URL` (unpooled), `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`.
- Produces: on Vercel, for both Production and Preview (all branches): `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, all Sensitive, values without quotes.

Use this helper in one Bash session from the repo root. It prints nothing:

```bash
envval() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed -E "s/^\"(.*)\"\$/\1/; s/^'(.*)'\$/\1/" | tr -d '\r\n'; }
```

- [ ] **Step 1: Remove the three existing `DATABASE_URL` entries**

Run: `vercel env rm DATABASE_URL production --yes; vercel env rm DATABASE_URL preview staging --yes; vercel env rm DATABASE_URL preview --yes`
Expected: three `Removed Environment Variable` lines. `vercel env ls` shows no `DATABASE_URL`.

- [ ] **Step 2: Add the copied variables for Production and Preview**

For each `NAME` in `DATABASE_URL DIRECT_URL AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_ENDPOINT_URL_S3 AWS_REGION` and each `ENV` in `production preview`:
`envval NAME | vercel env add NAME ENV --yes`
For `preview`, give no git branch so the value applies to all Preview branches. If the CLI prompts for a branch, answer with an empty line.
Expected: each command reports `Added Environment Variable`.

- [ ] **Step 3: Add a fresh `JWT_SECRET`**

For each `ENV` in `production preview`:
`node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64url'))" | vercel env add JWT_SECRET ENV --yes`
Expected: `Added Environment Variable` twice. Existing sessions on Vercel become invalid, users log in again once.

- [ ] **Step 4: Verify names, scopes, and that nothing leaked**

Run: `vercel env ls`
Expected: each of the seven names appears exactly once for `Production` and exactly once for `Preview` with no git branch in parentheses. No `Preview (staging)` row remains.
Run: `git status --porcelain; git diff | grep -cE "neon\.tech|supabase\.co|AWS_SECRET"`
Expected: no new files, count `0`.

---

### Task 3: Delete Supabase variables from the Vercel project without touching the database

**Files:** none in the repo. Vercel project `andima-ccr` only.

**Interfaces:**
- Consumes: Task 2 finished (Neon variables present), so the project is never left without a database URL.
- Produces: Vercel project with zero `POSTGRES_*` and zero `SUPABASE_*` variables. Supabase project `ufjbbwqaztgkqmpdmcyv` untouched.

- [ ] **Step 1: Check whether an integration owns the variables**

Run: `vercel integration list` and `vercel integration-resource --help`
Record whether a Supabase integration or resource is connected to `andima-ccr` and its resource name.

- [ ] **Step 2: Remove the seven variables**

For each `NAME` in `POSTGRES_URL POSTGRES_PRISMA_URL POSTGRES_URL_NON_POOLING POSTGRES_USER POSTGRES_HOST POSTGRES_PASSWORD POSTGRES_DATABASE` run `vercel env rm NAME production --yes`, and for `POSTGRES_USER POSTGRES_HOST POSTGRES_DATABASE` (the only three that also exist in Preview) also run `vercel env rm NAME preview --yes`.
If a removal is refused because the variable is integration-managed, run `vercel integration-resource disconnect <supabase-resource> --project andima-ccr` instead (disconnect only, never remove). If the CLI cannot disconnect it, stop and ask the user to open Vercel Project Settings, Integrations, Supabase, and disconnect the project there. Disconnecting keeps the Supabase database.

- [ ] **Step 3: Verify**

Run: `vercel env ls | grep -ciE "POSTGRES_|SUPABASE"`
Expected: `0`.
If Step 1 found a Supabase resource, run `vercel integration list` again. Expected: the resource is still listed (disconnected from the project, not deleted).

---

### Task 4: Redeploy and confirm Neon works on Production and Preview

**Files:** none.

**Interfaces:**
- Consumes: Task 1 commit pushed to `development`, Tasks 2 and 3 done.
- Produces: one Production and one Preview deployment built after the env change, with no Prisma datasource errors.

- [ ] **Step 1: Trigger a Preview build with the Task 1 code**

Run: `git push origin development`
Wait for the new Preview deployment: `vercel ls andima-ccr` shows a new row with status `Ready`.

- [ ] **Step 2: Redeploy Production with the new env**

Run: `vercel ls andima-ccr --prod` to get the newest Production URL, then `vercel redeploy <that-url>`.
Expected: a new Production deployment reaches `Ready`.

- [ ] **Step 3: Exercise the database on both deployments**

For each new deployment URL (Production alias, then the Preview URL; skip Preview if it returns Vercel's SSO 401 page and say so):
`curl -s -o /dev/null -w "%{http_code}\n" -X POST "$URL/api/auth/login" -H "Content-Type: application/json" -d '{"email":"nobody@example.invalid","password":"x"}'`
Expected: `400` (unknown user falls through to the dead Supabase fallback, which the pure-neon plan removes), not `500`.
Then run `vercel logs <deployment-url>` for that request window.
Expected: no line containing `prisma:error`, `Error validating datasource`, or `[prisma] DATABASE_URL`.

- [ ] **Step 4: Hand back to the user for a real login**

Ask the user to log in with a real Neon account on the Production URL. Expected: redirect to `/` and the dashboard loads data. Then point to `docs/superpowers/plans/2026-12-03-pure-neon-remove-supabase.md` as the next plan, which removes the Supabase code paths and the `@supabase/*` packages.
