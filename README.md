<div align="center">

# Andima-CCR (Customer Credit Risk Management System)

**Sistem Manajemen Risiko Kredit Pelanggan, Validasi Dokumen Keuangan, dan Pemantauan Piutang Terintegrasi untuk PT Andima Transportindo**

*Order-to-Cash Analytics · Validasi Dokumen C1 · Cost & Tax Tracing C2 · Pemantauan Overdue & Eskalasi MID*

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
- [Skema Database & Arsitektur Pure Neon](#skema-database--arsitektur-pure-neon)
- [Spesifikasi Upload Dokumen](#spesifikasi-upload-dokumen)
- [Panduan Instalasi, Migrasi & Pengembangan Lokal](#panduan-instalasi-migrasi--pengembangan-lokal)
- [Menjalankan Aplikasi & Verifikasi](#menjalankan-aplikasi--verifikasi)
- [Integrasi API MID](#integrasi-api-mid)
- [Integrasi & Kredit Tim (C1 × C2 Merge)](#integrasi--kredit-tim-c1--c2-merge)
- [Referensi Dokumentasi Tambahan](#referensi-dokumentasi-tambahan)

---

## Tentang Sistem CCR

**Andima-CCR** (hasil integrasi modul **C1 Customer Credit Risk** dan fitur analitik biaya/pajak **C2** pada repository `Andima-POS`) adalah aplikasi web berbasis **Next.js App Router** untuk mengelola siklus *order-to-cash*, pengendalian piutang (**Customer Credit Risk**), serta pelacakan komponen biaya dan pajak di **PT Andima Transportindo**. Sistem ini menghubungkan proses pengunggahan dan validasi laporan penjualan (*Company Sales Report*) serta laporan piutang (*Outstanding Report*) dengan analitik makro penjualan, rincian biaya/pajak per pelanggan, **Tax Component Tracing** (`/tax-tracing`), profil kredit tiap pelanggan, tindak lanjut faktur jatuh tempo, hingga eskalasi isu ke **MID (Management Information Dashboard)**, dengan semuanya menggunakan **tabel C1 di Neon Serverless Postgres sebagai Single Source of Truth**.

---

## Fitur Utama

### 1. Sales Overview & Ekspor Laporan Eksekutif
- **Grafik Sales & Cost Performance Trend** penuh lebar (`380px` tinggi tetap) yang menampilkan tren bulanan *Revenue*, *Cost*, dan *Outstanding* berdasarkan data tervalidasi.
- **Grafik Customer Cost Breakdown (`CustomerCostCharts`)**: Menampilkan **Company Cost Share (%)** dalam bentuk *donut chart* dan **Cost Comparison per Customer** dalam bentuk *stacked/grouped bar chart* yang dibaca langsung dari data C1.
- **Grid 10 Kartu Metrik Makro & Komponen Pajak (`2×5`)**: **Total Revenue**, **Total Cost**, **Sales Profit** (`Revenue - Cost`), **Total Outstanding**, **Tax Base (DPP)**, **VAT (11%)**, **WHT PPh 23 (2%)**, **Other Tax**, **Avg Tax Rate**, dan **Active Customers**, lengkap dengan filter rentang bulan kustom dan filter cepat.
- **Panel Dokumen Terbaru**: Menampilkan 5 berkas unggahan terbaru beserta pratinjau validasi dan tautan langsung ke file asli.
- **Ekspor Laporan (`SalesOverviewExportModal`)**: Mendukung **Live Preview** dan ekspor **PDF** (`jspdf`), **Excel** (`exceljs`), serta **CSV** yang dimuat secara dinamis (*lazy-load*) dengan **14 item checklist** (10 metrik makro/pajak, grafik tren, *Customer Cost Breakdown*, dokumen terbaru, dan *insights*).

### 2. Upload Documents & Validasi Otomatis
- Mendukung unggah berkas **`.xlsx`**, **`.xls`**, dan **`.pdf`** (maksimal `5 MB`) untuk tipe **Company Sales Report** dan **Outstanding Report Data**.
- **Alur 2 Tahap (Preflight & Finalize)**: Berkas diparsing dan divalidasi terlebih dahulu sebelum disimpan permanen ke **Neon Postgres** dan **Neon Object Storage** (`c1-document-uploads`).
- Dokumen yang gagal validasi tetap tercatat dengan status `rejected` beserta rincian baris error tanpa menyimpan file asli ke storage, sedangkan dokumen terhapus yang gagal dibersihkan di storage masuk ke antrean *Pending Storage Cleanup* untuk dicoba ulang.

## Spesifikasi Upload Dokumen

Setiap file harus berformat `.xlsx`, `.xls`, atau `.pdf` digital dengan ukuran maksimal `5 MB`. Header tabel berada pada baris pertama. Nama header tidak peka huruf besar kecil dan tanda baca sederhana dinormalisasi sebelum dicocokkan.

### Company Sales Report (`COMPANY_SALES_REPORT`)

| Kolom logis | Header yang diterima | Aturan |
| :--- | :--- | :--- |
| Periode | `period`, `period month`, `bulan`, `month` | Wajib. Format `YYYY-MM` dan mewakili satu bulan. |
| Pelanggan | `customer`, `customer name`, `company`, `company name`, `nama customer`, `client`, `nama pelanggan` | Wajib dan tidak boleh kosong. |
| Kode pelanggan | `customer code`, `customer id`, `company code`, `company id`, `kode customer`, `kode pelanggan` | Opsional. Dipakai lebih dahulu untuk resolusi pelanggan. |
| Pendapatan | `revenue`, `sales`, `sales value`, `nilai penjualan`, `nilai sales`, `invoice nominal`, `nominal invoice` | Wajib, angka nol atau positif. |
| Truk | `sub total`, `subtotal`, `cost sub total`, `trucking cost`, `trucking`, `biaya trucking` | Wajib, angka nol atau positif. |
| Penanganan | `vat`, `vat ppn`, `ppn`, `handling cost`, `handling`, `biaya handling` | Wajib, angka nol atau positif. |
| Penyimpanan | `pph 23`, `pph`, `pph23`, `storage cost`, `storage`, `biaya storage` | Wajib, angka nol atau positif. |
| Biaya lain | Pasangan `others` dan `dip iata`, atau satu kolom `other operational cost`, `other cost`, `operational cost`, `biaya operasional lain`, `others dip iata`, `others / dip iata` | Wajib. Semua nilai nol atau positif. Total biaya disimpan sebagai jumlah empat komponen biaya. |
| Referensi | `job`, `job number`, `nomor job`, `mawb`, `mawb no`, `mawb number` | Opsional. |

### Outstanding Report (`OUTSTANDING_REPORT`)

| Kolom logis | Header yang diterima | Aturan |
| :--- | :--- | :--- |
| Nomor faktur | `invoice`, `invoice number`, `nomor invoice` | Wajib dan unik dalam satu file. |
| Pelanggan | `customer`, `customer name`, `company`, `company name`, `nama customer`, `client`, `nama pelanggan` | Wajib dan tidak boleh kosong. |
| Kode pelanggan | `customer code`, `customer id`, `company code`, `company id`, `kode customer`, `kode pelanggan` | Opsional. |
| Nilai piutang | `idr`, `amount`, `amount rp`, `outstanding`, `outstanding amount`, `nominal tagihan` | Wajib, angka nol atau positif. |
| Tanggal jatuh tempo | `due date`, `due`, `tanggal jatuh tempo` | Wajib. Gunakan `YYYY-MM-DD` atau tanggal yang dapat diparsing JavaScript. |
| Tanggal dibuat | `create date`, `created date`, `tanggal dibuat` | Opsional. |
| Referensi | `job`, `job number`, `nomor job`, `mawb` | Opsional. |

File dengan header wajib yang hilang, angka negatif atau tidak valid, periode atau tanggal tidak valid, pelanggan kosong, atau nomor faktur duplikat ditolak. Tidak ada baris staging yang dipublikasikan untuk upload yang gagal validasi. PDF hasil scan tanpa teks yang dapat dipilih juga ditolak karena tabel tidak dapat diekstrak dengan andal.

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

### 5. Tax Component Tracing (`/tax-tracing`)
- Halaman pelacakan komponen pajak hasil penggabungan modul C2 yang telah diselaraskan sepenuhnya dengan **C1 Design System** (`Header`, `Sidebar`, `CustomDropdown`, `Pagination`, `Skeleton`, tata letak `bg-slate-50`) dan membaca langsung dari tabel C1 `c1_company_sales_staging_rows` (tanpa query ke tabel `c2_*`).
- **6 Kartu KPI Pajak**: `Total Revenue`, `Tax Base (DPP)`, `VAT (11%)`, `WHT PPh 23 (2%)`, `Other Tax`, dan `Avg Effective Tax`.
- **Filter & 3 Tabel Paginasi**: Pencarian pelanggan, filter pelanggan dan periode bulan, serta 3 tabel terpisah (**Per-Customer Tax Breakdown**, **Detailed Row-Level Tax Breakdown**, dan **Monthly Tax Aggregation**).

### 6. Responsivitas Multi-Layar, Design System, Bilingual (EN/ID), & Performa
- Tata letak responsif mulai dari **mobile (`360px+`)**, **tablet (`768px+`)**, **laptop (`1220px`)**, **desktop (`1480px`)**, hingga **TV / ultrawide (`2160px`)**.
- **Design System Terpadu**: Tipografi `Poppins` (heading/judul) dan `Inter` (body, label, serta angka tabular pada skala `12/14/16/20/24/32/36px`) dengan palet `#0B56C3` (primary) dan `#1E3A8A` (accent).
- Dukungan penuh bahasa **English (EN)** dan **Indonesia (ID)** melalui `LanguageContext`.
- Optimasi LCP melalui *code-splitting* `jsPDF`/`ExcelJS`, `next/dynamic` untuk seluruh modal dan sub-chart berat, *skeleton screen* yang selaras dengan tata letak halaman aktual, serta `optimizePackageImports` untuk `lucide-react` dan `recharts`.

---

## Tech Stack & Versi Software

### Kebutuhan Versi Software (Runtime & Environment)

| Software | Versi Minimum / Disarankan | Keterangan |
| :--- | :--- | :--- |
| **Node.js** | `>= 20.9.0` (disarankan LTS `20.x` atau `22.x`) | Ditetapkan pada `engines.node` di `package.json` |
| **pnpm** | `10.12.4` (atau `npm` bawaan Node.js) | Package manager utama (`packageManager: pnpm@10.12.4`) |
| **PostgreSQL** | Neon Serverless Postgres (PG 16+) | Database tunggal seluruh tabel sistem (Auth, Master, & C1) + `gen_random_uuid()` |
| **Object Storage** | Neon Object Storage (S3-compatible) | Penyimpanan berkas privat `c1-document-uploads` |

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
│   │       ├── analytics/macro/               # Data makro Sales Overview, tax cards, customer cost, & export
│   │       ├── c2/                            # Adapter endpoint C2 (summary, tax-tracing, costs) berbasis C1
│   │       ├── customers/                     # Daftar analitik pelanggan, detail, invoice, & pembayaran
│   │       ├── documents/                     # Upload, preflight preview, download, delete, cleanup
│   │       ├── overdue/                       # Daftar overdue, evaluasi, assign PIC, & progress log
│   │       ├── mid/                           # Endpoint read-only MID (escalations, macro, trend, overdue)
│   │       └── integrations/mid/              # Alias kompatibilitas /api/v1/integrations/mid/*
│   ├── sales-overview/                        # Halaman Sales Overview + loading.tsx
│   ├── uploaded-documents/                    # Halaman Upload Documents + loading.tsx
│   ├── customer-analytics/                    # Daftar Customer Analytics & detail [customerId]
│   ├── overdue-alert/                         # Monitoring Overdue Alert & form create/edit [invoiceId]
│   ├── tax-tracing/                           # Halaman Tax Component Tracing (UI C1 + sumber data C1)
│   ├── login/, register/, forgot-password/    # Halaman autentikasi pengguna
│   ├── globals.css                            # Konfigurasi Tailwind CSS v4 & token font
│   └── layout.tsx                             # Root layout (Poppins, Inter, AppShell)
├── components/                                # Komponen UI & modul fitur
│   ├── Sales Overview/                        # SalesOverview, CustomerCostCharts, DocumentsPanel, ExportModal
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
│   ├── c2/                                    # server.ts: agregasi summary & tax-tracing dari tabel C1
│   ├── i18n/                                  # Kamus EN/ID (en.ts, id.ts, LanguageContext.tsx)
│   ├── server/                                # auth, authorization (Manager RBAC), neonStorage, midSalesOverviewApi
│   ├── cost-records.ts                        # Normalisasi & pembacaan baris biaya/pajak dari C1 staging
│   ├── cost-summary.ts                        # Agregasi total biaya & pajak per perusahaan/periode dari C1
│   ├── prisma.ts                              # Singleton PrismaClient + normalizer pooler Neon
│   ├── customerApi.ts                         # Layanan analitik customer, invoice, & pembayaran via Prisma/Neon
│   ├── midApi.ts                              # Layanan baca eskalasi & overdue+logs untuk MID via Prisma/Neon
│   ├── overdueApi.ts                          # Layanan evaluasi, penugasan, & follow-up overdue via Prisma/Neon
│   └── swal.ts                                # Wrapper SweetAlert2 selaras Design System
├── proxy.ts                                   # Middleware sesi JWT & RBAC Manager-only CCR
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

## Skema Database & Arsitektur Pure Neon

Sistem ini berjalan **100% di atas Neon** dengan **Neon Serverless Postgres** sebagai *single source of truth* (Auth, Master Data, dan seluruh modul C1) serta **Neon Object Storage** untuk penyimpanan berkas.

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

### 3. Object Storage, Auth & Tabel Master di Neon
- **Neon Object Storage:** Seluruh file biner unggahan dan lampiran tindak lanjut disimpan di bucket privat **`c1-document-uploads`** yang dikonfigurasi pada `neon.ts` dan diakses melalui `lib/server/neonStorage.ts`.
- **Auth & Master Data:** Tabel `users`, `b2_register`, `d3_positions`, `d3_departments`, `a1_customers`, dan seluruh tabel modul lainnya berada di database Neon Postgres yang sama melalui Prisma Client, dengan autentikasi cookie JWT `HS256` (`jose` + `bcryptjs`) dan pembatasan akses **Manager-only CCR RBAC** (`proxy.ts` & `lib/server/authorization.ts`).

### 4. C1 Single Source of Truth Pasca-Merge C1 & C2
- **Tanpa Tabel Runtime C2**: Fitur *Customer Cost Breakdown*, 6 kartu metrik pajak pada *Sales Overview*, serta seluruh halaman **Tax Component Tracing** (`/tax-tracing`) membaca data langsung dari `c1_company_sales_staging_rows` dan `c1_document_uploads`.
- **Pemetaan Kolom C1 ke Komponen Pajak**: `trucking_cost` → **Tax Base (DPP)**, `handling_cost` → **VAT (11%)**, `storage_cost` → **WHT PPh 23 (2%)**, dan `other_operational_cost` → **Other Tax**. Model `c2_*` yang masih ada di `prisma/schema.prisma` bersifat pasif (*dormant*) dan tidak pernah di-query saat runtime (dijaga oleh `tests/c1-single-source-of-truth.test.mjs`).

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

### 4. Backfill Biaya, Reset, Rollback, dan Troubleshooting

Setelah memasang routine terbaru, sinkronkan upload lama yang memiliki `total_cost` nol dengan empat komponen biaya. Jalankan perintah berikut sekali pada Neon yang menjadi target deployment:

```sql
UPDATE public.c1_company_sales_staging_rows
SET total_cost = trucking_cost + handling_cost + storage_cost + other_operational_cost
WHERE coalesce(total_cost, 0) = 0
```

Untuk menghapus data Sales Overview C1 dan dokumen upload pada lingkungan pengembangan, gunakan endpoint admin yang memanggil `reset_c1_sales_overview_data`. Tindakan ini menghapus data staging, dokumen, alert, eskalasi, pembayaran, log, penugasan, metrik makro, dan pelanggan sementara berawalan `UPLOAD-`. Jangan jalankan pada produksi tanpa backup database dan object storage.

`prisma db push` tidak menyediakan rollback otomatis. Sebelum perubahan skema produksi, buat branch atau restore point Neon, catat versi `prisma/schema.prisma` dan `scripts/deploy-neon-c1-routines.mjs`, lalu uji urutan `db:push`, `db:routines`, dan `db:seed` di branch tersebut. Untuk rollback, pulihkan branch atau restore point, deploy kembali routine dari revisi sebelumnya, lalu verifikasi metrik Sales Overview dan Customer Analytics.

Jika `db:push` gagal, pastikan `DIRECT_URL` mengarah ke endpoint Neon non-pooler. Jika `db:routines` gagal, jalankan kembali setelah skema berhasil disinkronkan karena routine bergantung pada tabel dan kolom terbaru. Jika objek file tertinggal setelah penghapusan dokumen, gunakan endpoint cleanup pending untuk mencoba ulang pembersihan Neon Object Storage.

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
npm run typecheck

# Pemeriksaan ESLint
npm run lint

# Verifikasi C1 Single Source of Truth (nol referensi runtime ke c2_* / vw_c2_*)
node --test tests/c1-single-source-of-truth.test.mjs

# Jalankan seluruh test suite
node --test tests/*.test.mjs

# Uji koneksi Neon Object Storage secara langsung
node --env-file=.env scripts/test-neon-storage.mjs
```

---

## Integrasi API MID

Sistem menyediakan endpoint **read-only (`GET`)** tanpa session cookie login dengan header `Cache-Control: no-store, max-age=0` untuk dikonsumsi oleh layanan **MID** (setiap endpoint juga tersedia pada alias `/api/v1/integrations/mid/*`):

| Endpoint | Alias Integrasi | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/v1/mid/escalations` | `GET /api/v1/integrations/mid/escalations` | Daftar eskalasi isu overdue beserta status (`pending`, `in_progress`, `promise_to_pay`, `completed`) dan prioritas |
| `GET /api/v1/mid/sales-overview/macro` | `GET /api/v1/integrations/mid/sales-overview/macro` | Ringkasan 4 metrik makro Dashboard MID (`revenue`, `cogs` / `cost`, `profit`, `outstanding`) |
| `GET /api/v1/mid/sales-overview/trend` | `GET /api/v1/integrations/mid/sales-overview/trend` | Time-series bulanan grafik **Sales & Cost Performance Trend** |
| `GET /api/v1/mid/finance-overview` | `GET /api/v1/integrations/mid/finance-overview` | Data halaman Departemen Finance MID mencakup 3 grafik (**Sales & Cost Performance Trend**, **Company Cost Share (%)**, **Cost Comparison per Customer**) dan kartu makro/pajak (`summary` dan `taxSummary`) |
| `GET /api/v1/mid/overdue-invoices` | `GET /api/v1/integrations/mid/overdue-invoices` | Daftar seluruh overdue invoice beserta riwayat lengkap `logs` dan `latest_log` untuk tampilan isu Manajer MID |

### Akses Aplikasi dan API Internal

Halaman aplikasi mencakup `/sales-overview`, `/uploaded-documents`, `/customer-analytics`, `/customer-analytics/[customerId]`, `/overdue-alert` (beserta halaman create dan edit follow-up), serta `/tax-tracing` (**Tax Component Tracing**). Akses modul CCR dibatasi oleh kebijakan **Manager-only CCR RBAC** (`proxy.ts` dan `lib/server/authorization.ts`) menggunakan sesi cookie JWT `auth_token`. Role `STAFF` dapat mengunggah dokumen, mencatat pembayaran, dan membuat atau mengubah follow-up sesuai penugasan, sedangkan role `MANAGEMENT` dapat melihat analitik dan memantau overdue tanpa membuat, mengubah, atau menghapus follow-up log.

Endpoint internal yang memerlukan session mencakup `/api/v1/account/me`, `/api/v1/analytics/macro`, `/api/v1/analytics/macro/export`, `/api/v1/c2/summary`, `/api/v1/c2/tax-tracing`, `/api/v1/c2/costs`, `/api/v1/customers/analytics`, `/api/v1/customers/[customerId]/analytics`, `/api/v1/customers/[customerId]/invoices`, `/api/v1/customers/[customerId]/payments`, `/api/v1/documents`, `/api/v1/documents/upload`, `/api/v1/documents/preview`, `/api/v1/documents/recent`, `/api/v1/overdue-alerts`, `/api/v1/overdue/evaluate`, `/api/v1/overdue/staff`, dan `/api/v1/overdue/[invoiceId]/assign` atau `progress`. Endpoint auth tersedia pada `/api/auth/login`, `/api/auth/logout`, dan `/api/auth/register`.

---

## Integrasi & Kredit Tim (C1 × C2 Merge)

Platform ini merupakan hasil penggabungan resmi antara **Subsistem C1 (Customer Credit Risk)** dan **Subsistem C2 (Cost & Tax Analytics)** dari branch `feat/C2-Rev-04Des` ke dalam satu aplikasi terpadu pada branch `feat/C1&C2-Sales&Dashboardmerge`:

| Kontributor / Modul | Ruang Lingkup & Kontribusi Utama dalam Sistem Terpadu |
| :--- | :--- |
| **Tim C1 - Customer Credit Risk (CCR)** | Arsitektur inti *Pure Neon Serverless Postgres*, alur unggah & validasi dokumen 2 tahap (`/uploaded-documents`), analitik makro **Sales Overview**, **Customer Analytics**, **Overdue Alert & Follow-up Logs**, RBAC Manager-only CCR, Design System (`Poppins` + `Inter`), serta integrasi API **MID**. |
| **Tim C2 - Cost & Tax Analytics** | Visualisasi distribusi & perbandingan biaya per pelanggan (`CustomerCostCharts`: *Company Cost Share %* & *Cost Comparison per Customer*), **6 KPI Komponen Pajak** pada Sales Overview (`Tax Base DPP`, `VAT 11%`, `WHT PPh 23`, `Other Tax`, `Avg Tax Rate`, `Active Customers`), perluasan **Customer Cost Breakdown** pada ekspor laporan, serta halaman **Tax Component Tracing** (`/tax-tracing`) beserta mesin agregasi biaya/pajaknya (`lib/c2/server.ts`, `lib/cost-records.ts`, `lib/cost-summary.ts`). |

Seluruh komponen hasil kontribusi C2 tersebut terintegrasi penuh dengan **C1 Design System** dan membaca langsung dari tabel **C1 sebagai Single Source of Truth** (`c1_company_sales_staging_rows`, `c1_document_uploads`, `a1_customers`).

---

## Referensi Dokumentasi Tambahan

- [**DATABASE_SCHEMA_REFERENCE.md**](./DATABASE_SCHEMA_REFERENCE.md): Kamus data lengkap 12 tabel C1, diagram ERD, indeks, dan spesifikasi 11 fungsi PL/pgSQL.
- [**DATABASE_MIGRATION_AND_SEEDING_GUIDE.md**](./DATABASE_MIGRATION_AND_SEEDING_GUIDE.md): Runbook detail migrasi Supabase ke Neon, provisioning bucket, seeding, dan *troubleshooting* galat umum.
