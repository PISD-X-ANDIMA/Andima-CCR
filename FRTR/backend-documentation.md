# Dokumentasi Teknis Backend Modul C1 (CCR)

Dokumen ini merupakan panduan teknis komprehensif mengenai arsitektur backend, skema basis data PostgreSQL, prosedur stored procedure teroptimasi, katalog route handler API, serta alur bisnis otomatisasi pelunasan dan pembalikan transaksi pada modul Credit Control & Recovery (CCR) PT Andima Transportindo.

---

## 1. Arsitektur Backend & Lingkungan Runtime

Seluruh operasi basis data, validasi berkas, perhitungan analitik, dan autentikasi berjalan pada lapisan server (*server-side authoritative*). Klien peramban web (*browser*) tidak pernah melakukan kueri langsung ke Supabase SDK publik.

### Komponen Utama:
- **Framework**: Next.js 16 App Router (Node.js runtime server-side).
- **Klien Basis Data**:
  - `createAdminClient()`: Klien server dengan `SUPABASE_SERVICE_ROLE_KEY` untuk operasi mutasi proyeksi dan RPC berhak akses tinggi.
  - `createClient()`: Klien server terotentikasi berdasarkan token sesi pengguna.
- **Sistem Sesi & Autentikasi**:
  - Menggunakan cookie HTTP-Only, `SameSite=Lax`, dan `Secure` pada lingkungan produksi.
  - Sesi diperiksa secara ketat melalui middleware dan helper `requireSession()`.
- **Role-Based Access Control (RBAC)**:
  - Profil CCR diverifikasi melalui helper `getCcrProfile()`.
  - Hak akses:
    - `canUseCcr`: Hak akses membaca dashboard dan data penagihan.
    - `canManage`: Hak akses manajerial (level `MANAGEMENT`), termasuk penetapan/perubahan PIC dan evaluasi alert overdue.
    - `canUpload`: Hak akses operasional staf (level `STAFF`), termasuk mengunggah dan menghapus dokumen mandiri, serta mencatat, menyunting, dan menghapus log progres follow-up penagihan.
  - **Pemisahan Peran Tegas pada Overdue Alert**: Role `MANAGEMENT` dibatasi hanya berhak menetapkan dan mengubah PIC; Management secara ketat diblokir dari membuat log follow-up baru, menyunting log lama, maupun menghapus log progres (seluruh aksi tersebut dilindungi oleh verifikasi backend yang mengembalikan status `403 Forbidden`).
- **Proteksi Mutasi**: Seluruh endpoint mutasi (`POST`, `PATCH`, `DELETE`) melakukan verifikasi header `Origin` untuk mencegah serangan Cross-Site Request Forgery (CSRF).

---

## 2. Konfigurasi Lingkungan (Environment Variables)

Variabel lingkungan berikut wajib dikonfigurasi pada server (lihat file referensi `.env.example`):

```bash
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=ey...
SUPABASE_SERVICE_ROLE_KEY=ey...
```

*Catatan Keamanan: `SUPABASE_SERVICE_ROLE_KEY` bersifat rahasia dan tidak boleh diekspos ke lingkungan klien peramban.*

### Konfigurasi Template Email Supabase Auth:
Pada dashboard Supabase Auth -> Email Templates -> Confirm Signup, tautan tombol konfirmasi harus dikonfigurasi sebagai berikut:
```html
{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup
```
Hal ini memungkinkan callback server di `/api/auth/callback` memverifikasi token pendaftaran tanpa bergantung pada fragment URL sisi peramban.

---

## 3. Skema Basis Data: Inventori 10 Tabel Aktif `c1_`

Setelah pembersihan basis data (*dead tables cleanup* per 9 November 2026), skema operasional modul C1 terdiri dari **tepat 10 tabel aktif**. Seluruh tabel non-`c1_` (seperti `auth.*`, `a1_*`, `b1_*`, dll) tetap terjaga utuh.

