# Database Schema Reference: C1 Subsystem on Neon Serverless Postgres

## 1. Executive Summary

This document provides the comprehensive architecture, entity dictionary, relationship definitions, and stored procedure catalog for the Customer Credit Risk (CCR / C1) subsystem following its migration from Supabase to **Neon Serverless Postgres** with **Prisma ORM** (v6).

### Key Architectural Tenets
- **Single Source of Truth**: The C1 subsystem operates exclusively on Neon Serverless Postgres for relational persistence and Neon Object Storage (`c1-document-uploads`) for binary document storage.
- **Transactional Consistency**: No split-brain writes or runtime fallbacks to legacy Supabase for C1 entities. If an operation fails, transaction rollback occurs with standard HTTP error codes (400, 404, 409, 422, 500).
- **C1 + C2 Merge Coverage**: Post-merge C2 features (`Sales Overview` tax/cost cards, `CustomerCostCharts`, `SalesOverviewExportModal`, and `/tax-tracing`) are served 100% by existing C1 tables (`c1_company_sales_staging_rows`, `c1_document_uploads`, `a1_customers`). Full `c2_*` table schemas are excluded from active runtime documentation as they are unused.
- **UUID Column Defaults**: All C1 tables utilize PostgreSQL `DEFAULT gen_random_uuid()` to guarantee client-independent identity generation.

---

## 2. Entity-Relationship Architecture

The following diagram illustrates the primary entities comprising the C1 subsystem and their relationships with foundational master tables.

```mermaid
erDiagram
    USERS ||--o{ C1_DOCUMENT_UPLOADS : uploads
    B2_REGISTER ||--o{ A1_CUSTOMERS : creates
    A1_CUSTOMERS ||--o{ C1_COMPANY_SALES_STAGING_ROWS : references
    A1_CUSTOMERS ||--o{ C1_OUTSTANDING_STAGING_ROWS : references
    A1_CUSTOMERS ||--o{ C1_OVERDUE_ALERT : identifies
    A1_CUSTOMERS ||--o{ C1_PAYMENT_TRANSACTIONS : pays

    C1_DOCUMENT_UPLOADS ||--o{ C1_DOCUMENT_VALIDATION_ERRORS : contains
    C1_DOCUMENT_UPLOADS ||--o{ C1_COMPANY_SALES_STAGING_ROWS : contains
    C1_DOCUMENT_UPLOADS ||--o{ C1_OUTSTANDING_STAGING_ROWS : contains
    C1_DOCUMENT_UPLOADS ||--o| C1_DOCUMENT_DELETION_AUDIT : audits

    C1_OUTSTANDING_STAGING_ROWS ||--o{ C1_OVERDUE_ALERT : triggers
    C1_OVERDUE_ALERT ||--o{ C1_FOLLOW_UP_LOGS : tracks
    C1_OVERDUE_ALERT ||--o{ C1_MID_ESCALATIONS : escalates
    C1_OVERDUE_ALERT ||--o{ C1_PAYMENT_TRANSACTIONS : settles
```

---

## 3. C1 Table Data Dictionary

### 3.1 `c1_document_uploads`
Stores metadata and status lifecycle of uploaded spreadsheet and PDF files.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key. Unique document identifier. |
| `file_name` | `text` | No | - | Original uploaded filename. |
| `document_type` | `text` | No | - | Type: `COMPANY_SALES_REPORT` or `OUTSTANDING_REPORT`. |
| `storage_bucket` | `text` | No | `'c1-document-uploads'` | Target Neon Object Storage bucket name. |
| `storage_path` | `text` | No | - | Unique object storage key (`<userId>/<uuid>/<filename>`). |
| `mime_type` | `text` | No | - | File MIME type (e.g. `application/vnd.openxmlformats...`, `application/pdf`). |
| `file_size_bytes`| `bigint` | No | - | File size in bytes. |
| `checksum` | `text` | Yes | `null` | SHA-256 hash of file content. |
| `uploader_user_id`| `uuid` | Yes | `null` | Foreign key to `users.id`. |
| `uploaded_at` | `timestamptz` | No | `now()` | Timestamp of upload creation. |
| `processing_started_at`| `timestamptz` | Yes | `null` | Timestamp when parsing/validation began. |
| `processed_at` | `timestamptz` | Yes | `null` | Timestamp when validation finalized. |
| `validation_status`| `text` | No | `'uploaded'` | Lifecycle status: `uploaded`, `processing`, `validated`, `rejected`. |
| `row_count` | `integer` | No | `0` | Total data rows parsed from document. |
| `valid_row_count`| `integer` | No | `0` | Number of validated rows. |
| `invalid_row_count`| `integer` | No | `0` | Number of invalid rows rejected. |
| `error_summary` | `text` | Yes | `null` | Top-level summary of validation or parser errors. |

