# PANDUAN EKSEKUTIF & TEKNIS SISTEM C1: CREDIT CONTROL & RECOVERY (CCR)
## PT ANDIMA TRANSPORTINDO

> **Dokumen Panduan Presentasi Sistem & Arsitektur Terpadu**  
> **Versi**: 2.5 (Pasca-Pembersihan Basis Data & Pemolesan Alur Penagihan)  
> **Penyusun**: Tim Pengembang Modul C1 (CCR) & Digital Transformation PT Andima Transportindo  
> **Target Audiens**: Dewan Direksi, Tim Manajemen Keuangan, Tim Akuntansi & Billing, Staf Penagihan (Credit Control), serta Tim Teknis Pengembang Perangkat Lunak.

---

## DAFTAR ISI

1. [BAB 1: Prolog & Latar Belakang Bisnis](#bab-1-prolog--latar-belakang-bisnis)
   - 1.1 Masalah Nyata: Titik Kritis Keuangan di Industri Logistik
   - 1.2 Dari Spreadsheet Parsial Menuju *Single Source of Truth*
   - 1.3 Arsitektur Tingkat Tinggi (*High-Level Architecture*)
2. [BAB 2: Glosarium & Kamus Istilah Esensial](#bab-2-glosarium--kamus-istilah-esensial)
   - 2.1 Days Sales Outstanding (DSO)
   - 2.2 Net Margin Ratio & Sales Profit
   - 2.3 Aging Buckets & Status Resiko Keterlambatan
   - 2.4 Staging Layer vs Master Table
   - 2.5 Identitas Customer Kanonikal & Deduplikasi MAWB
   - 2.6 Auto-Settlement & Automatic Payment Reversal
   - 2.7 Deret Waktu Zero-Filled (*Zero-Filled Time-Series*)
   - 2.8 Arsitektur Refresh Terdekupel (*Decoupled Refresh*)
3. [BAB 3: Peta Alur Logika Keseluruhan (*End-to-End Data Pipeline*)](#bab-3-peta-alur-logika-keseluruhan-end-to-end-data-pipeline)
   - 3.1 Diagram Aliran Data Sistem Terpadu (Mermaid Flowchart)
   - 3.2 Siklus Hidup Transaksi dari Unggah Dokumen hingga Pelunasan
4. [BAB 4: Bedah Detail Cara Kerja per Halaman C1 (*The Page-by-Page Story*)](#bab-4-bedah-detail-cara-kerja-per-halaman-c1-the-page-by-page-story)
   - 4.1 Halaman 1: Document Upload & Ingestion (`/uploaded-documents`)
   - 4.2 Halaman 2: Sales Overview (`/sales-overview`)
   - 4.3 Halaman 3: Customer Analytics & Customer Breakdown (`/customer-analytics`)
   - 4.4 Halaman 4: Customer Detail & Siklus Pembayaran (`/customer-analytics/[customerId]`)
   - 4.5 Halaman 5: Overdue Alert Center & Pusat Kendali Penagihan (`/overdue-alert`)
   - 4.6 Halaman 6: Overdue Follow-up & Penugasan PIC (`/overdue-alert/[invoiceId]/create` & `edit`)
5. [BAB 5: Jantung Otomatisasi: Siklus Settlement & Pembalikan (*Reversal Flow*)](#bab-5-jantung-otomatisasi-siklus-settlement--pembalikan-reversal-flow)
   - 5.1 Alur Pelunasan Tagihan Otomatis (*Auto-Settlement*)
   - 5.2 Pelestarian Riwayat Penugasan (*Foreign Key Decoupling*)
   - 5.3 Alur Pembalikan Pelunasan Otomatis (*Automatic Payment Reversal*)
   - 5.4 Diagram Sekuens Settlement & Reversal (Mermaid Sequence)
6. [BAB 6: Generator Ekspor Streaming Sisi Klien (*Client-Side Export Engine*)](#bab-6-generator-ekspor-streaming-sisi-klien-client-side-export-engine)
   - 6.1 Mengapa Menggantikan Antrean Server (*Serverless Direct Generation*)?
   - 6.2 Ekspor Excel (.xlsx) dengan Format Rupiah Korporat
   - 6.3 Ekspor PDF (.pdf) Landscape Standar Laporan Eksekutif
   - 6.4 Ekspor CSV (.csv) Standar RFC 4180
7. [BAB 7: Cetak Biru Basis Data (*Database Blueprint*)](#bab-7-cetak-biru-basis-data-database-blueprint)
   - 7.1 Inventori 10 Tabel Aktif Skema `c1_`
   - 7.2 Mengapa 5 Tabel Mati Dihapus (*Dead Tables Cleanup*)?
   - 7.3 Katalog Stored Procedure & Fungsi RPC PostgreSQL Otoritatif
8. [BAB 8: Katalog Route Handler API & Matriks Otorisasi](#bab-8-katalog-route-handler-api--matriks-otorisasi)
   - 8.1 Matriks Kontrol Akses Berbasis Peran (*RBAC Matrix*)
   - 8.2 Katalog Lengkap Endpoint API C1
9. [BAB 9: Ringkasan Nilai Tambah & Kesimpulan Presentasi](#bab-9-ringkasan-nilai-tambah--kesimpulan-presentasi)

---

## BAB 1: PROLOG & LATAR BELAKANG BISNIS

### 1.1 Masalah Nyata: Titik Kritis Keuangan di Industri Logistik
PT Andima Transportindo adalah perusahaan penyedia jasa logistik multimoda, ekspedisi muatan kapal laut (*freight forwarding*), dan transportasi kargo darat. Dalam operasional sehari-hari, perusahaan menangani ratusan pergerakan kontainer dan ribuan surat muatan udara (*Master Airway Bill* / MAWB) lintas cabang (Jakarta, Semarang, Surabaya, dan Balikpapan).

Di balik dinamika operasional yang masif ini, manajemen menghadapi tantangan likuiditas kas (*cash flow bottleneck*) yang sangat serius:
1. **Biaya Operasional Langsung Harus Dibayar di Muka**: Biaya truk (*trucking*), biaya penanganan pelabuhan (*handling*), biaya penumpukan kontainer (*storage/demurrage*), dan bea pergudangan wajib dibayarkan oleh Andima secara tunai kepada vendor pelabuhan dan operator armada saat kargo bergerak.
2. **Pembayaran Customer Tertunda (*Outstanding Invoices*)**: Di sisi lain, pelanggan korporat menikmati termin pembayaran (*credit term*) antara 14 hingga 60 hari.
3. **Keterlambatan Pembayaran Tanpa Peringatan Dini**: Banyak invoice melewati tanggal jatuh tempo (*overdue*) hingga berbulan-bulan tanpa terdeteksi segera, karena data tagihan tercecer di berbagai file spreadsheet terpisah antar divisi. Akibatnya, modal kerja perusahaan tergerus, rasio penagihan melemah, dan risiko piutang tak tertagih (*bad debt*) meningkat tajam.

### 1.2 Dari Spreadsheet Parsial Menuju *Single Source of Truth*
Sebelum modul C1 dibangun, divisi Penjualan (Sales), Akuntansi (Accounting), dan Penagihan (Billing/Collection) bekerja menggunakan dokumen Excel masing-masing:
- Sales mencatat omset dan margin secara mandiri.
- Accounting memiliki catatan pengeluaran biaya operasional riil.
- Billing mengelola daftar piutang (*Outstanding Report*) yang seringkali tidak sinkron dengan riwayat pembayaran kas masuk.

**Modul C1 Credit Control & Recovery (CCR)** hadir sebagai platform perangkat lunak terintegrasi yang menyatukan seluruh siklus hidup piutang dan analitik finansial perusahaan:
- Memungkinkan staf mengunggah laporan resmi (`Company Sales Report` dan `Outstanding Report`) dengan validasi otomatis sebelum data masuk ke sistem.
- Menyediakan dashboard eksekutif makro untuk memantau laba bersih (*Sales Profit*) dan total piutang (*Total Outstanding*).
- Menyediakan analitik granular per entitas pelanggan aktif secara dinamis (mencakup 917+ customer).
- Mendeteksi secara otomatis setiap tagihan yang melewati jatuh tempo, mengelompokkannya ke dalam tingkat risiko berbasis usia tunggakan (*aging buckets*), dan memfasilitasi penugasan staf penanggung jawab (*Person in Charge* / PIC).
- Mengintegrasikan progres penagihan dengan pelunasan otomatis (*auto-settlement*) dan pembalikan transaksi (*reversal*) secara atomik tanpa risiko data tidak konsisten.

### 1.3 Arsitektur Tingkat Tinggi (*High-Level Architecture*)
Sistem C1 dirancang dengan pendekatan modern berbasis **Next.js 16 App Router** (React 19, TypeScript, Tailwind CSS) di sisi antarmuka dan backend, serta didukung oleh **Supabase PostgreSQL** sebagai mesin basis data otoritatif (*server-side authoritative*).

Prinsip arsitektur fundamental yang diterapkan:
- **Server-Side Authoritative**: Seluruh komputasi keuangan, agregasi angka, penyaringan keamanan, dan mutasi basis data dijalankan di server. Klien peramban (*browser*) tidak pernah melakukan kueri SQL langsung ke basis data.
- **Strict Role-Based Access Control (RBAC)**: Pemisahan peran yang tegas antara Manajemen (`MANAGEMENT`) yang berwenang memonitor dan menetapkan staf penanggung jawab, serta Staf (`STAFF`) yang berwenang mengunggah berkas dan mencatat progres harian penagihan.
- **Zero-Staleness Dynamic Analytics**: Mengeliminasi tabel-tabel pra-agregasi statis usang dan menggantinya dengan fungsi prosedur basis data (PostgreSQL Stored Procedures/RPC) yang mengagregasikan data staging dan transaksi secara langsung dalam hitungan milidetik.
- **Client-Side Direct Streaming Generator**: Pembuatan laporan eksekutif multi-format (Excel, PDF, CSV) dilakukan secara langsung di memori peramban tanpa membebani penyimpanan server atau antrean basis data.

---

## BAB 2: GLOSARIUM & KAMUS ISTILAH ESENSIAL

Sebelum membedah alur per halaman, penting bagi seluruh pemangku kepentingan untuk memahami istilah-istilah kunci yang menjadi fondasi matematis dan logis modul C1:

### 2.1 Days Sales Outstanding (DSO)
- **Definisi**: DSO adalah indikator finansial utama yang mengukur rata-rata jumlah hari yang dibutuhkan oleh perusahaan untuk mengumpulkan pembayaran kas dari penjualan kredit yang telah terjadi.
- **Formula Matematis**:
  $$\text{DSO} = \left( \frac{\text{Total Outstanding}}{\text{Total Revenue}} \right) \times \text{Jumlah Hari dalam Periode Evaluasi}$$
- **Makna Bisnis**:
  - **DSO Rendah (< 30 hari)**: Menunjukkan efisiensi manajemen kas yang luar biasa. Pelanggan membayar tepat waktu sehingga modal kerja cepat berputar.
  - **DSO Tinggi (> 45-60 hari)**: Sinyal bahaya (*cash flow drag*). Uang perusahaan tertahan di tangan pelanggan, membatasi kemampuan perusahaan untuk mendanai operasional rute baru atau membayar vendor pelabuhan.

### 2.2 Net Margin Ratio & Sales Profit
- **Revenue**: Total pendapatan kotor dari jasa logistik yang ditagihkan kepada pelanggan.
- **Cost**: Akumulasi biaya operasional riil yang dikeluarkan Andima untuk menggerakkan kargo (mencakup *Trucking Cost*, *Handling Cost*, *Storage Cost*, dan *Other Operational Costs*).
- **Sales Profit**: Keuntungan bersih operasional dari penjualan jasa sebelum pajak dan biaya overhead kantor:
  $$\text{Sales Profit} = \text{Revenue} - \text{Total Cost}$$
- **Net Margin Ratio**: Persentase profitabilitas terhadap pendapatan kotor:
  $$\text{Net Margin Ratio} = \left( \frac{\text{Sales Profit}}{\text{Revenue}} \right) \times 100\%$$

### 2.3 Aging Buckets & Status Resiko Keterlambatan
Tagihan piutang yang telah melewati tanggal jatuh tempo (*due date*) dihitung selisih harinya terhadap tanggal evaluasi sistem:
$$\text{Days Overdue} = \text{Tanggal Evaluasi} - \text{Due Date}$$

Sistem mengklasifikasikan tagihan ke dalam **3 Aging Buckets** berlabel baku (*Title Case*):
1. **Watchlist (1 - 30 Hari Keterlambatan)**: Kategori peringatan awal. Biasanya keterlambatan administratif di mana invoice sedang mengantre di divisi finance customer. Tim billing melakukan konfirmasi ramah melalui telepon atau pesan WhatsApp.
2. **Medium Risk (31 - 60 Hari Keterlambatan)**: Kategori keterlambatan moderat. Menandakan potensi kendala likuiditas di pihak customer. Memerlukan penugasan PIC khusus untuk mendapatkan komitmen janji bayar tertulis (*Promise Date*).
3. **High Risk (> 60 Hari Keterlambatan)**: Kategori keterlambatan kritis. Keterlambatan lebih dari 2 bulan mengancam arus kas perusahaan. Memerlukan perhatian intensif, negosiasi tingkat tinggi (*Negotiation*), pembekuan fasilitas kredit armada, atau persiapan tindakan hukum. *(Catatan: Label lawas "Legal Escalation" telah resmi dilebur ke dalam High Risk demi standarisasi).*

### 2.4 Staging Layer vs Master Table
- **Mengapa Perlu Staging?**  
  Data unggahan dari berkas Excel/PDF eksternal tidak boleh langsung disuntikkan ke tabel transaksi permanen (*production tables*). Jika berkas memiliki kesalahan pengetikan, kolom tergeser, atau baris ganda, basis data operasional akan rusak.
- **Mekanisme Staging**:  
  Modul C1 menggunakan tabel staging (`c1_company_sales_staging_rows` dan `c1_outstanding_staging_rows`). Data hasil validasi diparkir di lapisan perantara ini dengan referensi `document_id`. Jika di kemudian hari berkas tersebut terbukti keliru dan dihapus oleh staf, sistem dapat melakukan pembersihan baris staging secara terisolasi tanpa merusak integritas master data customer.

### 2.5 Identitas Customer Kanonikal & Deduplikasi MAWB
- **Masalah Lapangan**:  
  Dalam laporan operasional logistik, nama satu perusahaan seringkali ditulis bervariasi karena juru ketik menempelkan nomor dokumen pengiriman di belakang nama perusahaan, misalnya:
  - `"PT Cahaya Logistik 17278941"` (angka di belakang adalah nomor MAWB).
  - `"PT Cahaya Logistik - JKT"`
  - `"PT. Cahaya Logistik"`
- **Solusi Kanonikal Modul C1**:  
  Sistem menerapkan algoritma normalisasi dan pencocokan bertingkat (*canonical deduplication*). Nomor MAWB dipotong (*regex stripping*), tanda baca dibersihkan, dan seluruh variasi penulisan entitas tersebut dipetakan ke satu entitas induk kanonikal (`c1_customer`). Dengan demikian, total omset dan total piutang customer tersebut tidak terpecah-pecah menjadi banyak baris.

### 2.6 Auto-Settlement & Automatic Payment Reversal
- **Auto-Settlement**:  
  Ketika staf penagihan menyelesaikan proses penagihan dan mengubah status tindak lanjut menjadi `COMPLETED`, sistem secara otomatis membuat transaksi pelunasan di `c1_payment_transactions` dengan nomor referensi unik `SETTLE-{assignmentId}` dan mengeluarkan tagihan dari daftar pantauan overdue.
- **Automatic Payment Reversal**:  
  Jika di kemudian hari staf menyadari bahwa pencatatan lunas tersebut keliru dan menghapus atau mengubah log status tersebut, sistem secara otomatis membatalkan pelunasan tersebut di tabel transaksi dan mengembalikan invoice ke daftar pantauan overdue aktif.

### 2.7 Deret Waktu Zero-Filled (*Zero-Filled Time-Series*)
- Jika pengguna memilih rentang waktu 12 bulan (misalnya Januari hingga Desember), namun pada bulan Maret dan April tidak ada dokumen penjualan yang diunggah, grafik tren tidak boleh melompat atau terputus secara visual.
- Sistem menerapkan algoritma *zero-filling* di sisi server: setiap bulan yang kosong secara eksplisit diisi dengan nilai `0` untuk Revenue, Cost, dan Outstanding. Hal ini menjamin kurva visual grafik tetap berkesinambungan dan jujur mencerminkan ketiadaan data transaksi.

### 2.8 Arsitektur Refresh Terdekupel (*Decoupled Refresh*)
- Pada versi sebelumnya, tombol "Refresh" pada halaman penagihan memicu prosedur kalkulasi ulang manajerial tingkat tinggi yang membutuhkan hak akses supervisor (`canManage`). Akibatnya, ketika staf biasa menekan tombol Refresh, sistem memunculkan galat `403 Forbidden`.
- Sistem kini mengadopsi arsitektur refresh terdekupel: tombol Refresh menjalankan pemuatan data tabel secara murni bagi seluruh pengguna. Pemanggilan evaluasi kalkulasi manajerial hanya dijalankan secara non-blocking jika pengguna teridentifikasi memiliki peran manajemen, sehingga staf dapat bekerja dengan lancar tanpa gangguan galat otorisasi.

---

## BAB 3: PETA ALUR LOGIKA KESELURUHAN (*END-TO-END DATA PIPELINE*)

### 3.1 Diagram Aliran Data Sistem Terpadu (Mermaid Flowchart)

```mermaid
flowchart TD
    %% Lapisan Dokumen & Ingestion
    subgraph S1["1. INGESTION & VALIDASI BERKAS"]
        A["Dokumen Asli (.xlsx / .xls / .pdf)"] --> B["Antarmuka Drag-and-Drop (/uploaded-documents)"]
        B --> C["Preflight Parsing & Header Verification"]
        C -->|Format Ditolak / CSV / Rusak| D["Tabel Galat (c1_document_validation_errors)<br/>Status: REJECTED"]
        C -->|Format & Skema Valid| E["Upload Berkas Biner ke Bucket c1-document-uploads"]
        E --> F["Resolusi Customer Kanonikal (c1_resolve_uploaded_customers)"]
        F --> G["Staging Tables:<br/>- c1_company_sales_staging_rows<br/>- c1_outstanding_staging_rows"]
        G --> H["Pencatatan Dokumen Sukses (c1_document_uploads)<br/>Status: VALIDATED"]
    end

    %% Lapisan Agregasi & Analitik
    subgraph S2["2. AGREGASI & VISUALISASI FINANSIAL"]
        H --> I["Sales Overview Engine<br/>RPC: c1_get_sales_overview_analytics"]
        I --> J["Dashboard Sales Overview (/sales-overview)<br/>Revenue, Cost, Profit, Margin, Zero-Filled Trends"]
        
        H --> K["Customer Analytics Engine<br/>RPC: c1_get_customer_analytics"]
        K --> L["Portofolio 917+ Customer (/customer-analytics)<br/>DSO, Profitability, Payment Trend, MAWB Cleaned"]
        L --> M["Detail Customer (/customer-analytics/id)<br/>Invoices, Live Code Search, Dynamic Payment Cycle"]
    end

    %% Lapisan Overdue & Penagihan
    subgraph S3["3. DETEKSI DINI & SIKLUS PENAGIHAN"]
        H -->|Berkas Outstanding| N["Prosedur Basis Data:<br/>c1_refresh_overdue_alerts(eval_date)"]
        N --> O["Tabel Proyeksi Overdue (c1_overdue_alert)<br/>Aging: Watchlist, Medium Risk, High Risk"]
        O --> P["Overdue Alert Center (/overdue-alert)<br/>KPI Cards, Multidimensional Filters, Checklist Selection"]
        
        P -->|Manajemen Menetapkan Staf| Q["Penugasan PIC (POST /api/v1/overdue/assign)<br/>Buku Besar: c1_assignment"]
        P -->|Staf Mencatat Follow-up| R["Formulir Follow-up (/overdue-alert/id/create)<br/>Promise Date, Actions, Notes, Payment Amount"]
    end

    %% Lapisan Otomatisasi Pelunasan
    subgraph S4["4. OTOMASISASI SETTLEMENT & REVERSAL"]
        R -->|Status COMPLETED| S["Auto-Settlement Engine<br/>(recordSettlementPaymentInSupabase)"]
        S --> T["Insert Transaksi ke c1_payment_transactions<br/>Ref: SETTLE-assignmentId"]
        T --> U["Hapus Invoice dari c1_overdue_alert"]
        U --> V["Customer Analytics Terupdate Instan<br/>Status Invoice: PAID, Tren Pembayaran Naik"]
        
        R -.->|Hapus/Ubah Log COMPLETED| W["Auto-Reversal Engine<br/>(reverseSettlementPaymentInSupabase)"]
        W -.-> X["Hapus Transaksi SETTLE dari c1_payment_transactions"]
        X -.-> Y["Invoice Muncul Kembali di c1_overdue_alert"]
    end

    %% Hubungan Antar Modul
    H -.->|Staff Menghapus Dokumen| Z["Atomic Deletion:<br/>c1_delete_uploaded_document<br/>Cascade Staging & Refresh Metrik"]
```

### 3.2 Siklus Hidup Transaksi dari Unggah Dokumen hingga Pelunasan
1. **Langkah Inisiasi (Ingestion)**: Staf mengunggah berkas `OUTSTANDING_REPORT` bulanan melalui halaman `/uploaded-documents`.
2. **Validasi & Penataan Staging**: Sistem memvalidasi kelengkapan kolom, mengaitkan invoice dengan customer, dan menyimpan baris data di `c1_outstanding_staging_rows`.
3. **Penyebaran Analitik**:
   - Angka piutang langsung memperbarui kartu *Total Outstanding* di halaman `Sales Overview`.
   - RPC `c1_get_customer_analytics` menghitung ulang saldo piutang dan DSO setiap customer di halaman `Customer Analytics`.
4. **Deteksi Overdue Otomatis**: Prosedur `c1_refresh_overdue_alerts` membandingkan tanggal jatuh tempo tagihan terhadap tanggal hari ini. Tagihan yang menunggak lebih dari 30 hari otomatis terbit di halaman `Overdue Alert`.
5. **Penugasan & Tindak Lanjut**: Manajer menugaskan PIC penagih. Staf penagih melakukan follow-up ke klien, mencatat janji bayar, dan saat dana masuk, menandai status sebagai `COMPLETED`.
6. **Pelunasan & Rekonsiliasi Otomatis**: Tagihan seketika hilang dari daftar alert, tercatat di riwayat kas masuk `c1_payment_transactions`, dan status tagihan di halaman profil customer langsung berubah menjadi `PAID` (Lunas).

---

## BAB 4: BEDAH DETAIL CARA KERJA PER HALAMAN C1 (*THE PAGE-BY-PAGE STORY*)

Mari kita pelajari cara kerja setiap halaman seolah-olah kita sedang mendemonstrasikan sistem ini secara langsung di hadapan dewan penguji dan pimpinan manajemen.

---

### 4.1 Halaman 1: Document Upload & Ingestion (`/uploaded-documents`)

Halaman ini merupakan **pintu gerbang utama** masuknya seluruh data operasional dan keuangan ke dalam ekosistem C1.

#### A. Alur Kerja Langkah-demi-Langkah (*Step-by-Step Flow*):
1. **Pemilihan & Pemuatan Berkas**:
   - Pengguna membuka modal unggah dokumen dan memilih tipe dokumen yang akan diproses:
     - `COMPANY_SALES_REPORT`: Memuat data penjualan omset dan rincian biaya operasional.
     - `OUTSTANDING_REPORT`: Memuat data tagihan piutang dan tanggal jatuh tempo.
   - Pengguna menarik berkas (*drag-and-drop*) atau memilih berkas via file browser.
2. **Validasi Preflight di Sisi Klien & Server**:
   - **Batas Ukuran & Format**: Sistem membatasi ukuran maksimal 5MB dan hanya menerima format `.xlsx`, `.xls`, atau `.pdf` berbasis teks. File bertipe `.csv` langsung ditolak dengan pesan kesalahan ramah (*CSV is not supported; please convert to XLSX*).
   - **Pencegahan CSRF**: Permintaan upload memeriksa header `Origin` untuk memastikan request berasal dari domain aplikasi internal yang sah.
   - **Pemeriksaan Hak Akses**: Hanya pengguna bertaraf Staf (`canUpload === true`) yang berhak melakukan upload. Role Management dibatasi ke hak baca (*view-only*).
3. **Pemeriksaan Skema Kolom Wajib**:
   - Parser membaca baris teratas file dan mencocokkan keberadaan kolom wajib:
     - *Sales Report*: Wajib memiliki kolom `period/month`, `customer name`, `revenue`, dan kolom biaya operasional (`trucking`, `handling`, `storage`, dll).
     - *Outstanding Report*: Wajib memiliki kolom `invoice number`, `customer name`, `outstanding amount`, dan `due date`.
   - Jika kolom hilang, baris kosong, atau tipe data nominal berisi teks rusak, sistem mencatat galat per baris ke `c1_document_validation_errors` dan menandai status dokumen sebagai `rejected` tanpa menyimpan file asli ke penyimpanan awan.
4. **Penyimpanan Berkas Asli & Ingestion Staging**:
   - Jika seluruh baris lolos validasi, file fisik disimpan ke bucket penyimpanan Supabase Storage `c1-document-uploads` dengan enkripsi checksum SHA-256.
   - Sistem memanggil RPC `c1_resolve_uploaded_customers`. Jika customer pada berkas adalah entitas baru yang belum ada di master database, sistem secara cerdas membuat entitas baru di `c1_customer` dengan penanda provenance `source_type = 'UPLOAD'`.
   - Seluruh baris data disuntikkan secara massal (*bulk insert*) ke tabel staging terkait: `c1_company_sales_staging_rows` atau `c1_outstanding_staging_rows`.
   - Status dokumen pada `c1_document_uploads` diperbarui menjadi `validated`.
5. **Pemicuan Reaktif Otomatis**:
   - Jika berkas yang diunggah adalah `OUTSTANDING_REPORT`, sistem langsung memicu eksekusi fungsi basis data `evaluateOverdueAlertsInSupabase()` agar deteksi piutang tertunggak langsung terproyeksikan secara seketika.
6. **Penghapusan Mandiri Dokumen (*Self-Service Deletion*)**:
   - Jika staf menyadari salah mengunggah berkas, staf dapat menekan tombol tempat sampah merah (*Delete Document*).
   - Penghapusan memanggil fungsi stored procedure `c1_delete_uploaded_document` yang bekerja secara transaksional (*atomic*):
     1. Menghapus baris staging terkait (menggunakan foreign key `ON DELETE CASCADE`).
     2. Membersihkan customer upload yatim via `c1_cleanup_unreferenced_upload_customers` jika customer tersebut tidak lagi memiliki data di dokumen lain.
     3. Mengkalkulasi ulang tabel metrik makro `c1_macro_metric`.
     4. Mencatat rekam jejak penghapusan ke tabel audit permanen `c1_document_deletion_audit`.

#### B. Komponen & API Terkait:
- **Halaman**: `app/uploaded-documents/page.tsx`
- **Komponen Formulir**: `components/UploadForm/uploadform.tsx`
- **Route Handler API**:
  - `POST /api/v1/documents/upload`: Menerima FormData berkas dan memproses validasi hingga staging.
  - `GET /api/v1/uploaded-documents`: Mengambil daftar riwayat dokumen dengan filter tipe, status, dan pagination.
  - `GET /api/v1/documents/[id]/preview`: Mengambil sampel baris staging tervalidasi.
  - `GET /api/v1/documents/[id]/validation`: Mengambil temuan galat baris per baris.
  - `GET /api/v1/documents/[id]/download`: Menghasilkan URL unduhan berkas asli berbatas waktu (*signed URL*).
  - `DELETE /api/v1/documents/[id]`: Menghapus berkas, membersihkan staging, dan merollback metrik makro.

---

### 4.2 Halaman 2: Sales Overview (`/sales-overview`)

Halaman ini adalah **ruang kendali visual eksekutif** yang dirancang untuk Direktur Keuangan, Manajer Akuntansi, dan Tim Operasional guna membaca kesehatan performa makro perusahaan.

```
+---------------------------------------------------------------------------------------------------+
|  SALES OVERVIEW                                                      [Periode: 6 Bulan v] [Ekspor] |
+---------------------------------------------------------------------------------------------------+
|  [ Total Revenue ]     [ Total Cost ]     [ Sales Profit ] (Margin 28.4%)     [ Total Outstanding ] |
|  Rp 42.850.000.000     Rp 30.680.000.000  Rp 12.170.000.000                   Rp 8.420.000.000    |
+---------------------------------------------------------------------------------------------------+
|  GRAFIK TREN BULANAN (Area Stacked Chart - Zero-Filled)                                           |
|  Rp                                                                                               |
|  50M |           .---*---.                  * Revenue                                             |
|  40M |      .---*         *---.             * Total Cost                                          |
|  30M |  ---*                   *---         * Total Outstanding                                   |
|  20M |                                                                                            |
|  10M |                                                                                            |
|   0M +-------+-------+-------+-------+-------+-------+                                            |
|     Mei     Jun     Jul     Agu     Sep     Okt                                                   |
+---------------------------------------------------------------------------------------------------+
|  [ Recent Documents Panel (5 Berkas Terkini) ]       [ Quick Overdue Alerts (Tagihan Kritis) ]     |
+---------------------------------------------------------------------------------------------------+
```

#### A. Cara Kerja & Logika Finansial:
1. **Kartu Indikator Makro Keuangan**:
   - **Revenue**: Menampilkan total omset kotor dari seluruh berkas sales tervalidasi pada periode terpilih.
   - **Cost**: Akumulasi biaya riil operasional armada dan vendor pelabuhan.
   - **Sales Profit & Net Margin Ratio**: Selisih bersih antara Revenue dan Cost, disertai persentase rasio margin. Jika margin turun drastis di bawah standar industri (< 15%), manajemen langsung dapat mengevaluasi efisiensi biaya vendor.
   - **Total Outstanding**: Total saldo tagihan piutang yang belum terbayar dari berkas outstanding tervalidasi.
2. **Kontrol Rentang Waktu Fleksibel (*MonthRangePicker*)**:
   - Pengguna dapat memilih preset instan: `1 Bulan`, `3 Bulan`, `6 Bulan`, atau `12 Bulan` terakhir.
   - Pengguna juga dapat memilih rentang kustom (*start period* hingga *end period*) melalui kalender pemilih bulan yang intuitif.
3. **Grafik Deret Waktu Zero-Filled (*Continuous Time-Series*)**:
   - Grafik area bertumpuk (*stacked area chart*) merender pergerakan bulanan Revenue, Cost, dan Total Outstanding.
   - Server secara otomatis menginjeksi bulan kosong dengan angka 0, sehingga kurva grafik tidak pernah terputus secara janggal.
4. **Integrasi Dokumen Terkini & Pratinjau**:
   - Pada sisi kanan bawah dasbor, terdapat panel *Recent Documents* yang menampilkan 5 dokumen terakhir yang diunggah.
   - Pengguna dapat mengklik nama dokumen untuk membuka modal pratinjau data staging langsung tanpa harus berpindah ke halaman Document Upload.
5. **Modal Ekspor Multi-Format**:
   - Tombol "Export" membuka dialog pilihan format Excel, PDF, atau CSV yang mencerminkan rentang periode yang sedang aktif dilihat.

#### B. Komponen & API Terkait:
- **Halaman**: `app/sales-overview/page.tsx`
- **Komponen Presentasi**: `components/Sales Overview/SalesOverview.tsx`, `chart.tsx`, `DocumentsPanel.tsx`, `SalesOverviewExportModal.tsx`.
- **Route Handler API**: `GET /api/v1/analytics/macro?start_period=YYYY-MM&end_period=YYYY-MM`  
  Endpoint ini memanggil RPC PostgreSQL `c1_get_sales_overview_analytics` dan mengembalikan ringkasan metrik, deret waktu bulanan, serta daftar alert tagihan terkait.

---

### 4.3 Halaman 3: Customer Analytics & Customer Breakdown (`/customer-analytics`)

Halaman ini menjawab pertanyaan strategis manajemen: *"Dari ratusan customer yang dilayani Andima, siapa yang memberikan keuntungan terbesar, siapa yang biaya operasionalnya paling membebani, dan siapa yang pembayaran tagihannya paling lambat?"*

#### A. Cara Kerja & Logika Komputasi:
1. **Portofolio Dinamis 917+ Customer**:
   - Sistem tidak membatasi kuota 51 customer seperti prototype lama, melainkan membaca seluruh customer aktif dari basis data secara dinamis.
2. **Algoritma Deduplikasi Kanonikal & Pembersihan Nomor MAWB**:
   - Seringkali staf logistik mencatat customer seperti `"PT Samudera Logistik 17278941"`, di mana `17278941` adalah nomor dokumen airway bill.
   - Prosedur basis data `c1_get_customer_analytics` membersihkan nomor tersebut secara otomatis menggunakan pencocokan ekspresi reguler (*regex trimming*), lalu mengelompokkan transaksi tersebut ke entitas induk kanonikal `"PT Samudera Logistik"`.
   - Kode customer dari berbagai cabang juga dihimpun ke dalam satu array `customer_codes` dan `customer_aliases`.
3. **Kalkulasi Metrik Granular per Entitas**:
   - Untuk setiap customer, sistem mengagregasikan:
     - `Revenue`: Total penjualan kargo untuk klien tersebut.
     - `Cost`: Total biaya operasional yang dihabiskan untuk melayani klien tersebut.
     - `Sales Profit`: Keuntungan kotor dari klien tersebut.
     - `Total Outstanding`: Sisa saldo piutang yang belum dilunasi.
     - `DSO (Days Sales Outstanding)`: Rata-rata hari yang dibutuhkan klien tersebut untuk melunasi tagihannya.
     - `Payment Trend`: Analisis arah tren pembayaran multi-bulan (`Up` hijau jika pembayaran membaik, `Down` merah jika pembayaran menurun, `Stable` abu-abu jika konstan, atau `Inactive` jika tidak ada pembayaran).
4. **Pencarian Cepat, Filter Cabang, dan Sorting**:
   - Mendukung pencarian teks instan nama atau kode customer.
   - Filter kantor cabang (Jakarta, Semarang, Surabaya, Balikpapan, atau Semua Cabang).
   - Pengurutan (*sorting*) berdasarkan kolom profit terbesar, outstanding tertinggi, atau DSO terlama untuk mengidentifikasi akun-akun yang memerlukan penanganan khusus.

#### B. Komponen & API Terkait:
- **Halaman**: `app/customer-analytics/page.tsx`
- **Komponen KPI**: `components/KpiSummaryCards.tsx`
- **Route Handler API**: `GET /api/v1/customers/analytics`  
  Menerima parameter `page`, `limit`, `branch`, `search`, `sortBy`, `sortOrder`, dan memanggil RPC PostgreSQL `c1_get_customer_analytics`.

---

### 4.4 Halaman 4: Customer Detail & Siklus Pembayaran (`/customer-analytics/[customerId]`)

Ketika salah satu baris customer pada halaman Customer Analytics diklik, sistem membuka halaman penelusuran profil penuh pelanggan (*Full Customer Detail Page*).

#### A. Bagian-Bagian Antarmuka & Fungsinya:
1. **Rangkuman Profil & Kartu KPI Klien**:
   - Menampilkan Nama Legal Perusahaan, NPWP, Kantor Cabang Utama, Sales Profit, Biaya Bulan Berjalan, dan Total Outstanding.
2. **Tabel Customer Codes dengan Pencarian Teks Real-Time**:
   - Berdasarkan hasil pemolesan sistem terbaru, kolom kaku *"Overdue Status"* dan tombol filter statis telah dieliminasi dan digantikan oleh kotak pencarian (*Search Bar*) interaktif.
   - Pengguna dapat mengetikkan kode cabang, nama cabang, atau nomor ID klien untuk memfilter baris kode secara instan di peramban. Mengklik salah satu kode membuka modal detail `CustomerCodeDetailModal`.
3. **Tabel Rincian Invoice & Status Pelunasan**:
   - Menampilkan seluruh nomor invoice yang terbit untuk customer ini.
   - Setiap baris merinci: Tanggal Terbit, Nomor Invoice, Nomor MAWB/Job, Tanggal Jatuh Tempo, Nilai Tagihan Asli, Sisa Saldo, dan Badge Status:
     - `PAID` (Lencana Hijau): Menunjukkan invoice telah lunas 100% dengan sisa tagihan Rp 0.
     - `PARTIAL` (Lencana Kuning): Menunjukkan telah ada pembayaran sebagian namun belum lunas.
     - `UNPAID` (Lencana Abu-abu): Tagihan belum menerima pembayaran sama sekali.
4. **Grafik Tren Siklus Pembayaran Dinamis (*Payment Trend Chart*)**:
   - Menampilkan grafik batang riwayat pembayaran kas masuk per bulan.
   - **Rentang Dinamis**: Rentang waktu grafik tidak terkunci pada bulan penjualan lama, melainkan membentang dinamis hingga bulan pembayaran transaksi terbaru (termasuk bulan berjalan, misalnya November 2026).
5. **Modal Interaktif "Recent Payments"**:
   - Di sudut atas kartu Tren Pembayaran, terdapat tombol bertuliskan *"Recent Payments"*.
   - Mengklik tombol ini membuka modal dialog modern yang menampilkan daftar seluruh invoice yang baru saja diselesaikan beserta tanggal pembayaran, nomor referensi transaksi (`SETTLE-...`), nominal pelunasan dalam Rupiah, dan status Lunas, dilengkapi tombol refresh mandiri.
6. **Formulir Pencatatan Pembayaran Manual (Staff Only)**:
   - Staf penagihan dapat mencatat pembayaran parsial atau pelunasan langsung pada invoice tertentu dengan memasukkan nominal, tanggal bayar, dan nomor referensi kas bank.

#### B. Komponen & API Terkait:
- **Halaman**: `app/customer-analytics/[customerId]/page.tsx`
- **Komponen Utama**: `components/CustomerAnalyticsDetail.tsx`, `CustomerPaymentTrendChart.tsx`, `CustomerCodeDetailModal.tsx`, `InvoiceDetailModal.tsx`.
- **Route Handler API**:
  - `GET /api/v1/customers/[customerId]/analytics`: Mengambil profil dan KPI lengkap customer (dilengkapi cache-busting `refresh=${Date.now()}`).
  - `GET /api/v1/customers/[customerId]/invoices`: Mengambil rincian invoice dan status pelunasan riil.
  - `GET /api/v1/customers/[customerId]/payments`: Mengambil transaksi pembayaran tervalidasi riil dari `c1_payment_transactions` yang dipetakan ke keluarga customer kanonikal.
  - `PATCH /api/v1/customers/[customerId]/invoices`: Mencatat penerimaan kas pembayaran manual oleh staf.

---

### 4.5 Halaman 5: Overdue Alert Center & Pusat Kendali Penagihan (`/overdue-alert`)

Halaman ini berfungsi sebagai **radar deteksi dini dan pusat komando operasional penagihan** bagi tim Credit Control & Recovery.

```
+---------------------------------------------------------------------------------------------------+
|  OVERDUE ALERT CENTER                                                 [Refresh] [Assign PIC Batch] |
+---------------------------------------------------------------------------------------------------+
|  [ Total Invoices ]      [ Total Overdue ]      [ High Risk (>60d) ]      [ Active Debtors ]      |
|  28 Tagihan              Rp 2.450.000.000       Rp 980.000.000            14 Perusahaan           |
+---------------------------------------------------------------------------------------------------+
|  Filter: [Semua Cabang v]  Aging: [1-30d | 31-60d | >60d]  Status: [Title Case Status v] [Cari...] |
+---------------------------------------------------------------------------------------------------+
|  [x] | Invoice No   | Customer Name        | Due Date    | Days Overdue | Risk Status | PIC Staf  |
|  [v] | INV-2026-081 | PT Samudera Perkasa  | 15 Jul 2026 | 119 Hari     | High Risk   | Hendrawan |
|  [v] | INV-2026-094 | Logistik Nusantara   | 10 Agu 2026 | 93 Hari      | High Risk   | Belum Ada |
|  [ ] | INV-2026-112 | PT Mega Trans Utama  | 20 Okt 2026 | 22 Hari      | Watchlist   | Budi R.   |
+---------------------------------------------------------------------------------------------------+
|  (Aksi Cepat Aktif: 2 Baris Dipilih -> [Tugaskan PIC Sekaligus] )          [Halaman 1 dari 4]    |
+---------------------------------------------------------------------------------------------------+
```

#### A. Fitur-Fitur Kunci & Keunggulan Arsitektur:
1. **Deteksi Otomatis & 4 Kartu KPI Eksekutif**:
   - Begitu dokumen outstanding masuk, fungsi stored procedure basis data `c1_refresh_overdue_alerts` menghitung selisih hari terhadap tanggal evaluasi.
   - Empat kartu KPI merangkum: Total Lembar Invoice Tertunggak, Total Nominal Piutang Tertunda, Total Piutang Kategori High Risk (> 60 hari), dan Jumlah Entitas Customer yang memiliki kasus penunggakan aktif.
2. **Filter Multi-Dimensi Berlabel Baku (*Title Case*)**:
   - Filter Cabang (Jakarta, Semarang, Surabaya, Balikpapan).
   - Filter Usia Tunggakan (*Aging Buckets*): Semua Bucket, 1 - 30 Hari, 31 - 60 Hari, dan > 60 Hari.
   - Filter Status Resiko Title Case: `All`, `High Risk`, `Medium Risk`, `Watchlist`, `Negotiation`.
   - Kotak pencarian cepat mencocokkan nomor invoice, nama entitas customer, maupun nomor NPWP.
3. **Seleksi Baris & Aktivasi Tombol Checklist Massal**:
   - Staf atau manajer dapat mencentang satu atau banyak baris invoice menggunakan checkbox.
   - Memilih baris tagihan secara otomatis memunculkan tombol checklist aksi cepat di antarmuka untuk penugasan PIC secara massal.
4. **Modal Pratinjau Invoice Lengkap (*Invoice Preview Modal*)**:
   - Mengklik nomor invoice membuka modal dialog pratinjau yang merinci nomor invoice, nama klien, NPWP, kantor cabang, tanggal jatuh tempo, nominal asli, sisa tagihan, dan PIC saat ini.
   - **Penyelarasan Desain Terkini**: Wadah kotak ikon peringatan dekoratif telah dieliminasi untuk menghasilkan tata letak judul modal yang rata (*uncluttered*). Tombol "+ Add Progress" pada footer modal otomatis disembunyikan bagi pengguna `MANAGEMENT` dan hanya tampil untuk role `STAFF`.
5. **Arsitektur Refresh Bebas Galat 403 (*No-403 Refresh*)**:
   - Tombol "Refresh" di sudut kanan atas memuat ulang data tabel, opsi daftar staf, dan riwayat penugasan secara independen. Evaluasi ulang mutasi hanya dieksekusi jika pengguna memiliki role `MANAGEMENT` tanpa memblokir atau menampilkan galat pada akun `STAFF`.

#### B. Komponen & API Terkait:
- **Halaman**: `app/overdue-alert/page.tsx`
- **Komponen Presentasi**: `components/OverdueAlertView.tsx`, `OverdueInvoicePreviewModal.tsx`.
- **Route Handler API**:
  - `GET /api/v1/overdue-alerts`: Mengambil daftar invoice overdue, kartu KPI, dan opsi filter operasional.
  - `POST /api/v1/overdue-alerts`: Menjalankan evaluasi ulang atau penugasan PIC massal (Khusus Management).
  - `GET /api/v1/overdue/staff`: Mengambil daftar profil staf CCR aktif untuk opsi penugasan PIC.

---

### 4.6 Halaman 6: Overdue Follow-up & Penugasan PIC (`/overdue-alert/[invoiceId]/create` & `edit`)

Halaman ini adalah **tempat kerja harian staf penagihan** untuk mencatat setiap interaksi dengan pelanggan, sekaligus tempat manajemen menetapkan tanggung jawab personel penagih.

#### A. Penegakan Peran Ketat (*Strict RBAC Matrix*):
Sistem menerapkan pemisahan wewenang yang tegas antara Manajer dan Staf:

| Aksi / Bagian Fitur | Role MANAGEMENT | Role STAFF | Catatan Perlindungan Sistem |
| --- | :---: | :---: | --- |
| **Menetapkan / Mengubah PIC** | **BISA** | Tidak Bisa | Form Bagian 1 dapat disimpan oleh Management; Staf hanya melihat tampilan baca (*read-only*). |
| **Membuka Halaman Create Follow-up** | Ditolak | **BISA** | Management melihat *Restricted Access Card* dengan tombol pintas ke Edit PIC. |
| **Membuat Log Progres Penagihan Baru** | Ditolak (403) | **BISA** | API `POST /api/v1/overdue/[id]/progress` memblokir Management dengan kode `403 Forbidden`. |
| **Menyunting Log Terdahulu (Edit Log)** | Ditolak (403) | **BISA** | Tombol pensil disembunyikan bagi Management; API `PATCH` mengembalikan status `403`. |
| **Menghapus Log Riwayat (Delete Log)** | Ditolak (403) | **BISA** | Tombol tempat sampah disembunyikan bagi Management; API `DELETE` mengembalikan status `403`. |
| **Melihat Riwayat Timeline Aktivitas** | **BISA** | **BISA** | Keduanya dapat membaca audit trail penagihan secara transparan. |

#### B. Alur Pengisian Formulir Follow-up (`/overdue-alert/[id]/create`):
1. **Informasi Ringkasan Invoice**: Menampilkan kartu header invoice lengkap dengan sisa tagihan, hari jatuh tempo, dan badge status resiko.
2. **Pemilihan Status Tindak Lanjut (*Follow-up Status*)**:
   - `ASSIGNED`: Tagihan baru ditugaskan ke staf.
   - `IN_PROGRESS`: Staf sedang berkomunikasi aktif dengan divisi keuangan klien.
   - `PENDING`: Menunggu persetujuan internal klien atau kendala rekonsiliasi faktur pajak.
   - `COMPLETED`: Penagihan berhasil diselesaikan dan dana pembayaran telah diterima.
3. **Pencatatan Aksi Penagihan (*Action Taken*)**: Pilihan antara Panggilan Telepon (*Phone Call*), Pesan WhatsApp, Kunjungan Lapangan (*Field Visit*), Email Peringatan Formal, atau Negosiasi Termin.
4. **Komitmen Janji Bayar (*Promise to Pay Date*)**: Kalender pemilihan tanggal kapan pelanggan berjanji mentransfer dana.
5. **Catatan Kronologis Bebas (*Notes*)**: Catatan interaksi staf dengan pihak penanggung jawab customer (sistem mempertahankan bahasa asli masukan staf).
6. **Nominal Pembayaran Diterima (*Payment Amount*)**: Input mata uang Rupiah untuk mencatat nilai dana yang masuk saat status diubah menjadi `COMPLETED`.

#### C. Penyuntingan & Penghapusan Log Riwayat (`/overdue-alert/[id]/edit`):
- Pada halaman Edit Overdue, riwayat interaksi penagihan disajikan dalam bentuk linimasa (*activity timeline*).
- Setiap entri riwayat memiliki tombol **Edit Log** (ikon pensil) dan **Delete Log** (ikon tong sampah merah).
- **Dialog Konfirmasi Penghapusan Aman**: Menekan tombol Delete memunculkan modal dialog dengan efek latar belakang blur (*backdrop blur*) yang memperingatkan staf: *"Menghapus log pelunasan COMPLETED akan otomatis membalikkan transaksi pembayaran di modul Customer Analytics dan mengembalikan tagihan ini ke status overdue!"*

#### D. Komponen & API Terkait:
- **Halaman**: `app/overdue-alert/[invoiceId]/create/page.tsx` & `app/overdue-alert/[invoiceId]/edit/page.tsx`
- **Komponen Utama**: `components/OverdueInvoiceCreateView.tsx`, `OverdueInvoiceEditView.tsx`.
- **Route Handler API**:
  - `POST /api/v1/overdue/[invoiceId]/assign`: Menetapkan PIC penagih (Khusus Management).
  - `GET /api/v1/overdue/[invoiceId]/history`: Mengambil riwayat kronologis follow-up penagihan.
  - `POST /api/v1/overdue/[invoiceId]/progress`: Menambahkan catatan progres baru (Khusus Staff).
  - `PATCH /api/v1/overdue/[invoiceId]/progress`: Menyunting log progres lama (Khusus Staff).
  - `DELETE /api/v1/overdue/[invoiceId]/progress`: Menghapus entri log riwayat penagihan (Khusus Staff).

---

## BAB 5: JANTUNG OTOMASISASI: SIKLUS SETTLEMENT & PEMBALIKAN (*REVERSAL FLOW*)

Salah satu keunggulan teknis paling krusial dari modul C1 adalah sinkronisasi otomatis dua arah antara penagihan staf di lapangan dengan buku besar keuangan customer.

### 5.1 Alur Pelunasan Tagihan Otomatis (*Auto-Settlement*)

Ketika staf penagihan menyelesaikan follow-up dan memilih status `COMPLETED` pada formulir penagihan:
1. **Verifikasi Staging & Identitas Klien**: Fungsi backend `recordSettlementPaymentInSupabase` mencari data invoice terkait pada `c1_outstanding_staging_rows` untuk memperoleh nilai tagihan asli dan ID customer.
2. **Resolusi Entitas Kanonikal**: Sistem memanggil fungsi resolver untuk memastikan bahwa ID customer yang dikaitkan adalah entitas kanonikal yang valid pada tabel `c1_customer`.
3. **Penyisipan Transaksi Kas Masuk**: Sistem membuat rekaman transaksi pembayaran baru pada tabel `c1_payment_transactions` dengan parameter:
   - `invoice_number`: Nomor invoice terkait.
   - `customer_id`: ID customer kanonikal.
   - `amount`: Nominal pelunasan yang dimasukkan staf (atau nilai tagihan penuh).
   - `payment_date`: Tanggal hari ini atau tanggal pelunasan yang dipilih staf.
   - `reference_no`: Nomor referensi unik terstandarisasi dengan format `SETTLE-{assignmentId}`.
   - `entered_by`: UUID pengguna staf yang mencatat transaksi.
4. **Pembersihan Alert Overdue Aktif**: Sistem secara langsung mengeksekusi perintah `DELETE` pada tabel `c1_overdue_alert` untuk nomor invoice tersebut.
5. **Dampak Langsung pada Antarmuka**:
   - Tagihan **seketika menghilang** dari daftar tabel Overdue Alert Center.
   - Pada halaman Customer Analytics, tagihan langsung berpindah status menjadi badge hijau `PAID` dengan sisa saldo terutang Rp 0.
   - Grafik Tren Siklus Pembayaran (*Payment Trend*) customer tersebut langsung mengalami lonjakan positif karena transaksi bulan berjalan tercatat secara nyata, dan invoice tersebut langsung terdaftar pada modal dialog *Recent Payments*.

### 5.2 Pelestarian Riwayat Penugasan (*Foreign Key Decoupling*)
Pada rancangan basis data awal, terdapat batasan relasi asing (*foreign key cascade*) antara tabel penugasan dengan tabel alert overdue. Hal ini menyebabkan sebuah kelemahan fatal: *saat invoice lunas dan dikeluarkan dari tabel alert, seluruh riwayat kerja staf penagih di tabel penugasan ikut terhapus!*

Melalui migrasi basis data `20261109140000_preserve_assignment_history_on_settlement.sql`, batasan cascade tersebut telah resmi dilepas (*decoupled*):
- Kolom `invoice_id` pada tabel `c1_assignment` tetap berdiri kokoh sebagai catatan buku besar kronologis permanen.
- Sekalipun invoice telah lunas berbulan-bulan yang lalu dan dihapus dari `c1_overdue_alert`, audit trail kerja staf (kapan ditelepon, siapa PIC-nya, catatan apa yang dibuat) tetap tersimpan utuh dan dapat dibuka kapan saja melalui riwayat invoice.

### 5.3 Alur Pembalikan Pelunasan Otomatis (*Automatic Payment Reversal*)
Manusia dapat melakukan kesalahan penginputan. Bagaimana jika staf salah menandai invoice orang lain sebagai `COMPLETED`?

Sistem menyediakan mekanisme pemulihan otomatis (*auto-reversal*):
1. Staf membuka riwayat log pada halaman Edit Overdue dan menghapus entri pelunasan keliru tersebut (atau menyunting statusnya dari `COMPLETED` menjadi `IN_PROGRESS`).
2. Fungsi backend `reverseSettlementPaymentInSupabase` membaca nomor referensi `SETTLE-{assignmentId}`.
3. Transaksi pelunasan pada `c1_payment_transactions` seketika dihapus dari basis data.
4. Sistem memeriksa apakah invoice tersebut masih memiliki entri `COMPLETED` lain. Jika tidak ada, sistem langsung memicu ulang prosedur `evaluateOverdueAlertsInSupabase()`.
5. Invoice tersebut secara otomatis **dihidupkan kembali** di dalam tabel `c1_overdue_alert` dan kembali muncul sebagai piutang jatuh tempo aktif di dashboard. Di halaman Customer Analytics, status tagihan otomatis kembali menjadi `UNPAID`.

### 5.4 Diagram Sekuens Settlement & Reversal (Mermaid Sequence)

```mermaid
sequenceDiagram
    autonumber
    actor Staff as Staf Penagihan (STAFF)
    participant UI as Antarmuka Follow-up (Client)
    participant API as Route Handler (/api/v1/overdue/progress)
    participant Engine as Overdue API (supabaseOverdueApi)
    participant DB_Pay as c1_payment_transactions
    participant DB_Alert as c1_overdue_alert
    participant DB_Assign as c1_assignment
    participant CA as Customer Analytics UI

    %% Skenario 1: Pelunasan
    rect rgb(240, 253, 244)
    note right of Staff: SKENARIO A: PELUNASAN TAGIHAN (AUTO-SETTLEMENT)
    Staff->>UI: Submit Follow-up (Status: COMPLETED, Amount: Rp 50.000.000)
    UI->>API: POST /api/v1/overdue/[id]/progress
    API->>Engine: recordFollowUpProgressInSupabase()
    Engine->>DB_Assign: INSERT log baru (status: COMPLETED)
    Engine->>Engine: recordSettlementPaymentInSupabase()
    Engine->>DB_Pay: INSERT transaksi (ref: SETTLE-{assignmentId})
    Engine->>DB_Alert: DELETE FROM c1_overdue_alert WHERE invoice_id = id
    API-->>UI: 201 Created (Success)
    UI-->>Staff: Toast Notifikasi: Tagihan Berhasil Dilunasi!
    Staff->>CA: Buka Halaman Customer Analytics
    CA->>DB_Pay: Query Pembayaran Bulan Berjalan
    CA-->>Staff: Status Invoice = PAID (Rp 0), Tren Pembayaran Naik!
    end

    %% Skenario 2: Pembalikan
    rect rgb(254, 242, 242)
    note right of Staff: SKENARIO B: PEMBALIKAN PELUNASAN (AUTO-REVERSAL)
    Staff->>UI: Klik "Delete Log" pada entri COMPLETED
    UI->>API: DELETE /api/v1/overdue/[id]/progress
    API->>Engine: deleteFollowUpProgressInSupabase()
    Engine->>Engine: reverseSettlementPaymentInSupabase(assignmentId)
    Engine->>DB_Pay: DELETE FROM c1_payment_transactions WHERE ref = SETTLE-{id}
    Engine->>DB_Assign: DELETE FROM c1_assignment WHERE assignment_id = id
    Engine->>DB_Alert: evaluateOverdueAlertsInSupabase() (Restore Invoice)
    API-->>UI: 200 OK (Reversal Success)
    UI-->>Staff: Invoice Dikembalikan ke Daftar Overdue Alert Aktif!
    end
```

---

## BAB 6: GENERATOR EKSPOR STREAMING SISI KLIEN (*CLIENT-SIDE EXPORT ENGINE*)

Laporan keuangan dan rekap piutang seringkali dibutuhkan oleh manajemen dalam rapat dewan direksi atau untuk dibagikan kepada auditor eksternal secara offline.

### 6.1 Mengapa Menggantikan Antrean Server (*Serverless Direct Generation*)?
Pada arsitektur sistem lawas, ekspor laporan dilakukan dengan memasukkan permintaan ke tabel antrean server (`c1_export_request` dan `c1_export_file`), yang kemudian diproses oleh proses latar belakang (*background worker*) dan disimpan sebagai berkas fisik di server storage.

Pendekatan lama tersebut memiliki kelemahan:
- Membebani ruang penyimpanan server dengan ribuan file ekspor sementara yang sudah tidak terpakai.
- Memerlukan waktu tunggu (*polling queue*) yang membuat pengguna harus menunggu sebelum link unduhan muncul.
- Rentan kegagalan jika proses worker server kehabisan memori saat mengolah data berukuran besar.

Modul C1 kini menerapkan **Client-Side Direct Streaming Generator**:
- Data tabel yang sudah ada pada memori peramban langsung dikonversi menjadi format biner (*Blob*) menggunakan pustaka JavaScript modern.
- File terunduh secara instan ke laptop pengguna dalam hitungan detik tanpa membebani penyimpanan server sama sekali.
- Seluruh tabel antrean ekspor lawas telah dibersihkan secara resmi dari basis data.

### 6.2 Ekspor Excel (.xlsx) dengan Format Rupiah Korporat
- **Pustaka**: `exceljs`.
- **Fitur Tata Letak**:
  - Judul laporan korporat resmi (*Corporate Header*) memuat nama PT Andima Transportindo dan rentang periode yang aktif.
  - Pewarnaan sel kepala tabel (*header cells*) dengan latar biru elegan (`#155CFD`) dan teks putih tebal.
  - Seluruh kolom nominal uang diformat secara otomatis dengan format mata uang resmi: `Rp #,##0`.
  - Dilengkapi garis tepi (*borders*) tipis pada setiap sel data dan pengaturan lebar kolom otomatis (*auto-fit column width*).

### 6.3 Ekspor PDF (.pdf) Landscape Standar Laporan Eksekutif
- **Pustaka**: `jspdf` dan `jspdf-autotable`.
- **Fitur Tata Letak**:
  - Orientasi mendatar (*Landscape A4*) untuk memastikan seluruh kolom terlihat luas tanpa terpotong.
  - Kartu ringkasan KPI eksekutif pada bagian atas halaman pertama.
  - Pewarnaan baris tabel selang-seling (*zebra striping*) untuk memudahkan pembacaan data tabular multi-halaman.
  - Penomoran halaman otomatis (*Page X of Y*) dan stempel waktu pencetakan dokumen resmi (*Generated on: DD-MM-YYYY HH:mm WIB*).

### 6.4 Ekspor CSV (.csv) Standar RFC 4180
- Menghasilkan representasi teks terstruktur dengan pemisah koma berstandar internasional RFC 4180.
- Menggunakan encoding karakter `UTF-8` dengan *Byte Order Mark* (BOM) agar berkas dapat dibuka dengan sempurna di Microsoft Excel tanpa masalah karakter acak.

---

## BAB 7: CETAK BIRU BASIS DATA (*DATABASE BLUEPRINT*)

Setelah pembersihan basis data berkala (*Dead Tables Cleanup* per 9 November 2026), skema modul C1 beroperasi secara ramping dan teroptimasi menggunakan **tepat 10 tabel aktif**.

### 7.1 Inventori 10 Tabel Aktif Skema `c1_`

| No | Nama Tabel | Deskripsi & Peruntukan Bisnis | Kolom Utama & Batasan Kunci (FK / Unique) |
| :---: | :--- | :--- | :--- |
| **1** | `c1_document_uploads` | Buku besar utama pencatatan setiap berkas spreadsheet atau PDF yang diunggah staf. | `id` (UUID PK), `file_name` (Text), `document_type` (Enum: `COMPANY_SALES_REPORT` / `OUTSTANDING_REPORT`), `validation_status` (Enum: `uploaded`, `processing`, `validated`, `rejected`), `uploader_user_id` (UUID), `storage_path` (Text), `checksum` (Text SHA-256), `created_at` (Timestamptz). |
| **2** | `c1_company_sales_staging_rows` | Lapisan perantara (*staging*) penyimpan baris penjualan omset dan rincian biaya operasional kargo. | `id` (UUID PK), `document_id` (UUID FK -> `c1_document_uploads` ON DELETE CASCADE), `period_month` (Date), `customer_name` (Text), `c1_customer_id` (UUID FK -> `c1_customer`), `revenue` (Numeric), `trucking_cost` (Numeric), `handling_cost` (Numeric), `storage_cost` (Numeric), `other_operational_cost` (Numeric), `total_cost` (Numeric). |
| **3** | `c1_outstanding_staging_rows` | Lapisan perantara penyimpan baris tagihan piutang dan jatuh tempo kargo. | `id` (UUID PK), `document_id` (UUID FK -> `c1_document_uploads` ON DELETE CASCADE), `invoice_number` (Text), `customer_name` (Text), `c1_customer_id` (UUID FK -> `c1_customer`), `outstanding_amount` (Numeric), `due_date` (Date), `job_number` (Text), `mawb` (Text). |
| **4** | `c1_customer` | Master entitas pelanggan, menggabungkan data master dan customer baru hasil unggah dokumen. | `customer_id` (UUID PK), `customer_code` (Text), `customer_name` (Text), `branch` (Text), `npwp` (Text), `active_status` (Boolean), `source_type` (Enum: `MASTER` / `UPLOAD`), `source_document_id` (UUID). |
| **5** | `c1_document_validation_errors` | Catatan audit per baris mengenai temuan galat atau peringatan saat berkas divalidasi. | `id` (UUID PK), `document_id` (UUID FK -> `c1_document_uploads` ON DELETE CASCADE), `row_number` (Integer), `field_name` (Text), `error_code` (Text), `error_message` (Text), `raw_value` (Text), `severity` (Enum: `ERROR` / `WARNING`). |
| **6** | `c1_document_deletion_audit` | Rekaman jejak audit permanen untuk setiap berkas yang dihapus oleh staf (termasuk alasan dan penghapus). | `audit_id` (UUID PK), `document_id` (UUID), `file_name` (Text), `document_type` (Text), `validation_status` (Text), `uploader_user_id` (UUID), `deleted_by` (UUID), `deleted_at` (Timestamptz DEFAULT now()). |
| **7** | `c1_macro_metric` | Tabel ringkasan bulanan hasil agregasi sales dan outstanding untuk pasokan data Sales Overview. | `metric_id` (UUID PK), `period_month` (Date UNIQUE), `revenue` (Numeric), `cost` (Numeric), `sales_profit` (Numeric GENERATED), `total_outstanding` (Numeric), `validation_status` (Text). |
| **8** | `c1_overdue_alert` | Tabel proyeksi tagihan yang sedang mengalami penunggakan aktif melewati tanggal jatuh tempo. | `alert_id` (UUID PK), `invoice_id` (Text UNIQUE), `c1_customer_id` (UUID FK -> `c1_customer`), `due_date` (Date), `days_overdue` (Integer), `overdue_alert` (Boolean), `alert_status` (Enum: `Watchlist`, `Medium Risk`, `High Risk`, `Negotiation`). |
| **9** | `c1_assignment` | Buku besar kronologis penugasan staf PIC, riwayat follow-up penagihan, dan komitmen janji bayar. | `assignment_id` (UUID PK), `invoice_id` (Text NOT NULL), `assigned_to` (Text), `assigned_by` (UUID), `assigned_at` (Timestamptz), `follow_up_status` (Text: `ASSIGNED`, `IN_PROGRESS`, `PENDING`, `COMPLETED`), `follow_up_action` (Text), `promise_date` (Date), `notes` (Text), `payment_amount` (Numeric), `updated_by` (UUID). |
| **10** | `c1_payment_transactions` | Rekaman transaksi riil penerimaan pembayaran kas dari customer (termasuk hasil auto-settlement). | `payment_id` (UUID PK), `invoice_number` (Text), `customer_id` (UUID FK -> `c1_customer`), `amount` (Numeric), `payment_date` (Date), `reference_no` (Text UNIQUE), `entered_by` (UUID), `created_at` (Timestamptz). |

### 7.2 Mengapa 5 Tabel Mati Dihapus (*Dead Tables Cleanup*)?
Dalam proses refaktorisasi arsitektur per 9 November 2026, 5 tabel lawas dihapus demi efisiensi dan integritas data:
1. `c1_mid_feed`: Tabel pengumpan eskalasi pihak ketiga lawas yang sudah tidak digunakan. Seluruh eskalasi kini terpusat di dalam modul C1.
2. `c1_customer_monthly_metrics`: Tabel pra-agregasi analitik bulanan yang sering mengalami *stale data* (data basi). Digantikan seutuhnya oleh fungsi RPC dinamis PostgreSQL `c1_get_customer_analytics`.
3. `c1_invoice_detail`: Tabel pelacak invoice usang yang duplikatif dengan staging piutang. Digantikan oleh `c1_outstanding_staging_rows` dan `c1_payment_transactions`.
4. `c1_export_request`: Antrean permintaan unduhan ekspor server yang lambat. Digantikan oleh ekspor streaming langsung di sisi peramban.
5. `c1_export_file`: Arsip berkas unduhan di server yang memakan kuota storage. Digantikan oleh generator Blob memori peramban.

### 7.3 Katalog Stored Procedure & Fungsi RPC PostgreSQL Otoritatif

#### 1. `c1_refresh_overdue_alerts(p_evaluation_date date)`
- **Tujuan**: Menghitung ulang seluruh proyeksi tagihan jatuh tempo secara komprehensif berdasarkan data outstanding tervalidasi pada tanggal evaluasi.
- **Logika Internal**:
  - Menghitung `days_overdue = p_evaluation_date - due_date`.
  - Mengabaikan tagihan yang belum jatuh tempo (`days_overdue <= 0`).
  - Mengabaikan tagihan yang sudah memiliki status tindak lanjut `COMPLETED` di `c1_assignment` atau memiliki pelunasan penuh di `c1_payment_transactions`.
  - Mengklasifikasikan status resiko ke format Title Case: `Watchlist` (1-30 hari), `Medium Risk` (31-60 hari), `High Risk` (> 60 hari).
  - Melakukan `UPSERT` ke tabel `c1_overdue_alert`.

#### 2. `c1_get_customer_analytics(p_start_date date, p_end_date date, p_search text, p_branch text, p_limit int, p_offset int)`
- **Tujuan**: Menghasilkan ringkasan analitik portofolio seluruh 917+ customer secara on-the-fly.
- **Logika Internal**:
  - Menggabungkan data dari staging penjualan, staging tagihan, dan pembayaran riil.
  - Melakukan deduplikasi nama entitas kanonikal dan pemotongan nomor MAWB tertempel.
  - Menghitung Sales Profit, Persentase Margin, Total Piutang, dan DSO.
  - Menghitung arah siklus pembayaran (*payment trend*) multi-bulan secara dinamis yang mencakup pembayaran bulan berjalan.

#### 3. `c1_resolve_uploaded_customers(p_document_id uuid, p_customers jsonb)`
- **Tujuan**: Memetakan daftar nama dan kode customer dari berkas unggahan ke master entitas `c1_customer`.
- **Logika Internal**: Mencocokkan nama dan kode; bila belum terdaftar, mendaftarkan customer baru secara otomatis dengan penanda `source_type = 'UPLOAD'`.

#### 4. `c1_delete_uploaded_document(p_document_id uuid, p_deleted_by uuid)`
- **Tujuan**: Menghapus dokumen mandiri secara atomik (*transaksional*).
- **Logika Internal**:
  - Mencatat metadata berkas ke `c1_document_deletion_audit`.
  - Menghapus baris pada staging (`c1_company_sales_staging_rows` / `c1_outstanding_staging_rows`).
  - Memanggil `c1_cleanup_unreferenced_upload_customers()` untuk menghapus customer upload yang tidak lagi terpakai di dokumen lain.
  - Mengkalkulasi ulang data metrik makro bulanan (`c1_macro_metric`).
  - Memicu evaluasi ulang alert overdue jika dokumen bertipe outstanding.

#### 5. `c1_cleanup_unreferenced_upload_customers(p_document_id uuid)`
- **Tujuan**: Membersihkan entitas customer bertipe `UPLOAD` yang sudah tidak memiliki referensi baris transaksi di staging sales, staging outstanding, overdue alert, maupun payment transactions.

---

## BAB 8: KATALOG ROUTE HANDLER API & MATRIKS OTORISASI

### 8.1 Matriks Kontrol Akses Berbasis Peran (*RBAC Matrix*)

Sistem menerapkan prinsip *Least Privilege*:

| Kelompok Fitur / Endpoint | Role MANAGEMENT (Supervisor/Manajer) | Role STAFF (Billing/Kolektor) | Perlindungan Keamanan |
| --- | :---: | :---: | --- |
| **Membaca Sales Overview** | Ya | Ya | Diperiksa via `canUseCcr(profile)` |
| **Membaca Customer Analytics** | Ya | Ya | Diperiksa via `canUseCcr(profile)` |
| **Membaca Overdue Alerts** | Ya | Ya | Diperiksa via `canUseCcr(profile)` |
| **Unggah Berkas Baru** | Tidak (403 Forbidden) | **Ya** | Diperiksa via `canUpload(profile)` |
| **Hapus Berkas Staging** | Tidak (403 Forbidden) | **Ya** | Diperiksa via `canUpload(profile)` & Origin CSRF |
| **Menetapkan Staf PIC** | **Ya** | Tidak (403 Forbidden) | Diperiksa via `canManage(profile)` |
| **Evaluasi Ulang Alert Overdue** | **Ya** | Tidak (Non-blocking) | Terdekupel dari tombol Refresh Staf |
| **Catat Progres Penagihan** | Tidak (403 Forbidden) | **Ya** | Ditolak tegas bagi Management |
| **Sunting & Hapus Log Progres** | Tidak (403 Forbidden) | **Ya** | Ditolak tegas bagi Management |
| **Ekspor Excel / PDF / CSV** | Ya | Ya | Diproses di memori browser |

---

### 8.2 Katalog Lengkap Endpoint API C1

#### A. Otentikasi & Akun
- **`POST /api/auth/login`**: Autentikasi pengguna, menerbitkan HttpOnly session cookie yang aman.
- **`POST /api/auth/logout`**: Mengakhiri sesi pengguna di server dan membersihkan cookie.
- **`GET /api/v1/account/me`**: Mengambil profil akun, nama lengkap, role (`MANAGEMENT` atau `STAFF`), dan izin fitur pengguna saat ini.

#### B. Pengelolaan Dokumen Mandiri
- **`POST /api/v1/documents/upload`**: Menerima file multipart/form-data, menjalankan parsing, validasi skema kolom, penyimpanan storage, resolusi customer, hingga pengisian baris staging. *(Khusus Staff)*.
- **`GET /api/v1/uploaded-documents`**: Mengambil daftar dokumen yang diunggah dengan filter tipe, status, dan pagination.
- **`GET /api/v1/documents/[id]/preview`**: Mengambil sampel baris data staging dari dokumen tervalidasi.
- **`GET /api/v1/documents/[id]/validation`**: Mengambil daftar rincian galat baris per baris untuk dokumen yang ditolak.
- **`GET /api/v1/documents/[id]/download`**: Menghasilkan signed URL unduhan berkas fisik asli dari Supabase Storage.
- **`DELETE /api/v1/documents/[id]`**: Menghapus dokumen, menghapus baris staging, membersihkan customer upload yatim, dan merefresh metrik makro. *(Khusus Staff)*.

#### C. Analitik Makro & Customer Analytics
- **`GET /api/v1/analytics/macro`**: Mengambil kartu metrik ringkasan makro dan deret waktu bulanan zero-filled berdasarkan `start_period` dan `end_period`.
- **`GET /api/v1/customers/analytics`**: Memanggil RPC `c1_get_customer_analytics` dengan parameter pencarian, filter cabang, sorting, dan rentang tanggal.
- **`GET /api/v1/customers/[customerId]/analytics`**: Mengambil profil mendalam customer tertentu dengan header `Cache-Control: no-cache`.
- **`GET /api/v1/customers/[customerId]/invoices`**: Mengambil rincian invoice dan status pelunasan riil untuk customer tertentu.
- **`GET /api/v1/customers/[customerId]/payments`**: Mengambil transaksi pembayaran riil dari `c1_payment_transactions` yang dipetakan ke keluarga customer kanonikal untuk menyuplai modal dialog *Recent Payments*.
- **`PATCH /api/v1/customers/[customerId]/invoices`**: Mencatat pembayaran kas masuk manual pada invoice tertentu. *(Khusus Staff)*.

#### D. Overdue Alert & Penagihan
- **`GET /api/v1/overdue-alerts`**: Mengambil daftar tagihan tertunggak aktif, KPI summary, dan filter operasional.
- **`POST /api/v1/overdue-alerts`**: Menjalankan aksi manajemen (`EVALUATE` untuk memicu evaluasi ulang, `ASSIGN_PIC` untuk penugasan massal). *(Khusus Management)*.
- **`GET /api/v1/overdue/staff`**: Mengambil daftar opsi staf CCR aktif untuk pilihan penugasan PIC.
- **`POST /api/v1/overdue/[invoiceId]/assign`**: Menetapkan atau mengalihkan staf PIC penagihan untuk invoice tertentu. *(Khusus Management)*.
- **`GET /api/v1/overdue/[invoiceId]/history`**: Mengambil riwayat kronologis follow-up penagihan untuk invoice tertentu. *(Staff & Management)*.
- **`POST /api/v1/overdue/[invoiceId]/progress`**: Menambahkan catatan progres tindak lanjut baru. Jika status diset `COMPLETED`, otomatis memicu alur settlement. *(Khusus Staff)*.
- **`PATCH /api/v1/overdue/[invoiceId]/progress`**: Menyunting isi catatan atau status follow-up terdahulu. *(Khusus Staff)*.
- **`DELETE /api/v1/overdue/[invoiceId]/progress`**: Menghapus entri follow-up terdahulu. Jika entri yang dihapus berstatus `COMPLETED`, sistem otomatis membalikkan pelunasan (*reversal*). *(Khusus Staff)*.

---

## BAB 9: RINGKASAN NILAI TAMBAH & KESIMPULAN PRESENTASI

Sistem C1 Credit Control & Recovery (CCR) PT Andima Transportindo mentransformasikan tata kelola keuangan perusahaan dari pengelolaan manual yang reaktif menjadi ekosistem digital yang proaktif, transparan, dan akuntabel.

### 5 Nilai Tambah Utama bagi PT Andima Transportindo:
1. **Likuiditas Kas Terjaga (*Healthy Cash Flow*)**: Melalui metrik DSO dan deteksi dini piutang di atas 30 hari, perusahaan dapat menekan angka tunggakan macet sebelum mengganggu pendanaan operasional armada logistik.
2. **Integritas Data Mutlak (*Zero-Leakage Ingestion*)**: Melalui validasi preflight, pemisahan lapisan staging, dan algoritma pembersihan nomor MAWB, data keuangan perusahaan terlindungi dari kekacauan pengetikan dan duplikasi entitas.
3. **Akuntabilitas & Audit Trail Permanen**: Setiap penugasan PIC, janji bayar klien, hingga rekaman penghapusan berkas tercatat secara permanen di basis data PostgreSQL yang tidak dapat dimanipulasi.
4. **Otomatisasi Tanpa Celah (*Seamless Auto-Settlement & Reversal*)**: Pelunasan tagihan oleh staf penagihan seketika menyelaraskan status tagihan dan grafik siklus pembayaran customer, sekaligus memberikan perlindungan pemulihan otomatis jika terjadi kesalahan manusiawi.
5. **Kesiapan Skalabilitas & Efisiensi Biaya**: Mengeliminasi beban antrean ekspor server dan tabel pra-agregasi yang berat, memungkinkan sistem mengolah portofolio ribuan pelanggan dan puluhan ribu invoice dengan kecepatan tinggi dan biaya server yang sangat efisien.

---

> **Status Kesiapan Operasional**:  
> Seluruh modul aktif telah melewati rangkaian pengujian otomatis **56/56 skenario lulus (100% Green)**, kepatuhan TypeScript dengan 0 error kompilasi, dan seluruh tampilan antarmuka telah diselaraskan memenuhi standar desain korporat modern PT Andima Transportindo.