| No | Nama Tabel | Deskripsi & Peruntukan |
| --- | --- | --- |
| 1 | `c1_document_uploads` | Ledger utama pencatatan berkas yang diunggah (`COMPANY_SALES_REPORT` / `OUTSTANDING_REPORT`) beserta status validasi (`uploaded`, `validated`, `rejected`, `processing`). |
| 2 | `c1_company_sales_staging_rows` | Baris data penjualan tervalidasi yang memuat omset pendapatan (*revenue*) dan rincian biaya operasional riil. |
| 3 | `c1_outstanding_staging_rows` | Baris data piutang tagihan tervalidasi yang memuat nomor invoice, nominal tagihan, dan tanggal jatuh tempo. |
| 4 | `c1_customer` | Master entitas customer serta profil customer baru hasil ingestion berkas upload (`source_type = 'UPLOAD'`). |
| 5 | `c1_document_validation_errors` | Catatan galat validasi baris per baris untuk berkas yang ditolak atau memiliki peringatan. |
| 6 | `c1_document_deletion_audit` | Catatan audit permanen untuk rekaman berkas yang telah dihapus oleh staf. |
| 7 | `c1_macro_metric` | Tabel ringkasan bulanan yang menyimpan total Revenue, Cost, Sales Profit, dan Total Outstanding untuk Sales Overview. |
| 8 | `c1_overdue_alert` | Tabel proyeksi tagihan yang sedang mengalami keterlambatan jatuh tempo aktif. |
| 9 | `c1_assignment` | Buku besar kronologis penugasan staf PIC, pembaruan status tindak lanjut, komitmen janji bayar, dan nominal pembayaran. |
| 10 | `c1_payment_transactions` | Catatan transaksi pembayaran riil customer (termasuk auto-settlement dari modul penagihan). |

### ⚠️ Tabel Mati yang Telah Dihapus (*Dropped Dead Tables*):
1. `c1_mid_feed` – Feeder eskalasi eksternal lawas (dihapus).
2. `c1_customer_monthly_metrics` – Pra-agregasi analitik usang (dihapus, digantikan oleh dynamic RPC).
3. `c1_invoice_detail` – Rincian invoice usang (dihapus, digantikan oleh staging dan payment transactions).
4. `c1_export_file` – Antrean unduhan ekspor lawas (dihapus, digantikan oleh client-side streaming export).
5. `c1_export_request` – Antrean permintaan ekspor lawas (dihapus).

---

## 4. Fungsi & Stored Procedure Basis Data Authoritative

### 1. `c1_refresh_overdue_alerts(p_evaluation_date date)`
- **Tujuan**: Menghitung ulang proyeksi tagihan jatuh tempo secara komprehensif berdasarkan data outstanding tervalidasi pada tanggal evaluasi.
- **Logika Bisnis**:
  - Menghitung `days_overdue = p_evaluation_date - due_date`.
  - Mengabaikan tagihan yang belum jatuh tempo (`days_overdue <= 0`).
  - Mengabaikan tagihan yang sudah lunas atau memiliki transaksi `COMPLETED`.
  - Mengklasifikasikan status resiko ke format Title Case: `Watchlist` (1-30 hari), `Medium Risk` (31-60 hari), `High Risk` (> 60 hari).
  - Melakukan sinkronisasi ke tabel `c1_overdue_alert`.

### 2. `c1_get_customer_analytics(p_start_date date, p_end_date date, p_search text, p_branch text, p_limit int, p_offset int)`
- **Tujuan**: Mengembalikan ringkasan performa finansial seluruh customer aktif secara dinamis (mendukung 917+ customer).
- **Logika Bisnis**:
  - Menggabungkan data penjualan dari `c1_company_sales_staging_rows` dan data tagihan dari `c1_outstanding_staging_rows`.
  - Melakukan deduplikasi nama entitas kanonikal dan pembersihan nomor MAWB (misal: `"Perusahaan A 17278941"` dipetakan ke `"Perusahaan A"`).
  - Menghitung metrik finansial: `Sales Profit`, `Margin %`, `Total Outstanding`, dan `Days Sales Outstanding (DSO)`.
  - Menghitung arah siklus pembayaran (*payment trend*) multi-bulan secara dinamis dengan rentang waktu dinamis yang mencakup pembayaran bulan berjalan.

