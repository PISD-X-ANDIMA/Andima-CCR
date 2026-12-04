"use client";

import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, FileUp, UploadCloud, X } from "lucide-react";
import Pagination from "@/components/Pagination";
import { UploadPreviewSkeleton } from "@/components/skeletons/FullContentSkeletons";
import { readJsonResponse, responseMessage } from "@/lib/clientHttp";
import { getFriendlyErrorReason } from "@/lib/documentUploadValidation";
import { computeUploadReviewTotals } from "@/lib/documentTotals";
import { useLanguage } from "@/lib/i18n/LanguageContext";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPT = ".xlsx,.xls,.pdf";
const PAGE_SIZE = 10;

export type UploadIssue = { field: string; row?: number; code: string; message: string; rawValue?: string };
type DocumentType = "COMPANY_SALES_REPORT" | "OUTSTANDING_REPORT";
type ExtractedRow = { row_number: number; status: "valid" | "invalid" | "ignored"; values: string[] };
type ReviewData = {
  fileName: string;
  documentType: DocumentType;
  headers: string[];
  rows: ExtractedRow[];
  errors: UploadIssue[];
  warnings: UploadIssue[];
  canFinalize: boolean;
};

export type UploadResult = {
  documentId: string;
  validationStatus: "validated" | "rejected";
  errors?: UploadIssue[];
  warnings?: UploadIssue[];
  unmatchedCustomerCount?: number;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onCompleted: (result: UploadResult) => void;
};

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function formatReviewHeader(header: string): string {
  const norm = header.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (norm === "trucking cost" || norm === "trucking_cost" || norm === "trucking") return "Sub Total";
  if (norm === "handling cost" || norm === "handling_cost" || norm === "handling") return "VAT";
  if (norm === "storage cost" || norm === "storage_cost" || norm === "storage") return "PPH 23";
  if (norm === "other operational cost" || norm === "other_operational_cost" || norm === "other cost") return "Others DIP IATA";
  if (norm === "others dip iata" || norm === "others / dip iata") return "Others DIP IATA";
  if (norm === "others") return "Others";
  if (norm === "dip iata" || norm === "dip_iata") return "DIP IATA";
  if (norm === "period" || norm === "period_month") return "Period";
  if (norm === "customer" || norm === "customer_name") return "Customer";
  if (norm === "revenue") return "Revenue";
  if (norm === "job" || norm === "job_number") return "Job Number";
  if (norm === "mawb") return "MAWB";
  if (norm === "invoice" || norm === "invoice_number") return "Invoice";
  if (norm === "amount" || norm === "amount rp" || norm === "outstanding_amount") return "Amount (IDR)";
  if (norm === "due date" || norm === "due_date") return "Due Date";
  if (norm === "create date" || norm === "created date" || norm === "create_date") return "Created Date";
  return header;
}

