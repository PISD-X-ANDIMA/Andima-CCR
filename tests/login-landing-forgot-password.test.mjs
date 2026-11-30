import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Login page contains Forgot Password link and redirects to /", () => {
  const loginContent = fs.readFileSync("app/login/page.tsx", "utf8");
  assert.match(loginContent, /href="\/forgot-password"/);
  assert.match(loginContent, /Forgot Password\?/i);
  assert.match(loginContent, /router\.replace\([^)]*'\/'/);
});

test("Forgot password page exists with cargo glassmorphic layout", () => {
  assert.ok(fs.existsSync("app/forgot-password/page.tsx"), "app/forgot-password/page.tsx must exist");
  const forgotContent = fs.readFileSync("app/forgot-password/page.tsx", "utf8");
  assert.match(forgotContent, /Reset Password/i);
  assert.match(forgotContent, /href="\/login"/);
});

test("Landing page implements exact HRMS 6 modules and connects Finance to CCR", () => {
  assert.ok(fs.existsSync("components/landing/LandingPage.tsx"), "components/landing/LandingPage.tsx must exist");
  const landingContent = fs.readFileSync("components/landing/LandingPage.tsx", "utf8");
  assert.match(landingContent, /id:\s*"mid"/);
  assert.match(landingContent, /id:\s*"commercial"/);
  assert.match(landingContent, /id:\s*"customer_success"/);
  assert.match(landingContent, /id:\s*"hr"/);
  assert.match(landingContent, /id:\s*"it"/);
  assert.match(landingContent, /id:\s*"finance"/);
  assert.match(landingContent, /Finance, Accounting & Tax/);
  assert.match(landingContent, /\/sales-overview/);
  assert.doesNotMatch(landingContent, /id:\s*"ccr"/);
  assert.match(landingContent, /LandingLogoutButton/);
});

test("Login API route returns redirect_to /", () => {
  const routeContent = fs.readFileSync("app/api/auth/login/route.ts", "utf8");
  assert.match(routeContent, /redirect_to:\s*"\/"/);
  assert.doesNotMatch(routeContent, /redirect_to:\s*"\/sales-overview"/);
});

test("Root page renders LandingPage when authenticated", () => {
  const rootContent = fs.readFileSync("app/page.tsx", "utf8");
  assert.match(rootContent, /LandingPage/);
  assert.match(rootContent, /redirect\("\/login"\)/);
});
