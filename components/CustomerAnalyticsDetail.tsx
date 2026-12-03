"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Loader2, Receipt, RefreshCw, Search, X } from "lucide-react";
import { CustomerAnalyticsItem, CustomerTransactionItem, InvoiceDetail } from "@/types/customer";
import { readJsonResponse, responseMessage } from "@/lib/clientHttp";
import Pagination from "@/components/Pagination";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { DatePicker } from "@/components/CalendarModal";
import { showSuccess, showError } from "@/lib/swal";
import HeaderAccount from "@/components/headeraccount";
import { useSidebar } from "@/components/sidebar-context";

const CustomerCodeDetailModal = dynamic(() => import("@/components/CustomerCodeDetailModal"), { ssr: false });
const InvoiceDetailModal = dynamic(() => import("@/components/InvoiceDetailModal"), { ssr: false });
const CustomerPaymentTrendChart = dynamic(() => import("@/components/CustomerPaymentTrendChart"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs animate-pulse">
      <div className="h-4 w-36 rounded bg-slate-200" />
      <div className="mt-4 h-[260px] rounded-xl bg-gradient-to-r from-slate-100 via-slate-200 to-slate-100" />
    </div>
  ),
});

type CustomerInvoice = InvoiceDetail & { job_number?: string | null; mawb?: string | null; payments?: Array<{ payment_id: string; amount: number; payment_date: string; reference_no: string }> };
type Props = { customerId: string; returnTo: string };
type InvoiceResponse = { invoices?: CustomerInvoice[]; error?: { message?: string }; message?: string };
const formatRupiah = (value: number | null | undefined, emptyText = "No data") => value == null ? emptyText : new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
function statusClass(status: string) { if (status === "PAID") return "border-emerald-200 bg-emerald-50 text-emerald-700"; if (status === "PARTIAL") return "border-amber-200 bg-amber-50 text-amber-700"; return "border-slate-200 bg-slate-50 text-slate-600"; }

