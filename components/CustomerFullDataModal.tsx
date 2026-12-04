"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Building2, FileSpreadsheet, Receipt, X } from "lucide-react";
import Pagination from "@/components/Pagination";
import { readJsonResponse, responseMessage } from "@/lib/clientHttp";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type FullDataCompany = {
  id: string;
  company_name: string;
  company_code: string | null;
  address: string | null;
  pic_name: string | null;
  pic_phone: string | null;
};

type SalesRow = {
  id: string;
  document_id: string;
  document_name: string;
  row_number: number;
  period_month: string;
  customer_name: string;
  revenue: number;
  sub_total: number;
  vat: number;
  pph_23: number;
  others_dip: number;
  total_cost: number;
  sales_profit: number;
};

type OutstandingRow = {
  id: string;
  document_id: string;
  document_name: string;
  row_number: number;
  invoice_number: string;
  customer_name: string;
  job_number: string | null;
  mawb: string | null;
  outstanding_amount: number;
  due_date: string;
  create_date: string | null;
};

type FullDataPayload = {
  company: FullDataCompany;
  sales_rows: SalesRow[];
  outstanding_rows: OutstandingRow[];
};

const PAGE_SIZE = 15;

export default function CustomerFullDataModal({
  customerId,
  customerName,
  onClose,
}: {
  customerId: string;
  customerName: string;
  onClose: () => void;
}) {
  const { language, t } = useLanguage();
  const locale = language === "id" ? "id-ID" : "en-US";
  const money = useMemo(
    () => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }),
    []
  );
  const intFmt = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const [data, setData] = useState<FullDataPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"sales" | "outstanding">("sales");
  const [salesPage, setSalesPage] = useState(1);
  const [outPage, setOutPage] = useState(1);

  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetch(`/api/v1/customers/${encodeURIComponent(customerId)}/full-data`, { cache: "no-store" })
      .then(async (res) => {
        const body = await readJsonResponse<{ data?: FullDataPayload; error?: { message?: string } }>(res);
        if (!res.ok || !body?.data) {
          throw new Error(responseMessage(body, t("customerAnalytics.loadFullDataError", "Failed to load full customer data.")));
        }
        if (active) {
          setData(body.data);
          if (body.data.sales_rows.length === 0 && body.data.outstanding_rows.length > 0) {
            setActiveTab("outstanding");
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : t("customerAnalytics.loadFullDataError", "Failed to load full customer data."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId, t]);

  const salesTotals = useMemo(() => {
    const rows = data?.sales_rows ?? [];
    return rows.reduce(
      (acc, r) => ({
        revenue: acc.revenue + r.revenue,
        sub_total: acc.sub_total + r.sub_total,
        vat: acc.vat + r.vat,
        pph_23: acc.pph_23 + r.pph_23,
        others_dip: acc.others_dip + r.others_dip,
        total_cost: acc.total_cost + r.total_cost,
        sales_profit: acc.sales_profit + r.sales_profit,
      }),
      { revenue: 0, sub_total: 0, vat: 0, pph_23: 0, others_dip: 0, total_cost: 0, sales_profit: 0 }
    );
  }, [data?.sales_rows]);

  const outTotal = useMemo(
    () => (data?.outstanding_rows ?? []).reduce((sum, r) => sum + r.outstanding_amount, 0),
    [data?.outstanding_rows]
  );

  const salesRows = data?.sales_rows ?? [];
  const outRows = data?.outstanding_rows ?? [];
  const salesTotalPages = Math.max(1, Math.ceil(salesRows.length / PAGE_SIZE));
  const outTotalPages = Math.max(1, Math.ceil(outRows.length / PAGE_SIZE));
  const visibleSales = salesRows.slice((salesPage - 1) * PAGE_SIZE, salesPage * PAGE_SIZE);
  const visibleOut = outRows.slice((outPage - 1) * PAGE_SIZE, outPage * PAGE_SIZE);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t("customerAnalytics.fullDataTitle", "Full Customer Data")}
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold text-slate-900 font-heading">
              {data?.company.company_name || customerName}
            </h2>
            <p className="text-xs text-slate-500">
              {t("customerAnalytics.fullDataSubtitle", "Complete records from all uploaded & validated documents")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close", "Close")}
            className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-5">
          {error ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          ) : loading ? (
            <div className="space-y-4 animate-pulse" aria-busy="true">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-slate-100" />
                ))}
              </div>
              <div className="h-64 rounded-xl bg-slate-100" />
            </div>
          ) : data ? (
            <>
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <span className="flex items-center gap-1.5 text-slate-500">
                    <Building2 className="size-3.5" />
                    {t("customerAnalytics.colCustomerId", "Customer ID")}
                  </span>
                  <p className="mt-1 font-sans tabular-nums font-bold text-slate-900">{data.company.company_code || "-"}</p>
                </div>
                <div>
                  <span className="text-slate-500">{t("common.address", "Address")}</span>
                  <p className="mt-1 truncate font-semibold text-slate-800" title={data.company.address || ""}>{data.company.address || "-"}</p>
                </div>
                <div>
                  <span className="text-slate-500">PIC</span>
                  <p className="mt-1 truncate font-semibold text-slate-800">{data.company.pic_name || "-"}</p>
                </div>
                <div>
                  <span className="text-slate-500">{t("common.phone", "Phone")}</span>
                  <p className="mt-1 truncate font-sans tabular-nums font-semibold text-slate-800">{data.company.pic_phone || "-"}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => setActiveTab("sales")}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${activeTab === "sales"
                    ? "bg-[#3B6FF5] text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                >
                  <FileSpreadsheet className="size-3.5" />
                  <span>{t("upload.salesReport", "Company Sales Report")} ({intFmt.format(salesRows.length)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("outstanding")}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${activeTab === "outstanding"
                    ? "bg-[#3B6FF5] text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                >
                  <Receipt className="size-3.5" />
                  <span>{t("upload.outstandingReport", "Outstanding Report Data")} ({intFmt.format(outRows.length)})</span>
                </button>
              </div>

              {activeTab === "sales" ? (
                <div className="space-y-3">
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-[900px] w-full text-left text-xs">
                      <thead className="bg-slate-50 font-semibold text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2.5 text-center">{t("common.colNo", "No")}</th>
                          <th className="px-3 py-2.5">{t("upload.colDocument", "Document")}</th>
                          <th className="px-3 py-2.5">{t("common.period", "Period")}</th>
                          <th className="px-3 py-2.5 text-right">{t("salesOverview.revenue", "Revenue")}</th>
                          <th className="px-3 py-2.5 text-right">Sub Total</th>
                          <th className="px-3 py-2.5 text-right">VAT</th>
                          <th className="px-3 py-2.5 text-right">PPH 23</th>
                          <th className="px-3 py-2.5 text-right">Others DIP IATA</th>
                          <th className="px-3 py-2.5 text-right">{t("customerAnalytics.cost", "Cost")}</th>
                          <th className="px-3 py-2.5 text-right">{t("customerAnalytics.salesProfit", "Sales Profit")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleSales.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                              {t("upload.noStagingData", "No staging data available.")}
                            </td>
                          </tr>
                        ) : (
                          visibleSales.map((row, idx) => (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2 text-center text-slate-500">{(salesPage - 1) * PAGE_SIZE + idx + 1}</td>
                              <td className="max-w-[180px] truncate px-3 py-2 font-medium text-slate-800" title={row.document_name}>{row.document_name}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-slate-600">{row.period_month}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums text-slate-800">{money.format(row.revenue)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums text-slate-600">{money.format(row.sub_total)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums text-slate-600">{money.format(row.vat)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums text-slate-600">{money.format(row.pph_23)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums text-slate-600">{money.format(row.others_dip)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums text-amber-700">{money.format(row.total_cost)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums font-bold text-emerald-700">{money.format(row.sales_profit)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {salesRows.length > 0 && (
                        <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                          <tr>
                            <td colSpan={3} className="px-3 py-2.5">{t("common.total", "Total")}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums">{money.format(salesTotals.revenue)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums">{money.format(salesTotals.sub_total)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums">{money.format(salesTotals.vat)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums">{money.format(salesTotals.pph_23)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums">{money.format(salesTotals.others_dip)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums text-amber-700">{money.format(salesTotals.total_cost)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums text-emerald-700">{money.format(salesTotals.sales_profit)}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                  {salesTotalPages > 1 && (
                    <Pagination
                      currentPage={salesPage}
                      totalPages={salesTotalPages}
                      onPageChange={setSalesPage}
                      totalItems={salesRows.length}
                      itemLabel={t("common.rows", "rows")}
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-[820px] w-full text-left text-xs">
                      <thead className="bg-slate-50 font-semibold text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2.5 text-center">{t("common.colNo", "No")}</th>
                          <th className="px-3 py-2.5">{t("upload.colDocument", "Document")}</th>
                          <th className="px-3 py-2.5">{t("customerAnalytics.colInvoiceNumber", "Invoice Number")}</th>
                          <th className="px-3 py-2.5">Job / MAWB</th>
                          <th className="px-3 py-2.5">{t("common.due", "Due Date")}</th>
                          <th className="px-3 py-2.5 text-right">{t("common.amount", "Amount")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleOut.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                              {t("upload.noStagingData", "No staging data available.")}
                            </td>
                          </tr>
                        ) : (
                          visibleOut.map((row, idx) => (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2 text-center text-slate-500">{(outPage - 1) * PAGE_SIZE + idx + 1}</td>
                              <td className="max-w-[180px] truncate px-3 py-2 font-medium text-slate-800" title={row.document_name}>{row.document_name}</td>
                              <td className="whitespace-nowrap px-3 py-2 font-sans tabular-nums font-bold text-blue-700">{row.invoice_number}</td>
                              <td className="whitespace-nowrap px-3 py-2 font-sans tabular-nums text-slate-600">
                                {row.job_number || "-"}{row.mawb ? ` · ${row.mawb}` : ""}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-slate-600">{row.due_date}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-sans tabular-nums font-bold text-slate-900">{money.format(row.outstanding_amount)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {outRows.length > 0 && (
                        <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                          <tr>
                            <td colSpan={5} className="px-3 py-2.5">{t("common.total", "Total")}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-sans tabular-nums">{money.format(outTotal)}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                  {outTotalPages > 1 && (
                    <Pagination
                      currentPage={outPage}
                      totalPages={outTotalPages}
                      onPageChange={setOutPage}
                      totalItems={outRows.length}
                      itemLabel={t("common.rows", "rows")}
                    />
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}
