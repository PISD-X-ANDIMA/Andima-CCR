"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  ExternalLink,
  History,
  MessageSquare,
  Paperclip,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from "lucide-react";
import HeaderAccount from "@/components/headeraccount";
import { useSidebar } from "@/components/sidebar-context";
import FollowUpFormSkeleton from "@/components/FollowUpFormSkeleton";
import { DatePicker } from "@/components/CalendarModal";
import { ConfirmDeleteModal } from "@/components/AlertModal";
import { UI_FEEDBACK_CONFIG } from "@/lib/uiFeedbackConfig";
import type { AssignmentRecord, OverdueInvoiceItem, StaffOption } from "@/types/overdue";
import { readJsonResponse, responseMessage } from "@/lib/clientHttp";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { followUpActionLabel, followUpStatusLabel, normalizeFollowUpStatus } from "@/lib/followUpLabels";
import { showToast as swalToast } from "@/lib/swal";

interface OverdueInvoiceEditViewProps {
  invoiceId: string;
}

function formatRupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatDate(value?: string | null, language: string = "en") {
  if (!value || value === "-") return "-";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(language === "id" ? "id-ID" : "en-US", { day: "2-digit", month: "short", year: "numeric" });
}

function riskClasses(status: string) {
  const s = status.toUpperCase();
  if (s.includes("LEGAL") || s.includes("HIGH")) return "border-red-200 bg-red-50 text-red-700";
  if (s.includes("MEDIUM")) return "border-amber-200 bg-amber-50 text-amber-700";
  if (s.includes("WATCHLIST")) return "border-slate-200 bg-slate-100 text-slate-700";
  return "border-blue-200 bg-blue-50 text-blue-700";
}

function agingClasses(days: number) {
  if (days > 60) return "bg-red-100 text-red-700";
  if (days > 30) return "bg-orange-50 text-orange-700";
  return "bg-blue-50 text-blue-700";
}

function followUpStatusBadge(status: string) {
  const s = status.trim().toLowerCase();
  if (s === "completed") return "bg-emerald-100 text-emerald-800 border-emerald-300";
  if (s === "promise_to_pay") return "bg-amber-100 text-amber-800 border-amber-300";
  if (s === "in_progress") return "bg-blue-100 text-blue-800 border-blue-300";
  return "bg-slate-100 text-slate-700 border-slate-300";
}

