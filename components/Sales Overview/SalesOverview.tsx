"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AlertCircle, AlertTriangle, Calculator, FileSpreadsheet, FileText, Landmark, Percent, Plane, RefreshCw, Wallet, Receipt, PieChart, HelpCircle, X, BadgeDollarSign } from "lucide-react";
import { ChartAreaStacked, type ChartMetricFilter, type Metric } from "./chart";
import { CustomerCostCharts, type CustomerCostBreakdownItem } from "./CustomerCostCharts";
import { QuickPeriodFilters } from "@/components/PeriodFilterBar";
import { RecentDocumentsPanel } from "./DocumentsPanel";
import type { RecentDocument } from "@/lib/salesOverviewDocuments";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SkeletonPaginationBar } from "@/components/ui/Skeleton";
import { SalesOverviewFullSkeleton } from "@/components/skeletons/FullContentSkeletons";

const DocumentPreviewModal = dynamic(() => import("./DocumentsPanel").then((m) => m.DocumentPreviewModal), { ssr: false });
const SalesOverviewExportModal = dynamic(() => import("./SalesOverviewExportModal"), { ssr: false });

export type { RecentDocument } from "@/lib/salesOverviewDocuments";

export type MacroPoint = { period_month: string; revenue: number; cost: number; sales_profit: number; total_outstanding: number };
export type MacroSummary = { revenue: number; cost: number; sales_profit: number; total_outstanding: number } | null;
export type TaxSummary = {
  tax_base_dpp: number;
  vat_amount: number;
  pph23_amount: number;
  other_tax_amount: number;
  dip_iata_amount: number;
  total_tax_paid: number;
};
export type AlertRow = {
  id: string;
  days: number;
  client: string;
  due: string;
  amount: number;
  riskStatus?: string;
  branch?: string;
  branchCode?: string;
  picAssigned?: string | null;
  customerId?: string;
};

type Props = {
  summary: MacroSummary;
  series: MacroPoint[];
  startPeriod: string;
  endPeriod: string;
  onStartPeriodChange: (value: string) => void;
  onEndPeriodChange: (value: string) => void;
  onRefresh: () => void;
  isLoading: boolean;
  error: string | null;
  alerts?: AlertRow[];
  taxSummary?: TaxSummary | null;
  costBreakdown?: CustomerCostBreakdownItem[];
  documents: RecentDocument[];
  documentsLoading: boolean;
  documentsError: string | null;
};

