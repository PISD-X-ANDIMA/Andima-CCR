# Login Design, Landing Page i18n, Sidebar, Table-Only Searchbars & LCP Render Delay Plan

> **For agentic workers:** Executed in Native mode with Option A (450ms debounce + Enter flush + table-only skeleton) and immediate `<h1>` rendering to eliminate LCP Element Render Delay.

**Strict Constraints:**
- **DO NOT** run `db:seed` or re-seed any data.
- **DO NOT** run unnecessary database migration scripts.
- **DO NOT** modify user accounts in `users` or `b2_register`.

### Tasks
1. **Login Form (`app/login/page.tsx`)**: Port the HRMS liquid-glass visual design from `D:\Stev\Kuliah\Sem 5\PISD\Andima-HRMS-Gabungan-D1-D4\app\login\page.tsx`, remove the `EN`/`ID` language toggle, and preserve Pure Neon `POST /api/auth/login` authentication.
2. **Landing Page (`components/landing/LandingPage.tsx`)**: Complete KBBI-compliant `ID` and `EN` translations for all 6 module cards and header/intro copy.
3. **Sidebar (`components/sidebar.tsx`)**: Remove `"Cash Manager"` completely for all roles.
4. **General Searchbars (`app/customer-analytics/page.tsx`, `app/uploaded-documents/page.tsx`, `components/OverdueAlertView.tsx`, `components/CustomerAnalyticsDetail.tsx`)**: Implement Option A (450ms debounce + `Enter` to flush immediately + table-only loading without full-page skeleton reload).
5. **LCP Element Render Delay & Upload/Data Flow Audit**: Render `<Header />` and the primary `<h1>` title immediately on first paint across Sales Overview, Upload Documents, Customer Analytics, and Overdue Alert (showing skeletons only for data regions below `<h1>`), remove `hydrated` gate in `app/customer-analytics/page.tsx`, cache `/api/v1/account/me` in `HeaderAccount`, and audit `UploadForm` document-type handling.
6. **Verification**: Run `npx tsc --noEmit`, `node --test --test-concurrency=2 tests/*.test.mjs`, and `npx next build`.