export default function OverdueInvoiceEditView({ invoiceId }: OverdueInvoiceEditViewProps) {
  const { t, language, setLanguage } = useLanguage();
  const { toggleSidebar } = useSidebar();
  const router = useRouter();
  const cleanInvoiceId = useMemo(() => {
    try {
      return decodeURIComponent(invoiceId || "").trim();
    } catch {
      return (invoiceId || "").trim();
    }
  }, [invoiceId]);

  const [invoice, setInvoice] = useState<OverdueInvoiceItem | null>(null);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [assignmentHistory, setAssignmentHistory] = useState<AssignmentRecord[]>([]);
  const [canAssign, setCanAssign] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Follow-up edit modal state
  const [editingRecord, setEditingRecord] = useState<AssignmentRecord | null>(null);
  const [editStatus, setEditStatus] = useState("in_progress");
  const [editAction, setEditAction] = useState("Chat (WhatsApp / Others)");
  const [editPromiseDate, setEditPromiseDate] = useState("");
  const [editPaymentAmount, setEditPaymentAmount] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editFieldErrors, setEditFieldErrors] = useState<{
    promiseDate?: string;
    paymentAmount?: string;
    notes?: string;
  }>({});
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  // Follow-up delete modal state
  const [deletingRecord, setDeletingRecord] = useState<AssignmentRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const showToast = useCallback((message: string) => {
    const lower = message.toLowerCase();
    const isError =
      lower.includes("fail") ||
      lower.includes("gagal") ||
      lower.includes("required") ||
      lower.includes("wajib") ||
      lower.includes("cannot") ||
      lower.includes("tidak dapat") ||
      lower.includes("hanya dapat");
    swalToast({
      title: message,
      icon: isError ? "error" : "success",
    });
  }, []);

  const loadData = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);

    Promise.all([
      fetch(`/api/v1/overdue?search=${encodeURIComponent(cleanInvoiceId)}&onlyOverdue30=false&refresh=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      }).then(async (res) => ({
        ok: res.ok,
        body: await readJsonResponse<{ invoices?: OverdueInvoiceItem[]; error?: { message?: string } }>(res),
      })),
      fetch(`/api/v1/overdue/staff?refresh=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      }).then(async (res) => ({
        ok: res.ok,
        body: await readJsonResponse<{ data?: StaffOption[]; canAssign?: boolean; error?: { message?: string } }>(res),
      })),
      fetch(`/api/v1/overdue/${encodeURIComponent(cleanInvoiceId)}/assign?refresh=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      }).then(async (res) => ({
        ok: res.ok,
        body: await readJsonResponse<{ data?: AssignmentRecord[]; error?: { message?: string } }>(res),
      })),
      fetch(`/api/v1/account/me?refresh=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      }).then(async (res) => ({
        ok: res.ok,
        body: await readJsonResponse<{ data?: { id?: string; app_role?: string | null } }>(res),
      })),
    ])
      .then(([invoiceRes, staffRes, historyRes, accountRes]) => {
        if (!invoiceRes.ok) {
          throw new Error(responseMessage(invoiceRes.body, "Failed to load overdue invoice data."));
        }
        if (accountRes?.body?.data?.app_role) {
          setUserRole(accountRes.body.data.app_role);
        }
        if (accountRes?.body?.data?.id) {
          setCurrentUserId(accountRes.body.data.id);
        }

        const normalizedTarget = cleanInvoiceId.toLowerCase();
        const found = (invoiceRes.body?.invoices ?? []).find(
          (inv) =>
            inv.id.trim().toLowerCase() === normalizedTarget ||
            inv.invoice_number.trim().toLowerCase() === normalizedTarget ||
            inv.id.trim() === cleanInvoiceId ||
            inv.invoice_number.trim() === cleanInvoiceId
        );

        if (!found) {
          throw new Error(`Invoice "${cleanInvoiceId}" not found.`);
        }

        setInvoice(found);
        const options = staffRes.body?.data ?? [];
        setStaffOptions(options);
        setCanAssign(staffRes.body?.canAssign ?? true);
        setAssignmentHistory(historyRes.body?.data ?? []);

      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : "Failed to load data.";
        setErrorMessage(msg);
      })
      .finally(() => setLoading(false));
  }, [cleanInvoiceId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isManagement = userRole === "MANAGEMENT" || canAssign;

  const openEditModal = (record: AssignmentRecord) => {
    if (isManagement) {
      showToast(t("overdue.managementCannotEdit", "Management role cannot edit follow-up logs. You can change the PIC above."));
      return;
    }
    if (!currentUserId || record.assigned_by !== currentUserId) {
      showToast(t("overdue.onlyAuthorCanEdit", "Anda hanya dapat mengedit log yang Anda buat sendiri."));
      return;
    }
    setEditingRecord(record);
    setEditFieldErrors({});
    setEditStatus(normalizeFollowUpStatus(record.follow_up_status));
    setEditAction(record.follow_up_action || "Chat (WhatsApp / Others)");
    setEditPromiseDate(record.promise_date ? record.promise_date.slice(0, 10) : "");
    setEditPaymentAmount(record.payment_amount ? String(record.payment_amount) : "");
    setEditNotes(record.notes || "");
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
  };

  const handleEditProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !invoice) return;

    const errors: {
      promiseDate?: string;
      paymentAmount?: string;
      notes?: string;
    } = {};

    if (editStatus === "promise_to_pay" && !editPromiseDate) {
      errors.promiseDate = t("overdue.promiseDateRequired", "Promise to pay date is required.");
    }

    if (editStatus === "completed" && (!editPaymentAmount || Number(editPaymentAmount) <= 0)) {
      errors.paymentAmount = t("overdue.paymentAmountRequired", "Payment amount is required.");
    }

    if (!editNotes.trim()) {
      errors.notes = t("overdue.notesRequired", "Follow-up notes are required.");
    }

    if (Object.keys(errors).length > 0) {
      setEditFieldErrors(errors);
      return;
    }

    setEditFieldErrors({});
    setSavingEdit(true);
    try {
      const formData = new FormData();
      formData.append("assignmentId", editingRecord.assignment_id);
      formData.append("followUpStatus", editStatus);
      if (editStatus !== "completed") {
        formData.append("followUpAction", editAction);
      }
      if (editPromiseDate && editStatus === "promise_to_pay") {
        formData.append("promiseDate", editPromiseDate);
      }
      if (editNotes.trim()) {
        formData.append("notes", editNotes.trim());
      }
      if (editPaymentAmount.trim() && editStatus === "completed") {
        formData.append("paymentAmount", editPaymentAmount.trim());
      }
      if (editFile) {
        formData.append("file", editFile);
      }

      const response = await fetch(`/api/v1/overdue/${encodeURIComponent(invoice.id || cleanInvoiceId)}/progress`, {
        method: "PATCH",
        body: formData,
      });

      const body = await readJsonResponse<{ success?: boolean; error?: { message?: string } }>(response);
      if (!response.ok) throw new Error(responseMessage(body, t("overdue.progressUpdateFailed", "Failed to update follow-up progress.")));

      showToast(t("overdue.progressUpdated", "Follow-up progress updated successfully!"));
      setEditingRecord(null);
      router.push("/overdue-alert");
    } catch (err: unknown) {
      setEditFieldErrors((prev) => ({
        ...prev,
        notes: err instanceof Error ? err.message : t("overdue.progressUpdateFailed", "Failed to update progress."),
      }));
    } finally {
      setSavingEdit(false);
    }
  };

  const executeDeleteLog = async (record: AssignmentRecord) => {
    if (!invoice || isDeleting) return;
    if (isManagement) {
      showToast(t("overdue.managementCannotDelete", "Management role cannot delete follow-up logs."));
      return;
    }
    if (!currentUserId || record.assigned_by !== currentUserId) {
      showToast(t("overdue.onlyAuthorCanDelete", "Anda hanya dapat menghapus log yang Anda buat sendiri."));
      return;
    }
    setIsDeleting(true);
    try {
      const response = await fetch(
        `/api/v1/overdue/${encodeURIComponent(invoice.id || cleanInvoiceId)}/progress?assignmentId=${encodeURIComponent(
          record.assignment_id
        )}`,
        {
          method: "DELETE",
        }
      );
      const body = await readJsonResponse<{ success?: boolean; error?: { message?: string } }>(response);
      if (!response.ok) throw new Error(responseMessage(body, t("overdue.logDeleteFailed", "Failed to delete follow-up log.")));

      showToast(t("overdue.logDeleted", "Follow-up log deleted successfully."));
      setDeletingRecord(null);
      router.push("/overdue-alert");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : t("overdue.logDeleteFailed", "Failed to delete log."));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteLog = async () => {
    if (!deletingRecord) return;
    await executeDeleteLog(deletingRecord);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      {/* Header bar matching A1 CRM Navbar */}
      <div className="sticky top-0 z-20">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-[58px] w-full max-w-[1800px] 2xl:max-w-[2160px] items-center justify-between">
            <div className="flex items-center h-full min-w-0">
              <div className="h-full px-3.5 flex items-center justify-center border-r border-[#F1F5F9] shrink-0">
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-label="Toggle Sidebar"
                  className="w-[28px] h-[28px] rounded-[6px] bg-[#3B6FF5] hover:bg-[#2E61E6] active:bg-[#2554D1] flex flex-col items-center justify-center gap-[3.5px] transition-colors cursor-pointer shadow-2xs"
                >
                  <span className="w-[14px] h-[1.75px] bg-[#FFFFFF] rounded-full block" />
                  <span className="w-[14px] h-[1.75px] bg-[#FFFFFF] rounded-full block" />
                  <span className="w-[14px] h-[1.75px] bg-[#FFFFFF] rounded-full block" />
                </button>
              </div>
              <Link
                href="/overdue-alert"
                className="inline-flex items-center gap-2 px-3 sm:px-4 text-xs font-bold text-slate-600 hover:text-blue-700 transition group truncate"
              >
                <ArrowLeft className="size-4 shrink-0 group-hover:-translate-x-0.5 transition-transform" />
                <span className="truncate">{t("overdue.backToOverdue", "Back to Overdue Alerts")}</span>
              </Link>
            </div>
            <div className="flex items-center h-full shrink-0">
              {/* Language Switcher */}
              <div className="h-full px-2.5 sm:px-3 flex items-center justify-center border-l border-[#E2E8F0]">
                <div
                  role="group"
                  aria-label={t("nav.selectLanguage", "Select language")}
                  className="inline-flex shrink-0 items-center rounded-full border border-[#e2e8f0] bg-[#f1f5f9] p-[3px] text-[11px] font-medium"
                >
                  <button
                    type="button"
                    onClick={() => setLanguage("en")}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] transition-all cursor-pointer ${
                      language === "en"
                        ? "bg-white text-[#121B2E] shadow-2xs font-bold"
                        : "text-[#424753] hover:text-[#121B2E]"
                    }`}
                    aria-label={t("nav.switchToEnglish", "Switch language to English")}
                    aria-pressed={language === "en"}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage("id")}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] transition-all cursor-pointer ${
                      language === "id"
                        ? "bg-white text-[#121B2E] shadow-2xs font-bold"
                        : "text-[#424753] hover:text-[#121B2E]"
                    }`}
                    aria-label={t("nav.switchToIndonesian", "Switch language to Indonesian")}
                    aria-pressed={language === "id"}
                  >
                    ID
                  </button>
                </div>
              </div>
              <HeaderAccount />
            </div>
          </div>
        </header>
      </div>

      {/* Wide Container centered and bounded for ultrawide/TV */}
      <main className="w-full space-y-6 px-4 sm:px-6 lg:px-8 py-6">
        <div className="mx-auto w-full max-w-[1800px] 2xl:max-w-[2160px] space-y-6">
          {loading ? (
            <FollowUpFormSkeleton isInnerOnly mode="edit" />
          ) : errorMessage || !invoice ? (
            <div className="rounded-2xl border border-red-200 bg-white p-12 text-center shadow-sm">
              <AlertCircle className="mx-auto size-8 text-red-500 mb-3" />
              <h2 className="text-base font-bold text-slate-900 font-heading">{t("overdue.failedToLoadInvoice", "Failed to Load Invoice")}</h2>
              <p className="mt-1 text-xs text-red-600">{errorMessage || t("overdue.invoiceNotFound", "Invoice not found.")}</p>
              <div className="mt-5 flex justify-center gap-3">
                <Link
                  href="/overdue-alert"
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t("overdue.backToOverdue", "Back to Overdue Alerts")}
                </Link>
                <button
                  type="button"
                  onClick={loadData}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {t("common.tryAgain", "Try Again")}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Invoice Overview Strip */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 font-heading">
                        <AlertTriangle className="size-4" /> {t("overdue.internalAlert", "Internal Overdue Alert")}
                      </span>
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${riskClasses(invoice.risk_status)}`}>
                        {invoice.risk_status === "High Risk"
                          ? t("overdue.riskHigh", "High Risk")
                          : invoice.risk_status === "Medium Risk"
                            ? t("overdue.riskMedium", "Medium Risk")
                            : invoice.risk_status === "Watchlist"
                              ? t("overdue.riskWatchlist", "Watchlist")
                              : invoice.risk_status}
                      </span>
                      <span className={`inline-flex rounded px-2 py-0.5 text-[11px] font-bold ${agingClasses(invoice.days_overdue)}`}>
                        {t("overdue.colAging", "Aging")}: {invoice.days_overdue} {t("common.days", "Days")}
                      </span>
                    </div>

                    <h1 className="mt-2 text-xl font-bold text-slate-950 font-heading sm:text-2xl">
                      {invoice.customer_name}
                    </h1>
                    <p className="mt-1 text-xs font-mono text-slate-500">
                      {t("overdue.invoiceNoLabel", "Invoice No.:")} <strong className="text-slate-800">{invoice.invoice_number}</strong> · {t("common.dueDate", "Due Date")}:{" "}
                      <strong className="text-slate-800">{formatDate(invoice.due_date, language)}</strong>
                    </p>
                  </div>

                  <div className="flex flex-col items-start md:items-end gap-1.5 rounded-xl border border-red-100 bg-red-50/60 p-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 font-heading">
                      {t("overdue.totalOutstanding", "Total Outstanding")}
                    </span>
                    <span className="text-2xl font-extrabold text-red-600 font-heading">
                      {formatRupiah(invoice.amount_overdue)}
                    </span>
                    <span className="text-[10px] text-slate-500">{invoice.payment_note || t("overdue.noPaymentsYet", "No payments yet")}</span>
                  </div>
                </div>
              </section>

              {/* Activity History & Follow-up Log */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 font-heading">
                      {t("overdue.historyTitle", "Activity & Follow-up History")}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {t("overdue.historySubtitle", "Recorded collection progress, customer interactions, and payment logs.")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                      {assignmentHistory.length} {t("common.records", "Records")}
                    </span>
                  </div>
                </div>

                {assignmentHistory.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">
                    <History className="size-8 mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-semibold text-slate-600">{t("overdue.historyEmpty", "No follow-up activity recorded for this invoice yet.")}</p>
                    <p className="text-[11px] mt-0.5">{t("overdue.historyEmptyEditHint", "Add progress via the Add Progress action in the Overdue Alert table.")}</p>
                  </div>
                ) : (
                  <div className="relative ml-2 space-y-4 border-l-2 border-slate-200 pl-4 py-2">
                    {assignmentHistory.map((record) => {
                      const isAssignmentEvent = record.follow_up_status === "ASSIGNED";
                      const statusLabel = followUpStatusLabel(record.follow_up_status, t);
                      const staffDisplayName = record.assigned_to_name || record.assigned_to;
                      const assignerDisplayName = record.assigned_by_name || "Stevanus Imanuel";
                      const hasPayment = Boolean(record.payment_amount && record.payment_amount > 0);

                      return (
                        <div key={record.assignment_id} className="relative rounded-xl border border-slate-100 bg-slate-50/50 p-4 transition hover:bg-slate-50">
                          <span className="absolute -left-[25px] top-5 size-2.5 rounded-full bg-blue-600 ring-4 ring-white" />
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              {isAssignmentEvent ? (
                                <div>
                                  <p className="text-xs font-bold text-slate-900">{t("overdue.collectionPicAssignment", "Collection PIC Assignment")}</p>
                                  <p className="mt-0.5 text-xs text-slate-700">
                                    {t("overdue.assignedTo", "Assigned to:")} <strong className="text-blue-900 font-bold">{staffDisplayName}</strong>{" "}
                                    <span className="text-[11px] text-slate-500 font-mono">({record.assigned_to})</span>
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {t("overdue.assignedBy", "Assigned by:")} <strong className="text-slate-800 font-semibold">{assignerDisplayName}</strong>
                                    {record.assigned_by_role && (
                                      <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.2 text-[9px] font-bold text-slate-600 uppercase">
                                        {record.assigned_by_role}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              ) : (
                                <div>
                                  <div className="flex items-center gap-2">
                                    <p className="text-xs font-bold text-slate-900">{staffDisplayName}</p>
                                    <span className="text-[10px] text-slate-500 font-mono">({record.assigned_to})</span>
                                  </div>
                                </div>
                              )}

                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {!isAssignmentEvent && statusLabel && (
                                  <span
                                    className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold ${followUpStatusBadge(
                                      record.follow_up_status
                                    )}`}
                                  >
                                    {statusLabel}
                                  </span>
                                )}
                                {record.follow_up_action && (
                                  <span className="inline-flex rounded bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 border border-blue-200">
                                    {t("overdue.viaChannel", "Via")} {followUpActionLabel(record.follow_up_action, t)}
                                  </span>
                                )}
                                {hasPayment && (
                                  <span className="inline-flex rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                                    {t("overdue.paidBadge", "Paid:")} {formatRupiah(record.payment_amount!)}
                                  </span>
                                )}
                              </div>

                              {record.promise_date && (
                                <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                  <Calendar className="size-3.5" />
                                  <span>{t("overdue.promiseToPayLabel", "Promise to Pay:")} {formatDate(record.promise_date, language)}</span>
                                </p>
                              )}

                              {record.notes && (
                                <p className="mt-1.5 rounded-lg border border-slate-200/60 bg-white p-2.5 text-xs italic text-slate-700 leading-relaxed">
                                  &quot;{record.notes}&quot;
                                </p>
                              )}

                              {record.attachment_url && (
                                <a
                                  href={record.attachment_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 transition"
                                >
                                  <Paperclip className="size-3" />
                                  <span>{t("overdue.viewAttachment", "View Attachment")}</span>
                                  <ExternalLink className="size-3 opacity-60" />
                                </a>
                              )}
                            </div>

                            <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0">
                              <span className="text-[11px] text-slate-400">
                                {new Date(record.assigned_at).toLocaleDateString(language === "id" ? "id-ID" : "en-US", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </span>
                              {isManagement ? null : (
                                <div className="flex items-center gap-1.5">
                                  {!isAssignmentEvent && currentUserId && record.assigned_by === currentUserId ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openEditModal(record)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition cursor-pointer shadow-xs"
                                      >
                                        <Pencil className="size-3 text-blue-600" />
                                        <span>{t("overdue.editLog", "Edit Log")}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS) {
                                            void executeDeleteLog(record);
                                          } else {
                                            setDeletingRecord(record);
                                          }
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 transition cursor-pointer shadow-xs"
                                      >
                                        <Trash2 className="size-3 text-red-600" />
                                        <span>{t("overdue.deleteLog", "Delete Log")}</span>
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 italic">{t("overdue.authorOnly", "Author only")}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      {/* Edit Follow-up Progress Modal */}
      {editingRecord && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="flex max-h-[92vh] w-full max-w-xl 2xl:max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 bg-slate-50/80">
              <div>
                <h3 className="text-sm font-bold text-slate-900 font-heading">
                  {t("overdue.editProgressTitle", "Edit Follow-up Progress")}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t("overdue.editProgressSubtitle", "Update follow-up history record details")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="size-5" />
              </button>
            </header>

            <form onSubmit={(e) => void handleEditProgressSubmit(e)} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  {t("overdue.invoiceStatusLabel", "Status Invoice")}
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                >
                  <option value="in_progress">{t("overdue.statusInProgress", "In Progress")}</option>
                  <option value="promise_to_pay">{t("overdue.statusPromiseToPay", "Promise to Pay")}</option>
                  <option value="completed">{t("overdue.statusCompleted", "Completed")}</option>
                </select>
              </div>

              {editStatus !== "completed" && (
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    {t("overdue.contactMethodLabel", "Customer Contact Method")}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: "Direct Visit", label: t("overdue.directVisit", "Direct Visit"), icon: Users },
                      { id: "Chat (WhatsApp / Others)", label: t("overdue.chatWhatsapp", "Chat (WhatsApp / Others)"), icon: MessageSquare },
                      { id: "Online Meeting", label: t("overdue.onlineMeeting", "Online Meeting"), icon: Video },
                    ].map((item) => {
                      const IconComponent = item.icon;
                      const isSelected = editAction === item.id;
                      return (
                        <button
                          type="button"
                          key={item.id}
                          onClick={() => setEditAction(item.id)}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition cursor-pointer ${isSelected
                            ? "border-blue-600 bg-blue-50/80 ring-1 ring-blue-600"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                            }`}
                        >
                          <IconComponent className="size-3.5 text-blue-600" />
                          <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {editStatus === "promise_to_pay" && (
                <div>
                  {editFieldErrors.promiseDate && (
                    <p className="text-xs font-semibold text-red-600 mb-1.5">{editFieldErrors.promiseDate}</p>
                  )}
                  <DatePicker
                    label={t("overdue.promiseDateLabel", "Promise to Pay Date")}
                    value={editPromiseDate}
                    onChange={(d) => {
                      setEditPromiseDate(d);
                      if (editFieldErrors.promiseDate) {
                        setEditFieldErrors((prev) => ({ ...prev, promiseDate: undefined }));
                      }
                    }}
                    placeholder="YYYY-MM-DD"
                  />
                </div>
              )}

              {editStatus === "completed" && (
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    {t("overdue.paymentAmountLabel", "Payment Amount (IDR)")}
                  </label>
                  {editFieldErrors.paymentAmount && (
                    <p className="text-xs font-semibold text-red-600 mb-1.5">{editFieldErrors.paymentAmount}</p>
                  )}
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={editPaymentAmount}
                      onChange={(e) => {
                        setEditPaymentAmount(e.target.value);
                        if (editFieldErrors.paymentAmount) {
                          setEditFieldErrors((prev) => ({ ...prev, paymentAmount: undefined }));
                        }
                      }}
                      placeholder={t("overdue.paymentAmountPlaceholder", "Enter total payment amount")}
                      className={`w-full rounded-xl border bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-xs font-semibold text-slate-800 outline-none transition focus:bg-white focus:ring-2 ${editFieldErrors.paymentAmount
                        ? "border-red-500 focus:border-red-600 focus:ring-red-100"
                        : "border-slate-200 focus:border-blue-500 focus:ring-blue-100"
                        }`}
                    />
                  </div>
                  {editPaymentAmount && Number(editPaymentAmount) > 0 && (
                    <p className="mt-1 text-[11px] font-bold text-emerald-700">
                      {t("overdue.recordedAmountLabel", "Recorded amount:")} {formatRupiah(Number(editPaymentAmount))}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  {t("overdue.notesLabel", "Follow-up Notes")}
                </label>
                {editFieldErrors.notes && (
                  <p className="text-xs font-semibold text-red-600 mb-1.5">{editFieldErrors.notes}</p>
                )}
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => {
                    setEditNotes(e.target.value);
                    if (editFieldErrors.notes) {
                      setEditFieldErrors((prev) => ({ ...prev, notes: undefined }));
                    }
                  }}
                  placeholder={t("overdue.notesPlaceholder", "Follow-up notes details...")}
                  className={`w-full rounded-xl border bg-slate-50/50 p-3 text-xs font-medium text-slate-800 outline-none transition focus:bg-white focus:ring-2 ${editFieldErrors.notes
                    ? "border-red-500 focus:border-red-600 focus:ring-red-100"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-100"
                    }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  {t("overdue.updateEvidenceLabel", "Update Evidence File (Optional to replace previous file)")}
                </label>
                <input
                  type="file"
                  ref={editFileInputRef}
                  onChange={(e) => setEditFile(e.target.files?.[0] || null)}
                  accept="image/*,.pdf,.doc,.docx"
                  className="hidden"
                  id="edit-modal-evidence-file"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="edit-modal-evidence-file"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-xs cursor-pointer"
                  >
                    <Upload className="size-3.5 text-slate-500" />
                    <span>{editFile ? t("overdue.replaceFile", "Replace File") : t("overdue.uploadNewEvidence", "Upload New Evidence")}</span>
                  </label>
                  {editFile ? (
                    <span className="text-xs text-blue-700 font-medium min-w-0 flex-1 truncate">
                      {editFile.name}
                    </span>
                  ) : editingRecord.attachment_url ? (
                    <span className="text-xs text-slate-500 italic">
                      {t("overdue.previousAttachmentExists", "Previous attachment exists")}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  disabled={savingEdit}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  {t("common.cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-[2] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-60 transition cursor-pointer"
                >
                  {savingEdit ? (
                    <>
                      <RefreshCw className="size-4 animate-spin" />
                      <span>{t("overdue.savingChanges", "Saving Changes...")}</span>
                    </>
                  ) : (
                    <>
                      <Check className="size-4" />
                      <span>{t("overdue.saveChanges", "Save Changes")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Follow-up Progress Confirmation Modal */}
      {deletingRecord && UI_FEEDBACK_CONFIG.ENABLE_POPUP_ALERTS && (
        <ConfirmDeleteModal
          isOpen={Boolean(deletingRecord)}
          onClose={() => setDeletingRecord(null)}
          onConfirm={handleDeleteLog}
          loading={isDeleting}
          title={t("overdue.deleteLogTitle", "Delete Follow-up Log")}
          confirmText={t("common.yes", "Yes")}
          cancelText={t("common.no", "No")}
          message={
            <div className="text-left space-y-2 mt-2">
              <p className="text-xs text-slate-600">
                {t("overdue.deleteLogConfirm", "Are you sure you want to delete this follow-up log?")}
                {deletingRecord.follow_up_status ? ` (${followUpStatusLabel(deletingRecord.follow_up_status, t) || ""})` : ""}
              </p>
              {String(deletingRecord.follow_up_status || "").trim().toLowerCase() === "completed" && (
                <span className="block font-semibold text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                  {t("overdue.deleteCompletedNotice", "Note: Deleting this Completed record will reverse the recorded settlement payment and return the invoice to overdue status.")}
                </span>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
