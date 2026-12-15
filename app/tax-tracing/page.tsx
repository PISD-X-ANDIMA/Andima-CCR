"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  BadgeDollarSign,
  Calculator,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSpreadsheet,
  Landmark,
  Percent,
  Plane,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import Header from "@/components/Header";
import { Pagination } from "@/components/Pagination";
import { Skeleton, SkeletonPaginationBar } from "@/components/ui/Skeleton";
import {
  amount,
  money,
  number,
  query,
  useApi,
  useFilter,
  usePeriod,
  type SalesRecord,
  type TaxData,
  type TaxSummary,
} from "@/lib/c2-client";
import { shiftPeriod } from "@/lib/salesOverviewPeriod";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type CompanyOption = {
  company_name: string;
  customer_code: string;
};

type CompanyBreakdownRow = {
  customer_code: string;
  company_name: string;
  job_count: number;
  invoice_nominal: number;
  sub_total: number;
  vat_amount: number;
  pph23_amount: number;
  others_cost: number;
  dip_iata_cost: number;
  total_cost: number;
  share_pct: number;
};

type ColumnDef<T> = {
  label: string;
  numeric?: boolean;
  cell: (row: T) => ReactNode;
};

type LoadingScope = "initial" | "refresh" | "filter" | "idle";

const MONTH_SHORT_EN = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const MONTH_SHORT_ID = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

const MONTH_NAME_MAP: Record<string, string> = {
  jan: "01", january: "01", januari: "01",
  feb: "02", february: "02", februari: "02",
  mar: "03", march: "03", maret: "03",
  apr: "04", april: "04",
  may: "05", mei: "05",
  jun: "06", june: "06", juni: "06",
  jul: "07", july: "07", juli: "07",
  aug: "08", august: "08", agu: "08", agustus: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10", okt: "10", oktober: "10",
  nov: "11", november: "11",
  dec: "12", december: "12", des: "12", desember: "12",
};

