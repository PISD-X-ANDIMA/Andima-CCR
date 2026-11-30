# Skeletons, Dropdowns & Exact Figma Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menuntaskan tiga penyempurnaan utama: 
1. Menambahkan skeleton loading pada bagian pagination di halaman Uploaded Documents serta memastikan konsistensi skeleton loader di seluruh tabel dan metrik.
2. Menerapkan `CustomDropdown` (pill variant, `#E2E8F0` active highlight, rounded-2xl menu) pada filter "Branch" dan "Sort by" di halaman Customer Analytics menggantikan `<select>` native.
3. Menyesuaikan kalender custom filter Sales Overview agar 100% identik dengan foto Figma (`media_1795606705119_ecaf2dac.png`): berupa popover mengambang murni tanpa backdrop modal fullscreen, tanpa header ekstra, dan tanpa tombol aksi yang tidak ada di desain Figma.

**Architecture:**
- **Uploaded Documents**: Di `app/uploaded-documents/page.tsx`, bungkus pagination footer dalam pengecekan `loading ? (<div className="flex w-full items-center justify-between"><div className="h-4 w-52 animate-pulse rounded bg-slate-200" /><div className="h-8 w-48 animate-pulse rounded-full bg-slate-200" /></div>) : <Pagination ... />`.
- **Customer Analytics**: Di `app/customer-analytics/page.tsx`, ganti elemen native `<select>` untuk Branch dan Sort by dengan dua instance `<CustomDropdown variant="pill" />` yang disinkronkan dengan state query dan pagination reset.
- **Sales Overview Calendar**: Di `components/Sales Overview/SalesOverview.tsx`, jadikan `MonthRangePicker` membuka `<Calendar />` langsung sebagai kartu popover (`absolute right-0 top-full mt-2 z-50 rounded-2xl border border-slate-100 bg-white p-4 shadow-xl`) yang menutup saat klik di luar atau saat tanggal dipilih, persis seperti gambar pengguna.

**Tech Stack:** Next.js (App Router), React 19, TypeScript, Tailwind CSS, Lucide React, Node.js Test Runner.

**Spec:** User feedback & design system screenshots (`media_1795606705119_ecaf2dac.png`, `media_1795603414763_f0ad0696.png`, `media_1795606016965_838bab52.png`).

---

## Global Constraints

- Seluruh 78+ tes pada `tests/*.test.mjs` harus tetap lulus 100% tanpa ada regresi fungsional.
- `tsc --noEmit` wajib lulus dengan 0 kesalahan TypeScript.
- Menghormati estetika visual Figma:
  - Dropdown: Tombol pill, rounded-2xl menu border slate-100, item aktif `#E2E8F0` teks tebal.
  - Kalender: Popover kartu putih bersih, header navigasi `Month Year < >`, hari Minggu/Sabtu teks merah `#EF4444`, tanggal aktif pill biru `#2563EB` teks putih tebal.
  - Skeleton: Animasi pulse, border slate-200/slate-100, rounded pill untuk elemen pagination.

## Review Focus

1. **Pagination Skeleton Masking**: Memastikan saat halaman Uploaded Documents sedang memuat data (`loading === true`), elemen pagination tidak bocor/tampil prematur.
2. **Customer Analytics Dropdown Filtering**: Mengubah Branch atau Sort by melalui `CustomDropdown` harus memicu refresh data ke halaman pertama (`setPage(1)`) dan memperbarui state URL/API secara tepat.
3. **Calendar Popover Purity**: Filter custom di Sales Overview tidak boleh membuka modal gelap layar penuh; harus berupa popover bersih mengambang tepat di bawah tombol filter.
4. **Click-Outside Dismissal**: Popover kalender dan dropdown menu harus menutup secara bersih saat pengguna menekan tombol Escape atau mengklik area lain di luar kartu.
5. **Zero Test Regressions**: Tidak merusak pengujian API, RPC analitik, role checking, atau komponen yang sudah ada.

---

## Tasks

### Task 1: Add Pagination Skeleton to Uploaded Documents Page

