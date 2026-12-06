# MID Escalations Integration API Documentation

Dokumentasi ini menjelaskan cara tim MID mengambil data eskalasi invoice overdue dan log tindak lanjut (follow-up) dari modul Finance / CCR (`Andima-POS`) menggunakan HTTP REST API tanpa mengakses tabel database secara langsung.

---

## 1. Endpoint Overview

- **Primary URL:** `GET /api/v1/mid/escalations`
- **Alias URL:** `GET /api/v1/integrations/mid/escalations` *(mengembalikan payload identik, diselaraskan dengan konvensi `/api/v1/integrations/mid/*` di HRMS)*
- **Method:** `GET` (Read-Only)
- **Authentication:** Tidak memerlukan token, API Key, maupun session cookie login. Endpoint langsung mengembalikan data eskalasi dalam mode baca (*read-only*).
- **Cache Policy:** `Cache-Control: no-store, max-age=0` (selalu mengembalikan data real-time terbaru dari Neon Postgres).

---

## 2. Query Parameters (Opsional)

Semua parameter dikirim melalui query string URL:

| Parameter | Tipe | Default | Nilai Valid / Deskripsi |
| :--- | :--- | :--- | :--- |
| `status` | `string` | `all` | Filter status eskalasi. Nilai valid: `pending`, `in_progress`, `promise_to_pay`, `completed`, atau `all`. |
| `priority` | `string` | `all` | Filter prioritas keterlambatan. Nilai valid: `High`, `Medium`, `Low`, atau `all`. |
| `search` | `string` | `""` | Pencarian teks bebas (*case-insensitive*) pada `invoice_id`, `judul_issue`, `customer_name`, dan `staff_name`. |
| `page` | `number` | `1` | Nomor halaman pagination (`>= 1`). |
| `limit` | `number` | `20` | Jumlah baris per halaman (`1` sampai `100`). |

---

## 3. Unified Status & Priority Reference

Sistem CCR dan tabel MID menggunakan 1 template status lowercase yang seragam:

| Status Value | Arti & Kondisi |
| :--- | :--- |
| `pending` | Invoice overdue baru masuk dari dokumen Outstanding Report yang tervalidasi, dan belum memiliki log follow-up dari staf CCR (`staff_name = "Unassigned"`). |
| `in_progress` | Staf CCR sudah mulai melakukan tindak lanjut penagihan (misalnya Direct Visit, Chat WhatsApp/Others, atau Online Meeting). |
| `promise_to_pay` | Customer sudah memberikan komitmen tanggal pembayaran (`promise_date` terisi). |
| `completed` | Tagihan sudah dibayar / lunas (staf menandai follow-up `completed` beserta bukti bayar). |

Aturan **Priority** dihitung otomatis berdasarkan usia keterlambatan (`days_overdue`):
- `High`: `days_overdue > 60` hari
- `Medium`: `days_overdue > 30` sampai `60` hari
- `Low`: `days_overdue <= 30` hari

---

## 4. Response Format

### HTTP 200 OK

```json
{
  "data": [
    {
      "id": "5b79f8ef-0f54-4c0c-a5fb-17d7ec2b4d90",
      "invoice_id": "26 22942",
      "staff_name": "Budi Santoso",
      "judul_issue": "Invoice 26 22942 Overdue (45 hari)",
      "deskripsi_issue": "Customer berjanji melakukan transfer minggu depan.",
      "date": "2026-12-01T10:15:30.000Z",
      "priority": "Medium",
      "status": "promise_to_pay",
      "customer_name": "PT CEVA AIR OCEAN INDONESIA",
      "a1_customer_id": "c076d9a1-4c1b-4d3a-9d48-31e29949bba7",
      "outstanding_amount": 15000000,
      "days_overdue": 45,
      "follow_up_action": "Chat (WhatsApp / Others)",
      "promise_date": "2026-12-08",
      "last_notes": "Customer berjanji melakukan transfer minggu depan.",
      "log_id": "9f18c776-2e30-4f7c-8ab4-4d9d9c1f090e",
      "created_at": "2026-12-01T08:00:00.000Z",
      "updated_at": "2026-12-01T10:15:30.000Z"
    }
  ],
  "total": 309,
  "page": 1,
  "limit": 20,
  "totalPages": 16
}
```