function currentMonth(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function toYearMonth(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}`;
  }

  const revMatch = s.match(/^(\d{1,2})[-/](\d{4})$/);
  if (revMatch) {
    return `${revMatch[2]}-${revMatch[1].padStart(2, "0")}`;
  }

  const textMatch = s.toLowerCase().match(/^([a-z]+)\s+(\d{4})$/);
  if (textMatch && MONTH_NAME_MAP[textMatch[1]]) {
    return `${textMatch[2]}-${MONTH_NAME_MAP[textMatch[1]]}`;
  }

  return null;
}

function formatShortYm(ym: string, isEn: boolean): string {
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym;
  const idx = Number(m[2]) - 1;
  const labels = isEn ? MONTH_SHORT_EN : MONTH_SHORT_ID;
  return `${labels[idx] ?? m[2]} ${m[1]}`;
}

function readAmount(record: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const raw = record[key];
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw === "string" && raw.trim() !== "") {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function unwrapTaxPayload(payload: unknown): TaxData {
  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    (payload as { data?: unknown }).data &&
    typeof (payload as { data?: unknown }).data === "object"
  ) {
    return (payload as { data: TaxData }).data;
  }
  return payload as TaxData;
}

function unwrapCompaniesPayload(payload: unknown): CompanyOption[] {
  const root =
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    (payload as { data?: unknown }).data &&
    typeof (payload as { data?: unknown }).data === "object"
      ? (payload as { data: { companies?: unknown } }).data
      : (payload as { companies?: unknown } | null);

  if (!root || !Array.isArray(root.companies)) return [];

  return root.companies
    .filter(
      (item): item is { company_name: string; customer_code?: string } =>
        Boolean(item && typeof item === "object" && "company_name" in item && typeof item.company_name === "string")
    )
    .map((item) => ({
      company_name: item.company_name,
      customer_code: typeof item.customer_code === "string" ? item.customer_code : "",
    }));
}

function dedupeCompanyOptions(items: CompanyOption[]): CompanyOption[] {
  const map = new Map<string, CompanyOption>();
  for (const item of items) {
    if (!item.company_name) continue;
    const existing = map.get(item.company_name);
    if (!existing || (!existing.customer_code && item.customer_code)) {
      map.set(item.company_name, {
        company_name: item.company_name,
        customer_code: item.customer_code ?? "",
      });
    }
  }
  return [...map.values()].sort((a, b) => a.company_name.localeCompare(b.company_name));
}

function emptyTaxData(template?: TaxData | null): TaxData {
  return {
    ...(template ?? {}),
    totals: {
      ...(template?.totals ?? {}),
      sub_total: 0,
      vat_amount: 0,
      vat_1_1: 0,
      pph23_amount: 0,
      others_cost: 0,
      dip_iata_cost: 0,
      total_cost: 0,
    },
    records: [],
    companies: [],
  } as TaxData;
}

function mergeTaxData(list: Array<TaxData | null | undefined>): TaxData {
  const validList = list.filter((item): item is TaxData => Boolean(item));
  if (validList.length === 0) return emptyTaxData();
  if (validList.length === 1) {
    const single = validList[0];
    return single?.totals ? single : emptyTaxData(single);
  }

  const records: SalesRecord[] = [];
  const companyMap = new Map<string, TaxSummary>();
  let subTotal = 0;
  let vatAmount = 0;
  let vat11Extra = 0;
  let pph23Amount = 0;
  let othersCost = 0;
  let dipIataCost = 0;
  let totalCost = 0;

  for (const item of validList) {
    records.push(...(Array.isArray(item.records) ? item.records : []));

    const totalsObj = item.totals as unknown as Record<string, unknown> | undefined;
    if (totalsObj) {
      subTotal += amount(item.totals?.sub_total);
      vatAmount += amount(item.totals?.vat_amount);
      vat11Extra += readAmount(totalsObj, ["vat_1_1", "vat_1_1_amount"]);
      pph23Amount += amount(item.totals?.pph23_amount);
      othersCost += amount(item.totals?.others_cost);
      dipIataCost += amount(item.totals?.dip_iata_cost);
      totalCost += amount(item.totals?.total_cost);
    }

    for (const c of Array.isArray(item.companies) ? item.companies : []) {
      const existing = companyMap.get(c.company_name);
      if (existing) {
        existing.job_count += Number(c.job_count || 0);
        existing.total_sub_total =
          Number(existing.total_sub_total || 0) + Number(c.total_sub_total || 0);
        existing.total_vat_11 =
          Number(existing.total_vat_11 || 0) + Number(c.total_vat_11 || 0);
        existing.total_pph_23 =
          Number(existing.total_pph_23 || 0) + Number(c.total_pph_23 || 0);
        existing.total_others =
          Number(existing.total_others || 0) + Number(c.total_others || 0);
        existing.total_cost =
          Number(existing.total_cost || 0) + Number(c.total_cost || 0);
      } else {
        companyMap.set(c.company_name, { ...c });
      }
    }
  }

  return {
    ...validList[0],
    totals: {
      ...(validList[0].totals ?? {}),
      sub_total: subTotal,
      vat_amount: vatAmount,
      ...(vat11Extra > 0 ? { vat_1_1: vat11Extra } : {}),
      pph23_amount: pph23Amount,
      others_cost: othersCost,
      dip_iata_cost: dipIataCost,
      total_cost: totalCost,
    },
    records,
    companies: [...companyMap.values()],
  } as TaxData;
}

function TaxPeriodFilterBar({
  startPeriod,
  endPeriod,
  thisMonth,
  isEn,
  disabled,
  onRangeChange,
}: {
  startPeriod: string;
  endPeriod: string;
  thisMonth: string;
  isEn: boolean;
  disabled?: boolean;
  onRangeChange: (nextStart: string, nextEnd: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draftStart, setDraftStart] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<"thisMonth" | "prevMonths" | "custom">("prevMonths");
  const [pickerYear, setPickerYear] = useState(() => {
    const parsed = Number(endPeriod.slice(0, 4));
    return Number.isFinite(parsed) && parsed > 2000 ? parsed : new Date().getFullYear();
  });

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setCustomOpen(false);
        setDraftStart(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isThisMonthActive =
    !customOpen && activeMode === "thisMonth" && startPeriod === thisMonth && endPeriod === thisMonth;
  const isPrevMonthsActive = !customOpen && activeMode === "prevMonths";
  const isCustomActive = customOpen || (!isThisMonthActive && !isPrevMonthsActive);

  const monthLabels = isEn ? MONTH_SHORT_EN : MONTH_SHORT_ID;

  function handleSelectThisMonth() {
    setCustomOpen(false);
    setDraftStart(null);
    setActiveMode("thisMonth");
    onRangeChange(thisMonth, thisMonth);
  }

  function handleSelectPrevMonths() {
    setCustomOpen(false);
    setDraftStart(null);
    setActiveMode("prevMonths");
    const anchor = startPeriod <= endPeriod ? startPeriod : endPeriod;
    const nextStart = shiftPeriod(anchor, -3);
    const nextEnd = shiftPeriod(anchor, -1);
    onRangeChange(nextStart, nextEnd);
  }

  function handleToggleCustom() {
    if (!customOpen) {
      const parsed = Number(endPeriod.slice(0, 4));
      if (Number.isFinite(parsed) && parsed > 2000) {
        setPickerYear(parsed);
      }
      setDraftStart(null);
      setCustomOpen(true);
    } else {
      setCustomOpen(false);
      setDraftStart(null);
    }
  }

  function handleMonthClick(monthIndex: number) {
    const ym = `${pickerYear}-${String(monthIndex + 1).padStart(2, "0")}`;
    if (!draftStart) {
      setDraftStart(ym);
      return;
    }

    const [nextStart, nextEnd] = draftStart <= ym ? [draftStart, ym] : [ym, draftStart];
    setDraftStart(null);
    setCustomOpen(false);
    setActiveMode("custom");
    onRangeChange(nextStart, nextEnd);
  }

  const displayStart = draftStart ?? startPeriod;
  const displayEnd = draftStart ?? endPeriod;
  const [rangeMin, rangeMax] =
    displayStart <= displayEnd ? [displayStart, displayEnd] : [displayEnd, displayStart];

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <div className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          disabled={disabled}
          onClick={handleSelectThisMonth}
          className={`h-8 cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
            isThisMonthActive
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {isEn ? "This Month" : "Bulan Ini"}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={handleSelectPrevMonths}
          className={`h-8 cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
            isPrevMonthsActive
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {isEn ? "Previous Months" : "Bulan Sebelumnya"}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={handleToggleCustom}
          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
            isCustomActive
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Calendar className="size-3.5" />
          <span>{isEn ? "Custom" : "Kustom"}</span>
        </button>
      </div>

      {customOpen && (
        <div className="absolute left-0 top-full z-30 mt-2 w-[280px] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPickerYear((y) => y - 1)}
              aria-label={isEn ? "Previous year" : "Tahun sebelumnya"}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-sm font-bold text-slate-900 tabular-nums">{pickerYear}</span>
            <button
              type="button"
              onClick={() => setPickerYear((y) => y + 1)}
              aria-label={isEn ? "Next year" : "Tahun berikutnya"}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="mb-3">
            <p className="text-xs font-semibold text-slate-700">
              {draftStart
                ? isEn
                  ? "Select end month"
                  : "Pilih bulan akhir"
                : isEn
                  ? "Select start month"
                  : "Pilih bulan awal"}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
              {draftStart
                ? isEn
                  ? "Click end month to apply the selected period range."
                  : "Klik bulan akhir untuk menerapkan rentang periode."
                : isEn
                  ? "Click start month, then click end month to select period range."
                  : "Klik bulan awal, lalu klik bulan akhir untuk memilih rentang periode."}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {monthLabels.map((label, idx) => {
              const ym = `${pickerYear}-${String(idx + 1).padStart(2, "0")}`;
              const isStart = ym === rangeMin;
              const isEnd = ym === rangeMax;
              const isInRange = ym > rangeMin && ym < rangeMax;

              let btnStyle = "text-slate-700 hover:bg-slate-100";
              if (isEnd) {
                btnStyle = "bg-blue-600 text-white font-semibold shadow-xs";
              } else if (isStart) {
                btnStyle = "bg-blue-200 text-blue-900 font-semibold";
              } else if (isInRange) {
                btnStyle = "bg-blue-50 text-blue-700 font-medium";
              }

              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleMonthClick(idx)}
                  className={`h-8 cursor-pointer rounded-lg text-xs transition-colors ${btnStyle}`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-300" />
                {isEn ? "Start" : "Awal"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-600" />
                {isEn ? "End" : "Akhir"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setCustomOpen(false);
                setDraftStart(null);
              }}
              className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
            >
              {isEn ? "Cancel" : "Batal"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function C1TableCard<T>({
  title,
  rows,
  columns,
  rowKey,
  emptyLabel,
}: {
  title: string;
  rows: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T, index: number) => string;
  emptyLabel: string;
}) {
  const { t } = useLanguage();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const visibleRows = rows.slice(startIndex, startIndex + pageSize);

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-base font-bold text-slate-900 font-heading">{title}</h2>
        <span className="text-xs font-medium text-slate-400 tabular-nums font-sans">
          {rows.length} {t("common.items", "items")}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <table className="min-w-[820px] w-full text-left text-sm font-sans">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="w-12 px-4 py-3 text-center whitespace-nowrap">
                {t("common.colNo", "No")}
              </th>
              {columns.map((col) => (
                <th
                  key={col.label}
                  className={`px-4 py-3 whitespace-nowrap ${
                    col.numeric ? "text-right" : "text-left"
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="px-4 py-10 text-center text-sm text-slate-400"
                >
                  {emptyLabel}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr key={rowKey(row, startIndex + idx)} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 text-center text-xs font-medium text-slate-400 tabular-nums">
                    {startIndex + idx + 1}
                  </td>
                  {columns.map((col) => (
                    <td
                      key={col.label}
                      className={`px-4 py-3 whitespace-nowrap ${
                        col.numeric ? "text-right tabular-nums" : "text-left"
                      }`}
                    >
                      {col.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {rows.length > 0 && (
        <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            pageSize={pageSize}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        </div>
      )}
    </section>
  );
}

type SkeletonTableConfig = {
  titleWidth: string;
  columns: Array<{
    headWidth: string;
    cellWidth: string;
    align?: "left" | "center" | "right";
    twoLine?: boolean;
    iconButton?: boolean;
  }>;
};

const SKELETON_TABLES: SkeletonTableConfig[] = [
  // Table 1: Breakdown per Company (11 columns)
  {
    titleWidth: "w-48",
    columns: [
      { headWidth: "w-6", cellWidth: "w-5", align: "center" },
      { headWidth: "w-24", cellWidth: "w-36", align: "left", twoLine: true },
      { headWidth: "w-10", cellWidth: "w-8", align: "right" },
      { headWidth: "w-24", cellWidth: "w-24", align: "right" },
      { headWidth: "w-20", cellWidth: "w-24", align: "right" },
      { headWidth: "w-16", cellWidth: "w-20", align: "right" },
      { headWidth: "w-20", cellWidth: "w-20", align: "right" },
      { headWidth: "w-20", cellWidth: "w-20", align: "right" },
      { headWidth: "w-16", cellWidth: "w-20", align: "right" },
      { headWidth: "w-20", cellWidth: "w-24", align: "right" },
      { headWidth: "w-20", cellWidth: "w-14", align: "right" },
    ],
  },
  // Table 2: Transaction Tax Details (10 columns)
  {
    titleWidth: "w-52",
    columns: [
      { headWidth: "w-6", cellWidth: "w-5", align: "center" },
      { headWidth: "w-16", cellWidth: "w-20", align: "left" },
      { headWidth: "w-24", cellWidth: "w-36", align: "left" },
      { headWidth: "w-24", cellWidth: "w-24", align: "right" },
      { headWidth: "w-20", cellWidth: "w-24", align: "right" },
      { headWidth: "w-16", cellWidth: "w-20", align: "right" },
      { headWidth: "w-20", cellWidth: "w-20", align: "right" },
      { headWidth: "w-20", cellWidth: "w-20", align: "right" },
      { headWidth: "w-16", cellWidth: "w-20", align: "right" },
      { headWidth: "w-20", cellWidth: "w-24", align: "right" },
    ],
  },
  // Table 3: Company Tax Summary (9 columns)
  {
    titleWidth: "w-52",
    columns: [
      { headWidth: "w-6", cellWidth: "w-5", align: "center" },
      { headWidth: "w-24", cellWidth: "w-36", align: "left", twoLine: true },
      { headWidth: "w-10", cellWidth: "w-8", align: "right" },
      { headWidth: "w-20", cellWidth: "w-24", align: "right" },
      { headWidth: "w-16", cellWidth: "w-20", align: "right" },
      { headWidth: "w-20", cellWidth: "w-20", align: "right" },
      { headWidth: "w-28", cellWidth: "w-24", align: "right" },
      { headWidth: "w-20", cellWidth: "w-24", align: "right" },
      { headWidth: "w-14", cellWidth: "w-8", align: "left", iconButton: true },
    ],
  },
];

function TaxTracingContentSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      {/* 6 KPI Metric Cards Skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-start justify-between rounded-xl border border-slate-100 bg-white p-5 shadow-sm"
          >
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-32 rounded" />
              <Skeleton className="mt-1.5 h-3 w-40 rounded bg-slate-100" />
              <Skeleton className="mt-4 h-7 w-36 rounded" />
            </div>
            <Skeleton className="h-9 w-9 shrink-0 rounded-lg bg-blue-50" />
          </div>
        ))}
      </div>

      {/* 3 Table Cards Skeleton */}
      {SKELETON_TABLES.map((tbl, tableIdx) => (
        <div
          key={tableIdx}
          className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 sm:px-5">
            <Skeleton className={`h-5 ${tbl.titleWidth} rounded`} />
            <Skeleton className="h-4 w-16 rounded bg-slate-100" />
          </div>
          <div className="w-full overflow-x-auto">
            <table className="min-w-[820px] w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {tbl.columns.map((col, colIdx) => (
                    <th key={colIdx} className="px-4 py-3 whitespace-nowrap">
                      <Skeleton
                        className={`h-3 rounded ${col.headWidth} ${
                          col.align === "center"
                            ? "mx-auto"
                            : col.align === "right"
                              ? "ml-auto"
                              : ""
                        }`}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Array.from({ length: 5 }).map((_, rowIdx) => (
                  <tr key={rowIdx}>
                    {tbl.columns.map((col, colIdx) => (
                      <td key={colIdx} className="px-4 py-3 whitespace-nowrap">
                        {col.twoLine ? (
                          <div className="space-y-1.5">
                            <Skeleton className="h-2.5 w-16 rounded bg-blue-100/70" />
                            <Skeleton className={`h-3.5 ${col.cellWidth} rounded`} />
                          </div>
                        ) : col.iconButton ? (
                          <Skeleton className="h-8 w-8 rounded-lg bg-slate-100" />
                        ) : (
                          <Skeleton
                            className={`h-3.5 rounded ${col.cellWidth} ${
                              col.align === "center"
                                ? "mx-auto"
                                : col.align === "right"
                                  ? "ml-auto"
                                  : ""
                            }`}
                          />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
            <SkeletonPaginationBar />
          </div>
        </div>
      ))}
    </div>
  );
}

function TaxTracingSkeleton() {
  const { language } = useLanguage();
  const isEn = language !== "id";

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={isEn ? "Loading tax component tracing" : "Memuat rekapitulasi pajak"}
      className="space-y-6 animate-pulse"
    >
      {/* Header Skeleton */}
      <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64 rounded-lg" />
          <Skeleton className="h-3.5 w-96 max-w-full rounded bg-slate-200/70" />
        </div>
        <Skeleton className="h-9 w-24 rounded-lg" />
      </div>

      {/* Filter Bar Skeleton */}
      <div className="rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-10 w-full rounded-xl sm:w-64" />
          <div className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
            <Skeleton className="h-7 w-20 rounded-lg bg-slate-100" />
            <Skeleton className="h-7 w-28 rounded-lg" />
            <Skeleton className="h-7 w-20 rounded-lg bg-slate-100" />
          </div>
          <Skeleton className="h-10 min-w-[200px] flex-1 rounded-xl bg-slate-100" />
          <Skeleton className="h-10 w-24 rounded-xl bg-slate-100" />
        </div>
      </div>

      <TaxTracingContentSkeleton />
    </div>
  );
}

export default function TaxTracingPage() {
  const { language, t } = useLanguage();
  const lang = language === "id" ? "id" : "en";
  const isEn = lang === "en";

  const thisMonth = useMemo(() => currentMonth(), []);
  const prevMonthsStart = useMemo(() => shiftPeriod(thisMonth, -3), [thisMonth]);
  const prevMonthsEnd = useMemo(() => shiftPeriod(thisMonth, -1), [thisMonth]);

  const [startPeriod, setStartPeriod] = useState(() => prevMonthsStart);
  const [endPeriod, setEndPeriod] = useState(() => prevMonthsEnd);

  const filter = usePeriod("c1");
  const [company, setCompany] = useFilter("company");
  const [searchQuery, setSearchQuery] = useState("");
  const [detail, setDetail] = useState<string | null>(null);
  const [isManualSpinning, setIsManualSpinning] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [loadingScope, setLoadingScope] = useState<LoadingScope>("initial");
  const hasObservedFetchRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [companyOpen, setCompanyOpen] = useState(false);
  const [companyDropdownSearch, setCompanyDropdownSearch] = useState("");
  const companyDropdownRef = useRef<HTMLDivElement | null>(null);
  const [companyOptionsByRange, setCompanyOptionsByRange] = useState<Record<string, CompanyOption[]>>({});

  const [rangeData, setRangeData] = useState<TaxData | null>(null);
  const [rangeLoading, setRangeLoading] = useState(false);
  const [rangeError, setRangeError] = useState<string | null>(null);

  const triggerFilterSkeleton = useCallback(() => {
    hasObservedFetchRef.current = false;
    setLoadingScope("filter");
  }, []);

  useEffect(() => {
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        companyDropdownRef.current &&
        !companyDropdownRef.current.contains(e.target as Node)
      ) {
        setCompanyOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const periodEntries = useMemo(() => {
    const rawList = [...new Set([filter.period, ...filter.periods].filter(Boolean))];
    return rawList
      .map((raw) => ({ raw, ym: toYearMonth(raw) ?? raw }))
      .sort((a, b) => b.ym.localeCompare(a.ym));
  }, [filter.period, filter.periods]);

  const matchedRawPeriods = useMemo(() => {
    if (!startPeriod || !endPeriod) return [];
    const [minP, maxP] = startPeriod <= endPeriod ? [startPeriod, endPeriod] : [endPeriod, startPeriod];
    return periodEntries
      .filter((entry) => entry.ym >= minP && entry.ym <= maxP)
      .map((entry) => entry.raw);
  }, [periodEntries, startPeriod, endPeriod]);

  const matchedPeriodKey = matchedRawPeriods.join("|");
  const singleMatchedPeriod = matchedRawPeriods.length === 1 ? matchedRawPeriods[0] : null;
  const isMultiPeriodRange = matchedRawPeriods.length > 1;

  const result = useApi<TaxData>(
    singleMatchedPeriod
      ? query("/api/v1/cost-tax/company-tracing", {
          period: singleMatchedPeriod,
          company,
          dest: "ALL",
          source: "c1",
        })
      : null
  );

  // Fetch multi-period secara berurutan (1 per 1) agar aman terhadap batas koneksi database
  useEffect(() => {
    if (filter.loading && periodEntries.length === 0) return;

    if (!isMultiPeriodRange) {
      setRangeLoading(false);
      setRangeError(null);
      setRangeData(matchedRawPeriods.length === 0 ? emptyTaxData() : null);
      return;
    }

    const controller = new AbortController();
    setRangeLoading(true);
    setRangeError(null);

    (async () => {
      try {
        const responses: TaxData[] = [];
        for (const p of matchedRawPeriods) {
          if (controller.signal.aborted) return;
          const res = await fetch(
            query("/api/v1/cost-tax/company-tracing", {
              period: p,
              company,
              dest: "ALL",
              source: "c1",
            }),
            { cache: "no-store", signal: controller.signal }
          );
          if (!res.ok) throw new Error(`Failed loading period ${p}`);
          const json = await res.json();
          responses.push(unwrapTaxPayload(json));
        }

        if (controller.signal.aborted) return;
        setRangeData(mergeTaxData(responses));
        setRangeLoading(false);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setRangeError(err instanceof Error ? err.message : "Failed to load selected period range");
        setRangeLoading(false);
      }
    })();

    return () => {
      controller.abort();
    };
  }, [
    filter.loading,
    periodEntries.length,
    isMultiPeriodRange,
    matchedRawPeriods,
    company,
    refreshNonce,
  ]);

  const data = singleMatchedPeriod ? result.data : rangeData;
  const isFetchingData =
    (filter.loading && periodEntries.length === 0) ||
    (Boolean(singleMatchedPeriod) && result.loading) ||
    rangeLoading;

  // Simpan daftar perusahaan lengkap dari data yang sudah dimuat saat company === "ALL"
  useEffect(() => {
    if (!matchedPeriodKey || company !== "ALL" || isFetchingData || !data) return;

    const extracted = dedupeCompanyOptions(
      (data.companies ?? []).map((row) => ({
        company_name: row.company_name,
        customer_code: row.customer_code ?? "",
      }))
    );

    setCompanyOptionsByRange((prev) => ({
      ...prev,
      [matchedPeriodKey]: extracted,
    }));
  }, [matchedPeriodKey, company, isFetchingData, data]);

  // Fallback jika user mengganti range saat satu perusahaan spesifik sedang dipilih
  useEffect(() => {
    if (!matchedPeriodKey || company === "ALL" || companyOptionsByRange[matchedPeriodKey]) {
      return;
    }

    const controller = new AbortController();

    (async () => {
      try {
        const collected: CompanyOption[] = [];
        for (const p of matchedRawPeriods) {
          if (controller.signal.aborted) return;
          const res = await fetch(
            query("/api/v1/cost-analytics/customers", {
              period: p,
              company: "ALL",
              source: "c1",
            }),
            { cache: "no-store", signal: controller.signal }
          );
          if (!res.ok) continue;
          const json = await res.json();
          collected.push(...unwrapCompaniesPayload(json));
        }

        if (controller.signal.aborted) return;
        setCompanyOptionsByRange((prev) => ({
          ...prev,
          [matchedPeriodKey]: dedupeCompanyOptions(collected),
        }));
      } catch {
        // Abaikan jika request dibatalkan
      }
    })();

    return () => {
      controller.abort();
    };
  }, [matchedPeriodKey, matchedRawPeriods, company, companyOptionsByRange]);

  useEffect(() => {
    if (loadingScope === "idle") return;

    if (isFetchingData) {
      hasObservedFetchRef.current = true;
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }

    if (loadingScope === "initial") {
      if (!filter.loading) {
        setLoadingScope("idle");
      }
      return;
    }

    if (hasObservedFetchRef.current) {
      setLoadingScope("idle");
      return;
    }

    idleTimerRef.current = setTimeout(() => {
      setLoadingScope("idle");
    }, 250);

    return () => {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [loadingScope, isFetchingData, filter.loading]);

  const loadError = filter.error || result.error || rangeError;
  const showFullSkeleton =
    !loadError &&
    (loadingScope === "refresh" || (loadingScope === "initial" && (isFetchingData || !data)));
  const showContentSkeleton =
    !loadError && !showFullSkeleton && (loadingScope === "filter" || isFetchingData);
  const isSpinning = isFetchingData || isManualSpinning;

  const dataCompanies = data?.companies;

  // Daftar perusahaan hanya dari range yang aktif; jika range kosong -> []
  const companyOptions = useMemo<CompanyOption[]>(() => {
    if (matchedRawPeriods.length === 0) return [];
    const cached = companyOptionsByRange[matchedPeriodKey];
    if (cached) return cached;
    if (company === "ALL" && dataCompanies) {
      return dedupeCompanyOptions(
        dataCompanies.map((row) => ({
          company_name: row.company_name,
          customer_code: row.customer_code ?? "",
        }))
      );
    }
    return [];
  }, [matchedRawPeriods.length, companyOptionsByRange, matchedPeriodKey, company, dataCompanies]);

  const filteredDropdownCompanies = useMemo(() => {
    const q = companyDropdownSearch.trim().toLowerCase();
    if (!q) return companyOptions;
    return companyOptions.filter(
      (c) =>
        c.company_name.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q)
    );
  }, [companyOptions, companyDropdownSearch]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredRecords = useMemo(() => {
    const rows = data?.records ?? [];
    if (!normalizedSearch) return rows;
    return rows.filter(
      (row) =>
        row.company_name.toLowerCase().includes(normalizedSearch) ||
        row.job_number.toLowerCase().includes(normalizedSearch) ||
        (row.customer_code ?? "").toLowerCase().includes(normalizedSearch)
    );
  }, [data?.records, normalizedSearch]);

  const filteredCompanies = useMemo(() => {
    const rows = data?.companies ?? [];
    if (!normalizedSearch) return rows;
    return rows.filter(
      (row) =>
        row.company_name.toLowerCase().includes(normalizedSearch) ||
        row.customer_code.toLowerCase().includes(normalizedSearch)
    );
  }, [data?.companies, normalizedSearch]);

  const companyBreakdownRows = useMemo<CompanyBreakdownRow[]>(() => {
    const records = filteredRecords;
    if (!records.length) return [];

    const companyCodeMap = new Map(
      (data?.companies ?? []).map((item) => [item.company_name, item.customer_code])
    );

    const periodTotalCost = records.reduce(
      (acc, row) => acc + readAmount(row as unknown as Record<string, unknown>, ["total_cost"]),
      0
    );

    const map = new Map<string, CompanyBreakdownRow>();
    for (const row of records) {
      const r = row as unknown as Record<string, unknown>;
      const companyName = row.company_name;
      const customerCode =
        (typeof r.customer_code === "string" && r.customer_code) ||
        companyCodeMap.get(companyName) ||
        companyName;

      const invoiceNominal = readAmount(r, ["invoice_nominal"]);
      const subTotal = readAmount(r, ["sub_total"]);
      const vatAmount = readAmount(r, ["vat_amount", "vat_11"]);
      const pph23Amount = readAmount(r, ["pph23_amount", "pph_23"]);
      const othersCost = readAmount(r, ["others_cost", "others_only"]);
      const dipIataCost = readAmount(r, ["dip_iata_cost", "dip_iata"]);
      const totalCost = readAmount(r, ["total_cost"]);

      const existing = map.get(companyName);
      if (existing) {
        existing.job_count += 1;
        existing.invoice_nominal += invoiceNominal;
        existing.sub_total += subTotal;
        existing.vat_amount += vatAmount;
        existing.pph23_amount += pph23Amount;
        existing.others_cost += othersCost;
        existing.dip_iata_cost += dipIataCost;
        existing.total_cost += totalCost;
      } else {
        map.set(companyName, {
          customer_code: customerCode,
          company_name: companyName,
          job_count: 1,
          invoice_nominal: invoiceNominal,
          sub_total: subTotal,
          vat_amount: vatAmount,
          pph23_amount: pph23Amount,
          others_cost: othersCost,
          dip_iata_cost: dipIataCost,
          total_cost: totalCost,
          share_pct: 0,
        });
      }
    }

    return [...map.values()]
      .map((item) => ({
        ...item,
        share_pct:
          periodTotalCost > 0
            ? Number(((item.total_cost / periodTotalCost) * 100).toFixed(2))
            : 0,
      }))
      .sort((a, b) => a.customer_code.localeCompare(b.customer_code));
  }, [filteredRecords, data?.companies]);

  const detailRecords = useMemo(() => {
    if (!detail) return [];
    return filteredRecords.filter((row) => row.company_name === detail);
  }, [detail, filteredRecords]);

  function handleRefresh() {
    hasObservedFetchRef.current = false;
    setLoadingScope("refresh");
    setCompanyOptionsByRange({});

    setIsManualSpinning(true);
    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => setIsManualSpinning(false), 350);

    if (!filter.period) {
      filter.reload();
    }
    result.reload();
    setRefreshNonce((prev) => prev + 1);
  }

  function handleReset() {
    setCompany("ALL");
    setSearchQuery("");
    setCompanyDropdownSearch("");
    setDetail(null);
    setStartPeriod(prevMonthsStart);
    setEndPeriod(prevMonthsEnd);
    triggerFilterSkeleton();
  }

  const companyBreakdownColumns: ColumnDef<CompanyBreakdownRow>[] = [
    {
      label: isEn ? "Company" : "Perusahaan",
      cell: (row) => (
        <div>
          <p className="text-xs font-semibold text-blue-600">{row.customer_code}</p>
          <p className="font-medium text-slate-900">{row.company_name}</p>
        </div>
      ),
    },
    { label: isEn ? "Rows" : "Baris", cell: (row) => number(row.job_count), numeric: true },
    { label: isEn ? "Invoice Nominal" : "Nominal Faktur", cell: (row) => money(row.invoice_nominal), numeric: true },
    { label: isEn ? "Tax Base (DPP)" : "DPP", cell: (row) => money(row.sub_total), numeric: true },
    { label: isEn ? "VAT (11%)" : "PPN (11%)", cell: (row) => money(row.vat_amount), numeric: true },
    { label: isEn ? "WHT PPh 23" : "PPh 23", cell: (row) => money(row.pph23_amount), numeric: true },
    { label: isEn ? "Others Tax" : "Pajak Lainnya", cell: (row) => money(row.others_cost), numeric: true },
    { label: "DIP IATA", cell: (row) => money(row.dip_iata_cost), numeric: true },
    {
      label: isEn ? "Total Cost" : "Total Biaya",
      cell: (row) => <strong className="font-bold text-slate-900">{money(row.total_cost)}</strong>,
      numeric: true,
    },
    {
      label: isEn ? "Period Share" : "Porsi Periode",
      cell: (row) => `${number(row.share_pct)}%`,
      numeric: true,
    },
  ];

  const transactionColumns: ColumnDef<SalesRecord>[] = [
    { label: isEn ? "Row Ref" : "Ref Baris", cell: (row) => <span className="text-xs font-semibold text-slate-500">{row.job_number}</span> },
    { label: isEn ? "Company" : "Perusahaan", cell: (row) => <span className="font-medium text-slate-900">{row.company_name}</span> },
    {
      label: isEn ? "Invoice Nominal" : "Nominal Faktur",
      cell: (row) => money(readAmount(row as unknown as Record<string, unknown>, ["invoice_nominal"])),
      numeric: true,
    },
    { label: isEn ? "Tax Base (DPP)" : "DPP", cell: (row) => money(row.sub_total), numeric: true },
    { label: isEn ? "VAT (11%)" : "PPN (11%)", cell: (row) => money(row.vat_amount), numeric: true },
    { label: isEn ? "WHT PPh 23" : "PPh 23", cell: (row) => money(row.pph23_amount), numeric: true },
    { label: isEn ? "Others Tax" : "Pajak Lainnya", cell: (row) => money(row.others_cost), numeric: true },
    { label: "DIP IATA", cell: (row) => money(row.dip_iata_cost), numeric: true },
    { label: isEn ? "Total Cost" : "Total Biaya", cell: (row) => <strong className="font-bold text-slate-900">{money(row.total_cost)}</strong>, numeric: true },
  ];

  const aggregationColumns: ColumnDef<TaxSummary>[] = [
    {
      label: isEn ? "Company" : "Perusahaan",
      cell: (row) => (
        <div>
          <p className="text-xs font-semibold text-blue-600">{row.customer_code}</p>
          <p className="font-medium text-slate-900">{row.company_name}</p>
        </div>
      ),
    },
    { label: isEn ? "Rows" : "Baris", cell: (row) => number(row.job_count), numeric: true },
    { label: isEn ? "Tax Base (DPP)" : "DPP", cell: (row) => money(row.total_sub_total), numeric: true },
    { label: isEn ? "VAT (11%)" : "PPN (11%)", cell: (row) => money(row.total_vat_11), numeric: true },
    { label: isEn ? "WHT PPh 23" : "PPh 23", cell: (row) => money(row.total_pph_23), numeric: true },
    { label: isEn ? "Others Tax / DIP IATA" : "Pajak Lainnya / DIP IATA", cell: (row) => money(row.total_others), numeric: true },
    { label: isEn ? "Total Cost" : "Total Biaya", cell: (row) => <strong className="font-bold text-slate-900">{money(row.total_cost)}</strong>, numeric: true },
    {
      label: isEn ? "Details" : "Rincian",
      cell: (row) => (
        <button
          type="button"
          title={isEn ? "View details" : "Lihat rincian"}
          aria-label={isEn ? `View details for ${row.company_name}` : `Lihat rincian ${row.company_name}`}
          onClick={() => setDetail(row.company_name)}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-600"
        >
          <Eye className="size-4" />
        </button>
      ),
    },
  ];

  const kpiTotals = useMemo(() => {
    if (!data) {
      return { subTotal: 0, vat: 0, pph23: 0, others: 0, dipIata: 0, totalTaxPaid: 0 };
    }
    if (!normalizedSearch) {
      const totalsObj = data.totals as unknown as Record<string, unknown> | undefined;
      const vatTotal = amount(data.totals?.vat_amount);
      const vat11Extra = totalsObj
        ? readAmount(totalsObj, ["vat_1_1", "vat_1_1_amount"])
        : 0;
      const pph23Total = amount(data.totals?.pph23_amount);
      const othersTaxTotal = amount(data.totals?.others_cost);
      return {
        subTotal: amount(data.totals?.sub_total),
        vat: vatTotal + vat11Extra,
        pph23: pph23Total,
        others: othersTaxTotal,
        dipIata: amount(data.totals?.dip_iata_cost),
        totalTaxPaid: vatTotal + vat11Extra + pph23Total + othersTaxTotal,
      };
    }

    let subTotal = 0;
    let vat = 0;
    let pph23 = 0;
    let others = 0;
    let dipIata = 0;
    for (const row of filteredRecords) {
      const r = row as unknown as Record<string, unknown>;
      subTotal += readAmount(r, ["sub_total"]);
      vat += readAmount(r, ["vat_amount", "vat_11"]) + readAmount(r, ["vat_1_1", "vat_1_1_amount"]);
      pph23 += readAmount(r, ["pph23_amount", "pph_23"]);
      others += readAmount(r, ["others_cost", "others_only"]);
      dipIata += readAmount(r, ["dip_iata_cost", "dip_iata"]);
    }
    return {
      subTotal,
      vat,
      pph23,
      others,
      dipIata,
      totalTaxPaid: vat + pph23 + others,
    };
  }, [data, normalizedSearch, filteredRecords]);

  const kpiItems = [
    {
      label: t("salesOverview.taxBaseDpp", "Tax Base (DPP)"),
      value: money(kpiTotals.subTotal),
      detail: t("salesOverview.taxBaseDppDetail", "Tax calculation basis"),
      icon: <Calculator className="size-4" />,
    },
    {
      label: t("salesOverview.vat11", "VAT (11%)"),
      value: money(kpiTotals.vat),
      detail: t("salesOverview.vat11Detail", "Value-Added Tax"),
      icon: <Percent className="size-4" />,
    },
    {
      label: t("salesOverview.whtPph23", "WHT PPh 23 (2%)"),
      value: money(kpiTotals.pph23),
      detail: t("salesOverview.whtPph23Detail", "Withheld by Customer"),
      icon: <FileSpreadsheet className="size-4" />,
    },
    {
      label: t("salesOverview.otherTax", "Other Tax"),
      value: money(kpiTotals.others),
      detail: t("salesOverview.otherTaxDetail", "PPh 22 / PPh 26 / Other Taxes"),
      icon: <Landmark className="size-4" />,
    },
    {
      label: t("salesOverview.dipIata", "DIP IATA"),
      value: money(kpiTotals.dipIata),
      detail: t("salesOverview.dipIataDetail", "IATA Organization"),
      icon: <Plane className="size-4" />,
    },
    {
      label: t("salesOverview.totalTaxPaid", "Total Tax Paid"),
      value: money(kpiTotals.totalTaxPaid),
      detail: t("salesOverview.totalTaxPaidDetail", "VAT 11% + VAT 1.1% + WHT + Others Tax"),
      icon: <BadgeDollarSign className="size-4" />,
    },
  ];

  const activePeriodLabel =
    startPeriod === endPeriod
      ? formatShortYm(startPeriod, isEn)
      : `${formatShortYm(startPeriod, isEn)} – ${formatShortYm(endPeriod, isEn)}`;

  return (
    <>
      <Header pageName={t("nav.taxTracing", "Tax Component Tracing")} />
      <main className="min-h-screen min-w-0 overflow-x-clip bg-slate-50 p-3.5 font-sans text-slate-800 sm:p-6 lg:p-8">
        <div className="mx-auto w-full space-y-6">
          {showFullSkeleton ? (
            <TaxTracingSkeleton />
          ) : (
            <>
              <header className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-heading">
                    {t("nav.taxTracing", "Tax Component Tracing")}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    {isEn
                      ? "Track and verify Tax Base (DPP), VAT, WHT PPh 23, and other tax components per customer."
                      : "Lacak dan verifikasi DPP, PPN, PPh 23, serta komponen pajak lainnya per pelanggan."}
                    {activePeriodLabel ? ` (${activePeriodLabel})` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isFetchingData}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  <RefreshCw className={`size-3.5 ${isSpinning ? "animate-spin" : ""}`} />
                  {t("common.refresh", "Refresh")}
                </button>
              </header>

              {loadError && (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-4 py-6 text-center text-sm text-red-600">
                  <AlertCircle className="size-5" />
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span>{loadError}</span>
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="inline-flex cursor-pointer items-center gap-1 font-semibold underline hover:text-red-700"
                    >
                      <RotateCcw className="size-3.5" />
                      {t("common.retry", "Retry")}
                    </button>
                  </div>
                </div>
              )}

              {/* Filter Bar (tetap tampil normal saat filter diubah) */}
              <section className="rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm sm:p-4">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Company Dropdown */}
                  <div ref={companyDropdownRef} className="relative w-full sm:w-64">
                    <button
                      type="button"
                      onClick={() => setCompanyOpen((prev) => !prev)}
                      className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300"
                    >
                      <span className="truncate">
                        {company === "ALL"
                          ? isEn
                            ? "All Companies"
                            : "Semua Perusahaan"
                          : company}
                      </span>
                      <ChevronDown
                        className={`size-4 shrink-0 text-slate-400 transition-transform ${
                          companyOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {companyOpen && (
                      <div className="absolute left-0 z-30 mt-2 w-full min-w-[260px] rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                        <div className="relative mb-2">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={companyDropdownSearch}
                            onChange={(e) => setCompanyDropdownSearch(e.target.value)}
                            placeholder={isEn ? "Search company..." : "Cari perusahaan..."}
                            className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
                          />
                        </div>
                        <div className="max-h-[200px] overflow-y-auto divide-y divide-slate-50">
                          <button
                            type="button"
                            onClick={() => {
                              setCompany("ALL");
                              setCompanyOpen(false);
                              setDetail(null);
                              triggerFilterSkeleton();
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                              company === "ALL"
                                ? "bg-blue-50 text-blue-700"
                                : "text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <span>{isEn ? "All Companies" : "Semua Perusahaan"}</span>
                          </button>
                          {filteredDropdownCompanies.map((c) => (
                            <button
                              key={c.company_name}
                              type="button"
                              onClick={() => {
                                setCompany(c.company_name);
                                setCompanyOpen(false);
                                setDetail(null);
                                triggerFilterSkeleton();
                              }}
                              className={`flex w-full cursor-pointer flex-col rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                                company === c.company_name
                                  ? "bg-blue-50 text-blue-700"
                                  : "text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <span className="font-semibold truncate">{c.company_name}</span>
                              {c.customer_code && (
                                <span className="text-[11px] text-slate-400">{c.customer_code}</span>
                              )}
                            </button>
                          ))}
                          {filteredDropdownCompanies.length === 0 && (
                            <p className="px-2.5 py-3 text-center text-xs text-slate-400">
                              {isEn ? "No company found" : "Perusahaan tidak ditemukan"}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Period Filter */}
                  <TaxPeriodFilterBar
                    startPeriod={startPeriod}
                    endPeriod={endPeriod}
                    thisMonth={thisMonth}
                    isEn={isEn}
                    disabled={loadingScope === "refresh"}
                    onRangeChange={(nextStart, nextEnd) => {
                      setStartPeriod(nextStart);
                      setEndPeriod(nextEnd);
                      setDetail(null);
                      triggerFilterSkeleton();
                    }}
                  />

                  {/* Search Input */}
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={isEn ? "Search" : "Cari"}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3.5 text-sm text-slate-700 outline-none transition-colors placeholder:text-slate-400 focus:border-blue-500"
                    />
                  </div>

                  {/* Reset Button */}
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>{t("common.reset", "Reset")}</span>
                  </button>
                </div>
              </section>

              {/* Content Body (6 KPI tiles + 3 Tables) */}
              {showContentSkeleton ? (
                <TaxTracingContentSkeleton />
              ) : (
                <div className="space-y-6">
                  {/* KPI Metric Cards */}
                  <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {kpiItems.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-start justify-between rounded-xl border border-slate-100 bg-white p-5 shadow-sm"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800">{item.label}</p>
                          <p className="mt-0.5 text-xs text-slate-400">{item.detail}</p>
                          <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                            {item.value}
                          </p>
                        </div>
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                          {item.icon}
                        </span>
                      </div>
                    ))}
                  </section>

                  {/* Table 1: Breakdown per Company */}
                  <C1TableCard
                    title={isEn ? "Breakdown per Company" : "Rincian per Perusahaan"}
                    rows={companyBreakdownRows}
                    columns={companyBreakdownColumns}
                    rowKey={(row, idx) => `${row.customer_code}-${row.company_name}-${idx}`}
                    emptyLabel={
                      isEn ? "No company breakdown data found." : "Tidak ada data rincian perusahaan."
                    }
                  />

                  {/* Table 2: Transaction Tax Details */}
                  <C1TableCard
                    title={isEn ? "Transaction Tax Details" : "Detail Pajak Transaksi"}
                    rows={filteredRecords}
                    columns={transactionColumns}
                    rowKey={(row, idx) => `${row.job_number}-${row.company_name}-${idx}`}
                    emptyLabel={
                      isEn ? "No transaction records found." : "Tidak ada data transaksi pajak."
                    }
                  />

                  {/* Table 3: Company Tax Summary */}
                  <C1TableCard
                    title={isEn ? "Company Tax Summary" : "Ringkasan Pajak Perusahaan"}
                    rows={filteredCompanies}
                    columns={aggregationColumns}
                    rowKey={(row, idx) => `${row.customer_code}-${row.company_name}-${idx}`}
                    emptyLabel={
                      isEn ? "No company tax summary found." : "Tidak ada data ringkasan pajak perusahaan."
                    }
                  />
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Detail Modal */}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-heading">{detail}</h3>
                <p className="text-xs text-slate-500">
                  {detailRecords.length} {t("common.items", "items")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label={isEn ? "Close modal" : "Tutup"}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-auto">
              <table className="min-w-[720px] w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{isEn ? "Row Ref" : "Ref Baris"}</th>
                    <th className="px-4 py-3 text-right">{isEn ? "Tax Base (DPP)" : "DPP"}</th>
                    <th className="px-4 py-3 text-right">{isEn ? "VAT (11%)" : "PPN (11%)"}</th>
                    <th className="px-4 py-3 text-right">{isEn ? "WHT PPh 23" : "PPh 23"}</th>
                    <th className="px-4 py-3 text-right">{isEn ? "Others Tax" : "Pajak Lainnya"}</th>
                    <th className="px-4 py-3 text-right">DIP IATA</th>
                    <th className="px-4 py-3 text-right">{isEn ? "Total Cost" : "Total Biaya"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {detailRecords.map((row, idx) => (
                    <tr key={`${row.job_number}-${idx}`} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 text-xs font-semibold text-slate-600">{row.job_number}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(row.sub_total)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(row.vat_amount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(row.pph23_amount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(row.others_cost)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(row.dip_iata_cost)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                        {money(row.total_cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
