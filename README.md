# Andima-CCR (Customer Credit Risk Management System)

Aplikasi web **Customer Credit Risk (CCR / Modul C1)** untuk **PT Andima Transportindo Logistics Suite**. Sistem ini menangani proses *order-to-cash* dan pemantauan piutang secara terstruktur, mulai dari pengunggahan & validasi dokumen laporan penjualan dan faktur jatuh tempo (*Company Sales Report* & *Outstanding Report*), analitik makro penjualan (*Sales Overview*), analitik kredit pelanggan (*Customer Analytics*), pemantauan dan tindak lanjut faktur menunggak (*Overdue Alert* & *Follow-up Logs*), hingga eskalasi manajemen (*MID Escalations*).

---

## 1. Ringkasan Proyek, Tech Stack & Arsitektur Hybrid

### Tech Stack
Berdasarkan [`package.json`](./package.json):
- **Framework & UI:** Next.js `16.3.5` (App Router), React `19.2.8`, TypeScript `^5`, Tailwind CSS `^4`
- **Komponen, Visualisasi & Ekspor:** `lucide-react`, `recharts`, `sweetalert2`, `exceljs`, `jspdf`, `pdfjs-dist`, `xlsx`
- **Database & ORM (Subsistem C1):** Neon Serverless Postgres + Prisma ORM v6 (`prisma` & `@prisma/client` `6.19.3`)
- **Object Storage (Subsistem C1):** Neon Object Storage (S3-compatible via `files-sdk` dan `@neon/config` v1 di [`neon.ts`](./neon.ts))
- **Integrasi Modul Non-C1:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **Autentikasi Internal:** Session JWT (`jose`) & hashing password (`bcryptjs`)
- **Runtime & Pengujian:** Node.js `>=20.9.0` (`npm` atau `pnpm@10.12.4`), `eslint` (`eslint-config-next`), dan Node.js built-in test runner (`node --test`)

### Arsitektur Hybrid (Neon C1 + Supabase Non-C1)
Proyek ini menggunakan arsitektur hybrid dengan batas tanggung jawab yang tegas antar subsistem (lihat [`DATABASE_SCHEMA_REFERENCE.md`](./DATABASE_SCHEMA_REFERENCE.md) dan [`DATABASE_MIGRATION_AND_SEEDING_GUIDE.md`](./DATABASE_MIGRATION_AND_SEEDING_GUIDE.md)):

1. **Subsistem C1 (Single Source of Truth di Neon):**
   - Seluruh tabel C1 (**11 model aktif** di [`prisma/schema.prisma`](./prisma/schema.prisma): `c1_document_uploads`, `c1_document_validation_errors`, `c1_company_sales_staging_rows`, `c1_outstanding_staging_rows`, `c1_overdue_alert`, `c1_assignment`, `c1_follow_up_logs`, `c1_mid_escalations`, `c1_payment_transactions`, `c1_document_deletion_audit`, dan `c1_macro_metric`; sementara [`DATABASE_SCHEMA_REFERENCE.md`](./DATABASE_SCHEMA_REFERENCE.md) juga mencatat entitas historis `c1_mid_feed`) disimpan dan diproses langsung di **Neon Serverless Postgres** melalui **Prisma ORM v6** serta **11 stored routines PL/pgSQL**.
   - Koneksi pooler Neon (`-pooler`) dinormalisasi otomatis pada [`lib/prisma.ts`](./lib/prisma.ts) dengan parameter `pgbouncer=true`, `connect_timeout`, dan `pool_timeout` untuk menjaga stabilitas koneksi di lingkungan *serverless*.
   - Tidak ada *split-brain writes* atau *runtime fallback* C1 ke Supabase; kegagalan transaksi di-rollback secara atomik.
   - Seluruh berkas unggahan biner (`.xlsx`, `.xls`, `.pdf`) dan lampiran disimpan di **Neon Object Storage** pada bucket privat **`c1-document-uploads`** (dikonfigurasi pada [`neon.ts`](./neon.ts) dan diakses melalui [`lib/server/neonStorage.ts`](./lib/server/neonStorage.ts)).

2. **Isolasi Modul Non-C1 (Supabase):**
   - Tabel modul di luar C1 (`a1_*`, `b1_*`, `b2_*`, serta `d1_*` hingga `d4_*`) tetap terisolasi pada proyek **Supabase** tanpa terpengaruh oleh migrasi rutin C1.
   - Integritas referensi lintas batas subsistem—seperti resolusi identitas pelanggan pada `a1_customers` dan profil akun/karyawan pada `b2_register`—ditangani melalui *resolution routines* terpisah (seperti `c1_resolve_uploaded_customers` dan `c1_list_managed_documents`).

