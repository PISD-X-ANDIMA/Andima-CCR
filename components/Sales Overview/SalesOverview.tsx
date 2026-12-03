"use client";

import { useState, useRef, useEffect } from "react";
import Pagination from "@/components/Pagination";
import { AlertCircle, AlertTriangle, ArrowLeft, ArrowRight, Calendar, FileText, RefreshCw, Wallet, Receipt, PieChart, Activity, HelpCircle, X } from "lucide-react";
import { ChartAreaStacked } from "./chart";
import { QUICK_PERIODS, matchingQuickPeriod, quickPeriodRange } from "@/lib/salesOverviewPeriod";
import { DocumentPreviewModal, RecentDocumentsPanel } from "./DocumentsPanel";
import SalesOverviewExportModal from "./SalesOverviewExportModal";
import type { RecentDocument } from "@/lib/salesOverviewDocuments";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export type { RecentDocument } from "@/lib/salesOverviewDocuments";

export type MacroPoint = { period_month: string; revenue: number; cost: number; sales_profit: number; total_outstanding: number };
export type MacroSummary = { revenue: number; cost: number; sales_profit: number; total_outstanding: number } | null;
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
  documents: RecentDocument[];
  documentsLoading: boolean;
  documentsError: string | null;
};

const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function periodParts(period: string) {
  const [year, month] = period.split("-").map(Number);
  return { year, month };
}

function periodIndex(period: string) {
  const { year, month } = periodParts(period);
  return year * 12 + month;
}

function periodLabel(period: string) {
  const { year, month } = periodParts(period);
  return `${monthNames[(month || 1) - 1]} ${year}`;
}

