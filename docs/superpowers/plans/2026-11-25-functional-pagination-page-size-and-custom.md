# Functional Page-Size Dropdown & Custom Page-Size Option Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengaktifkan fungsionalitas dropdown pemilihan jumlah data per halaman (page-size dropdown/dropup) pada seluruh tabel yang menggunakan filter/pagination, serta menambahkan opsi "Custom" pada dropdown pagination agar pengguna dapat menentukan sendiri jumlah data per halaman (1-500).

**Architecture:**
1. Di `components/Pagination.tsx`, tambahkan opsi **"Custom..."** di bagian bawah menu dropup page size. Saat diklik, menu menampilkan form input angka inline yang memungkinkan pengguna memasukkan nilai kustom (1-500) dan menekan tombol konfirmasi (atau Enter) untuk memanggil `onPageSizeChange(customSize)`.
2. Di `app/uploaded-documents/page.tsx`, ubah `pageSize` menjadi state dinamis (`useState(10)`), teruskan `limit` ke API `/api/v1/documents/recent`, hubungkan `onPageSizeChange` pada `<Pagination>`, dan tingkatkan batas limit pada `app/api/v1/documents/recent/route.ts` menjadi hingga 500.
3. Di `app/customer-analytics/page.tsx`, ubah `itemsPerPage` dari konstanta fixed menjadi state dinamis (`useState(10)`), sertakan dalam dependensi `loadAnalyticsData`, hubungkan `onPageSizeChange` pada `<Pagination>`, dan perbarui batas limit pada `app/api/v1/customers/analytics/route.ts` menjadi hingga 500.
4. Di `components/OverdueAlertView.tsx`, ubah `PAGE_SIZE` dari konstanta fixed menjadi state dinamis (`useState(8)`), potong `invoices` sesuai `pageSize`, dan hubungkan `onPageSizeChange` pada `<Pagination>`.
5. Di `components/Sales Overview/SalesOverview.tsx` (`AlertPanel`), ubah `pageSize` menjadi state dinamis (`useState(5)`), potong data alerts sesuai `pageSize`, dan hubungkan `onPageSizeChange` pada `<Pagination>`.
6. Di `components/CustomerAnalyticsDetail.tsx` (Customer Codes table), ubah `CODE_PAGE_SIZE` menjadi state dinamis (`useState(5)`), potong baris kode customer sesuai `codePageSize`, dan hubungkan `onPageSizeChange` pada `<Pagination>`.
7. Di `components/CustomTable.tsx`, tambahkan dukungan props `pageSize`, `onPageSizeChange`, dan `pageSizeOptions` ke interface dan teruskan ke `<Pagination>`.
8. Tulis unit test di `tests/ui-components-design.test.mjs` untuk menguji opsi custom page size dan integrasi `onPageSizeChange` di seluruh tabel.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide React, Node.js Test Runner.

**Spec:** User prompt: `"nah tadi kan di tabel ada buat dropdown untuk nampilin dalam 1 page ada berapa data ya nah aku mau itu dibikin bisa berfungsi pada tiap tabel yang make filter itu trus tambahin 1 lagi untuk custom jumlah per 1 page pagination"`.

---

## Global Constraints

- Semua 81 tes di `tests/*.test.mjs` harus tetap 100% lulus tanpa regresi.
- `tsc --noEmit` harus tetap lolos dengan 0 kesalahan TypeScript.
- Dropdown page size tetap membuka ke atas sebagai dropup (`bottom-full mb-1.5 z-50 shadow-xl`) agar tidak terpotong tepi bawah tabel.
- Mengubah page size harus selalu me-reset halaman aktif ke halaman 1 (`currentPage = 1`) untuk mencegah index out-of-range.
- Validasi input custom page size: hanya menerima bilangan bulat positif (min 1, max 500).

---

## Review Focus

1. **Custom Input Validation**: Memastikan input custom page size menolak angka 0 atau negatif, serta mengabaikan string kosong.
2. **Page Reset on Size Change**: Memastikan saat user berada di halaman 4 lalu mengubah page size menjadi 50, halaman otomatis kembali ke page 1 dan data di-reload.
3. **Backend API Limit Compatibility**: Memastikan route handler `/api/v1/documents/recent` dan `/api/v1/customers/analytics` tidak memotong paksa limit yang diminta di bawah 150 atau nilai kustom yang valid.
4. **Active Selection Highlighting**: Menampilkan highlight yang benar pada nilai page size aktif di dalam dropdown, baik nilai preset maupun nilai custom.
5. **No Visual Shift or Broken Layout**: Memastikan penambahan opsi custom tidak menyebabkan dropdown overflow horizontal atau merusak estetika kapsul pagination Figma.

---

## Tasks

### Task 1: Add Custom Page-Size Option & Input in Pagination Component

