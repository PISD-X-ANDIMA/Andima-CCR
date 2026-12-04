# Sales Overview Chart Height & Render Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the collapsed 0px chart area in `ChartAreaStacked` so `Sales & Cost Performance Trend` always renders with a guaranteed `380px` height and full container width across all screens.

**Architecture:** Database verification confirmed Jan–Dec 2026 returns valid monthly series data (`May–Nov 2026`), meaning the blank collapsed `<CardContent>` in `ChartAreaStacked` was caused by relying purely on utility height classes (`h-80 sm:h-96`) with `ResponsiveContainer height="100%"`. Adding explicit `style={{ width: "100%", height: 380, minHeight: 380 }}` on the chart wrapper and numeric `height={380}` on `<ResponsiveContainer>` (plus `min-h-[380px]` / `h-[380px]` on loading/error/empty states) guarantees Recharts always receives a concrete non-zero pixel height on initial render.

**Tech Stack:** Next.js 16, React 19, Recharts 3, Tailwind CSS, Node.js native test runner (`node --test`).

**Spec:** Inline user bug report + screenshot (`media_1796232966771_36334f8d.png`) from conversation (2026-12-03).

## Global Constraints

- Strictly no emojis in code, comments, tests, or commit messages.
- Keep `docs/` ignored by Git.

## Review Focus

- Recharts `ResponsiveContainer` 0px collapse on initial mount/SSR: passing explicit numeric `height={380}` + inline `style={{ width: "100%", height: 380, minHeight: 380 }}` prevents zero-height collapse even if CSS classes haven't resolved or parent flex/grid sizing lags.
- Loading/error/empty state height parity: ensure loading skeleton, error box, and empty box all match `380px` (`h-[380px]`) so there is zero vertical layout jump when data loads.

---

### Task 1: Guarantee Explicit 380px Chart Height in `ChartAreaStacked` and Verify Build

**Files:**
- Modify: `components/Sales Overview/chart.tsx:177-190`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `ChartAreaStacked` props (`series`, `metrics`, `loading`, `error`)
- Produces: Non-collapsible `380px`-tall full-width Recharts `AreaChart` and matching `380px` loading/error/empty containers

- [ ] **Step 1: Write the failing test**

Update the `ChartAreaStacked` test in `tests/ui-components-design.test.mjs` to assert explicit `380` height on `<ResponsiveContainer` and `minHeight: 380` / `h-[380px]` on the chart containers:

```js
test("ChartAreaStacked removes Change unavailable and guarantees 380px chart height", () => {
  const chart = fs.readFileSync("components/Sales Overview/chart.tsx", "utf8");
  assert.doesNotMatch(chart, /changeUnavailable|Change unavailable/);
  assert.match(chart, /height=\{380\}/);
  assert.match(chart, /minHeight:\s*380/);
  assert.match(chart, /h-\[380px\]/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --env-file=.env --test tests/ui-components-design.test.mjs`
Expected: FAIL because `chart.tsx` currently uses `height="100%"` and `h-80 sm:h-96`.

- [ ] **Step 3: Update `components/Sales Overview/chart.tsx:177-190`**

- Replace `h-80 sm:h-96` on the loading skeleton, error state, and empty state with `h-[380px]`.
- Replace `<div className="h-80 sm:h-96 w-full min-w-0">` with `<div className="w-full min-w-0" style={{ width: "100%", height: 380, minHeight: 380 }}>` and `<ResponsiveContainer width="100%" height={380}>`.

- [ ] **Step 4: Run full verification**

Run sequentially:
- `node --env-file=.env --test tests/ui-components-design.test.mjs` (Expected: PASS)
- `npm run typecheck` (Expected: exit code 0)
- `npx next build` (Expected: exit code 0)
- `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs` (Expected: 0 failures)

- [ ] **Step 5: Commit**

```bash
git add "components/Sales Overview/chart.tsx" tests/ui-components-design.test.mjs
git commit -m "fix(sales-overview): guarantee explicit 380px height on ResponsiveContainer so chart renders reliably"
```
