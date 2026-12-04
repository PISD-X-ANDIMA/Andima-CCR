# Fix Customer Analytics Sorting & Follow-Up Field Validation & Language Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the Customer Analytics sorting bug in `c1_get_customer_analytics`, implement field-level inline red error text (without popups/notifications) with disabled submit button for Management role (e.g. Aldo Sapan), and ensure complete bilingual responsiveness across follow-up preview, add, and edit views.

**Architecture:**
1. **Database Sorting Fix**: In `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`, assign `row_number() over (order by ...) as sort_rank` to `page_rows` and order `jsonb_agg` by `sort_rank` instead of `display_rank`. Apply to remote Supabase DB.
2. **Field-Level Inline Validation (No Popups)**: In `components/OverdueInvoiceCreateView.tsx` and `components/OverdueInvoiceEditView.tsx`:
   - Introduce `fieldErrors` state (`notes`, `promiseDate`, `paymentAmount`, `evidenceFile`, `role`).
   - Display clear red error text directly above the affected field when invalid.
   - For Management accounts (e.g. Aldo Sapan / Cash Manager, Stevanus Imanuel / Director of Finance), disable the submit button and show an informative inline notice above the button explaining that follow-up creation is restricted to Staff (e.g. `jesichan@andima.co.id`).
   - Keep popups/toasts disabled as requested.
3. **Language Toggle (EN/ID) Support Across Follow-up Views**:
   - Add language switcher toggle in the header of `OverdueInvoiceCreateView.tsx` and `OverdueInvoiceEditView.tsx` so users can switch EN/ID directly on subpages.
   - Replace all hardcoded English strings in `OverdueInvoiceCreateView.tsx`, `OverdueInvoiceEditView.tsx`, and `OverdueInvoicePreviewModal.tsx` with dynamic `t(...)` calls.
   - Add any missing keys to `lib/i18n/id.ts` and `lib/i18n/en.ts`.

**Tech Stack:** PostgreSQL (PL/pgSQL), TypeScript, React, Next.js, Tailwind CSS, Antigravity i18n system.

**Spec:**
1. Customer Analytics Sorting:
   - When sorting by Profit (descending), companies with high profit and invoices (e.g., PT DSV TRANSPORT INDONESIA, PT CEVA AIR OCEAN INDONESIA) must appear at the top.
   - Outer `jsonb_agg` must not override sorted `page_rows` with `display_rank`.
2. Follow-Up Form Validation:
   - No popup alerts or toast notifications.
   - Red error text directly above empty/invalid fields (`Catatan Tindak Lanjut`, `Tanggal Janji Bayar`, etc.).
   - Management accounts have submit button disabled with an explicit inline explanation.
3. Language Toggle (EN/ID):
   - Toggling language changes all text in Preview, Add (Create), and Edit views (including contact methods, form labels, placeholders, buttons, and Activity & Follow-up History).

## Global Constraints

- No popups or toast notifications for validation errors (keep `UI_FEEDBACK_CONFIG` popups/notifications disabled as requested).
- Do not use emojis in code, translations, or release documentation.
- Maintain 100% pass rate across existing unit/integration tests.
- Apply database migration cleanly to remote Supabase database.

## Review Focus

1. **Customer Analytics Sorting**: Verify PT DSV TRANSPORT INDONESIA is #1 with 220 invoices when sorting by sales profit descending.
2. **Field Error Placement**: Verify red error text renders directly above the affected field (e.g. above textarea).
3. **Management Role State**: Verify Aldo Sapan (MANAGEMENT) sees a disabled submit button and inline explanation without popups.
4. **Language Toggle Responsiveness**: Verify that switching between EN and ID re-renders all labels, placeholders, contact methods, and history entries in Preview, Add, and Edit views.

---

### Task 1: Fix `c1_get_customer_analytics` Sorting Order

**Files:**
- Modify: `supabase/migrations/20261126190000_migrate_c1_customer_to_a1_customers.sql`
- Remote Database: Execute updated `c1_get_customer_analytics` on Supabase.
- Test: `tests/customer-analytics-sorting-fix.test.mjs`

- [ ] **Step 1: Write test verifying `c1_get_customer_analytics` sorting preservation**
- [ ] **Step 2: Update `c1_get_customer_analytics` in migration SQL using `sort_rank`**
- [ ] **Step 3: Execute updated function on remote Supabase database via transaction pooler**
- [ ] **Step 4: Run test to verify PT DSV TRANSPORT INDONESIA is top result**

---

### Task 2: Implement Field-Level Inline Red Errors & Management Restriction (No Popups)

**Files:**
- Modify: `components/OverdueInvoiceCreateView.tsx`
- Modify: `components/OverdueInvoiceEditView.tsx`
- Modify: `lib/i18n/id.ts` & `lib/i18n/en.ts`
- Test: `tests/overdue-inline-validation.test.mjs`

