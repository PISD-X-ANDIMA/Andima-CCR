# Sign Out Confirmation Pop-up in Main Content Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Memindahkan pop-up alert konfirmasi Sign Out (`ConfirmDeleteModal`) keluar dari dalam sidebar (`<aside id="sidebar">`) dan merendernya di dalam area halaman konten utama (`AppShellInner` main content container), serta secara otomatis menutup drawer mobile sidebar saat tombol logout ditekan agar modal tampil bersih di tengah halaman konten utama.

**Architecture:**
1. Tambahkan state dan handler konfirmasi logout ke `components/sidebar-context.tsx` (`isLogoutConfirmOpen`, `requestLogout`, `closeLogoutConfirm`). Saat `requestLogout` dipanggil, drawer mobile (`isMobileOpen`) otomatis ditutup dan `isLogoutConfirmOpen` diaktifkan.
2. Di `components/sidebar.tsx`, hapus render `<ConfirmDeleteModal>` dari dalam tag `<aside>`. Tombol `#logoutBtn` sekarang memicu `requestLogout()` dari `useSidebar()` (atau `onRequestSignOut` dari props).
3. Di `components/appshell.tsx`, render `<ConfirmDeleteModal>` di dalam kontainer konten utama (`<div className="flex-1 ...">`). Kelola eksekusi logout (`/api/auth/logout`, `clearAccount`, dan navigasi ke `/login`) di tingkat AppShell.
4. Perbarui unit test di `tests/ui-components-design.test.mjs` untuk memverifikasi bahwa modal tidak lagi berada di dalam sidebar melainkan dirender di dalam kontainer konten utama dan dipicu dengan benar.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide React, Node.js Test Runner.

**Spec:** User prompt: `"eh bagian sign out itu coba pop up alertnya jangan di sidebar tapi di main content page"`.

---

## Global Constraints

- Semua 80 tes yang ada di `tests/*.test.mjs` harus tetap 100% lulus tanpa ada regresi fungsional.
- `tsc --noEmit` harus tetap lolos dengan 0 kesalahan TypeScript.
- Tetap mematuhi spesifikasi desain Figma untuk `ConfirmDeleteModal` (border merah, ikon tanda tanya merah, tombol "Yes" biru dan "No" merah).
- Pada perangkat mobile, menekan Logout harus menutup drawer sidebar sehingga pop-up konfirmasi langsung terlihat di tengah layar konten utama.

---

## Review Focus

1. **DOM Tree Separation**: Memastikan `<ConfirmDeleteModal>` tidak lagi menjadi child dari `<aside id="sidebar">` sehingga tidak terkena batasan lebar 250px atau konteks stacking CSS `transform` sidebar.
2. **Mobile Drawer Auto-Close on Logout**: Saat user membuka drawer sidebar di mobile dan menekan tombol Logout, drawer sidebar harus otomatis tertutup dan pop up muncul di halaman utama.
3. **Logout Flow & Token Cleaning**: Memastikan alur logout tetap memanggil POST `/api/auth/logout`, membersihkan `account` state via `clearAccount()`, dan me-redirect ke `/login`.
4. **Escape Key & Backdrop Dismissal**: Modal tetap bisa ditutup dengan tombol Escape atau klik tombol "No", mengembalikan fokus tanpa memicu logout.
5. **No Visual Regressions**: Tampilan tombol Logout di sidebar (pill merah outline) dan konten halaman utama tidak mengalami layout shift.

---

## Tasks

### Task 1: Extend SidebarContext with Logout Confirmation State

