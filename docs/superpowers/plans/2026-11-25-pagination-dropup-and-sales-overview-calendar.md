# Pagination Dropup & Sales Overview Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengatasi menu dropdown page size pada pagination agar tidak terpotong tepi tabel dengan mengubahnya menjadi dropup yang selalu membuka ke atas (`bottom-full`), serta mengganti filter kalender lama di Sales Overview dengan komponen kalender baru sesuai spesifikasi design system Figma (weekend merah, navigasi bulan, dan pill biru aktif).

**Architecture:** 
1. Di `components/Pagination.tsx`, ubah styling menu page-size dropdown dari membuka ke bawah pada breakpoint desktop (`md:top-full`) menjadi dropup konsisten (`bottom-full mb-1.5 z-50 shadow-xl`) sehingga membuka ke atas masuk ke dalam area tabel tanpa terpotong `overflow-hidden` pembungkus kartu/tabel.
2. Di `components/Sales Overview/SalesOverview.tsx`, ganti komponen legacy `MonthRangePicker` (grid tombol 12 bulan dan panah tahun manual) dengan implementasi modal berbasis komponen baru Figma dari `components/CalendarModal.tsx` yang dilengkapi pemilihan rentang periode evaluasi, navigasi bulan `<` `>`, penanda weekend merah, pill biru aktif, dan tombol aksi "Terapkan" / "Apply".

**Tech Stack:** Next.js (App Router), React 19, TypeScript, Tailwind CSS, Lucide React, Node.js Test Runner.

**Spec:** User feedback & design system screenshots (`media_1795606016965_838bab52.png` dan `media_1795606107910_d1971b60.png`).

---

## Global Constraints

- Semua 75 tes yang ada di `tests/*.test.mjs` harus tetap 100% lulus tanpa ada breaking changes atau regresi fungsional.
- `tsc --noEmit` harus tetap lolos dengan 0 kesalahan TypeScript.
- Mendukung dwibahasa (ID dan EN) menggunakan `LanguageContext`.
- Menggunakan palet token Figma yang presisi: biru `#3B6FF5` / `#1D60FF` / `#2563EB`, teks weekend merah `#EF4444`, dan border `#E2E8F0` / `#CBD5E1`.

## Review Focus

1. **Table Bottom Overflow Clipping**: Memastikan dropdown page-size pada pagination tidak lagi terpotong oleh `overflow-hidden` pada kontainer tabel di seluruh ukuran layar.
2. **Sales Overview Period Selection State**: Memastikan rentang periode (`startPeriod` dan `endPeriod`) yang dipilih melalui kalender baru tetap sinkron dengan macro metrics API (`/api/v1/analytics/macro`).
3. **Empty Data or Single Row Robustness**: Memastikan dropup pagination dan kalender filter tetap tampil proporsional saat tabel memiliki sedikit baris atau dalam keadaan kosong.
4. **Mobile & Desktop Responsiveness**: Menjamin modal kalender dan navigasi tanggal responsif dan mudah digunakan baik di ponsel maupun desktop.
5. **No Regressions in Existing Date Pickers**: Form di `InvoiceDetailModal`, `CustomerAnalyticsDetail`, `OverdueInvoiceCreateView`, dan `OverdueInvoiceEditView` tetap berjalan normal.

---

## Tasks

### Task 1: Fix Pagination Page-Size Dropdown to Always Open Upwards (Dropup)

**Files:**
- Modify: `components/Pagination.tsx:120-158`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan unit test untuk memastikan:
  - `components/Pagination.tsx` menggunakan `bottom-full` tanpa `md:top-full`.
  - Dropdown box memiliki margin bottom `mb-1.5` atau `mb-1` dan `z-50`.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes baru gagal.

- [ ] **Step 3: Update `components/Pagination.tsx`**
  - Ubah class menu dropdown dari `absolute left-0 bottom-full md:bottom-auto md:top-full mb-1 md:mb-0 md:mt-1 z-50` menjadi:
    `absolute left-0 bottom-full mb-1.5 z-50 min-w-[64px] rounded-xl border border-slate-200 bg-white py-1 shadow-xl overflow-hidden animate-in fade-in duration-100`
  - Pastikan rotasi ikon panah `ChevronDown` sesuai status terbuka (rotate-180 saat terbuka, dropup indicator).

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 2: Enhance Calendar Component with Period Range Selection & Export PeriodCalendarModal

**Files:**
- Modify: `components/CalendarModal.tsx`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan unit test untuk memastikan:
  - `components/CalendarModal.tsx` mengekspor `PeriodRangeCalendarModal` (atau kapabilitas pemilihan rentang periode bulan/tanggal sesuai desain Figma).
  - Mendukung prop `startPeriod`, `endPeriod`, `onApply(startPeriod, endPeriod)`.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Implement `PeriodRangeCalendarModal` in `components/CalendarModal.tsx`**
  - Header: Bulan & Tahun dengan tombol panah navigasi bulan `<` `>` (contoh: "October 2026").
  - Hari dalam seminggu: `Sun` & `Sat` teks merah `#EF4444`, `Mon`–`Fri` teks abu-abu gelap.
  - Tanggal: Tanggal weekend warna merah `#EF4444`.
  - Range highlight: Tanggal awal dan akhir berupa pill biru solid `#2563EB` teks putih tebal, tanggal di antara rentang berupa latar belakang biru lembut `bg-blue-50 text-blue-800`.
  - Status teks di bawah kalender: `Selected Period: <Start> - <End>`.
  - Tombol aksi: "Apply" / "Terapkan" (`bg-[#1D60FF] text-white`) dan "Cancel" / "Batal" (`border border-slate-200 text-slate-600`).

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 3: Replace Legacy `MonthRangePicker` in Sales Overview with the New Figma Calendar Filter

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:64-175`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan unit test yang memvalidasi bahwa `SalesOverview.tsx`:
  - Mengimpor dan menggunakan modal kalender baru dari `@/components/CalendarModal`.
  - Tidak lagi menggunakan grid 12 tombol bulan legacy (`monthNames.map`).
  - Membuka modal kalender baru saat tombol "Custom" atau tombol filter kalender diklik.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `components/Sales Overview/SalesOverview.tsx`**
  - Ganti isi fungsi `MonthRangePicker` dengan integrasi `PeriodRangeCalendarModal` dari `components/CalendarModal.tsx`.
  - Sambungkan state `startPeriod` dan `endPeriod` serta handler perubahan periode.
  - Hapus kode tombol bulan statis 12 kolom lama.

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan seluruh tes lulus.

---

### Task 4: Full Test Suite Verification, Typecheck, and Walkthrough Update

**Files:**
- Modify: `C:\Users\steva\.gemini\antigravity\brain\4d305bb0-3179-4632-830f-d7e2c7ab4d61\walkthrough.md`
- Test: `npm test` & `npm run typecheck`

- [ ] **Step 1: Run TypeScript compiler check**
  Jalankan `npm run typecheck` (`tsc --noEmit`) dan pastikan 0 error.

- [ ] **Step 2: Run all test suites**
  Jalankan `npm test` (`node --test tests/*.test.mjs`) dan pastikan seluruh tes (~77 tes) lulus 100%.

- [ ] **Step 3: Update walkthrough artifact**
  Perbarui dokumen `walkthrough.md` dengan dokumentasi solusi dropup pagination dan kalender baru di Sales Overview.