**Files:**
- Modify: `app/uploaded-documents/page.tsx:160-170`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Validasi bahwa `app/uploaded-documents/page.tsx` menyembunyikan `<Pagination` dan menampilkan skeleton loader saat `loading` bernilai `true`:
  `assert.match(content, /loading \?[\s\S]*animate-pulse[\s\S]*<Pagination/);`

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `app/uploaded-documents/page.tsx`**
  Bungkus baris pagination dalam kondisi:
  ```tsx
  <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
    {loading ? (
      <div className="flex w-full items-center justify-between" aria-hidden="true">
        <div className="h-4 w-52 animate-pulse rounded bg-slate-200" />
        <div className="h-8 w-48 animate-pulse rounded-full bg-slate-200" />
      </div>
    ) : (
      <Pagination
        currentPage={pagination.page}
        totalPages={pagination.total_pages}
        onPageChange={setPage}
        pageSize={10}
        totalItems={pagination.total_items}
        itemLabel={t("common.documents", "documents")}
      />
    )}
  </div>
  ```

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 2: Replace Native Selects with CustomDropdown in Customer Analytics Page

**Files:**
- Modify: `app/customer-analytics/page.tsx:110-145`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Validasi bahwa `app/customer-analytics/page.tsx`:
  - Mengimpor dan menggunakan `CustomDropdown`.
  - Tidak lagi memiliki tag `<select` native.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `app/customer-analytics/page.tsx`**
  - Impor `CustomDropdown` dari `@/components/CustomDropdown`.
  - Buat memoized options untuk `branchOptions` ("All Branches", "Jakarta", "Semarang", "Surabaya", "Balikpapan", "Medan") dan `sortByOptions` ("sales_profit", "total_outstanding", "customer_name").
  - Ganti elemen `<select>` native dengan dua komponen `<CustomDropdown variant="pill" />`.
  - Hapus tag `<select>` yang tersisa.

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 3: Replace Sales Overview Custom Filter with Exact Floating Calendar Popover

**Files:**
- Modify: `components/Sales Overview/SalesOverview.tsx:64-95`
- Test: `tests/ui-components-design.test.mjs`

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Validasi bahwa `SalesOverview.tsx`:
  - Menggunakan `<Calendar` langsung di dalam popover mengambang (`absolute right-0 top-full mt-2`).
  - Tidak memuat modal overlay atau judul 'Select Period Range'.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `components/Sales Overview/SalesOverview.tsx`**
  - Implementasikan `MonthRangePicker` sebagai floating popover yang membungkus komponen `<Calendar />`:
    ```tsx
    function MonthRangePicker({ startPeriod, endPeriod, onStartPeriodChange, onEndPeriodChange, disabled, buttonLabel }: Pick<Props, "startPeriod" | "endPeriod" | "onStartPeriodChange" | "onEndPeriodChange"> & { disabled: boolean; buttonLabel?: string }) {
      const [isOpen, setIsOpen] = useState(false);
      const rootRef = useRef<HTMLDivElement>(null);
      const triggerRef = useRef<HTMLButtonElement>(null);

      useEffect(() => {
        if (!isOpen) return;
        const closeOutside = (event: PointerEvent) => {
          if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
            setIsOpen(false);
          }
        };
        const closeEscape = (event: KeyboardEvent) => {
          if (event.key === "Escape") { setIsOpen(false); triggerRef.current?.focus(); }
        };
        document.addEventListener("pointerdown", closeOutside);
        document.addEventListener("keydown", closeEscape);
        return () => {
          document.removeEventListener("pointerdown", closeOutside);
          document.removeEventListener("keydown", closeEscape);
        };
      }, [isOpen]);

      return (
        <div ref={rootRef} className="relative">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            disabled={disabled}
            className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer ${buttonLabel ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" : "border-slate-200 bg-white text-slate-600"}`}
            aria-label={buttonLabel ? `${buttonLabel}: ${periodLabel(startPeriod)} - ${periodLabel(endPeriod)}` : undefined}
          >
            <Calendar className="size-4 text-blue-600" />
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
      );
    }
    ```

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 4: Full Test Suite Verification, Typecheck, and Walkthrough Documentation

**Files:**
- Modify: `C:\Users\steva\.gemini\antigravity\brain\4d305bb0-3179-4632-830f-d7e2c7ab4d61\walkthrough.md`
- Test: `npm test` & `npm run typecheck`

- [ ] **Step 1: Run TypeScript compiler check**
  Jalankan `npm run typecheck` (`tsc --noEmit`) dan pastikan 0 error.

- [ ] **Step 2: Run all test suites**
  Jalankan `npm test` (`node --test tests/*.test.mjs`) dan pastikan seluruh tes (~78+ tes) lulus 100%.

- [ ] **Step 3: Update walkthrough artifact**
  Dokumentasikan seluruh hasil implementasi pada `walkthrough.md`.