### Penjelasan Field Item

| Field | Tipe | Deskripsi |
| :--- | :--- | :--- |
| `id` | `string (uuid)` | ID unik baris eskalasi di `c1_mid_escalations`. |
| `invoice_id` | `string` | Nomor invoice overdue (unik per invoice). |
| `staff_name` | `string` | Nama staf CCR terakhir yang mencatat/mengedit log follow-up (`"Unassigned"` jika masih `pending`). |
| `judul_issue` | `string` | Ringkasan issue invoice overdue. |
| `deskripsi_issue` | `string \| null` | Catatan tindak lanjut terbaru atau keterangan awal keterlambatan. |
| `date` | `string (ISO 8601)` | Timestamp log follow-up atau pencatatan eskalasi. |
| `priority` | `'High' \| 'Medium' \| 'Low'` | Tingkat prioritas berdasarkan `days_overdue`. |
| `status` | `'pending' \| 'in_progress' \| 'promise_to_pay' \| 'completed'` | Status tindak lanjut terkini. |
| `customer_name` | `string \| null` | Nama perusahaan customer dari master `a1_customers` / dokumen. |
| `a1_customer_id` | `string (uuid) \| null` | Foreign key ke `public.a1_customers(id)`. |
| `outstanding_amount` | `number` | Sisa nominal tagihan overdue (IDR). |
| `days_overdue` | `number` | Jumlah hari keterlambatan. |
| `follow_up_action` | `string \| null` | Kanal komunikasi follow-up (`Direct Visit`, `Chat (WhatsApp / Others)`, `Online Meeting`). |
| `promise_date` | `string (YYYY-MM-DD) \| null` | Tanggal janji bayar (terisi ketika status `promise_to_pay`). |
| `last_notes` | `string \| null` | Catatan mentah dari log follow-up terbaru. |
| `log_id` | `string (uuid) \| null` | ID log di `c1_follow_up_logs` yang menghasilkan pembaruan ini. |
| `created_at` | `string (ISO 8601)` | Waktu baris pertama kali dibuat. |
| `updated_at` | `string (ISO 8601)` | Waktu terakhir baris diperbarui oleh upload dokumen atau edit log staf. |

### Error Response (HTTP 500)

```json
{
  "error": {
    "code": "INTERNAL_SERVER_ERROR",
    "message": "Unable to process request."
  }
}
```

---

## 5. Contoh Pemanggilan API

### Menggunakan `curl`

```bash
# Ambil halaman pertama (20 data terbaru)
curl "http://localhost:3000/api/v1/mid/escalations"

# Filter status promise_to_pay dengan prioritas High dan pagination
curl "http://localhost:3000/api/v1/mid/escalations?status=promise_to_pay&priority=High&page=1&limit=50"

# Pencarian berdasarkan nama customer / nomor invoice / nama staf
curl "http://localhost:3000/api/v1/mid/escalations?search=CEVA"
```

### Menggunakan JavaScript / TypeScript (`fetch`)

