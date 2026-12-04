export type RecentDocument = {
  id: string;
  file_name: string;
  document_type: "COMPANY_SALES_REPORT" | "OUTSTANDING_REPORT";
  mime_type: string;
  file_size_bytes: number;
  storage_bucket: string;
  uploaded_at: string;
  processed_at: string | null;
  validation_status: "uploaded" | "processing" | "validated" | "rejected";
  row_count: number;
  valid_row_count: number;
  invalid_row_count: number;
  error_summary: string | null;
  uploader_user_id: string;
  uploader_name: string;
  uploader_email: string;
  file_type: string;
  data_period_start?: string | null;
  data_period_end?: string | null;
};

const monthNamesEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthNamesId = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function formatMonthYear(ym: string, language: string): string {
  const [year, month] = ym.split("-").map(Number);
  if (!year || !month || month < 1 || month > 12) return ym;
  const names = language === "id" ? monthNamesId : monthNamesEn;
  return `${names[month - 1]} ${year}`;
}

export function formatDocumentPeriod(
  start?: string | null,
  end?: string | null,
  language: string = "en"
): string {
  if (!start && !end) return "-";
  const s = start ?? end ?? "";
  const e = end ?? start ?? "";
  if (!s) return "-";
  if (s === e) return formatMonthYear(s, language);
  return `${formatMonthYear(s, language)} - ${formatMonthYear(e, language)}`;
}

export type DocumentPreview = {
  document: RecentDocument & { storage_path: string };
  errors: Array<{ row_number: number | null; field_name: string; error_code: string; error_message: string; raw_value: string | null; severity?: string | null }>;
  rows: Array<Record<string, unknown>>;
  customers: Array<{ customer_id: string; customer_code: string; customer_name: string; branch: string; source_type: string; source_document_id: string | null }>;
  signedUrl: string | null;
};