function MonthRangePicker({ startPeriod, endPeriod, onStartPeriodChange, onEndPeriodChange, disabled, buttonLabel }: Pick<Props, "startPeriod" | "endPeriod" | "onStartPeriodChange" | "onEndPeriodChange"> & { disabled: boolean; buttonLabel?: string }) {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [calendarYear, setCalendarYear] = useState(() => periodParts(endPeriod).year);
  const [draftStart, setDraftStart] = useState(startPeriod);
  const [draftEnd, setDraftEnd] = useState(endPeriod);
  const [selecting, setSelecting] = useState<"start" | "end">("start");

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setIsOpen(false);
        setSelecting("start");
      }
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setIsOpen(false); setSelecting("start"); triggerRef.current?.focus(); }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeEscape); };
  }, [isOpen]);

  function cancelPicker() {
    setDraftStart(startPeriod); setDraftEnd(endPeriod); setSelecting("start"); setIsOpen(false); triggerRef.current?.focus();
  }

  function openPicker() {
    if (isOpen) { cancelPicker(); return; }
    setDraftStart(startPeriod);
    setDraftEnd(endPeriod);
    setCalendarYear(periodParts(endPeriod).year);
    setSelecting("start");
    setIsOpen(true);
  }

  function chooseMonth(month: number) {
    const value = `${calendarYear}-${String(month).padStart(2, "0")}`;
    if (selecting === "start") {
      setDraftStart(value);
      setDraftEnd("");
      setSelecting("end");
      return;
    }

    const normalizedStart = periodIndex(value) < periodIndex(draftStart) ? value : draftStart;
    const normalizedEnd = periodIndex(value) < periodIndex(draftStart) ? draftStart : value;
    setDraftStart(normalizedStart);
    setDraftEnd(normalizedEnd);
    onStartPeriodChange(normalizedStart);
    onEndPeriodChange(normalizedEnd);
    setIsOpen(false);
    setSelecting("start");
    triggerRef.current?.focus();
  }

  return (
    <div ref={rootRef} className="relative">
      <button ref={triggerRef} type="button" onClick={openPicker} disabled={disabled} className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-md border px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap ${buttonLabel ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" : "border-slate-200 bg-white text-slate-600"}`} aria-label={buttonLabel ? `${buttonLabel}: ${periodLabel(startPeriod)} - ${periodLabel(endPeriod)}` : undefined} aria-expanded={isOpen} aria-haspopup="dialog">
        <Calendar className="size-3.5 sm:size-4 text-blue-600 shrink-0" />
        <span>{buttonLabel ?? `${periodLabel(startPeriod)} - ${periodLabel(endPeriod)}`}</span>
      </button>
      {isOpen && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 sm:translate-x-0 sm:translate-y-0 sm:absolute sm:left-auto sm:right-0 sm:top-full z-40 sm:mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 shadow-xl" role="dialog" aria-label="Select month range">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setCalendarYear((year) => year - 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer" aria-label="Previous year"><ArrowLeft className="size-4" /></button>
            <span className="text-sm font-bold text-slate-900 font-heading">{calendarYear}</span>
            <button type="button" onClick={() => setCalendarYear((year) => year + 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer" aria-label="Next year"><ArrowRight className="size-4" /></button>
          </div>
          <p className="text-xs font-semibold text-slate-700">{selecting === "start" ? t("salesOverview.selectStartMonth", "Select start month") : t("salesOverview.selectEndMonth", "Select end month")}</p>
          <p className="mb-3 text-[11px] text-slate-500">{t("salesOverview.customInstruction", "Click start month, then click end month to select period range.")}</p>
          <div className="grid grid-cols-3 gap-2">
            {monthNames.map((name, index) => {
              const value = `${calendarYear}-${String(index + 1).padStart(2, "0")}`;
              const isStart = value === draftStart;
              const isEnd = value === draftEnd;
              const inRange = draftStart && draftEnd && periodIndex(value) > periodIndex(draftStart) && periodIndex(value) < periodIndex(draftEnd);
              return <button key={value} type="button" onClick={() => chooseMonth(index + 1)} className={`rounded-md px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${isEnd ? "bg-[#3B6FF5] text-white" : isStart ? "bg-blue-200 text-blue-900" : inRange ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100"}`}>{name}</button>;
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[10px] text-slate-500">
            <span><i className="mr-1 inline-block size-2 rounded-sm bg-blue-200" />{t("salesOverview.start", "Start")}</span>
            <span><i className="mr-1 inline-block size-2 rounded-sm bg-[#3B6FF5]" />{t("salesOverview.end", "End")}</span>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            {selecting === "end" && <button type="button" onClick={() => { setSelecting("start"); setDraftStart(startPeriod); setDraftEnd(endPeriod); }} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer">{t("common.back", "Back")}</button>}
            <button type="button" onClick={cancelPicker} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer">{t("common.cancel", "Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function QuickPeriodFilters({ startPeriod, endPeriod, onStartPeriodChange, onEndPeriodChange, disabled }: Pick<Props, "startPeriod" | "endPeriod" | "onStartPeriodChange" | "onEndPeriodChange"> & { disabled: boolean }) {
  const { t } = useLanguage();
  const activeMonths = matchingQuickPeriod(startPeriod, endPeriod);
  return <div className="flex w-full sm:w-auto flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1" role="group" aria-label="Quick period filters">
    {QUICK_PERIODS.map((period) => {
      const active = activeMonths === period.months;
      const label = period.months === 1
        ? t("salesOverview.thisMonth", "This Month")
        : t("salesOverview.previousMonths", "Previous Months");
      return <button key={period.months} type="button" onClick={() => { const range = quickPeriodRange(endPeriod, period.months); onStartPeriodChange(range.startPeriod); onEndPeriodChange(range.endPeriod); }} disabled={disabled} aria-pressed={active} className={`flex-1 sm:flex-none text-center whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${active ? "bg-[#3B6FF5] text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}>{label}</button>;
    })}
    <MonthRangePicker startPeriod={startPeriod} endPeriod={endPeriod} onStartPeriodChange={onStartPeriodChange} onEndPeriodChange={onEndPeriodChange} disabled={disabled} buttonLabel={t("salesOverview.custom", "Custom")} />
  </div>;
}

export default function SalesOverview({ summary, series, startPeriod, endPeriod, onStartPeriodChange, onEndPeriodChange, onRefresh, isLoading, error, alerts = [], documents, documentsLoading, documentsError }: Props) {
  const { t } = useLanguage();
  const hasMacro = Boolean(summary);
  const [previewDocumentId, setPreviewDocumentId] = useState<string | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  function openOriginal(documentId: string) {
    window.open(`/api/v1/documents/${documentId}/download`, "_blank", "noopener,noreferrer");
  }
  function showRejectedDownload(message: string) {
    setDownloadError(message);
    window.setTimeout(() => setDownloadError((current) => current === message ? null : current), 5000);
  }
  return (
    <main className="min-h-screen min-w-0 overflow-x-hidden bg-slate-50 p-3.5 font-sans text-slate-800 sm:p-6 lg:p-8">
      {downloadError && <div role="alert" className="fixed left-4 right-4 sm:left-auto sm:right-4 top-4 z-50 flex max-w-sm items-start gap-3 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900 shadow-xl"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" /><span className="flex-1 min-w-0 break-words">{downloadError}</span><button type="button" onClick={() => setDownloadError(null)} aria-label="Dismiss notification" className="rounded p-1 text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"><X className="size-4" /></button></div>}
      <div className="mx-auto w-full max-w-[1800px] 2xl:max-w-[2160px] space-y-5 sm:space-y-6">
        <header className="flex flex-col items-start justify-between gap-3.5 sm:gap-4 lg:flex-row lg:items-center">
          {isLoading ? (
            <>
              <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200" />
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto lg:justify-end">
                <div className="h-10 w-full sm:w-72 max-w-full animate-pulse rounded-lg bg-slate-200" />
                <div className="h-10 w-44 animate-pulse rounded-md bg-slate-200" />
                <div className="h-10 w-24 animate-pulse rounded-md bg-slate-200" />
              </div>
            </>
          ) : (
            <>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 font-heading">{t("salesOverview.title", "Sales Overview")}</h1>
              <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 lg:w-auto lg:justify-end">
                <QuickPeriodFilters startPeriod={startPeriod} endPeriod={endPeriod} onStartPeriodChange={onStartPeriodChange} onEndPeriodChange={onEndPeriodChange} disabled={isLoading} />
                <div className="flex w-full sm:w-auto flex-wrap items-center gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setIsExportModalOpen(true)}
                    disabled={isLoading}
                    className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer shadow-xs whitespace-nowrap"
                    aria-label={t("salesOverview.exportButton", "Sales Overview Export")}
                  >
                    <FileText className="size-4 shrink-0 text-blue-600" />
                    <span className="truncate">{t("salesOverview.exportButton", "Sales Overview Export")}</span>
                  </button>
                  <button type="button" onClick={onRefresh} disabled={isLoading} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-[#3B6FF5] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer whitespace-nowrap"><RefreshCw className={isLoading ? "size-4 animate-spin" : "size-4"} />{t("common.refresh", "Refresh")}</button>
                </div>
              </div>
            </>
          )}
        </header>
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-xs font-semibold text-slate-500 font-heading">{t("salesOverview.macroAnalytics", "Monthly Macro Analytics")}</h2></div>
          {error ? <PanelError message={error} onRetry={onRefresh} /> : isLoading ? <MetricSkeleton /> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"><MetricCard label={t("salesOverview.salesProfit", "Sales Profit Period")} value={hasMacro ? money.format(summary?.sales_profit ?? 0) : "-"} detail={t("salesOverview.salesProfitFormula", "Sales Profit = Revenue - Cost")} formula={t("salesOverview.salesProfitFormula", "Sales Profit = Revenue - Cost")} icon={<Wallet className="size-4" />} empty={!hasMacro} /><MetricCard label={t("salesOverview.costRequirement", "Cost Requirement Period")} value={hasMacro ? money.format(summary?.cost ?? 0) : "-"} detail={t("salesOverview.costDetail", "Total operational costs")} icon={<Receipt className="size-4" />} empty={!hasMacro} /><MetricCard label={t("salesOverview.outstandingPeriod", "Outstanding Period")} value={hasMacro ? money.format(summary?.total_outstanding ?? 0) : "-"} detail={t("salesOverview.outstandingDetail", "Total uncollected invoices")} icon={<AlertCircle className="size-4" />} empty={!hasMacro} /><MetricCard label={t("salesOverview.netMarginRatio", "Net Margin Ratio")} value={summary && summary.revenue ? `${((summary.sales_profit / summary.revenue) * 100).toFixed(1)}%` : "-"} detail={t("salesOverview.ratioAcrossPeriod", "Ratio across selected period")} formula={t("salesOverview.netMarginFormula", "Net Margin Ratio = (Sales Profit / Revenue) x 100")} icon={<PieChart className="size-4" />} empty={!hasMacro} /></div>}
        </section>
        <section aria-label="Sales Overview Charts" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ChartAreaStacked title={t("salesOverview.chartsTitle", "Sales & Cost Performance Trend")} series={series} metrics={["revenue", "cost", "total_outstanding"]} startPeriod={startPeriod} endPeriod={endPeriod} loading={isLoading} error={error} />
          <ChartAreaStacked title={t("salesOverview.revenue", "Revenue")} series={series} metrics={["revenue"]} startPeriod={startPeriod} endPeriod={endPeriod} loading={isLoading} error={error} />
          <ChartAreaStacked title={t("salesOverview.cost", "Cost")} series={series} metrics={["cost"]} startPeriod={startPeriod} endPeriod={endPeriod} loading={isLoading} error={error} />
          <ChartAreaStacked title={t("salesOverview.outstandingPeriod", "Outstanding")} series={series} metrics={["total_outstanding"]} startPeriod={startPeriod} endPeriod={endPeriod} loading={isLoading} error={error} />
        </section>
        <AlertPanel alerts={alerts} loading={isLoading} onRefresh={onRefresh} />
        <RecentDocumentsPanel documents={documents} loading={documentsLoading} error={documentsError} onPreview={setPreviewDocumentId} onOpenOriginal={(id) => void openOriginal(id)} onRejectedDownload={showRejectedDownload} />
      </div>
      {previewDocumentId && <DocumentPreviewModal documentId={previewDocumentId} onClose={() => setPreviewDocumentId(null)} />}
      {isExportModalOpen && (
        <SalesOverviewExportModal
          open={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          summary={summary}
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

function MetricCard({ label, value, detail, formula, icon, empty }: { label: string; value: string; detail: string; formula?: string; icon: React.ReactNode; empty: boolean }) { const { t } = useLanguage(); return <article className="min-w-0 min-h-32 rounded-xl border border-slate-100 bg-white p-4 xl:p-5 shadow-sm"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="flex items-center gap-1.5"><h3 className="text-xs font-semibold text-slate-600 font-heading">{label}</h3>{formula && <span className="group relative inline-flex"><button type="button" className="inline-flex size-4 items-center justify-center rounded-full border border-blue-200 text-blue-600" aria-label={`Formula for ${label}`} title={formula}><HelpCircle className="size-3" /></button><span role="tooltip" className="pointer-events-none absolute bottom-full left-0 sm:left-1/2 z-20 mb-2 hidden w-[min(13rem,calc(100vw-4rem))] sm:w-52 sm:-translate-x-1/2 rounded-md bg-slate-900 px-2.5 py-2 text-left text-[11px] font-medium normal-case tracking-normal text-white shadow-lg group-hover:block group-focus-within:block">{formula}</span></span>}</div><p className="text-[11px] text-slate-400">{detail}</p></div><span className="shrink-0 rounded bg-blue-50 p-1.5 text-blue-600">{icon}</span></div><p className={`mt-4 break-words text-xl lg:text-base xl:text-xl 2xl:text-2xl font-bold tracking-tight tabular-nums font-heading ${empty ? "text-slate-400" : "text-slate-900"}`}>{value}</p><div className="mt-3 flex items-center gap-1 text-xs text-slate-500">{empty ? t("salesOverview.noDataYet", "No data yet") : <><Activity className="size-3.5 shrink-0 text-teal-600" />{t("salesOverview.validated", "Validated")}</>}</div></article>; }

function AlertPanel({ alerts, loading, onRefresh }: { alerts: AlertRow[]; loading: boolean; onRefresh: () => void }) {
  const { t } = useLanguage();
  const [pageSize, setPageSize] = useState(5);
  const alertsVersion = alerts.map((alert) => `${alert.id}:${alert.due}:${alert.amount}`).join("|");
  const [pageState, setPageState] = useState({ version: alertsVersion, page: 1 });
  const ordered = [...alerts].sort((a, b) => a.due.localeCompare(b.due));
  const totalItems = ordered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = pageState.version === alertsVersion ? Math.min(pageState.page, totalPages) : 1;
  const visible = ordered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <section className="min-w-0 rounded-xl border border-slate-100 bg-white p-4 sm:p-6 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 font-heading">{t("salesOverview.overdueAlertsList", "Overdue Alerts List")}</h2>
          <p className="text-xs text-slate-500">{t("salesOverview.overdueSubtitle", "Validated invoices exceeding 30 days, sorted by oldest due date.")}</p>
        </div>
        {loading ? (
          <div className="h-4 w-28 animate-pulse rounded bg-slate-200 shrink-0" />
        ) : (
          <span className="text-xs font-medium text-slate-500 shrink-0">
            Total: <strong className="text-slate-800 font-semibold">{totalItems}</strong> {t("salesOverview.totalOverdue", "overdue")}
          </span>
        )}
      </div>
      {loading ? (
        <AlertSkeleton />
      ) : ordered.length ? (
        <>
          <div className="space-y-3">
            {visible.map((alert, index) => {
              const rowNumber = (currentPage - 1) * pageSize + index + 1;
              return (
                <AlertCard
                  key={`alert-row-${alert.id}-${alert.due}-${rowNumber}`}
                  alert={alert}
                  rowNumber={rowNumber}
                  onRefresh={onRefresh}
                />
              );
            })}
          </div>
          <div className="relative z-20 mt-5 border-t border-slate-100 pt-4">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={(nextPage) => setPageState({ version: alertsVersion, page: nextPage })}
              pageSize={pageSize}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setPageState({ version: alertsVersion, page: 1 });
              }}
              totalItems={totalItems}
              itemLabel={t("common.overdueInvoices", "overdue invoices")}
            />
          </div>
        </>
      ) : (
        <PanelEmpty text={t("salesOverview.noOverdueData", "No overdue alert data found.")} />
      )}
    </section>
  );
}

function AlertCard({ alert, rowNumber }: { alert: AlertRow; rowNumber: number; onRefresh?: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 p-3.5 border border-slate-200/60 hover:border-slate-300 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-blue-100 px-1.5 py-0.5 text-[11px] font-semibold text-blue-800 font-mono">
            #{rowNumber}
          </span>
          <span className="truncate text-slate-800">{alert.id}</span>
        </div>
        <span className="shrink-0 text-red-600 font-semibold">{alert.days} {t("common.days", "Days")}</span>
      </div>
      <p className="mt-1 break-words text-sm font-semibold text-indigo-700">{alert.client}</p>
      <p className="break-words text-[11px] text-slate-500">{t("common.due", "Due")}: {alert.due} · {money.format(alert.amount)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
        {alert.riskStatus && (
          <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">
            {alert.riskStatus === "High Risk"
              ? t("overdue.riskHigh", "High Risk")
              : alert.riskStatus === "Medium Risk"
                ? t("overdue.riskMedium", "Medium Risk")
                : alert.riskStatus === "Watchlist"
                  ? t("overdue.riskWatchlist", "Watchlist")
                  : alert.riskStatus === "Negotiation"
                    ? t("overdue.riskNegotiation", "Negotiation")
                    : alert.riskStatus}
          </span>
        )}
      </div>
    </div>
  );
}
function MetricSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading metrics" aria-busy="true">
      {[1, 2, 3, 4].map((item) => (
        <article key={item} className="min-h-32 animate-pulse rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-1.5">
              <div className="h-3.5 w-32 rounded bg-slate-200" />
              <div className="h-2.5 w-24 rounded bg-slate-100" />
            </div>
            <div className="size-7 rounded bg-slate-100" />
          </div>
          <div className="mt-4 h-7 w-36 rounded bg-slate-200" />
          <div className="mt-3 flex items-center gap-1">
            <div className="size-3.5 rounded-full bg-slate-100" />
            <div className="h-3 w-16 rounded bg-slate-100" />
          </div>
        </article>
      ))}
    </div>
  );
}
function AlertSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading alerts" aria-busy="true">
      {[1, 2, 3, 4, 5].map((item) => (
        <div key={item} className="animate-pulse rounded-lg border border-slate-200/60 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-4 w-7 rounded bg-slate-200" />
              <div className="h-4 w-28 rounded bg-slate-200" />
            </div>
            <div className="h-4 w-16 rounded bg-slate-200" />
          </div>
          <div className="mt-2 h-4 w-48 max-w-full rounded bg-slate-200" />
          <div className="mt-1.5 h-3 w-40 max-w-full rounded bg-slate-100" />
          <div className="mt-2.5 flex items-center gap-2">
            <div className="h-3 w-20 rounded bg-slate-100" />
            <div className="h-4 w-16 rounded-full bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}
function PanelEmpty({ text }: { text: string }) { return <div className="my-6 rounded-lg border border-dashed border-slate-300 px-4 py-12 text-center text-sm text-slate-500">{text}</div>; }
function PanelError({ message, onRetry }: { message: string; onRetry?: () => void }) { const { t } = useLanguage(); return <div className="my-6 rounded-lg border border-red-200 bg-red-50 px-4 py-8 text-center text-sm text-red-700"><AlertCircle className="mx-auto mb-2 size-5" /><span className="break-words">{message}</span>{onRetry && <button type="button" onClick={onRetry} className="mt-2 sm:mt-0 sm:ml-2 inline-flex items-center gap-1 font-bold underline cursor-pointer"><RefreshCw className="size-3" />{t("common.retry", "Retry")}</button>}</div>; }
