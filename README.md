<div align="center">

# Andima-CCR (Customer Credit Risk Management System)

**Sistem Manajemen Risiko Kredit Pelanggan, Validasi Dokumen Keuangan, dan Pemantauan Piutang Terintegrasi untuk PT Andima Transportindo**

*Order-to-Cash Analytics · Validasi Dokumen C1 · Pemantauan Overdue & Eskalasi MID*

[![Next.js](https://img.shields.io/badge/Next.js-16.3.5-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.2.8-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Prisma](https://img.shields.io/badge/Prisma-6.19.3-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io)
[![Neon](https://img.shields.io/badge/Neon_Postgres-Serverless-00E599?logo=postgresql&logoColor=black)](https://neon.tech)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20.9.0-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)

</div>

---

## Daftar Isi

- [Tentang Sistem CCR](#tentang-sistem-ccr)
- [Fitur Utama](#fitur-utama)
- [Tech Stack & Versi Software](#tech-stack--versi-software)
- [Struktur Direktori](#struktur-direktori)
- [Skema Database & Arsitektur Hybrid](#skema-database--arsitektur-hybrid)
- [Panduan Instalasi, Migrasi & Pengembangan Lokal](#panduan-instalasi-migrasi--pengembangan-lokal)
- [Menjalankan Aplikasi & Verifikasi](#menjalankan-aplikasi--verifikasi)
- [Integrasi API MID](#integrasi-api-mid)
- [Referensi Dokumentasi Tambahan](#referensi-dokumentasi-tambahan)

---

## Tentang Sistem CCR

**Andima-CCR** (Modul C1 pada repository `Andima-POS`) adalah aplikasi web berbasis **Next.js App Router** untuk mengelola siklus *order-to-cash* dan pengendalian piutang (**Customer Credit Risk**) di **PT Andima Transportindo**. Sistem ini menghubungkan proses pengunggahan dan validasi laporan penjualan (*Company Sales Report*) serta laporan piutang (*Outstanding Report*) dengan analitik makro penjualan, profil kredit tiap pelanggan, tindak lanjut faktur jatuh tempo, hingga eskalasi isu ke **MID (Management Information Dashboard)**.

---

## Fitur Utama

### 1. Sales Overview & Ekspor Laporan Eksekutif
- **Grafik Sales & Cost Performance Trend** penuh lebar (`380px` tinggi tetap) yang menampilkan tren bulanan *Revenue*, *Cost*, dan *Outstanding* berdasarkan data tervalidasi.
- **4 Kartu Metrik Makro** di bawah grafik: **Revenue**, **Cost**, **Profit** (`Revenue - Cost`), dan **Outstanding**, lengkap dengan filter rentang bulan kustom dan filter cepat.
- **Panel Dokumen Terbaru**: Menampilkan 5 berkas unggahan terbaru beserta pratinjau validasi dan tautan langsung ke file asli.
- **Ekspor Laporan (`SalesOverviewExportModal`)**: Mendukung ekspor **PDF** (`jspdf`), **Excel** (`exceljs`), dan **CSV** yang dimuat secara dinamis (*lazy-load*) saat tombol ekspor digunakan.

### 2. Upload Documents & Validasi Otomatis
- Mendukung unggah berkas **`.xlsx`**, **`.xls`**, dan **`.pdf`** (maksimal `5 MB`) untuk tipe **Company Sales Report** dan **Outstanding Report Data**.
- **Alur 2 Tahap (Preflight & Finalize)**: Berkas diparsing dan divalidasi terlebih dahulu sebelum disimpan permanen ke **Neon Postgres** dan **Neon Object Storage** (`c1-document-uploads`).
- Dokumen yang gagal validasi tetap tercatat dengan status `rejected` beserta rincian baris error tanpa menyimpan file asli ke storage, sedangkan dokumen terhapus yang gagal dibersihkan di storage masuk ke antrean *Pending Storage Cleanup* untuk dicoba ulang.

### 3. Customer Analytics & Customer Analysis Breakdown
- Agregasi portofolio pelanggan unik dari data C1 tervalidasi dengan fitur pencarian, pengurutan (*sorting*), dan paginasi dinamis.
- **Halaman Breakdown (`/customer-analytics/[customerId]`)**:
  - Tabel **Customer Invoices** (7 kolom) dengan pencarian kode/faktur dan modal detail kode (`CustomerCodeDetailModal`) serta detail faktur (`InvoiceDetailModal`).
  - **5 Kartu Metrik Pelanggan** (*Total Revenue*, *Total Cost*, *Sales Profit*, *Overdue Invoices*, dan *Payment Cycle / DSO*).
  - **Payment Trend Chart** (`recharts`) beserta riwayat pembayaran terkini dan pencatatan pembayaran parsial/pelunasan.

### 4. Overdue Alert & Follow-up Logs
- Pemantauan faktur jatuh tempo (`> 0` hari atau filter `> 30` hari) dengan 4 kartu KPI, filter *Aging Bucket* (`1 - 30 Days`, `31 - 60 Days`, `> 60 Days`), dan filter tingkat risiko (`High Risk`, `Medium Risk`, `Watchlist`).
- **Preview Modal (`OverdueInvoicePreviewModal`)**: Ringkasan nilai tunggakan, tombol cepat *Chat WhatsApp* / *Email*, serta riwayat aktivitas tindak lanjut.
- **Add & Edit Follow-up Log (`/overdue-alert/[invoiceId]/create` & `/edit`)**: Pencatatan progres penagihan (*In Progress*, *Promise to Pay*, *Completed*), kanal kontak (*Direct Visit*, *Chat*, *Online Meeting*), unggah bukti pembayaran, dan sinkronisasi otomatis ke tabel eskalasi MID.

### 5. Responsivitas Multi-Layar, Bilingual (EN/ID), & Performa
- Tata letak responsif mulai dari **mobile (`360px+`)**, **tablet (`768px+`)**, **laptop (`1220px`)**, **desktop (`1480px`)**, hingga **TV / ultrawide (`2160px`)**.
- Dukungan penuh bahasa **English (EN)** dan **Indonesia (ID)** melalui `LanguageContext`.
- Optimasi LCP melalui *code-splitting* `jsPDF`/`ExcelJS`, `next/dynamic` untuk seluruh modal dan sub-chart berat, *skeleton screen* yang selaras dengan tata letak halaman aktual, serta `optimizePackageImports` untuk `lucide-react` dan `recharts`.

---

## Tech Stack & Versi Software

### Kebutuhan Versi Software (Runtime & Environment)

| Software | Versi Minimum / Disarankan | Keterangan |
| :--- | :--- | :--- |
| **Node.js** | `>= 20.9.0` (disarankan LTS `20.x` atau `22.x`) | Ditetapkan pada `engines.node` di `package.json` |
| **pnpm** | `10.12.4` (atau `npm` bawaan Node.js) | Package manager utama (`packageManager: pnpm@10.12.4`) |
| **PostgreSQL** | Neon Serverless Postgres (PG 16+) | Database utama subsistem C1 + `gen_random_uuid()` |
| **Object Storage** | Neon Object Storage (S3-compatible) | Penyimpanan berkas privat `c1-document-uploads` |
| **Supabase** | Hosted Supabase Project | Isolasi tabel modul non-C1 (`a1_*`, `b1_*`, `b2_*`, `d1_*` sampai `d4_*`) |

### Dependencies Utama (`package.json`)

| Kategori | Paket | Versi di `package.json` | Fungsi |
| :--- | :--- | :--- | :--- |
| Framework | `next` | `16.3.5` | Full-stack React App Router & API Route Handlers |
| Core UI | `react` / `react-dom` | `19.2.8` | Antarmuka pengguna & rendering komponen |
| Bahasa | `typescript` | `^5` | Type-checking statis (`tsconfig.json`) |
| Styling | `tailwindcss` / `@tailwindcss/postcss` | `^4` | Utility-first CSS v4 |
| Ikon & Grafik | `lucide-react` / `recharts` | `^1.47.0` / `^3.10.1` | Ikon vektor & visualisasi grafik area interaktif |
| Notifikasi UI | `sweetalert2` | `^11.26.26` | Modal konfirmasi & toast notification (`lib/swal.ts`) |
| Ekspor Laporan | `jspdf` / `exceljs` | `^4.2.1` / `^4.4.0` | Generator laporan PDF & Excel (dimuat secara dinamis) |
| Parsing Dokumen | `xlsx` / `pdfjs-dist` | `^0.18.5` / `^6.3.289` | Ekstraksi & validasi spreadsheet serta PDF |
| Database & ORM | `prisma` / `@prisma/client` | `6.19.3` | Schema management & query builder Neon Postgres |
| Driver & Testing DB | `pg` / `@electric-sql/pglite` | `^8.23.1` / `^0.5.8` | Koneksi Postgres & database in-memory untuk test suite |
| Neon Storage SDK | `files-sdk`, `@neon/config`, `@neon/env` | `^3.2.1`, `^1.14.8`, `^2.1.11` | Konfigurasi & akses S3 Neon Object Storage |
| AWS S3 SDK | `@aws-sdk/client-s3`, `s3-presigned-post`, `s3-request-presigner` | `^3.1181.0` | Operasi unggah, unduh, & presigned URL S3 |
| Integrasi Non-C1 | `@supabase/supabase-js` / `@supabase/ssr` | `^2.109.0` / `^0.12.7` | Koneksi ke proyek Supabase untuk tabel master/akun |
| Auth & Security | `jose` / `bcryptjs` | `^6.2.18` / `^3.0.3` | Session JWT (`HS256`) & hashing password |
| Linting | `eslint` / `eslint-config-next` | `^9` / `16.3.5` | Aturan kualitas kode Next.js |

---

## Struktur Direktori

```text
Andima-POS/
├── app/                                       # Next.js App Router (Halaman & API Route Handlers)
│   ├── api/
│   │   ├── auth/                              # login, logout, register, forgot-password
│   │   └── v1/
│   │       ├── account/me/                    # Profil pengguna aktif
│   │       ├── analytics/macro/               # Data makro Sales Overview & export
│   │       ├── customers/                     # Daftar analitik pelanggan, detail, invoice, & pembayaran
│   │       ├── documents/                     # Upload, preflight preview, download, delete, cleanup
│   │       ├── overdue/                       # Daftar overdue, evaluasi, assign PIC, & progress log
│   │       ├── mid/                           # Endpoint read-only MID (escalations, macro, trend, overdue)
│   │       └── integrations/mid/              # Alias kompatibilitas /api/v1/integrations/mid/*
│   ├── sales-overview/                        # Halaman Sales Overview + loading.tsx
│   ├── uploaded-documents/                    # Halaman Upload Documents + loading.tsx
│   ├── customer-analytics/                    # Daftar Customer Analytics & detail [customerId]
│   ├── overdue-alert/                         # Monitoring Overdue Alert & form create/edit [invoiceId]
│   ├── login/, register/, forgot-password/    # Halaman autentikasi pengguna
│   ├── globals.css                            # Konfigurasi Tailwind CSS v4 & token font
│   └── layout.tsx                             # Root layout (Poppins, Inter, AppShell)
├── components/                                # Komponen UI & modul fitur
│   ├── Sales Overview/                        # SalesOverview, chart, DocumentsPanel, SalesOverviewExportModal
│   ├── UploadForm/                            # Wizard unggah & pratinjau validasi dokumen
│   ├── skeletons/                             # FullContentSkeletons.tsx untuk seluruh halaman & modal
│   ├── landing/                               # Halaman landing utama & tombol logout
│   ├── ui/                                    # Primitif UI (card, chart, Skeleton)
│   ├── appshell.tsx, sidebar.tsx, Header.tsx  # Shell navigasi responsif & sidebar drawer
│   ├── CustomerAnalyticsDetail.tsx            # Breakdown pelanggan + modal kode/faktur + tren bayar
│   ├── OverdueAlertView.tsx                   # Tabel monitoring overdue + OverdueInvoicePreviewModal
│   ├── OverdueInvoiceCreateView.tsx           # Form tambah log tindak lanjut
│   ├── OverdueInvoiceEditView.tsx             # Riwayat & edit/hapus log tindak lanjut
│   ├── FollowUpFormSkeleton.tsx               # Skeleton untuk halaman Add (create) dan Edit (edit)
│   └── OverdueInvoicePreviewSkeleton.tsx      # Skeleton modal pratinjau overdue
├── lib/                                       # Logika bisnis, helper HTTP, i18n, & koneksi DB
│   ├── i18n/                                  # Kamus EN/ID (en.ts, id.ts, LanguageContext.tsx)
│   ├── server/                                # auth, authorization, neonStorage, midSalesOverviewApi, dll.
│   ├── prisma.ts                              # Singleton PrismaClient + normalizer pooler Neon
│   ├── supabase.ts, supabaseApi.ts            # Adapter akses data & master non-C1
│   ├── supabaseMidApi.ts                      # Layanan baca eskalasi & overdue+logs untuk MID
│   ├── supabaseOverdueApi.ts                  # Layanan evaluasi, penugasan, & follow-up overdue
│   └── swal.ts                                # Wrapper SweetAlert2 selaras Design System
├── prisma/
│   └── schema.prisma                          # Skema Prisma v6 (Neon PostgreSQL + 11 model aktif C1)
├── scripts/                                   # Skrip operasional database & benchmark
│   ├── deploy-neon-c1-routines.mjs            # Deploy 11 PL/pgSQL routines & UUID defaults ke Neon
│   ├── seed-c1-data.mjs                       # Seeder idempoten subsistem C1
│   ├── migrate-c1-supabase-to-neon.mjs        # Migrasi data & file historis Supabase ke Neon
│   └── test-neon-storage.mjs                  # Verifikasi bucket Neon Object Storage
├── tests/                                     # Automated tests (node --test)
├── neon.ts                                    # Konfigurasi Neon Object Storage (bucket & branch policy)
├── next.config.ts                             # Konfigurasi Next.js (optimizePackageImports)
├── package.json                               # Daftar dependensi & skrip npm/pnpm
├── DATABASE_SCHEMA_REFERENCE.md               # Referensi detail 12 tabel C1, ERD, & 11 stored routines
└── DATABASE_MIGRATION_AND_SEEDING_GUIDE.md    # Runbook migrasi, seeding, & troubleshooting
```

---

## Skema Database & Arsitektur Hybrid

Sistem ini memisahkan penyimpanan data transaksi **C1** di **Neon Serverless Postgres** dan data master/akun **Non-C1** di **Supabase**.

### 1. Daftar Model Aktif Subsistem C1 (`prisma/schema.prisma`)

| Nama Tabel / Model | Fungsi Utama | Relasi & Indeks Penting |
| :--- | :--- | :--- |
| `c1_document_uploads` | Metadata berkas unggahan (`.xlsx`, `.xls`, `.pdf`), status validasi, jumlah baris, dan key object storage | Indeks pada `validation_status`, `document_type`, `uploaded_at` |
| `c1_document_validation_errors` | Rincian kesalahan parsing/validasi per baris dan kolom dokumen | Relasi `ON DELETE CASCADE` ke `c1_document_uploads` |
| `c1_company_sales_staging_rows` | Baris data tervalidasi dari *Company Sales Report* (`revenue`, `cost`, `sales_profit`, periode) | Relasi `ON DELETE CASCADE` ke `c1_document_uploads` |
| `c1_outstanding_staging_rows` | Baris piutang tervalidasi dari *Outstanding Report* (nomor faktur, jatuh tempo, nilai tagihan, status) | Relasi `ON DELETE CASCADE` ke `c1_document_uploads` |
| `c1_overdue_alert` | Proyeksi faktur menunggak hasil evaluasi (`days_overdue`, `overdue_alert`, `alert_status`) | Unik pada `invoice_id` |
| `c1_assignment` | Riwayat penugasan PIC penagihan pada faktur overdue | Indeks pada `invoice_id` dan `assigned_to` |
| `c1_follow_up_logs` | Log tindak lanjut penagihan (status, metode kontak, `promise_date`, nominal bayar, lampiran) | Indeks pada `invoice_id` dan `assigned_at` |
| `c1_mid_escalations` | Proyeksi isu eskalasi overdue untuk dibaca langsung oleh sistem MID | Unik pada `invoice_id`, ter-sync otomatis dari follow-up |
| `c1_payment_transactions` | Catatan transaksi pembayaran parsial maupun pelunasan faktur | Terkait ke `invoice_number` dan `upload_id` |
| `c1_document_deletion_audit` | Jejak audit penghapusan dokumen dan status pembersihan file di Neon Object Storage | Indeks pada `storage_cleanup_status` |
| `c1_macro_metric` | Ringkasan metrik makro per periode dan cabang (jika digunakan agregasi historis) | Indeks pada `period_month` |

### 2. Stored Routines PL/pgSQL (11 Fungsi di Neon)
Dideploy melalui `scripts/deploy-neon-c1-routines.mjs`:
- **Resolusi Pelanggan:** `c1_clean_company_name`, `c1_normalize_company_name`, `c1_resolve_uploaded_customers`, `c1_cleanup_unreferenced_upload_customers`
- **Operasional Overdue & MID:** `c1_refresh_overdue_alerts`, `c1_sync_overdue_to_mid_escalations`, `c1_record_payment`
- **Analitik & Manajemen Dokumen:** `c1_get_sales_overview_analytics`, `c1_get_customer_analytics`, `c1_list_managed_documents`, `c1_delete_uploaded_document`

### 3. Object Storage & Isolasi Non-C1
- **Neon Object Storage:** Seluruh file biner unggahan dan lampiran tindak lanjut disimpan di bucket privat **`c1-document-uploads`** yang dikonfigurasi pada `neon.ts` dan diakses melalui `lib/server/neonStorage.ts`.
- **Supabase Non-C1:** Tabel `a1_customers`, `b1_*`, `b2_register`, dan `d1_*` sampai `d4_*` tetap berada di Supabase dan tidak diubah oleh migrasi skema C1.

---

## Panduan Instalasi, Migrasi & Pengembangan Lokal

### 1. Clone & Instal Dependensi

```bash
git clone https://github.com/PISD-X-ANDIMA/Andima-CCR.git
cd Andima-POS

# Disarankan menggunakan pnpm (sesuai packageManager di package.json)
pnpm install

# Atau menggunakan npm
npm install
```

Perintah instalasi akan otomatis menjalankan skrip `postinstall` (`prisma generate`) untuk membentuk **Prisma Client** dari `prisma/schema.prisma`.

### 2. Konfigurasi Environment Variables (`.env`)

Buat file `.env` pada root proyek (pastikan tidak pernah di-commit ke Git). Skrip database di `package.json` membaca file `.env` secara eksplisit melalui flag `--env-file=.env`.

| Variabel | Wajib | Deskripsi |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Connection string pooler Neon Postgres (`-pooler`) untuk runtime Prisma Client |
| `DIRECT_URL` | Ya | Direct connection string non-pooler Neon Postgres untuk DDL dan `prisma db push` |
| `AWS_ACCESS_KEY_ID` | Ya | Access Key ID S3-compatible untuk Neon Object Storage |
| `AWS_SECRET_ACCESS_KEY` | Ya | Secret Access Key S3-compatible untuk Neon Object Storage |
| `AWS_ENDPOINT_URL_S3` | Ya | Endpoint S3 Neon Object Storage (`https://<project-id>.storage.<region>.neon.tech`) |
| `AWS_REGION` | Ya | Region bucket Neon Object Storage (misalnya `aws-ap-southeast-1`) |
| `JWT_SECRET` | Ya | Secret acak minimal 32 karakter untuk signing session cookie JWT (`HS256`) |
| `SUPABASE_URL` | Ya | URL proyek Supabase untuk koneksi server-side modul non-C1 |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Service role key server-side Supabase |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL publik proyek Supabase untuk client browser |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Anon/public key Supabase untuk akses client browser |

Jika memakai **Neon CLI** untuk membuat bucket storage dari terminal:

```bash
npm install -g neon@latest
neon config add bucket c1-document-uploads
neon deploy
```

### 3. Prosedur Migrasi Skema & Seeding Database

Jalankan langkah berikut secara berurutan pada database Neon baru atau setelah menarik perubahan skema:

1. **Sinkronkan Skema Prisma ke Neon Postgres:**
   ```bash
   pnpm run db:push
   ```
   Perintah ini menjalankan `prisma db push` menggunakan `DIRECT_URL` untuk membuat atau memperbarui seluruh tabel, kolom, indeks, dan relasi di `prisma/schema.prisma` tanpa menghapus data yang ada.

2. **Deploy Stored Procedures, Functions & UUID Defaults:**
   ```bash
   pnpm run db:routines
   ```
   Menjalankan `scripts/deploy-neon-c1-routines.mjs` untuk memasang `DEFAULT gen_random_uuid()` pada seluruh primary key UUID C1 serta mendeploy ke-11 fungsi PL/pgSQL ke Neon.

3. **(Opsional) Migrasi Data Historis dari Supabase ke Neon:**
   ```bash
   pnpm run db:migrate-c1
   ```
   Menjalankan `scripts/migrate-c1-supabase-to-neon.mjs` untuk memindahkan catatan tabel C1 dan file biner dari bucket Supabase ke Neon Object Storage `c1-document-uploads`.

4. **Jalankan Seeder Idempoten:**
   ```bash
   pnpm run db:seed
   ```
   Menjalankan `scripts/seed-c1-data.mjs` untuk mengisi data contoh awal secara idempoten (*upsert* aman dijalankan berulang kali).

5. **Prosedur Saat Mengubah `prisma/schema.prisma`:**
   - Ubah definisi model di `prisma/schema.prisma`.
   - Sinkronkan skema dengan `pnpm run db:push` lalu regenerasi client dengan `npx prisma generate`.
   - Jika ada perubahan SQL routine atau tabel UUID baru, perbarui `scripts/deploy-neon-c1-routines.mjs` dan jalankan `pnpm run db:routines`.

---

## Menjalankan Aplikasi & Verifikasi

### Mode Pengembangan (Development)

```bash
# Menggunakan Webpack (default)
pnpm run dev

# Atau menggunakan Turbopack
pnpm run dev:turbo
```

Buka **[http://localhost:3000](http://localhost:3000)** di browser setelah server siap.

### Build & Mode Produksi (Production)

```bash
# Generate Prisma Client dan build production bundle Next.js
pnpm run build

# Jalankan server produksi
pnpm run start
```

> **Catatan Windows:** Saat menjalankan `pnpm run build` atau `npm run build` di Windows, pastikan proses `next dev` sudah dihentikan terlebih dahulu (`Ctrl+C`). Jika dev server masih berjalan, file `query_engine-windows.dll.node` akan terkunci oleh Windows sehingga `prisma generate` memunculkan error `EPERM`.

### Linting, Typecheck, & Automated Tests

```bash
# Pemeriksaan tipe TypeScript
pnpm run typecheck

# Pemeriksaan ESLint
pnpm run lint

# Jalankan seluruh test suite (disarankan concurrency 4 di Windows agar PGlite WASM stabil)
node --env-file=.env --test --test-concurrency=4 tests/*.test.mjs

# Uji koneksi Neon Object Storage secara langsung
node --env-file=.env scripts/test-neon-storage.mjs
```

---

## Integrasi API MID

Sistem menyediakan endpoint **read-only (`GET`)** tanpa session cookie login dengan header `Cache-Control: no-store, max-age=0` untuk dikonsumsi oleh layanan **MID** (setiap endpoint juga tersedia pada alias `/api/v1/integrations/mid/*`):

| Endpoint | Alias Integrasi | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/v1/mid/escalations` | `GET /api/v1/integrations/mid/escalations` | Daftar eskalasi isu overdue beserta status (`pending`, `in_progress`, `promise_to_pay`, `completed`) dan prioritas |
| `GET /api/v1/mid/sales-overview/macro` | `GET /api/v1/integrations/mid/sales-overview/macro` | Ringkasan 4 metrik makro Sales Overview (`revenue`, `cost`, `profit`, `outstanding`) |
| `GET /api/v1/mid/sales-overview/trend` | `GET /api/v1/integrations/mid/sales-overview/trend` | Time-series bulanan grafik **Sales & Cost Performance Trend** |
| `GET /api/v1/mid/overdue-invoices` | `GET /api/v1/integrations/mid/overdue-invoices` | Daftar seluruh overdue invoice beserta riwayat lengkap `logs` dan `latest_log` untuk tampilan isu Manajer MID |

---

## Referensi Dokumentasi Tambahan

- [**DATABASE_SCHEMA_REFERENCE.md**](./DATABASE_SCHEMA_REFERENCE.md): Kamus data lengkap 12 tabel C1, diagram ERD, indeks, dan spesifikasi 11 fungsi PL/pgSQL.
- [**DATABASE_MIGRATION_AND_SEEDING_GUIDE.md**](./DATABASE_MIGRATION_AND_SEEDING_GUIDE.md): Runbook detail migrasi Supabase ke Neon, provisioning bucket, seeding, dan *troubleshooting* galat umum.