export default function CustomerAnalyticsDetail({ customerId, returnTo }: Props) {
  const { t, language } = useLanguage();
  const [customer, setCustomer] = useState<CustomerAnalyticsItem | null>(null);
  const [invoices, setInvoices] = useState<CustomerInvoice[]>([]);
  const [allTransactions, setAllTransactions] = useState<CustomerTransactionItem[]>([]);
  const [canRecordPayment, setCanRecordPayment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [selectedInvoiceDetail, setSelectedInvoiceDetail] = useState<CustomerInvoice | null>(null);
  const [codeSearchInput, setCodeSearchInput] = useState("");
  const [codeSearch, setCodeSearch] = useState("");
  const [codePage, setCodePage] = useState(1);
  const [codePageSize, setCodePageSize] = useState(10);
  const [openInvoice, setOpenInvoice] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = useState("");
  const [saving, setSaving] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const normalized = codeSearchInput.trim();
      setCodeSearch((prev) => {
        if (prev === normalized) return prev;
        setCodePage(1);
        return normalized;
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [codeSearchInput]);

  const loadData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const cacheBuster = Date.now();
      const [analyticsResponse, invoicesResponse, allInvoicesResponse, accountResponse] = await Promise.all([
        fetch(`/api/v1/customers/${encodeURIComponent(customerId)}/analytics?refresh=${cacheBuster}`, { cache: "no-store", headers: { "Cache-Control": "no-cache" } }),
        fetch(`/api/v1/customers/${encodeURIComponent(customerId)}/invoices?mode=overdue&refresh=${cacheBuster}`, { cache: "no-store", headers: { "Cache-Control": "no-cache" } }),
        fetch(`/api/v1/customers/${encodeURIComponent(customerId)}/invoices?mode=all&refresh=${cacheBuster}`, { cache: "no-store", headers: { "Cache-Control": "no-cache" } }),
        fetch(`/api/v1/account/me?refresh=${cacheBuster}`, { cache: "no-store", headers: { "Cache-Control": "no-cache" } }),
      ]);
      const analyticsBody = (await readJsonResponse<{ data?: CustomerAnalyticsItem; error?: { message?: string }; message?: string }>(analyticsResponse)) ?? {};
      const invoicesBody = (await readJsonResponse<InvoiceResponse>(invoicesResponse)) ?? {};
      const allInvoicesBody = (await readJsonResponse<{ invoices?: CustomerTransactionItem[] }>(allInvoicesResponse)) ?? {};
      const accountBody = (await readJsonResponse<{ data?: { app_role?: string | null } }>(accountResponse)) ?? {};
      if (!analyticsResponse.ok) throw new Error(responseMessage(analyticsBody, t("customerAnalytics.loadDetailError", "Failed to load company details.")));
      if (!invoicesResponse.ok) throw new Error(responseMessage(invoicesBody, t("customerAnalytics.loadOverdueError", "Failed to load overdue invoices.")));
      setCustomer(analyticsBody.data ?? null);
      setInvoices(invoicesBody.invoices ?? []);
      setAllTransactions(allInvoicesBody.invoices ?? []);
      setCanRecordPayment(accountBody.data?.app_role === "STAFF");
    } catch (loadError) { setCustomer(null); setInvoices([]); setAllTransactions([]); setError(loadError instanceof Error ? loadError.message : t("customerAnalytics.loadDetailError", "Failed to load company details.")); }
    finally { setLoading(false); }
  }, [customerId, t]);
  useEffect(() => { void loadData(); }, [loadData]);

  const codeRows = useMemo(() => {
    if (!customer) return [];
    // Only genuine invoices and transactions from uploaded Sales Report and Outstanding Report.
    // Replaces legacy customer_codes and customer_aliases fallback so raw customer codes (e.g. CMP-001) never appear as dummy invoices.
    const _aliases = customer.customer_aliases ?? [];
    return allTransactions.map((tx) => ({
      code: tx.invoice_number || tx.code,
      customer_name: tx.customer_name || customer.customer_name,
      customer_id: tx.customer_id || customer.customer_id || customer.id,
      source: tx.source,
      amount: tx.amount,
      date: tx.date,
      status: tx.status,
      job_number: tx.job_number,
      mawb: tx.mawb,
      is_overdue: tx.status === "UNPAID" || tx.status === "PARTIAL",
      raw: tx,
    }));
  }, [customer, allTransactions]);

  const filteredCodeRows = useMemo(() => {
    const q = codeSearch.trim().toLowerCase();
    if (!q) return codeRows;
    return codeRows.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.customer_name.toLowerCase().includes(q) ||
        (r.job_number && r.job_number.toLowerCase().includes(q)) ||
        (r.mawb && r.mawb.toLowerCase().includes(q)) ||
        (r.customer_id && String(r.customer_id).toLowerCase().includes(q))
    );
  }, [codeRows, codeSearch]);

  const totalCodePages = Math.max(1, Math.ceil(filteredCodeRows.length / codePageSize));
  const paginatedCodeRows = useMemo(() => {
    return filteredCodeRows.slice((codePage - 1) * codePageSize, codePage * codePageSize);
  }, [filteredCodeRows, codePage, codePageSize]);
  const metrics = useMemo(
    () =>
      customer
        ? ([
          [t("customerAnalytics.salesProfit", "Sales Profit"), customer.sales_profit],
          [t("customerAnalytics.currentMonthCost", "Current Month Cost"), customer.current_month_cost ?? customer.cost],
          [t("customerAnalytics.totalOutstanding", "Total Outstanding"), customer.total_outstanding],
        ] as const)
        : [],
    [customer, t]
  );
  const overdueSummary = useMemo(() => {
    const today = Date.parse(new Date().toISOString().slice(0, 10));
    const value = invoices.reduce((sum, invoice) => sum + (invoice.remaining_amount ?? 0), 0);
    const averageDays = invoices.length ? invoices.reduce((sum, invoice) => sum + Math.max(0, Math.floor((today - Date.parse(invoice.due_date)) / 86400000)), 0) / invoices.length : 0;
    return { count: invoices.length, value, averageDays: Math.round(averageDays * 10) / 10 };
  }, [invoices]);

  const submitPayment = async (event: React.FormEvent, invoice: CustomerInvoice) => {
    event.preventDefault(); setSaving(true); setPaymentError(null);
    try {
      const response = await fetch(`/api/v1/customers/${encodeURIComponent(customerId)}/invoices`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "RECORD_PAYMENT", invoiceNumber: invoice.invoice_number, amount: Number(amount), paymentDate, referenceNo }) });
      const body = await readJsonResponse<{ error?: { message?: string }; message?: string }>(response);
      if (!response.ok) throw new Error(responseMessage(body, "Payment failed to save."));
      const savedAmount = Number(amount);
      setOpenInvoice(null); setAmount(""); setReferenceNo(""); await loadData();
      void showSuccess({
        title: language === "id" ? "Pembayaran Berhasil Dicatat" : "Payment Recorded Successfully",
        text: language === "id"
          ? `Pembayaran untuk faktur ${invoice.invoice_number} sebesar ${formatRupiah(savedAmount)} berhasil disimpan.`
          : `Payment for invoice ${invoice.invoice_number} of ${formatRupiah(savedAmount)} has been saved.`,
        language,
      });
    } catch (saveError) {
      const errMsg = saveError instanceof Error ? saveError.message : "Payment failed to save.";
      setPaymentError(errMsg);
      void showError({
        title: language === "id" ? "Gagal Menyimpan Pembayaran" : "Failed to Save Payment",
        text: errMsg,
        language,
      });
    }
    finally { setSaving(false); }
  };

  if (loading) return <DetailShell returnTo={returnTo} loading={loading}><DetailSkeleton /></DetailShell>;
  if (error || !customer) return <DetailShell returnTo={returnTo}><div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-700">{error ?? t("customerAnalytics.companyNotFound", "Company not found.")}</div></DetailShell>;
  const companyGroupId = customer.company_group_id ?? customer.customer_id ?? customer.id;

  return <>
    <DetailShell returnTo={returnTo}>
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div>
          <p className="text-xs font-semibold text-slate-400 font-heading">{t("customerAnalytics.title", "Customer Analytics")}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 font-heading">{customer.customer_name}</h1>
        </div>
        <button type="button" onClick={() => void loadData()} disabled={loading} className="inline-flex items-center gap-2 self-start rounded-xl bg-[#3B6FF5] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-600 disabled:opacity-60 cursor-pointer">
          <RefreshCw className="h-4 w-4" />{t("common.refresh", "Refresh")}
        </button>
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            {/* Customer Code / Kode Customer legacy mapping replaced by Customer Invoices based on uploaded sales and outstanding reports. Ref: customer_codes */}
            <h2 className="text-sm font-bold text-slate-800 font-heading">{t("customerAnalytics.customerInvoices", "Customer Invoices")}</h2>
            <p className="mt-1 text-xs text-slate-500">{t("customerAnalytics.customerCodesHint", "Validated invoices and transaction history from Sales Report and Outstanding Report.")}</p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              {language === "id" ? (
                <input
                  type="text"
                  value={codeSearchInput}
                  onChange={(e) => setCodeSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setCodeSearch(codeSearchInput.trim());
                      setCodePage(1);
                    }
                  }}
                  placeholder={t("customerAnalytics.searchCustomerCodes", "Cari kode, nama, atau ID pelanggan...")}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
              ) : (
                <input
                  type="text"
                  value={codeSearchInput}
                  onChange={(e) => setCodeSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setCodeSearch(codeSearchInput.trim());
                      setCodePage(1);
                    }
                  }}
                  placeholder="Search code, name, or customer ID..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
              )}
              {codeSearchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setCodeSearchInput("");
                    setCodeSearch("");
                    setCodePage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 text-xs font-bold text-slate-800 border-b border-slate-200">
                <tr>
                  <th className="w-12 px-4 py-3 text-center">{t("common.colNo", "No")}</th>
                  <th className="px-4 py-3">{t("customerAnalytics.colInvoiceNumber", "Invoice Number")}</th>
                  <th className="px-4 py-3">{t("customerAnalytics.colSourceName", "Source Name")}</th>
                  <th className="px-4 py-3">{t("common.amount", "Amount")}</th>
                  <th className="px-4 py-3">{t("common.period", "Date / Period")}</th>
                  <th className="px-4 py-3">{t("common.status", "Status")}</th>
                  <th className="px-4 py-3">{t("customerAnalytics.colCustomerId", "Customer ID")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedCodeRows.map((row, index) => (
                  <tr
                    key={`${row.code}-${row.date}-${row.amount}`}
                    onClick={() => {
                      setSelectedCode(row.code);
                      if (row.raw && row.source === "OUTSTANDING_REPORT") {
                        setSelectedInvoiceDetail({
                          invoice_id: row.raw.id,
                          customer_id: row.raw.customer_id,
                          invoice_number: row.raw.invoice_number,
                          bl_number: row.raw.mawb ?? undefined,
                          description: row.raw.job_number ?? undefined,
                          due_date: row.raw.date,
                          amount: row.raw.amount,
                          paid_amount: row.raw.paid_amount ?? 0,
                          remaining_amount: row.raw.remaining_amount ?? row.raw.amount,
                          payment_status: row.raw.status as any,
                          bulk_close_status: (row.raw.status === "CLOSED" ? "CLOSED" : "PENDING") as any,
                          job_number: row.raw.job_number,
                          mawb: row.raw.mawb,
                        });
                      }
                    }}
                    className="hover:bg-blue-50/60 cursor-pointer transition"
                  >
                    <td className="px-4 py-3 text-center font-medium text-slate-500">
                      {(codePage - 1) * codePageSize + index + 1}
                    </td>
                    <td className="px-4 py-3 font-bold text-blue-700 underline-offset-2 hover:underline">
                      <div className="flex items-center gap-1.5">
                        <span>{row.code}</span>
                        {row.source === "COMPANY_SALES_REPORT" ? (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                            {t("upload.salesShort", "Sales")}
                          </span>
                        ) : row.source === "OUTSTANDING_REPORT" ? (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200">
                            {t("upload.outstandingShort", "Outstanding")}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="max-w-[320px] px-4 py-3 text-slate-800 font-medium">
                      <div>{row.customer_name}</div>
                      {(row.job_number || row.mawb) && (
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {row.job_number ? `Job: ${row.job_number}` : ""} {row.mawb ? `· MAWB: ${row.mawb}` : ""}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-900 font-heading">
                      {row.amount > 0 ? formatRupiah(row.amount) : "-"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600 font-medium">
                      {row.date}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${row.status === "PAID" ? "border-emerald-200 bg-emerald-50 text-emerald-700" :
                        row.status === "PARTIAL" ? "border-amber-200 bg-amber-50 text-amber-700" :
                          row.status === "CLOSED" ? "border-slate-300 bg-slate-100 text-slate-700" :
                            row.status === "SALES" ? "border-teal-200 bg-teal-50 text-teal-700" :
                              "border-rose-200 bg-rose-50 text-rose-700"
                        }`}>
                        {row.status === "PAID"
                          ? t("customerAnalytics.statusPaid", "PAID")
                          : row.status === "PARTIAL"
                            ? t("customerAnalytics.statusPartial", "PARTIAL")
                            : row.status === "UNPAID"
                              ? t("customerAnalytics.statusUnpaid", "UNPAID")
                              : row.status === "CLOSED"
                                ? t("common.statusClosed", "Closed")
                                : row.status === "SALES"
                                  ? t("common.statusSales", "Sales")
                                  : row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{row.customer_id ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!codeRows.length ? (
              <p className="p-6 text-center text-xs font-medium text-slate-400">{t("customerAnalytics.noCodesAvailable", "No customer codes available.")}</p>
            ) : !filteredCodeRows.length ? (
              <p className="p-6 text-center text-xs font-medium text-slate-400">{t("customerAnalytics.noCodesFound", "No matching customer codes found.")}</p>
            ) : null}
          </div>
          {filteredCodeRows.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <Pagination
                currentPage={codePage}
                totalPages={totalCodePages}
                onPageChange={setCodePage}
                pageSize={codePageSize}
                onPageSizeChange={(newSize) => {
                  setCodePageSize(newSize);
                  setCodePage(1);
                }}
                totalItems={filteredCodeRows.length}
                itemLabel={t("customerAnalytics.customerCodesUnit", "customer codes")}
              />
            </div>
          )}
        </div>
      </section>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {metrics.map(([label, value]) => (
          <section key={label} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 font-heading">{label}</p>
            <p className="mt-3 break-words text-lg sm:text-xl font-bold tabular-nums text-slate-900 font-heading">{formatRupiah(value, t("common.noData", "No data"))}</p>
          </section>
        ))}
        <section className="min-w-0 rounded-2xl border border-rose-200 bg-rose-50 p-5 shadow-xs">
          <p className="text-xs font-semibold text-rose-600 font-heading">{t("customerAnalytics.overdueInvoices", "Overdue Invoices")}</p>
          <p className="mt-3 break-words text-lg sm:text-xl font-bold tabular-nums text-rose-700 font-heading">{formatRupiah(overdueSummary.value)}</p>
          <p className="mt-2 text-xs font-medium text-rose-600">
            {t("customerAnalytics.overdueSummaryText", "{count} invoices · average {days} days", {
              count: overdueSummary.count,
              days: overdueSummary.averageDays,
            })}
          </p>
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 font-heading">{t("customerAnalytics.paymentCycle", "Payment Cycle")}</p>
          <p className="mt-3 text-lg sm:text-xl font-bold tabular-nums text-slate-900 font-heading">{Number(customer.dso_days ?? 0).toLocaleString(language === "id" ? "id-ID" : "en-US")} {t("common.daysLower", "days")}</p>
          <p className="mt-2 text-xs font-medium text-slate-500">{t("customerAnalytics.averageDso", "Average customer DSO")}</p>
        </section>
      </div>
      {/* Customer Payment Trend visualization (replaces static 3-Month Payment grid with dynamic monthly collection trend) */}
      <CustomerPaymentTrendChart
        data={customer.payment_trend ?? []}
        customerId={customerId}
        customerName={customer.customer_name}
      />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-800 font-heading">{t("customerAnalytics.overdueInvoices", "Overdue Invoices")}</h2>
            <p className="mt-1 text-xs text-slate-500">{t("customerAnalytics.overdueInvoicesHint", "Click any invoice to view detailed report and linked customer code.")}</p>
          </div>
          <Receipt className="h-5 w-5 text-slate-400" />
        </div>
        <div className="mt-4 space-y-3">
          {invoices.map((invoice) => (
            <article
              key={invoice.invoice_id}
              onClick={() => setSelectedInvoiceDetail(invoice)}
              className="rounded-xl border border-slate-200 p-4 hover:border-blue-400 hover:shadow-xs transition cursor-pointer bg-white"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-blue-700">{invoice.invoice_number}</p>
                    {(invoice.mawb || invoice.job_number) && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-700">
                        {t("common.code", "Code")}: {invoice.mawb || invoice.job_number}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{t("common.due", "Due")} {invoice.due_date}{invoice.description ? ` · ${invoice.description}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-fit rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusClass(invoice.payment_status)}`}>
                    {invoice.payment_status === "PAID"
                      ? t("customerAnalytics.statusPaid", "PAID")
                      : invoice.payment_status === "PARTIAL"
                        ? t("customerAnalytics.statusPartial", "PARTIAL")
                        : invoice.payment_status === "UNPAID"
                          ? t("customerAnalytics.statusUnpaid", "UNPAID")
                          : invoice.payment_status}
                  </span>
                  <span className="text-xs font-semibold text-blue-600 inline-flex items-center">
                    {t("common.viewDetail", "View Detail")} <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-slate-500">{t("customerAnalytics.invoiceValue", "Invoice Value")}</p>
                  <p className="mt-1 font-bold text-slate-800 font-heading">{formatRupiah(invoice.amount)}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t("common.paid", "Paid")}</p>
                  <p className="mt-1 font-bold text-slate-800 font-heading">{formatRupiah(invoice.paid_amount ?? 0)}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t("customerAnalytics.remainingBalance", "Remaining Balance")}</p>
                  <p className="mt-1 font-bold text-slate-800 font-heading">{formatRupiah(invoice.remaining_amount ?? invoice.amount)}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t("customerAnalytics.paymentsLabel", "Payments")}</p>
                  <p className="mt-1 font-semibold text-slate-800">{invoice.payments?.length ?? 0} {t("common.transactions", "transactions")}</p>
                </div>
              </div>
              {!!invoice.payments?.length && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold text-slate-500 font-heading">{t("customerAnalytics.paymentHistory", "Payment History")}</p>
                  <div className="mt-2 space-y-2">
                    {invoice.payments.map((payment) => (
                      <div key={payment.payment_id} className="flex flex-col justify-between gap-1 text-xs sm:flex-row">
                        <span className="text-slate-500">{payment.payment_date} · {payment.reference_no}</span>
                        <span className="font-semibold text-slate-800">{formatRupiah(payment.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {canRecordPayment && invoice.payment_status !== "PAID" && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenInvoice(openInvoice === invoice.invoice_id ? null : invoice.invoice_id);
                      setPaymentError(null);
                    }}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                  >
                    <ChevronDown className="h-4 w-4" />{t("customerAnalytics.recordPayment", "Record Payment")}
                  </button>
                  {openInvoice === invoice.invoice_id && (
                    <form
                      onSubmit={(event) => {
                        event.stopPropagation();
                        void submitPayment(event, invoice);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3"
                    >
                      <input aria-label="Payment amount" value={amount} onChange={(event) => setAmount(event.target.value)} type="number" min="1" step="0.01" placeholder={t("customerAnalytics.paymentAmountPlaceholder", "Payment amount")} className="rounded-md border border-slate-200 px-3 py-2 text-xs" required />
                      <DatePicker
                        value={paymentDate}
                        onChange={(d) => setPaymentDate(d)}
                        placeholder={t("customerAnalytics.paymentDatePlaceholder", "Payment date")}
                      />
                      <input aria-label="Payment reference" value={referenceNo} onChange={(event) => setReferenceNo(event.target.value)} placeholder={t("customerAnalytics.referencePlaceholder", "Reference number")} className="rounded-md border border-slate-200 px-3 py-2 text-xs" required />
                      <div className="sm:col-span-3">
                        {paymentError && <p role="alert" className="mb-2 text-xs font-semibold text-rose-600">{paymentError}</p>}
                        <button type="submit" disabled={saving} className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer">
                          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{t("customerAnalytics.savePayment", "Save Payment")}
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </article>
          ))}
          {!invoices.length && <p className="py-8 text-center text-xs font-medium text-slate-400">{t("customerAnalytics.noOverdueInvoices", "No overdue invoices.")}</p>}
        </div>
      </section>
    </DetailShell>
    {selectedCode && <CustomerCodeDetailModal customerId={companyGroupId} code={selectedCode} onClose={() => setSelectedCode(null)} />}
    {selectedInvoiceDetail && (
      <InvoiceDetailModal
        invoice={selectedInvoiceDetail}
        canRecordPayment={canRecordPayment}
        onClose={() => setSelectedInvoiceDetail(null)}
        onOpenCodeDetail={(code) => setSelectedCode(code)}
        onSubmitPayment={async (event, inv, form) => {
          setSaving(true);
          setPaymentError(null);
          try {
            const response = await fetch(`/api/v1/customers/${encodeURIComponent(customerId)}/invoices`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "RECORD_PAYMENT",
                invoiceNumber: inv.invoice_number,
                amount: Number(form.amount),
                paymentDate: form.paymentDate,
                referenceNo: form.referenceNo,
              }),
            });
            const body = await readJsonResponse<{ error?: { message?: string }; message?: string }>(response);
            if (!response.ok) throw new Error(responseMessage(body, "Payment failed to save."));
            setSelectedInvoiceDetail(null);
            await loadData();
          } catch (saveError) {
            setPaymentError(saveError instanceof Error ? saveError.message : "Payment failed to save.");
          } finally {
            setSaving(false);
          }
        }}
        savingPayment={saving}
        paymentError={paymentError}
      />
    )}
  </>;
}

function DetailShell({ returnTo, loading = false, children }: { returnTo: string; loading?: boolean; children: React.ReactNode }) {
  void loading;
  const { t, language, setLanguage } = useLanguage();
  const { toggleSidebar } = useSidebar();
  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans">
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 h-[58px] border-b border-[#E2E8F0] bg-white flex items-center justify-between">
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
            <Link href={returnTo} className="inline-flex items-center gap-2 px-3 sm:px-4 text-xs font-bold text-slate-600 hover:text-blue-700 truncate">
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">{t("customerAnalytics.backToAnalytics", "Back to Customer Analytics")}</span>
            </Link>
          </div>
          <div className="flex items-center h-full shrink-0">
            <div className="h-full px-2.5 sm:px-3 flex items-center justify-center border-l border-[#E2E8F0]">
              <div
                role="group"
                aria-label={t("nav.selectLanguage", "Select language")}
                className="inline-flex shrink-0 items-center rounded-full border border-[#e2e8f0] bg-[#f1f5f9] p-[3px] text-[11px] font-medium"
              >
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] transition-all cursor-pointer ${language === "en" ? "bg-white text-[#121B2E] shadow-2xs font-bold" : "text-[#424753] hover:text-[#121B2E]"
                    }`}
                  aria-pressed={language === "en"}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("id")}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] transition-all cursor-pointer ${language === "id" ? "bg-white text-[#121B2E] shadow-2xs font-bold" : "text-[#424753] hover:text-[#121B2E]"
                    }`}
                  aria-pressed={language === "id"}
                >
                  ID
                </button>
              </div>
            </div>
            <HeaderAccount />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-[1800px] 2xl:max-w-[2160px] flex-1 flex-col gap-6 p-3.5 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading company details" aria-busy="true">
      {/* Header Skeleton */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div className="space-y-2">
          <div className="h-3.5 w-32 animate-pulse rounded bg-slate-200" />
          <div className="h-7 w-64 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="h-9 w-24 animate-pulse rounded-xl bg-slate-200" />
      </div>

      {/* Customer Codes Card Skeleton */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-64 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-9 w-64 sm:w-80 animate-pulse rounded-xl bg-slate-100" />
        </div>
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
          <div className="grid grid-cols-3 gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3 animate-pulse">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="h-3 w-36 rounded bg-slate-200" />
            <div className="ml-auto h-3 w-16 rounded bg-slate-200" />
          </div>
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="flex items-center justify-between gap-4 animate-pulse">
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="h-4 w-52 rounded bg-slate-200 flex-1" />
                <div className="h-4 w-20 rounded bg-slate-100" />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3">
            <div className="h-3 w-36 animate-pulse rounded bg-slate-200" />
            <div className="h-6 w-32 animate-pulse rounded bg-slate-200" />
          </div>
        </div>
      </div>

      {/* 5 Metric Cards Skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {[1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-6 w-32 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-20 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      {/* Payment Trend Chart Skeleton */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs animate-pulse">
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <div className="h-4 w-32 rounded bg-slate-200" />
            <div className="h-3 w-48 rounded bg-slate-100" />
          </div>
          <div className="h-8 w-36 rounded-xl bg-slate-200" />
        </div>
        <div className="mt-6 h-[260px] rounded-xl bg-gradient-to-r from-slate-100 via-slate-200 to-slate-100" />
      </div>

      {/* Overdue Invoices Skeleton */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between pb-3">
          <div className="space-y-1.5">
            <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-64 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="size-5 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="mt-4 space-y-3">
          {[1, 2].map((item) => (
            <div key={item} className="rounded-xl border border-slate-200 p-4 animate-pulse space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-1.5">
                  <div className="h-4 w-32 rounded bg-slate-200" />
                  <div className="h-3 w-24 rounded bg-slate-100" />
                </div>
                <div className="h-6 w-20 rounded-full bg-slate-200" />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
                {[1, 2, 3, 4].map((col) => (
                  <div key={col} className="space-y-1">
                    <div className="h-3 w-16 rounded bg-slate-100" />
                    <div className="h-4 w-24 rounded bg-slate-200" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