**Indices:**
- `c1_document_uploads_pkey`: PRIMARY KEY (`id`)
- `c1_document_uploads_storage_path_key`: UNIQUE (`storage_path`)
- `idx_c1_document_uploads_type_status`: (`document_type`, `validation_status`)
- `idx_c1_document_uploads_uploaded_at`: (`uploaded_at` DESC)

---

### 3.2 `c1_document_validation_errors`
Detailed row-level and field-level validation findings recorded during document processing.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `document_id` | `uuid` | No | - | Foreign key to `c1_document_uploads.id` (ON DELETE CASCADE). |
| `row_number` | `integer` | Yes | `null` | Line/row number in uploaded file (1-based index). |
| `field_name` | `text` | No | - | Name of invalid column/field. |
| `error_code` | `text` | No | - | Error identifier (e.g. `REQUIRED`, `INVALID_NUMBER`, `INVALID_PERIOD`). |
| `error_message` | `text` | No | - | Human-readable explanation. |
| `raw_value` | `text` | Yes | `null` | Raw text value extracted before validation. |
| `severity` | `text` | Yes | `'error'` | Severity level: `error`, `warning`. |
| `created_at` | `timestamptz` | No | `now()` | Timestamp created. |

**Indices:**
- `c1_document_validation_errors_pkey`: PRIMARY KEY (`id`)
- `c1_doc_validation_errors_doc_id_idx`: (`document_id`)

---

### 3.3 `c1_company_sales_staging_rows`
Parsed, validated rows from Company Sales Reports.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `document_id` | `uuid` | No | - | Foreign key to `c1_document_uploads.id` (ON DELETE CASCADE). |
| `row_number` | `integer` | No | - | Row sequence in document. |
| `period_month` | `date` | No | - | Sales accounting month (normalized to 1st of month). |
| `customer_name` | `text` | No | - | Company/Customer name as extracted from file. |
| `customer_id` | `uuid` | Yes | `null` | Optional reference to legacy customer UUID. |
| `c1_customer_id`| `uuid` | Yes | `null` | Resolved canonical foreign key to `a1_customers.id`. |
| `revenue` | `numeric(18,2)`| No | - | Total billing revenue. |
| `trucking_cost` | `numeric(18,2)`| No | `0` | Sub Total / Tax Base (DPP) / Trucking cost. |
| `handling_cost` | `numeric(18,2)`| No | `0` | VAT (11%) / PPN / Handling cost. |
| `storage_cost` | `numeric(18,2)`| No | `0` | WHT PPh 23 (2%) / Storage cost. |
| `other_operational_cost`| `numeric(18,2)`| No | `0` | Other Tax (`Others` + `DIP IATA`) / Operational cost. |
| `total_cost` | `numeric(18,2)`| Yes | `0` | Aggregated cost sum. |
| `created_at` | `timestamptz` | No | `now()` | Insertion timestamp. |

