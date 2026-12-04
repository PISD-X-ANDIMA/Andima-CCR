# README.md Comprehensive Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite `README.md` following the centered-badge, Table-of-Contents, structured-table reference layout from `C:\Users\steva\Downloads\README.md`, covering every detail of the CCR system (architecture, directory tree, dependencies & exact software versions, installation, running dev/prod, database schema, migration/seeding, testing, and MID APIs) while strictly forbidding emojis, semicolons (`;`), and em-dashes (`—`).

**Architecture:** Replace `README.md` with a clean, comprehensive Indonesian technical guide grounded in `package.json`, `prisma/schema.prisma`, `neon.ts`, `DATABASE_SCHEMA_REFERENCE.md`, and `DATABASE_MIGRATION_AND_SEEDING_GUIDE.md`, and add a regression test in `tests/readme-format.test.mjs` verifying all required sections and zero forbidden characters (emoji, `;`, `—`).

**Tech Stack:** Markdown, Node built-in test runner (`node --test`).

**Spec:** User To-Do request `<Readme.md>` referencing `C:\Users\steva\Downloads\README.md`.

## Global Constraints

- Zero emojis/emoticons anywhere in `README.md`.
- Zero `;` (semicolon) anywhere in `README.md`.
- Zero `—` (em-dash) anywhere in `README.md`.
- All software versions, package versions, script names, table names, and paths must match `package.json`, `prisma/schema.prisma`, and the current repository exactly.
- Keep `docs/` ignored by Git.

## Review Focus

- Punctuation drift: ensure no `;` or `—` sneaks into prose, Markdown tables, or code snippets.
- Accuracy of versions & scripts: `Node.js >= 20.9.0`, `pnpm@10.12.4`, `Next.js 16.3.5`, `React 19.2.8`, `Prisma 6.19.3`, `TypeScript ^5`, `Tailwind CSS ^4`, plus all production/dev dependencies from `package.json`.
- Completeness of DB schema & migration guide: all 11 active C1 Prisma models, 11 PL/pgSQL routines, `db:push`, `db:routines`, `db:migrate-c1`, `db:seed`, and Windows `prisma generate` note when `next dev` is running.

---

### Task 1: Update `README.md` and Add Format/Content Verification Test

**Files:**
- Modify: `README.md`
- Create: `tests/readme-format.test.mjs`

**Interfaces:**
- Consumes: `package.json`, `prisma/schema.prisma`, `README.md`.
- Produces: Complete `README.md` + `tests/readme-format.test.mjs`.

- [ ] **Step 1: Write the failing test**

Create `tests/readme-format.test.mjs` asserting:
- `README.md` contains `<div align="center">`, `Daftar Isi`, `Tech Stack`, `Struktur Direktori`, `Skema Database`, `Migrasi`, `Panduan Instalasi`, and `Menjalankan Aplikasi`.
- `README.md` contains NO `;`, NO `—`, and NO emoji characters.
- `README.md` lists accurate versions (`16.3.5`, `19.2.8`, `6.19.3`, `>= 20.9.0`, `10.12.4`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/readme-format.test.mjs`
Expected: FAIL because current `README.md` contains `;`, `—`, and lacks `<div align="center">` / `Daftar Isi`.

- [ ] **Step 3: Rewrite `README.md`**

Write the complete, detailed `README.md` modeled on `C:\Users\steva\Downloads\README.md` (without emojis, `;`, or `—`), covering all requested sections accurately.

- [ ] **Step 4: Run test and full verification suite**

Run: `node --test tests/readme-format.test.mjs`
Expected: PASS.
Run: `node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs`
Expected: Exit code `0`, all non-skipped tests pass.

- [ ] **Step 5: Commit**

```bash
git add README.md tests/readme-format.test.mjs
git commit -m "docs: rewrite README.md with full CCR system, dependencies, DB schema, and migration guide"
```