**Files:**
- Modify: `components/Pagination.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- `PaginationProps`:
  ```ts
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
  ```
- Produces: Inline custom input and "Custom..." button in the dropup menu.

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan tes bahwa `components/Pagination.tsx` memiliki elemen custom input page size (`isCustomMode` atau input custom) dan menangani submit custom size.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes baru gagal.

- [ ] **Step 3: Update `components/Pagination.tsx`**
  - Tambahkan state `isCustomMode: boolean` dan `customValue: string`.
  - Di dalam dropup menu di bawah `pageSizeOptions.map`, tambahkan separator border dan opsi "Custom...".
  - Saat opsi "Custom..." diklik, tampilkan form input number inline (`min="1" max="500" placeholder="1-500"`) beserta tombol konfirmasi `✓`.
  - Pada submit form (atau enter), validasi angka > 0, panggil `handleSelectPageSize(parsed)`, lalu reset `isCustomMode` dan tutup dropdown.
  - Saat dropdown ditutup dari click-outside, reset `isCustomMode` ke false.

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 2: Make Page-Size Functional in Uploaded Documents & Customer Analytics Pages

**Files:**
- Modify: `app/uploaded-documents/page.tsx`
- Modify: `app/api/v1/documents/recent/route.ts`
- Modify: `app/customer-analytics/page.tsx`
- Modify: `app/api/v1/customers/analytics/route.ts`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes: `Pagination`'s `pageSize` and `onPageSizeChange`.
- Produces: Dynamic API fetch using selected `pageSize` / `limit`.

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan asersi bahwa `app/uploaded-documents/page.tsx` dan `app/customer-analytics/page.tsx` memiliki handler `onPageSizeChange` dan meneruskan `pageSize` dinamis ke API query.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `app/uploaded-documents/page.tsx` & route**
  - Di `app/uploaded-documents/page.tsx`:
    - Tambahkan state `const [pageSize, setPageSize] = useState(10);`.
    - Di dalam `load()`, gunakan `limit: String(pageSize)` dan tambahkan `pageSize` ke dependensi `useCallback`.
    - Pada `<Pagination>`, teruskan `pageSize={pageSize}` dan `onPageSizeChange={(newSize) => { setPageSize(newSize); setPage(1); }}`.
  - Di `app/api/v1/documents/recent/route.ts`:
    - Ubah `Math.min(50, ...)` menjadi `Math.min(500, Math.max(1, pageSizeValue))`.

- [ ] **Step 4: Update `app/customer-analytics/page.tsx` & route**
  - Di `app/customer-analytics/page.tsx`:
    - Ganti `const itemsPerPage = 5;` dengan `const [itemsPerPage, setItemsPerPage] = useState(10);`.
    - Tambahkan `itemsPerPage` ke dependensi `loadAnalyticsData`.
    - Pada `<Pagination>`, teruskan `pageSize={itemsPerPage}` dan `onPageSizeChange={(newSize) => { setItemsPerPage(newSize); setCurrentPage(1); }}`.
  - Di `app/api/v1/customers/analytics/route.ts`:
    - Ubah `Math.min(100, ...)` menjadi `Math.min(500, Math.max(1, requestedLimit))`.

- [ ] **Step 5: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 3: Make Page-Size Functional in OverdueAlertView, SalesOverview AlertPanel, CustomerAnalyticsDetail & CustomTable

**Files:**
- Modify: `components/OverdueAlertView.tsx`
- Modify: `components/Sales Overview/SalesOverview.tsx`
- Modify: `components/CustomerAnalyticsDetail.tsx`
- Modify: `components/CustomTable.tsx`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan asersi bahwa `OverdueAlertView.tsx`, `SalesOverview.tsx`, `CustomerAnalyticsDetail.tsx`, dan `CustomTable.tsx` mendukung `onPageSizeChange` pada komponen Pagination mereka.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `components/OverdueAlertView.tsx`**
  - Ubah `const PAGE_SIZE = 8;` menjadi state `const [pageSize, setPageSize] = useState(8);`.
  - Hitung `totalPages = Math.max(1, Math.ceil(invoices.length / pageSize))` dan slice dengan `pageSize`.
  - Teruskan `pageSize={pageSize}` dan `onPageSizeChange={(newSize) => { setPageSize(newSize); setCurrentPage(1); }}` ke `<Pagination>`.

- [ ] **Step 4: Update `components/Sales Overview/SalesOverview.tsx`**
  - Di `AlertPanel`: ubah `const pageSize = 5;` menjadi `const [pageSize, setPageSize] = useState(5);`.
  - Teruskan `pageSize={pageSize}`, `totalItems={totalItems}`, `itemLabel={t("common.overdueInvoices", "overdue invoices")}`, dan `onPageSizeChange={(newSize) => { setPageSize(newSize); setPageState({ version: alertsVersion, page: 1 }); }}` ke `<Pagination>`.

- [ ] **Step 5: Update `components/CustomerAnalyticsDetail.tsx`**
  - Ubah `const CODE_PAGE_SIZE = 5;` menjadi `const [codePageSize, setCodePageSize] = useState(5);`.
  - Hitung `totalCodePages` dan `paginatedCodeRows` menggunakan `codePageSize`.
  - Teruskan `pageSize={codePageSize}`, `totalItems={filteredCodeRows.length}`, `itemLabel={t("customerAnalytics.customerCodesUnit", "customer codes")}`, dan `onPageSizeChange={(newSize) => { setCodePageSize(newSize); setCodePage(1); }}` ke `<Pagination>`.

- [ ] **Step 6: Update `components/CustomTable.tsx`**
  - Tambahkan `pageSize?: number; onPageSizeChange?: (size: number) => void; pageSizeOptions?: number[];` ke `CustomTableProps`.
  - Teruskan ke `<Pagination>` di footer tabel.

- [ ] **Step 7: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 4: Full Verification of Typecheck & All System Integration Tests

**Files:**
- Test: All automated test suites (`tests/*.test.mjs`)

- [ ] **Step 1: Run TypeScript verification**
  Jalankan `npm run typecheck` (`tsc --noEmit`) dan pastikan 0 error.

- [ ] **Step 2: Run all system integration tests**
  Jalankan `node --test tests/*.test.mjs` dan pastikan seluruh test suite (81+ tes) lulus 100%.

- [ ] **Step 3: Update walkthrough artifact**
  Perbarui `walkthrough.md` dengan ringkasan fungsionalitas page size di setiap tabel dan opsi custom page size.