**Indices:**
- `c1_company_sales_staging_rows_pkey`: PRIMARY KEY (`id`)
- `c1_company_sales_staging_rows_doc_row_key`: UNIQUE (`document_id`, `row_number`)
- `c1_sales_staging_doc_id_idx`: (`document_id`)
- `c1_sales_staging_period_month_idx`: (`period_month`)
- `c1_sales_staging_customer_name_idx`: (`customer_name`)

---

### 3.4 `c1_outstanding_staging_rows`
Parsed, validated rows from Outstanding Invoice Reports.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `document_id` | `uuid` | No | - | Foreign key to `c1_document_uploads.id` (ON DELETE CASCADE). |
| `row_number` | `integer` | No | - | Row sequence in document. |
| `create_date` | `date` | Yes | `null` | Invoice creation date. |
| `invoice_number`| `text` | No | - | Unique commercial invoice identifier. |
| `customer_name` | `text` | No | - | Customer name as extracted. |
| `customer_id` | `uuid` | Yes | `null` | Optional reference to legacy customer UUID. |
| `c1_customer_id`| `uuid` | Yes | `null` | Resolved canonical foreign key to `a1_customers.id`. |
| `job_number` | `text` | Yes | `null` | Forwarding job number. |
| `mawb` | `text` | Yes | `null` | Master Air Waybill number. |
| `outstanding_amount`| `numeric(18,2)`| No | - | Unpaid balance remaining. |
| `due_date` | `date` | No | - | Payment deadline date. |
| `created_at` | `timestamptz` | No | `now()` | Insertion timestamp. |

**Indices:**
- `c1_outstanding_staging_rows_pkey`: PRIMARY KEY (`id`)
- `c1_outstanding_staging_rows_doc_row_key`: UNIQUE (`document_id`, `row_number`)
- `c1_outstanding_staging_doc_id_idx`: (`document_id`)
- `c1_outstanding_staging_invoice_idx`: (`invoice_number`)
- `c1_outstanding_staging_customer_name_idx`: (`customer_name`)

---

### 3.5 `c1_overdue_alert`
Evaluated credit risk alerts generated from outstanding invoices with due dates past current date.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `alert_id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `invoice_id` | `text` | No | - | Associated invoice number. |
| `customer_id` | `uuid` | Yes | `null` | Legacy customer ID reference. |
| `c1_customer_id`| `uuid` | Yes | `null` | Canonical foreign key to `a1_customers.id`. |
| `due_date` | `date` | No | - | Invoice due date. |
| `evaluation_date`| `date` | No | - | Date on which overdue status was evaluated. |
| `days_overdue` | `integer` | No | - | Days elapsed past `due_date`. |
| `overdue_alert` | `boolean` | No | - | True when `days_overdue > 30`. |
| `alert_status` | `text` | No | - | Risk category: `Low Risk`, `Medium Risk`, `High Risk`. |
| `created_at` | `timestamptz` | No | `now()` | Evaluation creation timestamp. |

**Indices:**
- `c1_overdue_alert_pkey`: PRIMARY KEY (`alert_id`)
- `c1_overdue_alert_invoice_id_key`: UNIQUE (`invoice_id`)
- `c1_overdue_alert_customer_idx`: (`c1_customer_id`)

---

### 3.6 `c1_assignment`
Staff assignments allocating overdue invoices to designated collection officers.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `assignment_id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `invoice_id` | `text` | No | - | Target invoice number. |
| `assigned_to` | `text` | No | - | Assigned staff username, email, or role code. |
| `assigned_by` | `uuid` | Yes | `null` | User ID of assigning manager. |
| `assigned_at` | `timestamptz` | No | `now()` | Assignment timestamp. |
| `follow_up_status`| `text` | No | `'PENDING'` | Status: `PENDING`, `IN_PROGRESS`, `COMPLETED`. |
| `notes` | `text` | Yes | `null` | Assignment instructions or notes. |
| `created_at` | `timestamptz` | No | `now()` | Creation timestamp. |

**Indices:**
- `c1_assignment_pkey`: PRIMARY KEY (`assignment_id`)
- `c1_assignment_invoice_id_key`: UNIQUE (`invoice_id`)