### Struktur Folder Utama Proyek

```text
Andima-CCR/
├── app/                                  # Next.js App Router (Halaman & API Route Handlers)
│   ├── api/
│   │   ├── auth/                         # Endpoint login, logout, register, forgot-password
│   │   └── v1/                           # Endpoint C1: analytics, customers, documents, overdue, mid, account
│   ├── sales-overview/                   # Halaman ringkasan makro penjualan & ekspor laporan
│   ├── uploaded-documents/               # Manajemen berkas unggahan & hasil validasi
│   ├── customer-analytics/               # Analitik portofolio & detail riwayat per pelanggan ([customerId])
│   ├── overdue-alert/                    # Monitoring tunggakan & halaman create/edit tindak lanjut ([invoiceId])
│   ├── login/, register/, forgot-password/ # Halaman autentikasi pengguna
│   └── data-upload/, data-management/, employee-report-ticket/
├── components/                           # Komponen React modular & Design System UI
│   ├── Sales Overview/                   # SalesOverview, chart, DocumentsPanel, SalesOverviewExportModal
│   ├── UploadForm/                       # Formulir pratinjau & unggah dokumen C1
│   ├── landing/                          # Halaman landing utama
│   ├── ui/                               # Primitif UI (card, dll.)
│   ├── appshell.tsx, sidebar.tsx, Header.tsx
│   ├── CustomerAnalyticsDetail.tsx, CustomerCodeDetailModal.tsx, CustomerPaymentTrendChart.tsx
│   ├── OverdueAlertView.tsx, OverdueInvoiceCreateView.tsx, OverdueInvoiceEditView.tsx
│   └── AlertModal.tsx, CalendarModal.tsx, CustomTable.tsx, CustomDropdown.tsx, Pagination.tsx
├── lib/                                  # Business logic, client helper, i18n, dan server utilities
│   ├── i18n/                             # Kamus terjemahan EN/ID (en.ts, id.ts, LanguageContext.tsx)
│   ├── server/                           # auth.ts, authorization.ts, neonStorage.ts, documentUploadParser.ts, dll.
│   ├── prisma.ts                         # Singleton PrismaClient + normalizer pooler Neon
│   ├── supabase.ts, supabaseApi.ts, supabaseMidApi.ts, supabaseOverdueApi.ts
│   └── swal.ts                           # Wrapper SweetAlert2 selaras Design System
├── prisma/
│   └── schema.prisma                     # Skema Prisma v6 (Neon PostgreSQL + model C1 & referensi master)
├── scripts/                              # Skrip deployment routines, migrasi, seeder, & benchmark
│   ├── deploy-neon-c1-routines.mjs       # Deploy 11 PL/pgSQL functions & UUID defaults ke Neon
│   ├── seed-c1-data.mjs                  # Seeder idempoten subsistem C1
│   ├── migrate-c1-supabase-to-neon.mjs   # Migrasi data & file historis Supabase -> Neon
│   ├── test-neon-storage.mjs             # Verifikasi operasi bucket Neon Object Storage
│   └── benchmark-document-upload.mjs, benchmark-analytics.mjs, dll.
├── tests/                                # Automated tests (node --test)
├── neon.ts                               # Konfigurasi Neon Object Storage (buckets & branch policy)
├── DATABASE_SCHEMA_REFERENCE.md          # Referensi lengkap 12 tabel C1, ERD, & 11 stored routines
└── DATABASE_MIGRATION_AND_SEEDING_GUIDE.md # Runbook migrasi, seeding, & troubleshooting
```

---

## 2. Panduan Installation & Setup Project

### Prasyarat
- **Node.js `>= 20.9.0`**
- **npm** (bawaan Node.js) atau **`pnpm@10.12.4`**
- Proyek **Neon Serverless Postgres** (termasuk **Neon Object Storage** dengan bucket privat `c1-document-uploads`)
- Proyek **Supabase** untuk modul non-C1 (`a1_*`, `b1_*`, `b2_*`, `d1_*`–`d4_*`)
- *(Opsional)* Neon CLI untuk pengelolaan branch/bucket dari terminal: `npm install -g neon@latest`

### Langkah Instalasi

1. **Clone repositori:**
   ```bash
   git clone https://github.com/PISD-X-ANDIMA/Andima-CCR.git
   cd Andima-CCR
   ```

2. **Instal dependensi proyek:**
   ```bash
   npm install
   ```
   > Perintah `npm install` akan otomatis memicu skrip `postinstall` (`prisma generate`) untuk menghasilkan Prisma Client berdasarkan `prisma/schema.prisma`.