**Files:**
- Modify: `components/sidebar-context.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Produces in `SidebarContextType`:
  ```ts
  isLogoutConfirmOpen: boolean;
  requestLogout: () => void;
  closeLogoutConfirm: () => void;
  ```

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Tambahkan asersi bahwa `components/sidebar-context.tsx` mengekspos `requestLogout`, `closeLogoutConfirm`, dan `isLogoutConfirmOpen`.

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `components/sidebar-context.tsx`**
  - Tambahkan field `isLogoutConfirmOpen: boolean`, `requestLogout: () => void`, dan `closeLogoutConfirm: () => void` pada interface `SidebarContextType`.
  - Pada `SidebarProvider`, inisialisasi state `isLogoutConfirmOpen` (default `false`).
  - Implementasikan `requestLogout` dengan `useCallback`: set `isMobileOpen(false)` dan set `isLogoutConfirmOpen(true)`.
  - Implementasikan `closeLogoutConfirm` dengan `useCallback`: set `isLogoutConfirmOpen(false)`.
  - Teruskan ketiga properti tersebut ke dalam value `SidebarContext.Provider`.

- [ ] **Step 4: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 2: Move ConfirmDeleteModal from Sidebar to Main Content Container in AppShell

**Files:**
- Modify: `components/sidebar.tsx`
- Modify: `components/appshell.tsx`
- Test: `tests/ui-components-design.test.mjs`

**Interfaces:**
- Consumes:
  - `useSidebar`: `requestLogout`, `isLogoutConfirmOpen`, `closeLogoutConfirm`.
  - `ConfirmDeleteModal`: dari `@/components/AlertModal`.
- Produces:
  - `components/appshell.tsx` renders `<ConfirmDeleteModal>` inside the `<div className="flex-1 ...">` main content container.
  - `components/sidebar.tsx` triggers `requestLogout()` on `#logoutBtn` click without rendering the modal internally.

- [ ] **Step 1: Write failing test in `tests/ui-components-design.test.mjs`**
  Perbarui tes logout agar memeriksa:
  - `components/sidebar.tsx` tidak lagi memuat `<ConfirmDeleteModal`.
  - `components/sidebar.tsx` memanggil `requestLogout` atau `onRequestSignOut` saat `#logoutBtn` diklik.
  - `components/appshell.tsx` memuat `<ConfirmDeleteModal` di dalam kontainer konten utama (`flex-1`).

- [ ] **Step 2: Run test to confirm RED state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes gagal.

- [ ] **Step 3: Update `components/sidebar.tsx`**
  - Hapus import `ConfirmDeleteModal` dan local state `showLogoutConfirm`.
  - Ambil `requestLogout` dari `useSidebar()`.
  - Pada onClick tombol `#logoutBtn`, panggil `requestLogout()` (atau `onRequestSignOut?.()` / `onSignOut?.()`).
  - Hapus tag `<ConfirmDeleteModal ... />` dari dalam return JSX `<aside id="sidebar">`.

- [ ] **Step 4: Update `components/appshell.tsx`**
  - Import `useState`, `useRouter`, `useAccount`, `useLanguage`, dan `ConfirmDeleteModal`.
  - Di dalam `AppShellInner`:
    - Ambil `isLogoutConfirmOpen` dan `closeLogoutConfirm` dari `useSidebar()`.
    - Implementasikan `handleSignOut()` untuk memanggil `/api/auth/logout`, `clearAccount()`, menutup modal, dan redirect ke `/login`.
    - Letakkan komponen `<ConfirmDeleteModal>` di dalam kontainer konten utama:
      ```tsx
      <div className={`flex-1 flex flex-col min-w-0 bg-white transition-all duration-250 ease-out ${isCollapsed ? "md:pl-0" : "md:pl-[250px]"}`}>
        {children}
        <ConfirmDeleteModal
          isOpen={isLogoutConfirmOpen}
          onClose={closeLogoutConfirm}
          onConfirm={() => void handleSignOut()}
          title={t("auth.confirmLogoutTitle", "Confirm To Sign Out?")}
          message={t("auth.confirmLogoutMessage", "Are you sure you want to log out from Andima CCR?")}
          confirmText={t("common.yes", "Yes")}
          cancelText={t("common.no", "No")}
          loading={isSigningOut}
        />
      </div>
      ```

- [ ] **Step 5: Run test to confirm GREEN state**
  Jalankan `node --test tests/ui-components-design.test.mjs` dan pastikan tes lulus.

---

### Task 3: Full Verification of Typecheck & All System Integration Tests

**Files:**
- Test: All automated test suites (`tests/*.test.mjs`)

- [ ] **Step 1: Run TypeScript verification**
  Jalankan `npm run typecheck` (`tsc --noEmit`) dan pastikan 0 error.

- [ ] **Step 2: Run all system integration tests**
  Jalankan `node --test tests/*.test.mjs` dan pastikan seluruh 80 tes lulus 100%.

- [ ] **Step 3: Update walkthrough artifact**
  Perbarui `walkthrough.md` dengan ringkasan pemindahan pop-up alert sign out ke halaman konten utama.