---

### 3.7 `c1_follow_up_logs`
Chronological activity history of communication attempts, promises to pay, and collection interactions.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `log_id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `invoice_id` | `text` | No | - | Target invoice number. |
| `assigned_to` | `text` | Yes | `null` | Officer performing follow-up. |
| `assigned_by` | `uuid` | Yes | `null` | Supervisor user ID. |
| `assigned_at` | `timestamptz` | Yes | `null` | Assignment timestamp. |
| `follow_up_status`| `text` | No | `'IN_PROGRESS'` | Progress status (`IN_PROGRESS`, `COMPLETED`). |
| `follow_up_action`| `text` | Yes | `null` | Action taken (`WHATSAPP_CONFIRMATION`, `PHONE_CALL`, `VISIT`, `LEGAL_NOTICE`). |
| `notes` | `text` | Yes | `null` | Staff notes and meeting summary. |
| `promise_date` | `date` | Yes | `null` | Debtor promised payment date. |
| `attachment_url`| `text` | Yes | `null` | URL or storage path to evidence/receipt file. |
| `updated_by` | `uuid` | Yes | `null` | User ID of log author. |
| `payment_amount`| `numeric(18,2)`| Yes | `0` | Settlement payment amount if marked completed. |
| `created_at` | `timestamptz` | No | `now()` | Log creation timestamp. |

**Indices:**
- `c1_follow_up_logs_pkey`: PRIMARY KEY (`log_id`)
- `c1_follow_up_logs_invoice_idx`: (`invoice_id`)
- `c1_follow_up_logs_created_idx`: (`created_at` DESC)

---

### 3.8 `c1_mid_escalations`
Records invoices escalated to MID (Management Information / Director level) after exceeding collection thresholds.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `invoice_number`| `text` | No | - | Escalated invoice number. |
| `customer_name` | `text` | No | - | Customer name. |
| `customer_code` | `text` | Yes | `null` | Customer master code. |
| `amount` | `numeric(18,2)`| No | - | Total outstanding debt. |
| `due_date` | `date` | No | - | Invoice due date. |
| `days_overdue` | `integer` | No | - | Calculated days overdue. |
| `risk_level` | `text` | No | `'High Risk'` | Escalation risk classification. |
| `escalation_status`| `text` | No | `'PENDING'` | Status: `PENDING`, `IN_REVIEW`, `LEGAL`, `SETTLED`. |
| `escalated_by` | `uuid` | Yes | `null` | User ID initiating escalation. |
| `escalated_at` | `timestamptz` | No | `now()` | Timestamp of escalation. |
| `notes` | `text` | Yes | `null` | Escalation rationale and history. |

**Indices:**
- `c1_mid_escalations_pkey`: PRIMARY KEY (`id`)
- `c1_mid_escalations_invoice_key`: UNIQUE (`invoice_number`)

---

### 3.9 `c1_payment_transactions`
Payment and settlement receipts recorded against outstanding invoices.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `payment_id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `invoice_number`| `text` | No | - | Settled invoice number. |
| `customer_id` | `uuid` | Yes | `null` | Canonical foreign key to `a1_customers.id`. |
| `amount` | `numeric(18,2)`| No | - | Payment received amount. |
| `payment_date` | `date` | No | - | Date payment cleared bank. |
| `reference_no` | `text` | Yes | `null` | Bank transfer or receipt reference number. |
| `entered_by` | `uuid` | Yes | `null` | User ID recording payment. |
| `created_at` | `timestamptz` | No | `now()` | Record creation timestamp. |

**Indices:**
- `c1_payment_transactions_pkey`: PRIMARY KEY (`payment_id`)
- `c1_payment_tx_invoice_idx`: (`invoice_number`)
- `c1_payment_tx_customer_idx`: (`customer_id`)

---