3. **Siapkan berkas environment variables:**
   Buat berkas `.env` dan/atau `.env.local` pada root proyek (jangan pernah melakukan *commit* berkas `.env*` yang berisi credential asli ke Git), lalu isi variabel sesuai tabel pada Bagian 3.

4. **Provisioning bucket Neon Object Storage *(jika menggunakan Neon CLI)*:**
   ```bash
   neon config add bucket c1-document-uploads
   neon deploy
   ```

---

## 3. Daftar Environment Variables

Isi seluruh variabel berikut dengan kredensial masing-masing environment.

> **Catatan Penting Lokasi File `.env` vs `.env.local`:**
> - Next.js membaca `.env.local` maupun `.env`.
> - Skrip database di `package.json` (`db:routines`, `db:seed`, `db:migrate-c1`) secara eksplisit menjalankan `node --env-file=.env ...`. Pastikan variabel database & storage tersedia di `.env`, atau jalankan skrip secara manual dengan `node --env-file=.env.local scripts/<nama-skrip>.mjs`.

| Variabel | Wajib | Deskripsi | Contoh Format Placeholder |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Ya | Connection string Neon Postgres (disarankan endpoint `-pooler`) yang digunakan oleh Prisma Client di runtime. | `postgresql://<user>:<password>@<neon-pooler-host>/neondb?sslmode=require&channel_binding=prefer` |
| `DIRECT_URL` | Ya | Direct non-pooler connection string Neon Postgres untuk operasi `prisma db push` dan DDL. | `postgresql://<user>:<password>@<neon-direct-host>/neondb?sslmode=require&channel_binding=prefer` |
| `AWS_ACCESS_KEY_ID` | Ya | Access Key ID S3-compatible untuk **Neon Object Storage** (`files-sdk`). | `<your-neon-storage-access-key>` |
| `AWS_SECRET_ACCESS_KEY` | Ya | Secret Access Key S3-compatible untuk **Neon Object Storage** (`files-sdk`). | `<your-neon-storage-secret-key>` |
| `AWS_ENDPOINT_URL_S3` | Ya | Endpoint S3 Neon Object Storage untuk project target. | `https://<project-id>.storage.<region>.neon.tech` |
| `AWS_REGION` | Ya | Region bucket Neon Object Storage. | `aws-ap-southeast-1` |
| `JWT_SECRET` | Ya | Secret key minimal 32 karakter untuk menandatangani dan memverifikasi session cookie JWT (`HS256`). | `<your-secure-random-jwt-secret-min-32-chars>` |
| `SUPABASE_URL` | Ya | URL proyek Supabase untuk koneksi server-side modul non-C1 (`lib/server/admin.ts`). | `https://<supabase-project-id>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Service role key server-side Supabase (atau dapat menggunakan `SUPABASE_SECRET_KEY` sebagai alternatif yang didukung `createAdminClient`). | `<supabase-service-role-key>` |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL publik proyek Supabase untuk client browser (`lib/supabase.ts`) dan skrip migrasi. | `https://<supabase-project-id>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Anon/public key Supabase untuk akses client browser (atau `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). | `<supabase-anon-key>` |

---

## 4. Database Setup, Migration & Seeding (Prisma + Neon)

Seluruh operasional skema dan data awal subsistem C1 dijalankan secara berurutan menggunakan npm scripts berikut:

### Langkah Setup Awal Database

1. **Sinkronkan Skema Prisma ke Neon Postgres:**
   ```bash
   npm run db:push
   ```
   Menjalankan `prisma db push` untuk menyinkronkan seluruh model di [`prisma/schema.prisma`](./prisma/schema.prisma) (tabel, indeks, dan relasi) ke Neon tanpa menghapus data yang sudah ada.

2. **Deploy Stored Procedures, Functions & UUID Defaults:**
   ```bash
   npm run db:routines
   ```
   Menjalankan [`scripts/deploy-neon-c1-routines.mjs`](./scripts/deploy-neon-c1-routines.mjs) untuk:
   - Memastikan ekspresi `DEFAULT gen_random_uuid()` terpasang pada kolom primary key UUID seluruh tabel C1.
   - Mendepoy **11 fungsi/prosedur PL/pgSQL C1** (`c1_clean_company_name`, `c1_normalize_company_name`, `c1_resolve_uploaded_customers`, `c1_cleanup_unreferenced_upload_customers`, `c1_refresh_overdue_alerts`, `c1_delete_uploaded_document`, `c1_sync_overdue_to_mid_escalations`, `c1_get_sales_overview_analytics`, `c1_get_customer_analytics`, `c1_record_payment`, dan `c1_list_managed_documents`).