- [ ] **Step 1: Add translation keys for field errors and management guidance**
  Add keys to `lib/i18n/id.ts` and `lib/i18n/en.ts`:
  - `notesRequired`: "Catatan tindak lanjut wajib diisi" / "Follow-up notes are required."
  - `promiseDateRequired`: "Tanggal janji bayar wajib diisi" / "Promise to pay date is required."
  - `paymentAmountRequired`: "Nominal pembayaran wajib diisi" / "Payment amount is required."
  - `proofRequired`: "Bukti pembayaran/pelunasan wajib diunggah" / "Proof of payment/settlement is required."
  - `managementCannotCreate`: "Peran Manajemen tidak diizinkan mencatat log penagihan. Hanya Staf yang dapat mencatat progres tindak lanjut." / "Management role cannot create follow-up logs. Only assigned Staff can submit follow-up progress."
  - `managementStaffGuidance`: "Akun Anda adalah Manajemen ({role}). Sesuai SOP, pencatatan log dilakukan oleh akun Staf (contoh: jesichan@andima.co.id)." / "You are logged in as Management ({role}). Per company SOP, follow-up logs can only be submitted by Staff accounts (e.g. jesichan@andima.co.id)."
  - `staffOnlySubmitBtn`: "Hanya Staf yang Dapat Menyimpan Log" / "Staff Only Can Submit Log"

- [ ] **Step 2: Update `OverdueInvoiceCreateView.tsx`**
  - Add `fieldErrors` state: `{ notes?: string; promiseDate?: string; paymentAmount?: string; evidenceFile?: string; role?: string }`.
  - When user is `MANAGEMENT`:
    - Disable submit button.
    - Render red text above submit button: `{userRole === "MANAGEMENT" && <p className="text-xs font-semibold text-red-600 mb-2">...</p>}`.
  - When submit is clicked:
    - If `followUpStatus === "PROMISE_TO_PAY" && !promiseDate`: set `fieldErrors.promiseDate` and display in red directly above DatePicker.
    - If `!notes.trim()`: set `fieldErrors.notes` and display in red directly above the textarea with red border.
    - If `followUpStatus === "COMPLETED"` and missing amount or file: set field error above the respective inputs.
    - Clear field error when user interacts with that field.
    - DO NOT fire toast or modal popups.

- [ ] **Step 3: Update `OverdueInvoiceEditView.tsx` with identical field-level validation**

---

### Task 3: Complete Bilingual (EN/ID) Support Across Follow-up Views

**Files:**
- Modify: `components/OverdueInvoiceCreateView.tsx`
- Modify: `components/OverdueInvoiceEditView.tsx`
- Modify: `components/OverdueInvoicePreviewModal.tsx`
- Modify: `lib/i18n/id.ts` & `lib/i18n/en.ts`
- Test: `tests/overdue-i18n-toggle.test.mjs`

- [ ] **Step 1: Add language switcher in the header of `OverdueInvoiceCreateView` and `OverdueInvoiceEditView`**
  Next to `<HeaderAccount />`, add the `EN`/`ID` language switcher buttons identical to `Header.tsx` so users can toggle language on these subpages.

- [ ] **Step 2: Replace all hardcoded strings in `OverdueInvoiceCreateView.tsx`**
  - "Activity & Follow-up History" -> `t("overdue.historyTitle", "Activity & Follow-up History")`
  - "{count} Records" -> `{count} {t("overdue.records", "Records")}`
  - "No follow-up history yet" -> `t("overdue.noHistoryYet", "No follow-up history yet")`
  - "Notes submitted via the form above will be saved and displayed here." -> `t("overdue.historyEmptyDesc", "Notes submitted via the form above will be saved and displayed here.")`
  - "Collection PIC Assignment" -> `t("overdue.collectionPicAssignment", "Collection PIC Assignment")`
  - "Assigned to:" -> `t("overdue.assignedTo", "Assigned to:")`
  - "Assigned by:" -> `t("overdue.assignedBy", "Assigned by:")`
  - "Via" -> `t("overdue.viaChannel", "Via")`
  - "Paid:" -> `t("overdue.paidBadge", "Paid:")`
  - "Promise to Pay:" -> `t("overdue.promiseToPayLabel", "Promise to Pay:")`
  - "View Attachment" -> `t("overdue.viewAttachment", "View Attachment")`

- [ ] **Step 3: Replace all hardcoded strings in `OverdueInvoiceEditView.tsx` and `OverdueInvoicePreviewModal.tsx`**

- [ ] **Step 4: Run test to verify all strings translate properly when language is 'en' or 'id'**

---

### Task 4: Verification and Clean Commit

- [ ] **Step 1: Run complete test suite (`npm test`)**
- [ ] **Step 2: Verify Turbopack build (`npm run build`)**
- [ ] **Step 3: Commit all changes cleanly**