function issueTable(issues: UploadIssue[], page: number, onPageChange: (page: number) => void, id: string, t: (key: string, fallback?: string) => string) {
  const totalPages = Math.max(1, Math.ceil(issues.length / PAGE_SIZE));
  const currentRows = issues.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <section aria-label={`${id} validation details`} className="space-y-2">
    <h3 className="text-sm font-bold text-slate-900 font-heading">{t("upload.validationWarningsErrors", "Validation Warnings & Errors")}</h3>
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-left text-xs">
        <thead className="bg-slate-50 font-semibold text-slate-600"><tr><th className="whitespace-nowrap px-3 py-2">{t("upload.severity", "Severity")}</th><th className="whitespace-nowrap px-3 py-2">{t("upload.row", "Row")}</th><th className="whitespace-nowrap px-3 py-2">{t("upload.field", "Field")}</th><th className="px-3 py-2">{t("upload.message", "Message")}</th><th className="px-3 py-2">{t("upload.sourceValue", "Source value")}</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{currentRows.map((issue, index) => <tr key={`${issue.code}-${issue.row ?? "file"}-${index}`}>
          <td className="whitespace-nowrap px-3 py-2"><span className={`rounded px-2 py-1 text-[12px] font-bold ${issue.code === "WARNING" ? "bg-amber-50 text-amber-800" : "bg-rose-50 text-rose-800"}`}>{issue.code === "WARNING" ? "WARNING" : "ERROR"}</span></td>
          <td className="whitespace-nowrap px-3 py-2 text-slate-600">{issue.row ?? "-"}</td><td className="whitespace-nowrap px-3 py-2 text-slate-700">{issue.field}</td><td className="min-w-64 px-3 py-2 text-slate-700">{issue.message}</td><td className="max-w-64 break-words px-3 py-2 text-slate-500">{issue.rawValue ?? "-"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="flex flex-col gap-2 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between"><span>{issues.length} {t("upload.findings", "findings")} · {t("common.page", "Page")} {page} {t("common.of", "of")} {totalPages} · {PAGE_SIZE} {t("common.perPage", "per page")}</span>{totalPages > 1 && <Pagination currentPage={page} totalPages={totalPages} onPageChange={onPageChange} />}</div>
  </section>;
}

export function FriendlyErrorCard({ issues, documentType }: { issues: UploadIssue[]; documentType?: string }) {
  const { t } = useLanguage();
  const reason = getFriendlyErrorReason(issues, documentType);
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50/90 p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-rose-100 p-2 text-rose-700 shrink-0 mt-0.5">
          <AlertCircle className="size-5" />
        </div>
        <div className="space-y-1.5 flex-1 min-w-0">
          <h4 className="text-sm font-bold text-rose-950 font-heading">{reason.title}</h4>
          <p className="text-xs text-rose-800 leading-relaxed">{reason.description}</p>
          {reason.suggestions.length > 0 && (
            <div className="mt-2.5 rounded-lg bg-white/90 p-3 border border-rose-200/70">
              <p className="text-[12px] font-bold text-rose-900 uppercase tracking-wider mb-1 font-heading">
                {t("upload.howToResolve", "How to resolve this:")}
              </p>
              <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                {reason.suggestions.map((item, idx) => (
                  <li key={idx} className="leading-normal">{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function UploadForm({ open, onClose, onCompleted }: Props) {
  const { language, t } = useLanguage();
  const numberFormatter = useMemo(() => new Intl.NumberFormat(language === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 2 }), [language]);
  const inputRef = useRef<HTMLInputElement>(null);
  const [documentType, setDocumentType] = useState<DocumentType>("COMPANY_SALES_REPORT");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [step, setStep] = useState<"select" | "review">("select");
  const [busy, setBusy] = useState<"preview" | "upload" | null>(null);
  const [review, setReview] = useState<ReviewData | null>(null);
  const [parseErrors, setParseErrors] = useState<UploadIssue[]>([]);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [rowPage, setRowPage] = useState(1);
  const [issuePage, setIssuePage] = useState(1);

  useEffect(() => {
    if (!open) return;
    setDocumentType("COMPANY_SALES_REPORT");
    setFile(null);
    setStep("select");
    setBusy(null);
    setReview(null);
    setParseErrors([]);
    setRequestError(null);
    setRowPage(1);
    setIssuePage(1);
  }, [open]);

  useEffect(() => {
    if (!open || busy) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [busy, onClose, open]);

  const findings = review ? [...review.errors, ...review.warnings.map((warning) => ({ ...warning, code: "WARNING" }))] : [];
  const rowTotalPages = Math.max(1, Math.ceil((review?.rows.length ?? 0) / PAGE_SIZE));
  const visibleRows = review?.rows.slice((rowPage - 1) * PAGE_SIZE, rowPage * PAGE_SIZE) ?? [];
  const reviewTotals = useMemo(
    () => (review ? computeUploadReviewTotals(review.headers, review.rows) : {}),
    [review]
  );

  if (!open) return null;

  function chooseFile(nextFile: File | undefined) {
    if (!nextFile) return;
    setReview(null);
    setParseErrors([]);
    setRequestError(null);
    setStep("select");
    setRowPage(1);
    setIssuePage(1);
    const extension = nextFile.name.split(".").pop()?.toLowerCase();
    if (!extension || !["xlsx", "xls", "pdf"].includes(extension)) {
      setFile(null);
      setRequestError(t("upload.invalidFormat", "File format must be .xlsx, .xls, or .pdf."));
      return;
    }
    if (nextFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setRequestError(t("upload.fileTooLarge", "File size must not exceed 5 MB."));
      return;
    }
    setFile(nextFile);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    chooseFile(event.dataTransfer.files[0]);
  }

  function appendFile(formData: FormData) {
    if (!file) return;
    formData.append("file", file);
    formData.append("document_type", documentType);
  }

  async function previewFile() {
    if (!file || busy) return;
    setBusy("preview");
    setRequestError(null);
    setParseErrors([]);
    const formData = new FormData();
    appendFile(formData);
    try {
      const response = await fetch("/api/v1/documents/preview", { method: "POST", body: formData, cache: "no-store" });
      const body = await readJsonResponse<{ data?: ReviewData; error?: { code?: string; errors?: UploadIssue[]; message?: string } }>(response);
      if (!response.ok || !body?.data) {
        const errors = body?.error?.errors ?? [];
        if (body?.error?.code === "PARSE_FAILED") {
          const parseIssues = errors.length ? errors : [{ field: "file", code: "PARSE_FAILED", message: responseMessage(body, "File extraction failed.") }];
          setParseErrors(parseIssues);
          setReview({
            fileName: file.name,
            documentType,
            headers: [],
            rows: [],
            errors: parseIssues,
            warnings: [],
            canFinalize: true,
          });
          setStep("review");
          return;
        }
        throw new Error(responseMessage(body, "Failed to prepare preview."));
      }
      setReview(body.data);
      setStep("review");
      setRowPage(1);
      setIssuePage(1);
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Failed to prepare preview.");
    } finally {
      setBusy(null);
    }
  }

  async function finalizeUpload() {
    if (!file || !review?.canFinalize || busy) return;
    setBusy("upload");
    setRequestError(null);
    const formData = new FormData();
    appendFile(formData);
    try {
      const response = await fetch("/api/v1/documents/upload", { method: "POST", body: formData });
      const body = await readJsonResponse<{ data?: UploadResult; error?: { code?: string; documentId?: string; errors?: UploadIssue[]; message?: string } }>(response);
      if (body?.data?.documentId) {
        onCompleted(body.data);
        return;
      }
      if (body?.error?.code === "VALIDATION_FAILED" && body.error.documentId) {
        onCompleted({ documentId: body.error.documentId, validationStatus: "rejected", errors: body.error.errors ?? review.errors, warnings: review.warnings });
        return;
      }
      if (body?.error?.documentId) {
        onCompleted({ documentId: body.error.documentId, validationStatus: "rejected", errors: body.error.errors ?? review.errors, warnings: review.warnings });
        return;
      }
      throw new Error(responseMessage(body, "Document upload failed."));
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Document upload failed. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-5" role="dialog" aria-modal="true" aria-labelledby="upload-title">
    <div className="flex max-h-[92vh] w-full max-w-6xl 2xl:max-w-7xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
      <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-3"><div className="rounded-lg bg-blue-50 p-2 text-[#3B6FF5]"><UploadCloud className="size-5" /></div><div><h2 id="upload-title" className="text-xl font-bold text-slate-900 font-heading">{step === "select" ? t("upload.uploadButton", "Upload Document") : t("upload.reviewDocument", "Review Document")}</h2><p className="text-xs text-slate-500">{step === "select" ? t("upload.selectPrompt", "Select a file to review extraction and validation findings.") : t("upload.reviewPrompt", "Review data and findings before saving the document.")}</p></div></div>
        <button type="button" onClick={onClose} disabled={Boolean(busy)} className="rounded p-1 text-slate-400 hover:text-slate-700 disabled:opacity-40 cursor-pointer" aria-label="Close upload"><X className="size-5" /></button>
      </header>

      {step === "select" ? <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
        <div><label htmlFor="document-type" className="mb-2 block text-xs font-semibold text-slate-600">{t("upload.docType", "Document Type")}</label><select id="document-type" value={documentType} onChange={(event) => setDocumentType(event.target.value as DocumentType)} disabled={Boolean(busy)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700"><option value="COMPANY_SALES_REPORT">{t("upload.salesReport", "Company Sales Report")}</option><option value="OUTSTANDING_REPORT">{t("upload.outstandingReport", "Outstanding Report Data")}</option></select></div>
        <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(event) => chooseFile(event.target.files?.[0])} />
        <div onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={() => setIsDragging(false)} onDrop={handleDrop} onClick={() => !busy && inputRef.current?.click()} className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${isDragging ? "border-[#3B6FF5] bg-blue-100" : "border-blue-200 bg-blue-50"}`}>
          <FileUp className="mx-auto mb-3 size-7 text-[#3B6FF5]" /><p className="font-semibold text-slate-800">{t("upload.dragDropText", "Drag & drop file or")} <span className="text-[#3B6FF5] underline">{t("upload.browseFiles", "Browse files")}</span></p><p className="mt-2 text-xs text-slate-500">{t("upload.fileLimits", ".xlsx, .xls, .pdf · Maximum 5 MB")}</p>
        </div>
        {file && <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="flex min-w-0 items-center gap-3"><FileUp className="size-5 shrink-0 text-[#3B6FF5]" /><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{file.name}</p><p className="text-xs text-slate-500">{formatSize(file.size)}</p></div></div><button type="button" onClick={(event) => { event.stopPropagation(); setFile(null); setRequestError(null); }} className="rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer" aria-label="Remove file"><X className="size-4" /></button></div>}
        {requestError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{requestError}</p>}
      </div> : <div className="min-h-0 space-y-5 overflow-y-auto p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{file?.name}</p><p className="text-xs text-slate-500">{review?.documentType === "COMPANY_SALES_REPORT" ? t("upload.salesReport", "Company Sales Report") : t("upload.outstandingReport", "Outstanding Report Data")} · {review?.rows.length ?? 0} {t("common.rows", "rows")}</p></div><span className="rounded bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">{file ? formatSize(file.size) : ""}</span></div>
        {busy === "preview" && <UploadPreviewSkeleton />}
        {parseErrors.length > 0 && (
          <div className="space-y-3">
            <FriendlyErrorCard issues={parseErrors} documentType={documentType} />
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <div className="mb-2 flex items-center gap-2 font-bold"><AlertCircle className="size-4" />{t("upload.fileCannotBeParsed", "File cannot be parsed")}</div>
              {parseErrors.map((issue, index) => <p key={`${issue.code}-${index}`} className="text-xs">{issue.message}</p>)}
              <p className="mt-2 text-xs">{t("upload.selectAnotherFile", "Please select another file to continue.")}</p>
            </div>
          </div>
        )}
        {review && <>
          {review.errors.length > 0 && (
            <FriendlyErrorCard issues={review.errors} documentType={review.documentType} />
          )}
          <section aria-label="Extracted data">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-slate-900 font-heading">{t("upload.extractedData", "Extracted Data")}</h3><div className="flex flex-wrap gap-2 text-[12px]"><span className="rounded bg-teal-50 px-2 py-1 font-semibold text-teal-800">{t("upload.validRows", "Valid")} {review.rows.filter((row) => row.status === "valid").length}</span><span className="rounded bg-rose-50 px-2 py-1 font-semibold text-rose-800">{t("upload.errorRows", "Error")} {review.rows.filter((row) => row.status === "invalid").length}</span><span className="rounded bg-slate-100 px-2 py-1 font-semibold text-slate-700">{t("upload.ignoredRows", "Ignored")} {review.rows.filter((row) => row.status === "ignored").length}</span></div></div>
            <div className="overflow-x-auto rounded-lg border border-slate-200"><table className="min-w-full text-left text-xs"><thead className="bg-slate-50 font-semibold text-slate-600"><tr><th className="whitespace-nowrap px-3 py-2">{t("common.status", "Status")}</th><th className="whitespace-nowrap px-3 py-2">{t("upload.row", "Row")}</th>{review.headers.map((header, index) => <th key={`${header}-${index}`} className="whitespace-nowrap px-3 py-2">{formatReviewHeader(header)}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visibleRows.length ? visibleRows.map((row) => <tr key={row.row_number}><td className="whitespace-nowrap px-3 py-2"><span className={`rounded px-2 py-1 text-[12px] font-bold ${row.status === "valid" ? "bg-teal-50 text-teal-800" : row.status === "invalid" ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-700"}`}>{row.status === "valid" ? "VALID" : row.status === "invalid" ? "ERROR" : "IGNORED"}</span></td><td className="whitespace-nowrap px-3 py-2 text-slate-600">{row.row_number}</td>{review.headers.map((header, index) => <td key={`${header}-${index}`} className="max-w-64 whitespace-nowrap px-3 py-2 text-slate-700">{row.values[index] || "-"}</td>)}</tr>) : <tr><td colSpan={review.headers.length + 2} className="px-3 py-8 text-center text-slate-500">{t("upload.noExtractedRows", "No extracted data rows available.")}</td></tr>}</tbody>{review.rows.length > 0 && (<tfoot className="border-t-2 border-slate-200 bg-slate-50/90 font-bold text-slate-900"><tr><td colSpan={2} className="whitespace-nowrap px-3 py-2.5 text-slate-700">{t("common.total", "Total")}</td>{review.headers.map((header, index) => { const total = reviewTotals[index]; return <td key={`total-${header}-${index}`} className="whitespace-nowrap px-3 py-2.5 font-sans tabular-nums text-slate-900">{total === null || total === undefined ? "-" : numberFormatter.format(total)}</td>; })}</tr></tfoot>)}</table></div>
            <div className="mt-3 flex flex-col gap-2 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between"><span>{review.rows.length} {t("common.rows", "rows")} · {t("common.page", "Page")} {rowPage} {t("common.of", "of")} {rowTotalPages} · {PAGE_SIZE} {t("common.perPage", "per page")}</span>{rowTotalPages > 1 && <Pagination currentPage={rowPage} totalPages={rowTotalPages} onPageChange={setRowPage} />}</div>
          </section>
          {findings.length ? issueTable(findings, issuePage, setIssuePage, "Upload", t) : <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm font-medium text-teal-800"><CheckCircle2 className="size-4" />{t("upload.validationSuccess", "Validation completed with no errors or warnings.")}</div>}
          {review.errors.length > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">{t("upload.rejectedWarning", "If finalized, document will be marked as Rejected and the original file will not be stored.")}</p>}
        </>}
        {requestError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{requestError}</p>}
      </div>}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
        {step === "select" ? (
          <>
            <button type="button" onClick={onClose} className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer">
              {t("common.cancel", "Cancel")}
            </button>
            <button type="button" onClick={() => void previewFile()} disabled={!file || Boolean(busy)} className="inline-flex items-center gap-2 rounded-md bg-[#3B6FF5] px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer">
              {busy === "preview" ? t("upload.reviewing", "Reviewing...") : t("upload.reviewAndValidate", "Review & Validate")}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => { setStep("select"); setReview(null); setParseErrors([]); setRequestError(null); }} disabled={Boolean(busy)} className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50 cursor-pointer">
              <ArrowLeft className="size-4" />{t("upload.backToFile", "Back to file")}
            </button>
            <div className="ml-auto flex gap-2">
              <button type="button" onClick={onClose} disabled={Boolean(busy)} className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50 cursor-pointer">
                {t("common.cancel", "Cancel")}
              </button>
              <button
                type="button"
                onClick={() => void finalizeUpload()}
                disabled={!review?.canFinalize || Boolean(busy)}
                className={`inline-flex items-center gap-2 rounded-md px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${(review?.errors?.length ?? 0) > 0 || parseErrors.length > 0
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-[#3B6FF5] hover:bg-blue-600"
                  }`}
              >
                {busy === "upload"
                  ? t("upload.uploading", "Uploading...")
                  : (review?.errors?.length ?? 0) > 0 || parseErrors.length > 0
                    ? t("upload.recordAsRejected", "Record as Rejected")
                    : t("upload.uploadDocAction", "Upload Document")}
              </button>
            </div>
          </>
        )}
      </footer>
    </div>
  </div>;
}