### 3. `c1_delete_uploaded_document(p_document_id uuid, p_deleted_by uuid, p_reason text)`
- **Tujuan**: Menghapus dokumen mandiri secara atomik (*transaksional*).
- **Logika Bisnis**:
  - Menghapus baris pada staging (`c1_company_sales_staging_rows` / `c1_outstanding_staging_rows`).
  - Memanggil `c1_cleanup_unreferenced_upload_customers()` untuk membersihkan customer yatim hasil upload berkas tersebut.
  - Menghitung ulang metrik makro bulanan (`c1_macro_metric`) dan mengevaluasi ulang alert overdue.
  - Mencatat rekam jejak penghapusan ke `c1_document_deletion_audit`.

---

## 5. Katalog Route Handler API & Matriks Otorisasi

### A. Modul Akun & Autentikasi
- `POST /api/auth/register`: Mendaftarkan akun CCR baru dengan validasi domain email perusahaan dan kompleksitas kata sandi.
- `POST /api/auth/login`: Autentikasi pengguna, menerbitkan sesi cookie secure HTTP-Only.
- `POST /api/auth/logout`: Menghapus sesi otentikasi server.
- `GET /api/v1/account/me`: Mengambil profil akun, nama lengkap, role (`MANAGEMENT` atau `STAFF`), dan izin fitur pengguna saat ini.

### B. Modul Dokumen Mandiri (Document Ingestion)
- `POST /api/v1/documents/upload`: Menerima berkas spreadsheet (`.xlsx`, `.xls`) atau PDF teks, menjalankan validasi preflight, dan menyisipkan metadata dokumen.
- `GET /api/v1/uploaded-documents`: Mengambil daftar dokumen yang diunggah dengan filter tipe, status, dan pagination.
- `GET /api/v1/documents/[id]/preview`: Mengambil sampel baris staging dari dokumen tervalidasi.
- `GET /api/v1/documents/[id]/validation`: Mengambil rincian galat baris per baris untuk dokumen yang ditolak.
- `GET /api/v1/documents/[id]/download`: Menghasilkan signed URL unduhan berkas asli dari Storage.
- `DELETE /api/v1/documents/[id]`: Menghapus dokumen, menghapus baris staging, membersihkan customer yatim, dan rollback metrik. *(Khusus Staff)*.

### C. Modul Analitik Makro & Customer Analytics
- `GET /api/v1/analytics/macro`: Mengambil kartu metrik ringkasan eksekutif dan deret waktu bulanan zero-filled berdasarkan rentang periode `start_period` dan `end_period`.
- `GET /api/v1/customers/analytics`: Memanggil RPC `c1_get_customer_analytics` dengan parameter pencarian, filter cabang, sorting, dan rentang tanggal.
- `GET /api/v1/customers/[customerId]/analytics`: Mengambil rincian analitik profil customer tertentu. Dilengkapi cache-busting `refresh=${Date.now()}` dan `Cache-Control: no-cache`.
- `GET /api/v1/customers/[customerId]/invoices`: Mengambil rincian invoice dan status pelunasan riil untuk customer tertentu.
- `GET /api/v1/customers/[customerId]/payments`: **[BARU]** Mengambil daftar transaksi pembayaran tervalidasi riil dari `c1_payment_transactions` yang dipetakan ke keluarga customer kanonikal, diurutkan dari yang terbaru (`created_at DESC`). Digunakan oleh modal dialog *Recent Payments* pada kartu Tren Pembayaran.

