import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("UI feedback configuration enables popup alerts and suppresses toast notifications", () => {
  const config = readFileSync("lib/uiFeedbackConfig.ts", "utf8");
  assert.match(config, /ENABLE_POPUP_ALERTS:\s*true/);
  assert.match(config, /ENABLE_NOTIFICATIONS:\s*false/);
});

test("swal functions respect UI feedback configuration", () => {
  const swal = readFileSync("lib/swal.ts", "utf8");
  assert.match(swal, /UI_FEEDBACK_CONFIG/);
  assert.match(swal, /if\s*\(!UI_FEEDBACK_CONFIG\.ENABLE_NOTIFICATIONS\)/);
  assert.match(swal, /if\s*\(!UI_FEEDBACK_CONFIG\.ENABLE_POPUP_ALERTS\)/);
});

test("appshell does not contain a logout confirmation modal", () => {
  const appshell = readFileSync("components/appshell.tsx", "utf8");
  assert.doesNotMatch(appshell, /isLogoutConfirmOpen/);
  assert.doesNotMatch(appshell, /confirmLogoutTitle/);
});

test("sidebar-context does not manage logout confirmation modal state", () => {
  const sidebarContext = readFileSync("components/sidebar-context.tsx", "utf8");
  assert.doesNotMatch(sidebarContext, /isLogoutConfirmOpen/);
  assert.doesNotMatch(sidebarContext, /requestLogout/);
});