### 3.10 `c1_document_deletion_audit`
Immutable audit log recording every deleted document, deleted by user ID, and associated storage cleanup status.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `audit_id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `document_id` | `uuid` | No | - | ID of deleted `c1_document_uploads` row. |
| `file_name` | `text` | No | - | Filename of deleted document. |
| `document_type` | `text` | No | - | Document type. |
| `validation_status`| `text` | No | - | Status when deleted (`validated`, `rejected`, `uploaded`). |
| `uploader_user_id`| `uuid` | Yes | `null` | Original uploader ID. |
| `deleted_by` | `uuid` | No | - | User ID who executed deletion. |
| `deleted_at` | `timestamptz` | No | `now()` | Deletion timestamp. |
| `storage_bucket`| `text` | No | - | Object storage bucket name. |
| `storage_path` | `text` | No | - | Object storage path. |
| `storage_cleanup_status`| `text` | No | `'pending'` | Cleanup state: `pending`, `complete`. |
| `storage_cleanup_error`| `text` | Yes | `null` | Error message if asynchronous object cleanup failed. |

**Indices:**
- `c1_document_deletion_audit_pkey`: PRIMARY KEY (`audit_id`)
- `c1_deletion_audit_doc_id_idx`: (`document_id`)

---

### 3.11 `c1_mid_feed`
Aggregated feed items and notifications for management visibility.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `feed_id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `event_type` | `text` | No | - | Type of feed notification (`ESCALATION`, `PAYMENT`, `ALERT`). |
| `payload` | `jsonb` | No | `'{}'` | JSON event payload details. |
| `created_at` | `timestamptz` | No | `now()` | Creation timestamp. |

---

### 3.12 `c1_macro_metric`
Aggregated monthly metrics computed across validated sales and outstanding records.

| Column | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key. |
| `period_month` | `date` | No | - | Month of metric (1st of month). |
| `revenue` | `numeric(18,2)`| No | `0` | Total monthly revenue. |
| `cost` | `numeric(18,2)`| No | `0` | Total monthly operational cost. |
| `total_outstanding`| `numeric(18,2)`| No | `0` | Cumulative unpaid balance. |
| `validation_status`| `text` | No | `'validated'` | Status. |
| `updated_at` | `timestamptz` | No | `now()` | Last calculation timestamp. |

---

## 4. Stored Database Functions & Procedures Catalog

Neon Serverless Postgres executes 11 custom PL/pgSQL routines responsible for business logic, deduplication, analytics aggregation, and data lifecycles.

### 4.1 `public.c1_clean_company_name(raw_name text) -> text`
Strips operational markers, invoice IDs, and MAWB numbers embedded in raw string values.
- **Language**: SQL (IMMUTABLE)
- **Usage**: Clean dirty customer strings prior to normalization.

### 4.2 `public.c1_normalize_company_name(raw_name text) -> text`
Transforms cleaned company names into uppercase alphanumeric tokens separated by single spaces.
- **Language**: SQL (IMMUTABLE)
- **Usage**: Consistent match key across uploaded documents and customer master.

### 4.3 `public.c1_resolve_uploaded_customers(p_document_id uuid, p_customers jsonb) -> jsonb`
Resolves customer identities for newly parsed document rows.
- **Matching Priority**:
  1. Exact match on `a1_customers.company_code`
  2. Normalized name match on `a1_customers.company_name`
  3. Dynamic insertion into `a1_customers` with generated code `UPLOAD-<docId>-<name>` if not found
- **Concurrency**: Employs `pg_advisory_xact_lock` to prevent race conditions during parallel uploads.

### 4.4 `public.c1_cleanup_unreferenced_upload_customers(p_document_id uuid) -> void`
Removes temporary `UPLOAD-*` customers created during a rejected or rolled-back document upload that are no longer referenced by any staging rows.

### 4.5 `public.c1_refresh_overdue_alerts(p_evaluation_date date) -> jsonb`
Recalculates days overdue across all open invoices in `c1_outstanding_staging_rows` from validated documents.
- Automatically subtracts payments recorded in `c1_payment_transactions`.
- Removes fully settled invoices from `c1_overdue_alert`.
- Returns JSON object with `{ evaluated: number, overdue: number, deleted: number }`.