### D. Modul Overdue Alert & Tindak Lanjut Penagihan
- `GET /api/v1/overdue-alerts`: Mengambil daftar tagihan tertunggak aktif, KPI summary, dan filter operasional.
- `POST /api/v1/overdue-alerts`: Menjalankan aksi manajemen (`EVALUATE` untuk memicu evaluasi ulang, `ASSIGN_PIC` untuk menetapkan staf penanggung jawab). *(Khusus Management)*.
- `GET /api/v1/overdue/staff`: Mengambil daftar opsi staf CCR aktif untuk penugasan PIC.
- `POST /api/v1/overdue/evaluate`: Endpoint evaluasi ulang alert overdue. *(Khusus Management)*.
- `POST /api/v1/overdue/[invoiceId]/assign`: Menetapkan atau mengalihkan staf PIC penagihan untuk invoice tertentu. *(Khusus Management)*.
- `GET /api/v1/overdue/[invoiceId]/history`: Mengambil seluruh riwayat kronologis follow-up penagihan untuk invoice tertentu. *(Staff & Management)*.
- `POST /api/v1/overdue/[invoiceId]/progress`: Menambahkan catatan progres tindak lanjut baru. **Khusus Staff**. Jika diakses oleh Management, server menolak dengan respons `403 Forbidden`. Jika status diset `COMPLETED`, sistem otomatis memicu alur settlement.
- `PATCH /api/v1/overdue/[invoiceId]/progress`: Menyunting entri progres follow-up terdahulu. **Khusus Staff**. Mengembalikan respons `403 Forbidden` bagi role Management.
- `DELETE /api/v1/overdue/[invoiceId]/progress`: Menghapus entri follow-up terdahulu. **Khusus Staff**. Mengembalikan respons `403 Forbidden` bagi role Management. Jika entri yang dihapus berstatus `COMPLETED`, sistem otomatis membalikkan transaksi pelunasan.

---

## 6. Mekanisme Pelunasan (Settlement Flow) & Pembalikan Otomatis (Reversal)

### Alur Pelunasan Tagihan (`recordSettlementPaymentInSupabase`):
1. Ketika staf menetapkan status follow-up menjadi `COMPLETED`:
2. Sistem mencari informasi tagihan dan nominal outstanding dari `c1_outstanding_staging_rows`.
3. Menghubungkan ID customer kanonikal yang valid dari `c1_customer` via `resolveCanonicalCustomer(targetCustomerId)`.
4. Menyisipkan rekaman pembayaran pada tabel `c1_payment_transactions` dengan referensi unik `SETTLE-{assignmentId}`.
5. Menghapus invoice terkait dari tabel pantauan `c1_overdue_alert`.
6. Tagihan seketika berpindah status menjadi `PAID` di modul Customer Analytics dan transaksi pembayaran langsung tampil pada grafik Tren Pembayaran serta modal *Recent Payments*.

### Alur Pembalikan Pelunasan Otomatis (`reverseSettlementPaymentInSupabase`):
1. Jika entri follow-up yang berstatus `COMPLETED` dihapus via `DELETE` atau statusnya diubah menjadi status lain via `PATCH` oleh staf:
2. Sistem menghapus transaksi pelunasan terkait dari `c1_payment_transactions` berdasarkan nomor referensi `SETTLE-{assignmentId}`.
3. Sistem memeriksa apakah masih ada entri `COMPLETED` lain untuk invoice tersebut.
4. Jika tidak ada, sistem menjalankan `evaluateOverdueAlertsInSupabase()` sehingga invoice secara aman dikembalikan ke daftar pantauan alert overdue.

### Pelestarian Riwayat Penugasan (Foreign Key Decoupling):
Batasan foreign key cascade `c1_assignment_invoice_id_fkey` telah dilepas secara resmi pada migrasi `20261109140000_preserve_assignment_history_on_settlement.sql`. Seluruh riwayat log di `c1_assignment` tetap tersimpan utuh dan dapat diaudit kapan saja meskipun invoice telah lunas dan dikeluarkan dari `c1_overdue_alert`.

