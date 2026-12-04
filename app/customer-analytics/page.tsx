"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import KpiSummaryCards from "@/components/KpiSummaryCards";
import Pagination from "@/components/Pagination";
import CustomDropdown from "@/components/CustomDropdown";
import { QuickPeriodFilters } from "@/components/PeriodFilterBar";
import { shiftPeriod } from "@/lib/salesOverviewPeriod";
import { CustomerAnalyticsItem, KpiSummary } from "@/types/customer";
import { RefreshCw, Search } from "lucide-react";
import { CustomerAnalyticsFullSkeleton } from "@/components/skeletons/FullContentSkeletons";
import { readJsonResponse, responseMessage } from "@/lib/clientHttp";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function CustomerAnalyticsPage() {
  const { t, language } = useLanguage();
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("sales_profit");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [customers, setCustomers] = useState<CustomerAnalyticsItem[]>([]);
  const [kpiSummary, setKpiSummary] = useState<KpiSummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isFullRefreshing, setIsFullRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const currentMonth = useMemo(() => {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  }, []);
  const [startPeriod, setStartPeriod] = useState(() => shiftPeriod(currentMonth, -2));
  const [endPeriod, setEndPeriod] = useState(currentMonth);

  const sortByOptions = useMemo(() => [
    { id: "sales_profit", label: t("customerAnalytics.profit", "Profit") },
    { id: "cost", label: t("customerAnalytics.cost", "Cost") },
    { id: "total_outstanding", label: t("common.outstanding", "Outstanding") },
    { id: "customer_name", label: t("customerAnalytics.name", "Name") },
  ], [t]);

  const loadAnalyticsData = useCallback(async (fullRefresh = false) => {
    if (fullRefresh) setIsFullRefreshing(true);
    setIsLoading(true);
    const params = new URLSearchParams({
      page: String(currentPage),
      limit: String(itemsPerPage),
      search: searchQuery.trim(),
      sortBy,
      sortOrder,
      refresh: Date.now().toString(),
    });
    if (startPeriod && endPeriod) {
      params.set("start_period", startPeriod);
      params.set("end_period", endPeriod);
    }
    try {
      const response = await fetch(`/api/v1/customers/analytics?${params.toString()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      const body = (await readJsonResponse<{ data?: CustomerAnalyticsItem[]; kpiSummary?: KpiSummary; pagination?: { totalItems?: number; totalPages?: number }; error?: { message?: string; code?: string }; message?: string }>(response)) ?? {};
      if (response.status === 401 || body?.error?.code === "UNAUTHENTICATED") {
        window.location.href = "/login";
        return;
      }
      if (!response.ok) throw new Error(responseMessage(body, t("customerAnalytics.loadError", "Failed to load customer analytics data.")));
      setCustomers(body.data ?? []);
      setKpiSummary(body.kpiSummary ?? null);
      setTotalItems(body.pagination?.totalItems ?? 0);
      setTotalPages(body.pagination?.totalPages ?? 1);
      setLoadError(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : t("customerAnalytics.loadError", "Failed to load customer analytics data.");
      if (msg.includes("Authentication is required") || msg.includes("UNAUTHENTICATED")) {
        window.location.href = "/login";
        return;
      }
      setLoadError(msg);
      setCustomers([]);
      setKpiSummary(null);
    } finally {
      setIsLoading(false);
      setHasLoaded(true);
      setIsFullRefreshing(false);
    }
  }, [currentPage, endPeriod, itemsPerPage, searchQuery, sortBy, sortOrder, startPeriod, t]);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const initialSearch = query.get("search") ?? "";
    setSearchInput(initialSearch);
    setSearchQuery(initialSearch);
    setSortBy(query.get("sortBy") ?? "sales_profit");
    setSortOrder(query.get("sortOrder") === "asc" ? "asc" : "desc");
    setCurrentPage(Math.max(1, Number(query.get("page") ?? "1") || 1));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery((prev) => {
        if (prev !== searchInput) {
          setCurrentPage(1);
          return searchInput;
        }
        return prev;
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => { void loadAnalyticsData(); }, [loadAnalyticsData]);

  const indonesianTitle = language === "id" ? t("customerAnalytics.title", "Analisis Pelanggan") : null;
  const returnTo = `/customer-analytics?${new URLSearchParams({ search: searchQuery, page: String(currentPage), sortBy, sortOrder }).toString()}`;

  if (isLoading && (!hasLoaded || isFullRefreshing)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] font-sans">
        <div className="flex min-h-screen flex-col">
          <Header pageName="Customer Analytics" />
          <CustomerAnalyticsFullSkeleton isInnerOnly />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans">
      <div className="flex min-h-screen flex-col">
        <Header pageName="Customer Analytics" />
        <main className="mx-auto w-full flex-1 space-y-6 p-3.5 sm:p-6 lg:p-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-heading">Customer Analytics</h1>
              <p className="mt-1 text-xs font-medium text-slate-500">{t("customerAnalytics.subtitle", "Analyze customer revenue, operational costs, profit, and outstanding receivables.")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto lg:justify-end">
              <QuickPeriodFilters
                startPeriod={startPeriod}
                endPeriod={endPeriod}
                onStartPeriodChange={(next) => { setStartPeriod(next); setCurrentPage(1); }}
                onEndPeriodChange={(next) => { setEndPeriod(next); setCurrentPage(1); }}
                disabled={isLoading}
                anchorMonth={currentMonth}
              />
              <button type="button" onClick={() => void loadAnalyticsData(true)} disabled={isLoading} className="inline-flex items-center gap-2 self-start rounded-xl bg-[#3B6FF5] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-600 disabled:opacity-60 cursor-pointer">
                <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />{t("common.refresh", "Refresh")}
              </button>
            </div>
          </div>
          {!hasLoaded || isFullRefreshing ? <CustomerKpiSkeleton /> : kpiSummary && <KpiSummaryCards kpi={kpiSummary} />}
          {loadError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{loadError}</div>}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:w-96">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => {
                    const val = event.target.value;
                    setSearchInput(val);
                    if (val === "") {
                      setSearchQuery("");
                      setCurrentPage(1);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      setSearchQuery(searchInput);
                      setCurrentPage(1);
                    }
                  }}
                  placeholder={t("customerAnalytics.searchCustomer", "Search customer name or code...")}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <div className="w-full sm:w-[160px]">
                      <CustomDropdown
                        id="sort-filter"
                        ariaLabel={t("common.sortBy", "Sort by")}
                        categoryTitle={t("common.sortBy", "Sort by")}
                        placeholder={t("customerAnalytics.profit", "Profit")}
                        items={sortByOptions}
                        value={sortBy}
                        onChange={(item) => { setSortBy(String(item.id)); setCurrentPage(1); }}
                        variant="pill"
                      />
                    </div>
                    <button type="button" onClick={() => setSortOrder((current) => current === "asc" ? "desc" : "asc")} className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 shadow-xs cursor-pointer" aria-label="Toggle sort order">
                      {sortOrder === "asc" ? t("common.ascending", "Ascending") : t("common.descending", "Descending")}
                    </button>
                  </div>
            </div>
          </section>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="w-12 sm:w-14 px-3 sm:px-4 py-3.5 text-center">{t("common.colNo", "No")}</th>
                    <th className="px-3 sm:px-6 py-3.5">{t("common.company", "Company")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <CustomerTableSkeleton />
                  ) : customers.length === 0 ? (
                    <tr><td colSpan={2} className="px-6 py-12 text-center font-medium text-slate-400">{t("customerAnalytics.noCompaniesFound", "No companies found matching search criteria.")}</td></tr>
                  ) : (
                    customers.map((customer, index) => {
                      const rowNumber = (currentPage - 1) * itemsPerPage + index + 1;
                      const initials = customer.customer_name.split(" ").map((word) => word[0]).join("").slice(0, 2).toUpperCase();
                      // Legacy customer.customer_codes and customer codes / kode customer subtitle replaced by invoice count
                      const _legacyCodes = customer.customer_codes ?? (customer.customer_code ? [customer.customer_code] : []);
                      void _legacyCodes;
                      const invoiceCount = customer.active_invoices_count ?? 0;
                      const companyId = customer.company_group_id ?? customer.customer_id ?? customer.id;
                      const href = `/customer-analytics/${encodeURIComponent(companyId)}?returnTo=${encodeURIComponent(returnTo)}`;
                      return (
                        <tr key={companyId} className="transition-colors hover:bg-blue-50/60">
                          <td className="px-4 py-4 text-center font-medium text-slate-500">{rowNumber}</td>
                          <td className="px-6 py-4">
                            <Link href={href} className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-xs font-bold text-blue-700">{initials}</span>
                              <span className="min-w-0">
                                <span className="block font-bold text-blue-700 font-heading">{customer.customer_name}</span>
                                <span className="mt-1 block text-[11px] font-medium text-slate-500">
                                  {invoiceCount === 1
                                    ? t("customerAnalytics.customerSingleInvoice", "1 invoice")
                                    : invoiceCount > 1
                                    ? t("customerAnalytics.customerInvoicesCount", "{count} invoices", { count: invoiceCount })
                                    : t("customerAnalytics.noCustomerInvoices", "No invoices")}
                                </span>
                              </span>
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-200 bg-slate-50 px-6 py-4 text-xs text-slate-500 sm:flex-row">
              {isLoading ? (
                <>
                  <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
                  <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
                </>
              ) : (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                  pageSize={itemsPerPage}
                  onPageSizeChange={(newSize) => {
                    setItemsPerPage(newSize);
                    setCurrentPage(1);
                  }}
                  totalItems={totalItems}
                  itemLabel={t("common.companies", "companies")}
                />
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

function CustomerTableSkeleton() {
  return (
    <>
      {Array.from({ length: 10 }).map((_, index) => (
        <tr key={index} className="animate-pulse">
          <td className="px-4 py-4 text-center">
            <div className="mx-auto h-4 w-6 rounded bg-slate-200" />
          </td>
          <td className="px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 shrink-0 rounded-lg bg-slate-200" />
              <div className="space-y-1.5 flex-1">
                <div className="h-4 w-48 rounded bg-slate-200" />
                <div className="h-3 w-28 rounded bg-slate-100" />
              </div>
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

function CustomerKpiSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading company summary" aria-busy="true">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-28 rounded bg-slate-200" />
            <div className="size-6 rounded bg-slate-100" />
          </div>
          <div className="mt-5 h-7 w-36 rounded bg-slate-200" />
          <div className="mt-3 h-3 w-24 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}
