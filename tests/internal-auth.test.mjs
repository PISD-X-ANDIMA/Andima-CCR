import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import bcrypt from "bcryptjs";
import * as jose from "jose";

const source = readFileSync(new URL("../lib/server/auth.ts", import.meta.url), "utf8");
const transpiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const moduleExports = {};
const context = {
  module: { exports: moduleExports },
  exports: moduleExports,
  require: (name) => {
    if (name === "server-only") return {};
    if (name === "bcryptjs") return { default: bcrypt, ...bcrypt };
    if (name === "jose") return jose;
    return {};
  },
  process: { env: { JWT_SECRET: "test_secret_key_at_least_32_characters_long_for_security" } },
  TextEncoder,
};

vm.runInNewContext(transpiled, context);
const { hashPassword, verifyPassword, createSessionToken, verifySessionToken } = moduleExports;

test("Password hashing and verification with bcryptjs works correctly", async () => {
  const plain = "SuperSecretPassword123!";
  const hash = await hashPassword(plain);

  assert.notEqual(hash, plain);
  assert.ok(hash.startsWith("$2a$") || hash.startsWith("$2b$"));

  const isMatch = await verifyPassword(plain, hash);
  assert.equal(isMatch, true);

  const isWrong = await verifyPassword("WrongPassword", hash);
  assert.equal(isWrong, false);
});

test("JWT Session token creation, signing, and verification", async () => {
  const payload = {
    userId: "11111111-2222-3333-4444-555555555555",
    email: "stevanus@andima.co.id",
    role: "STAFF",
    employeeId: "EMP-001",
    fullName: "Stevanus Imanuel",
  };

  const token = await createSessionToken(payload, "1h");
  assert.equal(typeof token, "string");
  assert.ok(token.length > 20);

  const decoded = await verifySessionToken(token);
  assert.ok(decoded);
  assert.equal(decoded.userId, payload.userId);
  assert.equal(decoded.email, payload.email);
  assert.equal(decoded.role, payload.role);
  assert.equal(decoded.employeeId, payload.employeeId);
  assert.equal(decoded.fullName, payload.fullName);
});

test("JWT Session token verification rejects tampered token", async () => {
  const token = await createSessionToken(
    { userId: "123", email: "test@example.com", role: "STAFF" },
    "1h"
  );
  const tampered = token.slice(0, -5) + "abcde";
  const decoded = await verifySessionToken(tampered);
  assert.equal(decoded, null);
});