3. **(Opsional) Migrasi Data & Berkas Historis dari Supabase ke Neon:**
   ```bash
   npm run db:migrate-c1
   ```
   Menjalankan [`scripts/migrate-c1-supabase-to-neon.mjs`](./scripts/migrate-c1-supabase-to-neon.mjs) untuk memindahkan catatan tabel C1 dan file biner dari bucket Supabase `c1-document-uploads` ke Neon Object Storage bucket `c1-document-uploads`.

4. **Jalankan Seeder Idempoten:**
   ```bash
   npm run db:seed
   ```
   Menjalankan [`scripts/seed-c1-data.mjs`](./scripts/seed-c1-data.mjs) untuk mengisi data awal (author CCR `ccr.seeder@andima.co.id`, pelanggan master `SEED-CUST-001` & `SEED-CUST-002`, dokumen sales & outstanding tervalidasi, evaluasi `c1_overdue_alert`, dan riwayat `c1_follow_up_logs`). Aman dijalankan berulang kali karena bersifat idempoten (*upsert*).

### Prosedur Saat Ada Perubahan Skema Database

Setiap kali melakukan modifikasi struktur tabel, kolom, indeks, atau routine SQL pada subsistem C1:

1. Perbarui definisi model pada [`prisma/schema.prisma`](./prisma/schema.prisma).
2. Terapkan perubahan ke database Neon dan regenerasi Prisma Client:
   ```bash
   npm run db:push
   npx prisma generate
   ```
3. Jika ada penambahan tabel baru ber-PK UUID atau perubahan logika fungsi SQL/RPC, perbarui [`scripts/deploy-neon-c1-routines.mjs`](./scripts/deploy-neon-c1-routines.mjs) lalu jalankan ulang:
   ```bash
   npm run db:routines
   ```
4. Perbarui dokumentasi skema jika struktur entitas/RPC berubah, lalu verifikasi kesesuaian skema (pastikan `DATABASE_URL` dan `DIRECT_URL` termuat):
   ```bash
   npm run typecheck
   node --env-file=.env --test tests/prisma-schema.test.mjs
   ```

### Referensi Dokumentasi Database Lengkap
- [**DATABASE_SCHEMA_REFERENCE.md**](./DATABASE_SCHEMA_REFERENCE.md) — Kamus data lengkap 12 tabel C1, diagram ERD, indeks, dan katalog 11 stored procedures/functions.
- [**DATABASE_MIGRATION_AND_SEEDING_GUIDE.md**](./DATABASE_MIGRATION_AND_SEEDING_GUIDE.md) — Panduan runbook detail migrasi, konfigurasi storage, isi seeder, dan *troubleshooting* galat umum.

---

## 5. Menjalankan Aplikasi (Lokal & Production) serta Verifikasi

### Menjalankan di Mode Lokal (Development)
```bash
npm run dev
```
> Menjalankan `next dev --webpack`. Tersedia pula opsi Turbopack dengan `npm run dev:turbo` (`next dev --turbopack`).

Setelah server aktif, buka **[http://localhost:3000](http://localhost:3000)** melalui browser.

### Verifikasi, Linting & Automated Testing

1. **TypeScript Typecheck:**
   ```bash
   npm run typecheck
   ```

2. **ESLint:**
   ```bash
   npm run lint
   ```

3. **Menjalankan Test Suite:**
   ```bash
   # Seluruh test suite (unit & layout/schema tests)
   npm test
   ```
   Untuk pengujian integrasi yang terhubung langsung ke Neon Postgres / Neon Object Storage, muat environment variables dengan `--env-file=.env` (atau `.env.local`):
   ```bash
   # Pengujian koneksi DB, storage Neon, migrasi & seeder C1
   node --env-file=.env --test tests/c1-pure-neon-verification.test.mjs
   node --env-file=.env --test tests/c1-seeding-and-migration.test.mjs
   node --env-file=.env --test tests/neon-db-connection.test.mjs
   node --env-file=.env --test tests/neon-storage-adapter.test.mjs
   node --env-file=.env --test tests/neon-storage-connection.test.mjs

   # Uji operasi Neon Object Storage via skrip
   node --env-file=.env scripts/test-neon-storage.mjs
   ```

   Tersedia juga skrip benchmark performa (opsional, membutuhkan server berjalan & token autentikasi via env):
   ```bash
   npm run benchmark:upload
   npm run benchmark:analytics
   ```

### Build & Menjalankan Mode Production
```bash
# Generate Prisma Client & build Next.js production bundle
npm run build

# Jalankan server production
npm run start
```