const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export default function SalesOverview({ summary, series, startPeriod, endPeriod, onStartPeriodChange, onEndPeriodChange, onRefresh, isLoading, error, alerts = [], taxSummary = null, costBreakdown = [], documents, documentsLoading, documentsError }: Props) {
  const { t } = useLanguage();
  const hasMacro = Boolean(summary);
  const [previewDocumentId, setPreviewDocumentId] = useState<string | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [chartFilter, setChartFilter] = useState<ChartMetricFilter>("all");
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);

  const selectedCustomerRow = selectedCompany
    ? costBreakdown.find((item) => item.customer_name === selectedCompany) ?? null
    : null;

  const effectiveRevenue = selectedCustomerRow ? selectedCustomerRow.revenue : summary?.revenue ?? 0;
  const effectiveCost = selectedCustomerRow ? selectedCustomerRow.total_cost : summary?.cost ?? 0;
  const effectiveProfit = selectedCustomerRow ? selectedCustomerRow.revenue - selectedCustomerRow.total_cost : summary?.sales_profit ?? 0;
  const effectiveTaxBase = selectedCustomerRow ? selectedCustomerRow.tax_base_dpp : taxSummary?.tax_base_dpp ?? 0;
  const effectiveVat = selectedCustomerRow ? selectedCustomerRow.vat_amount : taxSummary?.vat_amount ?? 0;
  const effectivePph23 = selectedCustomerRow ? selectedCustomerRow.pph23_amount : taxSummary?.pph23_amount ?? 0;
  const effectiveOtherTax = selectedCustomerRow ? selectedCustomerRow.other_tax_amount : taxSummary?.other_tax_amount ?? 0;
  const effectiveDipIata = selectedCustomerRow ? selectedCustomerRow.dip_iata_amount : taxSummary?.dip_iata_amount ?? 0;
  const effectiveTotalTaxPaid = selectedCustomerRow
    ? selectedCustomerRow.vat_amount + selectedCustomerRow.pph23_amount + selectedCustomerRow.other_tax_amount
    : taxSummary?.total_tax_paid ?? 0;
  const hasTaxData = Boolean(selectedCustomerRow || (taxSummary && costBreakdown.length > 0));

  useEffect(() => {
    void import("./DocumentsPanel");
    void import("./SalesOverviewExportModal");
  }, []);

  const activeChartMetrics: Metric[] = chartFilter === "all"
    ? ["revenue", "cost", "total_outstanding"]
    : [chartFilter];

  function openOriginal(documentId: string) {
    window.open(`/api/v1/documents/${documentId}/download`, "_blank", "noopener,noreferrer");
  }
  function showRejectedDownload(message: string) {
    setDownloadError(message);
    window.setTimeout(() => setDownloadError((current) => current === message ? null : current), 5000);
  }

  if (isLoading) {
    return <SalesOverviewFullSkeleton isInnerOnly />;
  }

  return (
    <main className="min-h-screen min-w-0 overflow-x-clip bg-slate-50 p-3.5 font-sans text-slate-800 sm:p-6 lg:p-8">
      {downloadError && <div role="alert" className="fixed right-4 top-4 z-50 flex max-w-sm items-start gap-3 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900 shadow-xl"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" /><span className="flex-1">{downloadError}</span><button type="button" onClick={() => setDownloadError(null)} aria-label="Dismiss notification" className="rounded p-1 text-rose-700 hover:bg-rose-100 cursor-pointer"><X className="size-4" /></button></div>}
      <div className="mx-auto w-full space-y-6">
        <header className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-heading">{t("salesOverview.title", "Sales Overview")}</h1>
            <p className="mt-1 text-xs text-slate-500">{t("salesOverview.subtitle", "Monitor monthly revenue, operational costs, profit, and outstanding receivables.")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto lg:justify-end">
            <QuickPeriodFilters startPeriod={startPeriod} endPeriod={endPeriod} onStartPeriodChange={onStartPeriodChange} onEndPeriodChange={onEndPeriodChange} disabled={isLoading} />
            <button
              type="button"
              onClick={() => setIsExportModalOpen(true)}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer shadow-xs"
              aria-label={t("salesOverview.exportButton", "Sales Overview Export")}
            >
              <FileText className="size-4 text-blue-600" />
              {t("salesOverview.exportButton", "Sales Overview Export")}
            </button>
            <button type="button" onClick={onRefresh} disabled={isLoading} className="inline-flex items-center gap-2 rounded-md bg-[#3B6FF5] px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"><RefreshCw className={isLoading ? "size-4 animate-spin" : "size-4"} />{t("common.refresh", "Refresh")}</button>
          </div>
        </header>
        <section aria-label="Sales Overview Charts" className="grid grid-cols-1 gap-6">
          <ChartAreaStacked
            title={t("salesOverview.chartsTitle", "Sales & Cost Performance Trend")}
            series={series}
            metrics={activeChartMetrics}
            startPeriod={startPeriod}
            endPeriod={endPeriod}
            loading={isLoading}
            error={error}
            selectedFilter={chartFilter}
            onFilterChange={setChartFilter}
          />
        </section>
        {!error && (
          <CustomerCostCharts
            items={costBreakdown}
            selectedCompany={selectedCompany}
            onSelectCompany={setSelectedCompany}
          />
        )}
        <section aria-label={t("salesOverview.macroAnalytics", "Monthly Macro Analytics")}>
          {error ? <PanelError message={error} onRetry={onRefresh} /> : isLoading ? <MetricSkeleton /> : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <MetricCard
                label={t("salesOverview.revenue", "Revenue")}
                value={hasMacro || selectedCustomerRow ? money.format(effectiveRevenue) : "—"}
                detail={t("salesOverview.revenueDetail", "Total validated sales revenue")}
                icon={<Wallet className="size-4" />}
                empty={!hasMacro && !selectedCustomerRow}
              />
              <MetricCard
                label={t("salesOverview.costRequirement", "Cost")}
                value={hasMacro || selectedCustomerRow ? money.format(effectiveCost) : "—"}
                detail={t("salesOverview.costDetail", "Total operational costs")}
                icon={<Receipt className="size-4" />}
                empty={!hasMacro && !selectedCustomerRow}
              />
              <MetricCard
                label={t("salesOverview.salesProfit", "Profit")}
                value={hasMacro || selectedCustomerRow ? money.format(effectiveProfit) : "—"}
                detail={t("salesOverview.salesProfitFormula", "Profit = Revenue - Cost")}
                formula={t("salesOverview.salesProfitFormula", "Profit = Revenue - Cost")}
                icon={<PieChart className="size-4" />}
                empty={!hasMacro && !selectedCustomerRow}
              />
              <MetricCard
                label={t("salesOverview.outstandingPeriod", "Outstanding")}
                value={hasMacro && !selectedCustomerRow ? money.format(summary?.total_outstanding ?? 0) : "—"}
                detail={t("salesOverview.outstandingDetail", "Total uncollected invoices")}
                icon={<AlertCircle className="size-4" />}
                empty={!hasMacro || Boolean(selectedCustomerRow)}
              />
              <MetricCard
                label={t("salesOverview.taxBaseDpp", "Tax Base (DPP)")}
                value={hasTaxData ? money.format(effectiveTaxBase) : "—"}
                detail={t("salesOverview.taxBaseDppDetail", "Tax calculation basis")}
                icon={<Calculator className="size-4" />}
                empty={!hasTaxData}
              />
              <MetricCard
                label={t("salesOverview.vat11", "VAT (11%)")}
                value={hasTaxData ? money.format(effectiveVat) : "—"}
                detail={t("salesOverview.vat11Detail", "Value-Added Tax")}
                icon={<Percent className="size-4" />}
                empty={!hasTaxData}
              />
              <MetricCard
                label={t("salesOverview.whtPph23", "WHT PPh 23 (2%)")}
                value={hasTaxData ? money.format(effectivePph23) : "—"}
                detail={t("salesOverview.whtPph23Detail", "Withheld by Customer")}
                icon={<FileSpreadsheet className="size-4" />}
                empty={!hasTaxData}
              />
              <MetricCard
                label={t("salesOverview.otherTax", "Other Tax")}
                value={hasTaxData ? money.format(effectiveOtherTax) : "—"}
                detail={t("salesOverview.otherTaxDetail", "PPh 22 / PPh 26 / Other Taxes")}
                icon={<Landmark className="size-4" />}
                empty={!hasTaxData}
              />
              <MetricCard
                label={t("salesOverview.dipIata", "DIP IATA")}
                value={hasTaxData ? money.format(effectiveDipIata) : "—"}
                detail={t("salesOverview.dipIataDetail", "IATA Organization")}
                icon={<Plane className="size-4" />}
                empty={!hasTaxData}
              />
              <MetricCard
                label={t("salesOverview.totalTaxPaid", "Total Tax Paid")}
                value={hasTaxData ? money.format(effectiveTotalTaxPaid) : "—"}
                detail={t("salesOverview.totalTaxPaidDetail", "VAT 11% + VAT 1.1% + WHT + Others Tax")}
                icon={<BadgeDollarSign className="size-4" />}
                empty={!hasTaxData}
              />
            </div>
          )}
        </section>
        <RecentDocumentsPanel documents={documents} loading={documentsLoading} error={documentsError} onPreview={setPreviewDocumentId} onOpenOriginal={(id) => void openOriginal(id)} onRejectedDownload={showRejectedDownload} />
      </div>
      {previewDocumentId && <DocumentPreviewModal documentId={previewDocumentId} onClose={() => setPreviewDocumentId(null)} />}
      {isExportModalOpen && (
        <SalesOverviewExportModal
          open={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          summary={summary}
          taxSummary={taxSummary}
          costBreakdown={costBreakdown}
          series={series}
          startPeriod={startPeriod}
          endPeriod={endPeriod}
          alerts={alerts}
          documents={documents}
        />
      )}
    </main>
  );
}

function MetricCard({ label, value, detail, formula, icon, empty }: { label: string; value: string; detail: string; formula?: string; icon: React.ReactNode; empty: boolean }) { return <article className="flex h-full min-w-0 min-h-32 flex-col justify-between rounded-xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="flex items-center gap-1.5"><h3 className="truncate text-sm font-semibold text-slate-700 font-heading">{label}</h3>{formula && <span className="group relative inline-flex shrink-0"><button type="button" className="inline-flex size-4 items-center justify-center rounded-full border border-blue-200 text-blue-600" aria-label={`Formula for ${label}`} title={formula}><HelpCircle className="size-3" /></button><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-52 max-w-[calc(100vw-3rem)] -translate-x-1/2 rounded-md bg-slate-900 px-2.5 py-2 text-left text-[12px] font-medium normal-case tracking-normal text-white shadow-lg group-hover:block group-focus-within:block">{formula}</span></span>}</div><p className="mt-0.5 text-[12px] text-slate-400">{detail}</p></div><span className="shrink-0 rounded bg-blue-50 p-1.5 text-blue-600">{icon}</span></div><p className={`mt-3 text-base sm:text-xl lg:text-base 2xl:text-xl font-bold tracking-tight tabular-nums font-sans whitespace-nowrap ${empty ? "text-slate-400" : "text-slate-900"}`}>{value}</p></article>; }

function MetricSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-label="Loading metrics" aria-busy="true">
      {Array.from({ length: 10 }).map((_, item) => (
        <article key={item} className="min-h-32 animate-pulse rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 rounded bg-slate-200" />
              <div className="h-2.5 w-20 rounded bg-slate-100" />
            </div>
            <div className="size-7 rounded bg-slate-100" />
          </div>
          <div className="mt-4 h-7 w-32 rounded bg-slate-200" />
        </article>
      ))}
    </div>
  );
}
function PanelError({ message, onRetry }: { message: string; onRetry?: () => void }) { const { t } = useLanguage(); return <div className="my-6 rounded-lg border border-red-200 bg-red-50 px-4 py-8 text-center text-sm text-red-700"><AlertCircle className="mx-auto mb-2 size-5" />{message}{onRetry && <button type="button" onClick={onRetry} className="ml-2 inline-flex items-center gap-1 font-bold underline"><RefreshCw className="size-3" />{t("common.retry", "Retry")}</button>}</div>; }
