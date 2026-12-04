# Sales Overview Exact Figma Calendar Popover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menyesuaikan kalender custom filter di Sales Overview agar 100% persis seperti gambar spesifikasi Figma (`media_1795606705119_ecaf2dac.png`): sebagai popover/dropdown bersih yang menempel pada tombol filter, hanya menampilkan navigasi bulan (`October 2026 < >`), deretan hari (`Sun` & `Sat` merah, `Mon`–`Fri`), dan grid tanggal dengan pill biru aktif (`bg-[#2563EB] text-white font-bold`), tanpa backdrop fullscreen, tanpa header teks ekstra, dan tanpa tombol Apply/Cancel tambahan.

**Architecture:**
1. Di `components/CalendarModal.tsx`, tambahkan dukungan pemilihan rentang tanggal/periode langsung pada komponen `<Calendar />` utama (opsional `startDate`, `endDate`, `onRangeChange`, atau pemilihan tanggal langsung).
2. Di `components/Sales Overview/SalesOverview.tsx`, ubah `MonthRangePicker` agar membuka `<Calendar />` sebagai popover mengambang (`absolute top-full right-0 mt-2 z-50 rounded-2xl border border-slate-100 bg-white p-4 shadow-xl`) yang menutup otomatis saat klik di luar (click outside), persis seperti yang terlihat pada gambar pengguna.
3. Hapus modal fullscreen ber-backdrop dan elemen ekstra yang tidak ada pada gambar desain sistem.

**Tech Stack:** Next.js (App Router), React 19, TypeScript, Tailwind CSS, Lucide React, Node.js Test Runner.

**Spec:** User uploaded screenshot `media_1795606705119_ecaf2dac.png`.

---

## Global Constraints

- Semua 78 tes di `tests/*.test.mjs` harus tetap lulus 100% tanpa ada breaking changes atau regresi fungsional.
- `tsc --noEmit` harus tetap lolos dengan 0 kesalahan TypeScript.
- Menjaga tampilan dan estetika 100% identik dengan gambar yang diberikan user:
  - Header: Bulan & Tahun (contoh: "October 2026") dengan tombol chevron `<` dan `>`.
  - Hari: `Sun` dan `Sat` berwarna merah `#EF4444`, `Mon`–`Fri` abu-abu gelap.
  - Tanggal: Weekend angka merah `#EF4444`. Tanggal terpilih berupa pill biru solid `#2563EB` dengan angka putih tebal.
  - Tanpa modal overlay gelap fullscreen.
  - Tanpa header teks tambahan dan tanpa tombol "Apply" / "Cancel" ekstra.

## Review Focus

1. **Visual Match to Screenshot**: Tampilan kalender saat tombol Custom diklik harus murni kartu kalender putih sesuai gambar `media_1795606705119_ecaf2dac.png`.
2. **Click Outside Behavior**: Popover kalender harus menutup dengan baik saat pengguna mengklik di luar area kalender atau menekan tombol `Escape`.
3. **Period Selection Synchronisation**: Pemilihan tanggal/bulan pada kalender harus langsung memperbarui filter periode analitik Sales Overview (`startPeriod` dan `endPeriod`) secara akurat.
4. **No Regressions**: Komponen `<DatePicker />` dan modal kalender di halaman lain (`InvoiceDetailModal`, `CustomerAnalyticsDetail`, dll.) tetap berfungsi normal.

---

## Tasks

### Task 1: Update `<Calendar />` Component to Support Range / Period Highlighting

**Files:**
- Modify: `components/CalendarModal.tsx:6-156`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan tes yang memvalidasi bahwa `<Calendar />` mendukung rentang tanggal/periode (`startDate`, `endDate`, `onRangeChange` atau callback period).

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Implement range highlighting in `<Calendar />`**
  - Berikan highlight biru lembut `bg-blue-50 text-blue-800` untuk tanggal di antara rentang tanggal yang dipilih, dan pill biru solid `#2563EB` teks putih tebal untuk start/end date.
  - Pertahankan styling persis sesuai gambar `media_1795606705119_ecaf2dac.png`.

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 2: Replace Sales Overview Custom Filter with Exact Floating Calendar Popover

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:64-90`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan tes yang memvalidasi bahwa `MonthRangePicker` di `SalesOverview.tsx`:
  - Menggunakan popover mengambang dengan `<Calendar />` murni dari gambar Figma.
  - Tidak menggunakan modal backdrop gelap fullscreen.
  - Memperbarui periode saat tanggal dipilih dan menutup popover saat klik di luar.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `components/Sales Overview/SalesOverview.tsx`**
  - Jadikan `MonthRangePicker` merender popover mengambang:
    ```tsx
    <div ref={rootRef} className="relative">
      <button ref={triggerRef} type="button" onClick={() => setIsOpen((prev) => !prev)} ...>
        <CalendarIcon className="size-4 text-blue-600" />
        <span>{buttonLabel ?? `${periodLabel(startPeriod)} - ${periodLabel(endPeriod)}`}</span>
      </button>
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 z-50 rounded-2xl border border-slate-100 bg-white p-4 shadow-2xl animate-in fade-in zoom-in-95 duration-100">
          <Calendar
            value={`${endPeriod}-01`}
            onChange={(dateStr) => {
              const selectedMonth = dateStr.slice(0, 7);
              onStartPeriodChange(selectedMonth);
              onEndPeriodChange(selectedMonth);
              setIsOpen(false);
            }}
          />
        </div>
      )}
    </div>
    ```
  - Menghapus komponen modal fullscreen ekstra.

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 3: Full Test Suite Verification, Typecheck, and Walkthrough Update

**Files:**
- Modify: `C:\Users\steva\.gemini\antigravity\brain\4d305bb0-3179-4632-830f-d7e2c7ab4d61\walkthrough.md`
- Test: `npm test` & `npm run typecheck`

- [ ] **Step 1: Run TypeScript compiler check**
  Jalankan `npm run typecheck` (`tsc --noEmit`) dan pastikan 0 error.

- [ ] **Step 2: Run all test suites**
  Jalankan `npm test` (`node --test tests/*.test.mjs`) dan pastikan seluruh 78 tes lulus 100%.

- [ ] **Step 3: Update walkthrough artifact**
  Perbarui dokumen `walkthrough.md` dengan dokumentasi hasil implementasi kalender popover murni sesuai foto pengguna.