---

## 7. Arsitektur Refresh Data Tanpa Galat 403

Pada versi sebelumnya, tombol "Refresh" pada halaman Overdue Alert terikat langsung dengan fungsi `handleEvaluate` (`POST /api/v1/overdue/evaluate`), yang membutuhkan otorisasi manajer (`canManage`). Hal ini menyebabkan staf penagihan mengalami error notifikasi `403 Forbidden`.

Sistem kini menerapkan arsitektur refresh terdekupel:
1. **Reload Data Tabel**: Memanggil `loadOverdueData()` untuk memuat ulang daftar tagihan tertunggak dari basis data.
2. **Reload Opsi Staf**: Memanggil `fetchStaffOptions()` dari `/api/v1/overdue/staff`.
3. **Reload Riwayat Aktif**: Memanggil `fetchAssignmentHistory()` untuk invoice yang sedang aktif.
4. **Evaluasi Non-Blocking**: Panggilan ke `/api/v1/overdue/evaluate` hanya dieksekusi jika pengguna terkonfirmasi memiliki role `MANAGEMENT` tanpa memblokir atau menampilkan galat pada pengguna level `STAFF`.
5. **Cache-Busting Sistemik**: Seluruh permintaan pemuatan ulang menyertakan parameter `refresh=${Date.now()}` dan header `{ "Cache-Control": "no-cache" }`.

---

## 8. Arsitektur Ekspor Multi-Format Langsung (Client-Side)

Sistem mengadopsi pendekatan **Client-Side Direct Streaming Generator** yang memproses data tabel langsung di memori peramban menjadi Blob tanpa membebani penyimpanan server:
- **Excel (.xlsx)**: Menggunakan library `exceljs` untuk menghasilkan file spreadsheet terformat dengan header korporat, borders, dan pemformatan mata uang Rupiah.
- **PDF (.pdf)**: Menggunakan library `jspdf` dan `jspdf-autotable` untuk menghasilkan laporan eksekutif landscape dengan tabel multi-halaman rapi.
- **CSV (.csv)**: Komposisi teks RFC 4180 dengan encoding UTF-8.
- **Pembersihan Wadah Ikon Header**: Seluruh modal dialog ekspor telah dibersihkan dari wadah kotak badge ikon dekoratif, menghasilkan tata letak judul yang rata, modern, dan rapi.
- **Pembersihan Fitur Tidak Terpakai**: Modul lawas yang tidak digunakan (seperti Surat Peringatan / Warning Letter generator, Statement of Account, MID feed escalation, dan server export queue) telah dibersihkan seutuhnya dari codebase dan API routes tanpa mempengaruhi fungsionalitas modul aktif lainnya.

---

## 9. Jaminan Kualitas & Pengujian Otomatis

Seluruh logika backend dilindungi oleh rangkaian pengujian otomatis terisolasi menggunakan mesin PostgreSQL in-memory (`@electric-sql/pglite`):
- **Menjalankan Pengujian**:
  ```powershell
  pnpm test
  ```
  *Mencakup **56 pengujian otomatis (100% lulus / green)** yang menguji seluruh RPC analitik, parser dokumen, deduplikasi customer, pelunasan pembayaran, reversal log, pembersihan tabel mati, dan restriksi role Management.*
- **Pengecekan Tipe Data**:
  ```powershell
  pnpm run typecheck
  ```
  *Memastikan kepatuhan TypeScript dengan 0 error kompilasi.*
- **Pengecekan Gaya Kode**:
  ```powershell
  pnpm run lint
  ```
  *Memastikan kepatuhan ESLint dengan 0 error.*
- **Kompilasi Produksi**:
  ```powershell
  pnpm run build
  ```
  *Memastikan 39/39 rute dan halaman berhasil dikompilasi secara optimal.*