### 4.6 `public.c1_delete_uploaded_document(p_document_id uuid, p_deleted_by uuid) -> jsonb`
Atomic deletion procedure:
1. Validates status is deletable (`validated`, `rejected`, or `uploaded`).
2. Creates record in `c1_document_deletion_audit`.
3. Cascades deletion to staging rows.
4. Cleans up unreferenced customer master records.
5. Triggers `c1_refresh_overdue_alerts`.
6. Returns audit information for asynchronous storage object removal.

### 4.7 `public.c1_sync_overdue_to_mid_escalations(...) -> jsonb`
Syncs critical overdue alerts (> 60 days overdue or high risk) into the MID escalation board.

### 4.8 `public.c1_get_sales_overview_analytics(p_start_period date, p_end_period_exclusive date) -> jsonb`
High-performance analytics RPC for the Sales Overview dashboard:
- Aggregates monthly revenue, costs, and profit series.
- Computes period growth rates and KPI delta summaries.
- Pulls active risk alerts.

### 4.9 `public.c1_get_customer_analytics(p_branch text, p_search text, p_payment_cycle text, p_sort_by text, p_sort_order text, p_page integer, p_limit integer) -> jsonb`
Main customer credit risk analysis RPC:
- Resolves customer groups and aliases.
- Aggregates sales profit, operational costs, total outstanding, and overdue balances.
- Calculates dynamic payment cycle distributions (≤30d, 31-60d, 61-90d, >90d).
- Returns paginated customers list and top-level KPI summary.

### 4.10 `public.c1_record_payment(p_invoice_number text, p_customer_id uuid, p_amount numeric, p_payment_date date, p_reference_no text, p_entered_by uuid) -> jsonb`
Validates that incoming payment does not exceed current outstanding balance, inserts transaction into `c1_payment_transactions`, and recalculates overdue status.

### 4.11 `public.c1_list_managed_documents(p_search text, p_document_type text, p_file_type text, p_page integer, p_page_size integer) -> jsonb`
Powers the `/uploaded-documents` management table:
- Provides filtered, paginated document listings.
- Joins uploader user profile from `b2_register`.
- Returns document counts summary (`total`, `validated`, `rejected`).

---

## 5. C1 + C2 Merge: Single Source of Truth Coverage

Following the integration of C2 features into the C1 application (`Sales Overview` cost/tax cards, `CustomerCostCharts`, `SalesOverviewExportModal`, and `/tax-tracing` **Tax Component Tracing**), **no new tables were introduced for runtime operations**.

> [!NOTE]
> Dormant `c2_*` models that may remain in `prisma/schema.prisma` or historical Neon databases are **intentionally excluded** from this reference because they are already covered by C1 tables and are never queried at runtime (`tests/c1-single-source-of-truth.test.mjs`).

### C1-to-Tax-Component Column Mapping (`c1_company_sales_staging_rows`)

All cost and tax tracing metrics are computed directly from validated `COMPANY_SALES_REPORT` rows in `c1_company_sales_staging_rows` (joined with `c1_document_uploads` and `a1_customers`):

| `c1_company_sales_staging_rows` Column | Sales Overview / Export Mapping | Tax Component Tracing (`/tax-tracing`) Mapping |
| :--- | :--- | :--- |
| `revenue` | `Total Revenue` | `Total Revenue` |
| `trucking_cost` | `Tax Base (DPP)` | `Tax Base (DPP)` / `Sub Total` |
| `handling_cost` | `VAT (11%)` | `VAT 11%` / `VAT / PPN` |
| `storage_cost` | `WHT PPh 23 (2%)` | `WHT PPh 23` / `PPH 23` |
| `other_operational_cost` | `Other Tax` | `Other Tax` (`Others` + `DIP IATA`) |
| `total_cost` | `Total Cost` | Sum of cost/tax components |
