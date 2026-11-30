import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("OverdueInvoiceCreateView uses localized statusLabel, followUpActionLabel, and riskLabel", () => {
  const content = readFileSync("components/OverdueInvoiceCreateView.tsx", "utf8");

  // Must use statusLabel inside history badge instead of raw record.follow_up_status
  assert.match(
    content,
    /\{statusLabel\}/,
    "CreateView history items must render {statusLabel}"
  );

  // Must use followUpActionLabel instead of raw record.follow_up_action
  assert.match(
    content,
    /followUpActionLabel\(/,
    "CreateView history items must use followUpActionLabel"
  );

  // Must translate risk status rather than printing raw invoice.risk_status
  assert.match(
    content,
    /t\("overdue\.riskHigh"/,
    "CreateView must translate risk status with t('overdue.riskHigh')"
  );
});

test("OverdueInvoicePreviewModal and OverdueInvoiceEditView translate risk status and WhatsApp button", () => {
  const preview = readFileSync("components/OverdueInvoicePreviewModal.tsx", "utf8");
  assert.match(preview, /t\("overdue\.riskHigh"/, "PreviewModal must translate risk status");
  assert.match(preview, /t\("overdue\.chatWhatsappBtn"/, "PreviewModal must translate WhatsApp button");

  const edit = readFileSync("components/OverdueInvoiceEditView.tsx", "utf8");
  assert.match(edit, /t\("overdue\.riskHigh"/, "EditView must translate risk status");
});

test("FollowUpFormSkeleton localizes backToOverdue link", () => {
  const skeleton = readFileSync("components/FollowUpFormSkeleton.tsx", "utf8");
  assert.match(skeleton, /useLanguage/, "FollowUpFormSkeleton must use useLanguage");
  assert.match(skeleton, /t\("overdue\.backToOverdue"/, "FollowUpFormSkeleton must use t('overdue.backToOverdue')");
});