```typescript
export interface MidEscalationItem {
  id: string;
  invoice_id: string;
  staff_name: string;
  judul_issue: string;
  deskripsi_issue: string | null;
  date: string;
  priority: "High" | "Medium" | "Low";
  status: "pending" | "in_progress" | "promise_to_pay" | "completed";
  customer_name: string | null;
  a1_customer_id: string | null;
  outstanding_amount: number;
  days_overdue: number;
  follow_up_action: string | null;
  promise_date: string | null;
  last_notes: string | null;
  log_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface MidEscalationsResponse {
  data: MidEscalationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function fetchCcrEscalations(params?: {
  baseUrl?: string;
  status?: "all" | "pending" | "in_progress" | "promise_to_pay" | "completed";
  priority?: "all" | "High" | "Medium" | "Low";
  search?: string;
  page?: number;
  limit?: number;
}): Promise<MidEscalationsResponse> {
  const baseUrl = (params?.baseUrl ?? "").replace(/\/$/, "");
  const query = new URLSearchParams();

  if (params?.status && params.status !== "all") query.set("status", params.status);
  if (params?.priority && params.priority !== "all") query.set("priority", params.priority);
  if (params?.search) query.set("search", params.search);
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  const res = await fetch(`${baseUrl}/api/v1/mid/escalations${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch MID escalations: HTTP ${res.status}`);
  }

  return res.json();
}
```

---

## 6. Sinkronisasi Data Otomatis di Sisi CCR

Tim MID tidak perlu melakukan polling perubahan skema atau sinkronisasi manual karena data di balik endpoint ini selalu diperbarui otomatis saat:
1. **Upload Outstanding Report baru**: Invoice overdue baru atau nominal terbaru langsung masuk/diperbarui dengan status awal `pending`.
2. **Staf CCR tambah / edit / hapus log follow-up**: Status, `staff_name`, `deskripsi_issue`, `follow_up_action`, dan `promise_date` langsung ter-update secara real-time.
3. **Pelunasan invoice (`completed`)**: Status berubah menjadi `completed` dan data tetap dipertahankan agar MID dapat melihat histori penyelesaian.
4. **Penghapusan dokumen Outstanding Report**: Invoice yang hanya berasal dari dokumen terhapus otomatis dibersihkan dari daftar eskalasi.


---

## 7. Sales Overview Macro Cards API (Dashboard MID)

Mengambil 4 kartu metrik makro Sales Overview (`revenue`, `cogs`/`cost`, `profit`, `outstanding`) untuk ditampilkan pada dashboard utama MID.

- **Primary URL:** `GET /api/v1/mid/sales-overview/macro`
- **Alias URL:** `GET /api/v1/integrations/mid/sales-overview/macro`
- **Method:** `GET` (Read-Only, tanpa token / session cookie)
- **Cache Policy:** `Cache-Control: no-store, max-age=0`

### Query Parameters (Opsional)

| Parameter | Tipe | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `start_period` | `string` | 2 bulan sebelum `end_period` | Awal periode (`YYYY-MM`). Harus `<= end_period`. |
| `end_period` | `string` | Bulan terbaru yang memiliki data tervalidasi (fallback: bulan UTC berjalan) | Akhir periode (`YYYY-MM`). |

> **Catatan Default Periode:** Jika `start_period` dan `end_period` tidak dikirim, endpoint otomatis memilih jendela 3 bulan terakhir dari data tervalidasi terbaru di `c1_company_sales_staging_rows` sehingga tidak mengembalikan nilai nol saat bulan kalender berjalan belum memiliki upload baru.

### Response Format (`200 OK`)

```json
{
  "data": {
    "period": {
      "start_period": "2026-06",
      "end_period": "2026-08"
    },
    "summary": {
      "revenue": 3291667970,
      "cost": 2806137197,
      "cogs": 2806137197,
      "profit": 485530773,
      "outstanding": 223888634
    },
    "meta": {
      "source": "c1_staging",
      "validation_status": "validated"
    }
  }
}
```

### Error Responses

- `400 Bad Request` (`INVALID_PERIOD`): jika format `start_period` / `end_period` bukan `YYYY-MM` atau `start_period > end_period`.
- `503 Service Unavailable` (`DATABASE_ERROR`): jika database analytics sedang tidak tersedia.

---

## 8. Sales & Cost Performance Trend API

Mengambil time-series bulanan untuk chart **Sales & Cost Performance Trend** pada dashboard MID.

- **Primary URL:** `GET /api/v1/mid/sales-overview/trend`
- **Alias URL:** `GET /api/v1/integrations/mid/sales-overview/trend`
- **Method:** `GET` (Read-Only, tanpa token / session cookie)
- **Cache Policy:** `Cache-Control: no-store, max-age=0`

### Query Parameters (Opsional)

| Parameter | Tipe | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `start_period` | `string` | 2 bulan sebelum `end_period` | Awal periode (`YYYY-MM`). Harus `<= end_period`. |
| `end_period` | `string` | Bulan terbaru yang memiliki data tervalidasi (fallback: bulan UTC berjalan) | Akhir periode (`YYYY-MM`). |

### Response Format (`200 OK`)

```json
{
  "data": {
    "period": {
      "start_period": "2026-06",
      "end_period": "2026-08"
    },
    "series": [
      {
        "period_month": "2026-08-01",
        "revenue": 1444135306,
        "cost": 1212999952,
        "cogs": 1212999952,
        "profit": 231135354,
        "outstanding": 216559670
      }
    ],
    "meta": {
      "source": "c1_staging",
      "validation_status": "validated"
    }
  }
}
```

### Contoh Pemanggilan (`curl`)

```bash
curl "http://localhost:3000/api/v1/mid/sales-overview/macro"
curl "http://localhost:3000/api/v1/mid/sales-overview/macro?start_period=2026-05&end_period=2026-08"
curl "http://localhost:3000/api/v1/mid/sales-overview/trend?start_period=2026-05&end_period=2026-08"
```

---

## 9. Overdue Invoices with Follow-up Logs API (Manager / MID Issue View)

Menyediakan daftar invoice overdue beserta riwayat lengkap log tindak lanjut (`logs` dan `latest_log`) agar user role Manajer di MID dapat memantau overdue invoice sebagai issue.

- **Primary URL:** `GET /api/v1/mid/overdue-invoices`
- **Alias URL:** `GET /api/v1/integrations/mid/overdue-invoices`
- **Method:** `GET` (Read-Only, tanpa token / session cookie)
- **Cache Policy:** `Cache-Control: no-store, max-age=0`

### Query Parameters (Opsional)

| Parameter | Tipe | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `invoiceId` | `string` | `""` | Filter spesifik berdasarkan `id` atau `invoice_number`. |
| `search` | `string` | `""` | Pencarian teks pada `invoice_number`, `customer_name`, atau `npwp`. |
| `status` | `string` | `all` | Filter risiko: `High Risk`, `Medium Risk`, `Watchlist`, atau `all`. |
| `agingBucket` | `string` | `all` | Filter usia keterlambatan: `1 - 30 Days`, `31 - 60 Days`, `> 60 Days`, atau `all`. |
| `onlyOverdue30` | `boolean` | `false` | Jika `true`, hanya menampilkan invoice overdue `> 30` hari. |
| `page` | `number` | `1` | Nomor halaman pagination (`>= 1`). |
| `limit` | `number` | `20` | Jumlah baris per halaman (`1` sampai `100`). |

### Response Format (`200 OK`)

```json
{
  "data": [
    {
      "id": "INV-26-22942",
      "invoice_number": "26 22942",
      "customer_name": "PT CEVA AIR OCEAN INDONESIA",
      "npwp": "01.234.567.8-901.000",
      "due_date": "2026-10-15",
      "days_overdue": 49,
      "amount_overdue": 15000000,
      "risk_status": "Medium Risk",
      "pic_assigned": "EMP-001",
      "logs": [
        {
          "log_id": "9f18c776-2e30-4f7c-8ab4-4d9d9c1f090e",
          "invoice_id": "INV-26-22942",
          "assigned_to": "EMP-001",
          "assigned_to_name": "Budi Santoso",
          "assigned_by": "EMP-001",
          "assigned_by_name": "Budi Santoso",
          "assigned_by_role": "STAFF",
          "assigned_at": "2026-12-01T10:15:30.000Z",
          "follow_up_status": "promise_to_pay",
          "follow_up_action": "Chat (WhatsApp / Others)",
          "promise_date": "2026-12-08",
          "notes": "Customer berjanji melakukan transfer minggu depan.",
          "payment_amount": null,
          "attachment_url": null
        }
      ],
      "latest_log": {
        "log_id": "9f18c776-2e30-4f7c-8ab4-4d9d9c1f090e",
        "invoice_id": "INV-26-22942",
        "assigned_to": "EMP-001",
        "assigned_to_name": "Budi Santoso",
        "assigned_by": "EMP-001",
        "assigned_by_name": "Budi Santoso",
        "assigned_by_role": "STAFF",
        "assigned_at": "2026-12-01T10:15:30.000Z",
        "follow_up_status": "promise_to_pay",
        "follow_up_action": "Chat (WhatsApp / Others)",
        "promise_date": "2026-12-08",
        "notes": "Customer berjanji melakukan transfer minggu depan.",
        "payment_amount": null,
        "attachment_url": null
      }
    }
  ],
  "kpiSummary": {
    "totalOverdueInvoices": 1,
    "totalOverdueAmount": 15000000,
    "oldestInvoiceDays": 49,
    "oldestInvoiceNumber": "26 22942",
    "oldestInvoiceCustomer": "PT CEVA AIR OCEAN INDONESIA",
    "activeCasesCount": 1
  },
  "total": 1,
  "page": 1,
  "limit": 20,
  "totalPages": 1
}
```

### Contoh Pemanggilan (`curl`)

```bash
# Ambil semua overdue invoice + logs (halaman 1, limit 20)
curl "http://localhost:3000/api/v1/mid/overdue-invoices"

# Filter status High Risk dan pencarian customer
curl "http://localhost:3000/api/v1/mid/overdue-invoices?status=High%20Risk&search=CEVA&page=1&limit=50"
```

---

## 10. Finance Department Overview API (Halaman Departemen Finance MID)

Menyediakan data lengkap untuk halaman **Departemen Finance** di MID dalam satu request read-only:
1. **3 Data Chart:**
   - `charts.salesCostTrend`: **Sales & Cost Performance Trend**
   - `charts.companyCostShare`: **Company Cost Share (%)**
   - `charts.costComparisonPerCustomer`: **Cost Comparison per Customer**
2. **Kartu Makro & Komponen Pajak (`summary` + `taxSummary`):**
   - `summary`: `revenue`, `cost`, `cogs`, `profit`, `outstanding`
   - `taxSummary`: `tax_base_dpp`, `vat_amount`, `pph23_amount`, `other_tax_amount`, `dip_iata_amount`, `total_tax_paid`

- **Primary URL:** `GET /api/v1/mid/finance-overview`
- **Alias URL:** `GET /api/v1/integrations/mid/finance-overview`
- **Method:** `GET` (Read-Only, tanpa token / session cookie)
- **Cache Policy:** `Cache-Control: no-store, max-age=0`

### Query Parameters (Opsional)

| Parameter | Tipe | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `start_period` | `string` | 2 bulan sebelum `end_period` | Awal periode (`YYYY-MM`). Harus `<= end_period`. |
| `end_period` | `string` | Bulan terbaru yang memiliki data tervalidasi (fallback: bulan UTC berjalan) | Akhir periode (`YYYY-MM`). |

### Response Format (`200 OK`)

```json
{
  "data": {
    "period": {
      "start_period": "2026-06",
      "end_period": "2026-08"
    },
    "summary": {
      "revenue": 3291667970,
      "cost": 2806137197,
      "cogs": 2806137197,
      "profit": 485530773,
      "outstanding": 223888634
    },
    "taxSummary": {
      "tax_base_dpp": 2652419319,
      "vat_amount": 107704417,
      "pph23_amount": 26687746,
      "other_tax_amount": 19325715,
      "dip_iata_amount": 0,
      "total_tax_paid": 153717878
    },
    "charts": {
      "salesCostTrend": [
        {
          "period_month": "2026-08-01",
          "revenue": 1444135306,
          "cost": 1212999952,
          "cogs": 1212999952,
          "profit": 231135354,
          "outstanding": 216559670
        }
      ],
      "companyCostShare": [
        {
          "customer_name": "PT CEVA AIR OCEAN INDONESIA",
          "customer_code": null,
          "total_cost": 1212999952,
          "share_pct": 43.23
        }
      ],
      "costComparisonPerCustomer": [
        {
          "customer_name": "PT CEVA AIR OCEAN INDONESIA",
          "customer_code": null,
          "revenue": 1444135306,
          "tax_base_dpp": 1150000000,
          "vat_amount": 45000000,
          "pph23_amount": 12000000,
          "other_tax_amount": 5999952,
          "dip_iata_amount": 0,
          "total_cost": 1212999952,
          "share_pct": 43.23
        }
      ]
    },
    "meta": {
      "source": "c1_staging",
      "validation_status": "validated"
    }
  }
}
```

### Contoh Pemanggilan (`curl`)

```bash
curl "http://localhost:3000/api/v1/mid/finance-overview"
curl "http://localhost:3000/api/v1/mid/finance-overview?start_period=2026-05&end_period=2026-08"
```

