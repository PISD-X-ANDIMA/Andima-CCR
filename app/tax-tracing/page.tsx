"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  Workspace,
  LoadState,
  Card,
  Modal,
  Notice,
  buttonClass,
  secondaryClass,
  fieldClass,
  type Column,
} from "@/components/c2-workspace";
import {
  amount,
  money,
  number,
  query,
  useApi,
  useFilter,
  usePeriod,
  type TaxData,
  type TaxSummary,
  type CustomerData,
  type SalesRecord,
} from "@/lib/c2-client";
import { formatPeriodLabel, useLang } from "@/lib/c2-i18n";

type SummaryBucket = {
  customer_code: string;
  company_name: string;
  job_count: number;
  total_sub_total: number;
  total_vat_11: number;
  total_pph_23: number;
  total_others: number;
  total_others_only: number;
  total_dip_iata: number;
  total_cost: number;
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

type FilterErrorMap = Partial<Record<"period" | "company" | "dest", "empty" | "invalid">>;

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

function getPageItems(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", total];
  }
  if (current >= total - 3) {
    return [1, "ellipsis", total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, "ellipsis", current - 1, current, current + 1, "ellipsis", total];
}

function PaginatedTable<T>({
  rows,
  columns,
  rowKey,
  isEn,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T, index: number) => string;
  isEn: boolean;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const visibleRows = rows.slice(startIndex, startIndex + pageSize);
  const pageItems = getPageItems(safePage, totalPages);

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-slate-200/80">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-[#f1f5f9] text-xs font-semibold text-slate-700">
              {columns.map((col) => (
                <th
                  key={col.label}
                  className={`whitespace-nowrap px-4 py-3 ${col.numeric ? "text-right" : "text-left"}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-sm text-slate-500">
                  {isEn ? "No matching records found." : "Tidak ada data yang sesuai."}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr
                  key={rowKey(row, startIndex + idx)}
                  className="transition-colors hover:bg-slate-50/80"
                >
                  {columns.map((col) => (
                    <td
                      key={col.label}
                      className={`px-4 py-3 text-slate-700 ${
                        col.numeric ? "whitespace-nowrap text-right tabular-nums" : ""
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

      {/* Bar Paginasi */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-slate-600">
            {isEn ? `Page ${safePage} of ${totalPages}` : `Halaman ${safePage} dari ${totalPages}`}
          </span>
          <label className="inline-flex items-center gap-2">
            <span>{isEn ? "per page" : "per halaman"}</span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              aria-label={isEn ? "Rows per page" : "Baris per halaman"}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-2xs focus:border-[#087ebd] focus:outline-none"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>

        <nav
          aria-label={isEn ? "Table pagination" : "Navigasi halaman tabel"}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 shadow-2xs"
        >
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label={isEn ? "Previous page" : "Halaman sebelumnya"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft size={14} />
          </button>

          {pageItems.map((item, idx) =>
            item === "ellipsis" ? (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => setPage(item)}
                aria-current={item === safePage ? "page" : undefined}
                className={`inline-flex h-7 min-w-[28px] cursor-pointer items-center justify-center rounded-full px-2 text-xs font-semibold transition-colors ${
                  item === safePage
                    ? "bg-[#087ebd] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {item}
              </button>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label={isEn ? "Next page" : "Halaman berikutnya"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight size={14} />
          </button>
        </nav>
      </div>
    </div>
  );
}

function TaxTracingFullSkeleton() {
  const { isEn } = useLang();
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={isEn ? "Loading tax component tracing" : "Memuat rekapitulasi pajak"}
      className="space-y-6 animate-[pulse_0.9s_ease-in-out_infinite]"
    >
      {/* Skeleton Kartu Filter */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
        <div className="mb-2.5 h-3.5 w-14 rounded bg-slate-200/80" />
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="h-9 w-32 rounded-lg bg-slate-200" />
          <div className="h-7 w-32 rounded-full bg-slate-200/80" />
          <div className="h-7 w-28 rounded-full bg-slate-200/80" />
          <div className="h-7 w-32 rounded-full bg-slate-200/80" />
          <div className="h-7 w-28 rounded-full bg-slate-200/70" />
        </div>
      </div>

      {/* Skeleton 6 Kartu KPI (3 kolom x 2 baris) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
          >
            <div className="h-3.5 w-36 rounded bg-slate-200/80" />
            <div className="mt-3 h-7 w-40 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-28 rounded bg-slate-200/70" />
          </div>
        ))}
      </div>

      {/* Skeleton 3 Tabel + Paginasi */}
      {[48, 72, 80].map((titleWidth, tableIdx) => (
        <div key={tableIdx} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div
            className="mb-4 h-5 max-w-full rounded bg-slate-200"
            style={{ width: `${titleWidth * 4}px` }}
          />
          <div className="overflow-hidden rounded-xl border border-slate-200/80">
            <div className="grid grid-cols-8 gap-4 bg-slate-50 px-4 py-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-3.5 rounded bg-slate-200" />
              ))}
            </div>
            <div className="divide-y divide-slate-100">
              {Array.from({ length: 3 }).map((_, rowIdx) => (
                <div key={rowIdx} className="grid grid-cols-8 items-center gap-4 px-4 py-3.5">
                  <div className="space-y-1.5">
                    <div className="h-3 w-16 rounded bg-slate-200/80" />
                    <div className="h-3.5 w-32 rounded bg-slate-200" />
                  </div>
                  {Array.from({ length: 7 }).map((__, colIdx) => (
                    <div key={colIdx} className="ml-auto h-3.5 w-20 rounded bg-slate-200/80" />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="h-7 w-40 rounded bg-slate-200/70" />
            <div className="h-8 w-44 rounded-full bg-slate-200/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ModalSearchField({
  label,
  value,
  allLabel,
  options,
  errorMessage,
  onChange,
  onClearError,
}: {
  label: string;
  value: string;
  allLabel: string;
  options: { value: string; label: string; badge?: string }[];
  errorMessage?: string;
  onChange: (next: string) => void;
  onClearError: () => void;
}) {
  const { isEn } = useLang();
  const inputId = useId();
  const errorId = useId();
  const fieldName = label.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "filter_field";
  const boxRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const hasError = Boolean(errorMessage);
  const isAllSelected = value.trim().toLowerCase() === allLabel.toLowerCase();
  const keyword = isAllSelected ? "" : value.trim().toLowerCase();
  const filtered = keyword
    ? options.filter(
        (item) =>
          item.label.toLowerCase().includes(keyword) ||
          (item.badge && item.badge.toLowerCase().includes(keyword))
      )
    : options;

  return (
    <div ref={boxRef} className="relative">
      <label
        htmlFor={inputId}
        className={`mb-1.5 block text-xs font-semibold ${hasError ? "text-red-600" : "text-slate-700"}`}
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <Search
          size={15}
          className={`pointer-events-none absolute left-3 ${hasError ? "text-red-400" : "text-slate-400"}`}
        />
        <input
          id={inputId}
          name={fieldName}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-invalid={hasError}
          aria-describedby={hasError ? errorId : undefined}
          placeholder={isEn ? "Search" : "Cari"}
          value={value}
          onFocus={() => {
            setOpen(true);
            onClearError();
          }}
          onChange={(event) => {
            onChange(event.target.value);
            onClearError();
            setOpen(true);
          }}
          className={`${fieldClass} h-[42px] pl-9 ${value ? "pr-9" : ""} ${
            hasError ? "border-red-400 bg-red-50/30 focus:outline-red-500" : ""
          }`}
        />
        {value && (
          <button
            type="button"
            aria-label={isEn ? `Clear ${label}` : `Hapus ${label}`}
            onClick={() => {
              onChange("");
              onClearError();
              setOpen(false);
            }}
            className="absolute right-2.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {errorMessage && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-red-600">
          {errorMessage}
        </p>
      )}

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          <button
            type="button"
            onClick={() => {
              onChange(allLabel);
              onClearError();
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-sm transition-colors hover:bg-sky-50 ${
              isAllSelected ? "bg-sky-50 font-semibold text-sky-700" : "text-slate-700"
            }`}
          >
            <span>{allLabel}</span>
            <span className="text-xs text-slate-400">{options.length}</span>
          </button>

          {filtered.map((item) => {
            const selected = value.toLowerCase() === item.value.toLowerCase();
            return (
              <button
                type="button"
                key={item.value}
                onClick={() => {
                  onChange(item.value);
                  onClearError();
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm transition-colors hover:bg-sky-50 ${
                  selected ? "bg-sky-50 font-semibold text-sky-700" : "text-slate-700"
                }`}
              >
                <span className="truncate">{item.label}</span>
                {item.badge && (
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {filtered.length === 0 && (
            <p className="px-3.5 py-2.5 text-center text-xs text-slate-500">
              {isEn ? "No matching options found." : "Pilihan tidak ditemukan."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function TaxTracingPage() {
  const { lang, isEn } = useLang();
  const filter = usePeriod();
  const [company, setCompany] = useFilter("company");
  const [dest, setDest] = useFilter("dest");
  const [detail, setDetail] = useState<string | null>(null);

  const [filterOpen, setFilterOpen] = useState(false);
  const [draftPeriod, setDraftPeriod] = useState("");
  const [draftCompany, setDraftCompany] = useState("");
  const [draftDest, setDraftDest] = useState("");
  const [filterErrors, setFilterErrors] = useState<FilterErrorMap>({});

  const [isManualSpinning, setIsManualSpinning] = useState(false);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  const allCompaniesLabel = isEn ? "All companies" : "Semua perusahaan";
  const allDestsLabel = isEn ? "All destinations" : "Semua destinasi";

  const activeOptionsPeriod = filterOpen && draftPeriod ? draftPeriod : filter.period;

  const options = useApi<CustomerData>(
    activeOptionsPeriod
      ? query("/api/v1/cost-analytics/customers", {
          period: activeOptionsPeriod,
          company: "ALL",
        })
      : null
  );

  const result = useApi<TaxData>(
    filter.period
      ? query("/api/v1/cost-tax/company-tracing", {
          period: filter.period,
          company,
          dest: "ALL",
        })
      : null
  );

  const data = useMemo<TaxData | undefined>(() => {
    const rawData = result.data;
    if (!rawData) return undefined;
    if (dest === "ALL") return rawData;

    const targetDest = dest.trim().toLowerCase();
    const filteredRecords = (rawData.records ?? []).filter(
      (row) => (row.dest ?? "").trim().toLowerCase() === targetDest
    );

    const companyCodeMap = new Map(
      (rawData.companies ?? []).map((item) => [item.company_name, item.customer_code])
    );

    const summaryMap = new Map<string, SummaryBucket>();

    for (const row of filteredRecords) {
      const r = row as unknown as Record<string, unknown>;
      const companyName = row.company_name;
      const customerCode =
        (typeof r.customer_code === "string" && r.customer_code) ||
        companyCodeMap.get(companyName) ||
        companyName;

      const subTotal = readAmount(r, ["sub_total", "total_sub_total", "dpp"]);
      const vat11 = readAmount(r, ["vat_11", "vat_amount", "total_vat_11", "vat", "ppn"]);
      const pph23 = readAmount(r, ["pph_23", "pph23_amount", "total_pph_23", "pph23"]);
      const othersOnly = readAmount(r, ["others_only", "others_cost", "total_others_only", "others"]);
      const dipIata = readAmount(r, ["dip_iata", "dip_iata_cost", "total_dip_iata"]);
      const totalOthers = readAmount(r, ["total_others", "others"]) || othersOnly + dipIata;
      const totalCost = readAmount(r, ["total_cost", "total"]);

      const existing = summaryMap.get(companyName);
      if (existing) {
        existing.job_count += 1;
        existing.total_sub_total += subTotal;
        existing.total_vat_11 += vat11;
        existing.total_pph_23 += pph23;
        existing.total_others += totalOthers;
        existing.total_others_only += othersOnly;
        existing.total_dip_iata += dipIata;
        existing.total_cost += totalCost;
      } else {
        summaryMap.set(companyName, {
          customer_code: customerCode,
          company_name: companyName,
          job_count: 1,
          total_sub_total: subTotal,
          total_vat_11: vat11,
          total_pph_23: pph23,
          total_others: totalOthers,
          total_others_only: othersOnly,
          total_dip_iata: dipIata,
          total_cost: totalCost,
        });
      }
    }

    const filteredCompanies = [...summaryMap.values()];
    const filteredTotals = filteredCompanies.reduce(
      (acc, item) => ({
        sub_total: acc.sub_total + item.total_sub_total,
        vat_amount: acc.vat_amount + item.total_vat_11,
        pph23_amount: acc.pph23_amount + item.total_pph_23,
        others_cost: acc.others_cost + item.total_others_only,
        dip_iata_cost: acc.dip_iata_cost + item.total_dip_iata,
        total_cost: acc.total_cost + item.total_cost,
      }),
      {
        sub_total: 0,
        vat_amount: 0,
        pph23_amount: 0,
        others_cost: 0,
        dip_iata_cost: 0,
        total_cost: 0,
      }
    );

    return {
      ...rawData,
      records: filteredRecords,
      companies: filteredCompanies,
      totals: {
        ...rawData.totals,
        ...filteredTotals,
      },
    };
  }, [result.data, dest]);

  // Skeleton hanya menunggu period saat awal (belum ada period) atau saat query utama berjalan
  const showSkeleton = (!filter.period && filter.loading) || result.loading;
  const isSpinning = showSkeleton || options.loading || isManualSpinning;
  const loadError = filter.error || result.error || options.error;

  const companyBreakdownRows = useMemo<CompanyBreakdownRow[]>(() => {
    const records = data?.records ?? [];
    if (!records.length) return [];

    const companyCodeMap = new Map(
      (data?.companies ?? []).map((item) => [item.company_name, item.customer_code])
    );

    const periodTotalCost =
      (options.data?.records ?? []).reduce(
        (acc, row) => acc + readAmount(row as unknown as Record<string, unknown>, ["total_cost"]),
        0
      ) ||
      records.reduce(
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
  }, [data?.records, data?.companies, options.data?.records]);

  const periodOptions = useMemo(
    () => [...new Set([filter.period, ...filter.periods].filter(Boolean))],
    [filter.period, filter.periods]
  );

  const companyOptions = useMemo(
    () =>
      [...new Map((options.data?.companies ?? []).map((row) => [row.company_name, row])).values()].map((row) => ({
        value: row.company_name,
        label: row.company_name,
        badge: row.customer_code,
      })),
    [options.data?.companies]
  );

  const destOptions = useMemo(() => {
    const records = options.data?.records ?? [];
    const companyInput = draftCompany.trim().toLowerCase();
    const isAllCompany =
      !companyInput ||
      companyInput === "all" ||
      companyInput === allCompaniesLabel.toLowerCase();

    const matchedCompanyNames = !isAllCompany
      ? new Set(
          companyOptions
            .filter(
              (item) =>
                item.value.toLowerCase().includes(companyInput) ||
                (item.badge && item.badge.toLowerCase().includes(companyInput))
            )
            .map((item) => item.value.toLowerCase())
        )
      : null;

    const matchedRecords = matchedCompanyNames
      ? records.filter((row) => matchedCompanyNames.has(row.company_name.toLowerCase()))
      : records;

    return [...new Set(matchedRecords.map((row) => row.dest))]
      .filter(Boolean)
      .map((value) => ({ value, label: value }));
  }, [options.data?.records, companyOptions, draftCompany, allCompaniesLabel]);

  function openFilterModal() {
    setDraftPeriod(filter.period);
    setDraftCompany(company === "ALL" ? "" : company);
    setDraftDest(dest === "ALL" ? "" : dest);
    setFilterErrors({});
    setFilterOpen(true);
  }

  function clearFieldError(key: "period" | "company" | "dest") {
    setFilterErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function getFieldErrorMessage(key: "period" | "company" | "dest"): string | undefined {
    const err = filterErrors[key];
    if (!err) return undefined;
    if (key === "period") {
      return isEn ? "Please select a period." : "Mohon pilih periode terlebih dahulu.";
    }
    if (key === "company") {
      return err === "empty"
        ? isEn
          ? "Please select a company."
          : "Mohon pilih perusahaan terlebih dahulu."
        : isEn
        ? "Company not found. Please select from the list."
        : "Perusahaan tidak ditemukan. Pilih dari daftar.";
    }
    return err === "empty"
      ? isEn
        ? "Please select a city or destination."
        : "Mohon pilih kota atau destinasi terlebih dahulu."
      : isEn
      ? "Destination not found. Please select from the list."
      : "Destinasi tidak ditemukan. Pilih dari daftar.";
  }

  function applyFilter() {
    const nextErrors: FilterErrorMap = {};

    if (!draftPeriod.trim()) {
      nextErrors.period = "empty";
    }

    let resolvedCompany = "ALL";
    const companyInput = draftCompany.trim().toLowerCase();
    if (!companyInput) {
      nextErrors.company = "empty";
    } else if (companyInput === "all" || companyInput === allCompaniesLabel.toLowerCase()) {
      resolvedCompany = "ALL";
    } else {
      const exact = companyOptions.find(
        (item) =>
          item.value.toLowerCase() === companyInput ||
          (item.badge && item.badge.toLowerCase() === companyInput)
      );
      const partial =
        exact ??
        companyOptions.find(
          (item) =>
            item.value.toLowerCase().includes(companyInput) ||
            (item.badge && item.badge.toLowerCase().includes(companyInput))
        );
      if (partial) {
        resolvedCompany = partial.value;
      } else {
        nextErrors.company = "invalid";
      }
    }

    let resolvedDest = "ALL";
    const destInput = draftDest.trim().toLowerCase();
    if (!destInput) {
      nextErrors.dest = "empty";
    } else if (destInput === "all" || destInput === allDestsLabel.toLowerCase()) {
      resolvedDest = "ALL";
    } else {
      const exact = destOptions.find((item) => item.value.toLowerCase() === destInput);
      const partial = exact ?? destOptions.find((item) => item.value.toLowerCase().includes(destInput));
      if (partial) {
        resolvedDest = partial.value;
      } else {
        nextErrors.dest = "invalid";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFilterErrors(nextErrors);
      return;
    }

    filter.setPeriod(draftPeriod);
    setCompany(resolvedCompany);
    setDest(resolvedDest);
    setDetail(null);
    setFilterErrors({});
    setFilterOpen(false);
  }

  function handleRefresh() {
    setIsManualSpinning(true);
    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => setIsManualSpinning(false), 350);

    if (!filter.period) {
      filter.reload();
    }
    result.reload();
    options.reload();
  }

  const companyBreakdownColumns: Column<CompanyBreakdownRow>[] = [
    {
      label: isEn ? "Company" : "Perusahaan",
      cell: (row) => (
        <>
          <p className="text-xs font-semibold text-sky-700">{row.customer_code}</p>
          <span className="font-medium text-slate-800">{row.company_name}</span>
        </>
      ),
    },
    { label: isEn ? "Job" : "Pekerjaan", cell: (row) => number(row.job_count), numeric: true },
    { label: isEn ? "Invoice Nominal" : "Nominal Faktur", cell: (row) => money(row.invoice_nominal), numeric: true },
    { label: isEn ? "Sub Total" : "DPP", cell: (row) => money(row.sub_total), numeric: true },
    { label: isEn ? "VAT (11% + 1.1%)" : "PPN (11% + 1,1%)", cell: (row) => money(row.vat_amount), numeric: true },
    { label: isEn ? "WHT PPh 23" : "PPh 23", cell: (row) => money(row.pph23_amount), numeric: true },
    { label: isEn ? "Others Tax" : "Pajak Lainnya", cell: (row) => money(row.others_cost), numeric: true },
    { label: "DIP IATA", cell: (row) => money(row.dip_iata_cost), numeric: true },
    {
      label: isEn ? "Total Cost" : "Total Biaya",
      cell: (row) => <strong>{money(row.total_cost)}</strong>,
      numeric: true,
    },
    {
      label: isEn ? "Period Share" : "Porsi Periode",
      cell: (row) => `${number(row.share_pct)}%`,
      numeric: true,
    },
  ];

  const transactionColumns: Column<SalesRecord>[] = [
    { label: isEn ? "Job Number" : "Nomor Pekerjaan", cell: (row) => row.job_number },
    { label: isEn ? "Company" : "Perusahaan", cell: (row) => row.company_name },
    { label: isEn ? "MAWB No." : "No. MAWB", cell: (row) => row.mawb_no },
    { label: "CW", cell: (row) => number(row.cw), numeric: true },
    { label: isEn ? "Destination" : "Destinasi", cell: (row) => row.dest },
    {
      label: isEn ? "Invoice Nominal" : "Nominal Faktur",
      cell: (row) => money(readAmount(row as unknown as Record<string, unknown>, ["invoice_nominal"])),
      numeric: true,
    },
    { label: isEn ? "Sub Total" : "DPP", cell: (row) => money(row.sub_total), numeric: true },
    { label: isEn ? "VAT (11% + 1.1%)" : "PPN (11% + 1,1%)", cell: (row) => money(row.vat_amount), numeric: true },
    { label: isEn ? "Cost PPh 23" : "Biaya PPh 23", cell: (row) => money(row.pph23_amount), numeric: true },
    { label: isEn ? "Others Tax" : "Pajak Lainnya", cell: (row) => money(row.others_cost), numeric: true },
    { label: "DIP IATA", cell: (row) => money(row.dip_iata_cost), numeric: true },
    { label: isEn ? "Total Cost" : "Total Biaya", cell: (row) => <strong>{money(row.total_cost)}</strong>, numeric: true },
  ];

  const aggregationColumns: Column<TaxSummary>[] = [
    {
      label: isEn ? "Company" : "Perusahaan",
      cell: (row) => (
        <>
          <p className="text-xs font-semibold text-sky-700">{row.customer_code}</p>
          <span className="font-medium text-slate-800">{row.company_name}</span>
        </>
      ),
    },
    { label: isEn ? "Job" : "Pekerjaan", cell: (row) => number(row.job_count), numeric: true },
    { label: isEn ? "Sub Total" : "DPP", cell: (row) => money(row.total_sub_total), numeric: true },
    { label: isEn ? "VAT (11% + 1.1%)" : "PPN (11% + 1,1%)", cell: (row) => money(row.total_vat_11), numeric: true },
    { label: isEn ? "Cost PPh 23" : "Biaya PPh 23", cell: (row) => money(row.total_pph_23), numeric: true },
    { label: isEn ? "Others Tax / DIP IATA" : "Pajak Lainnya / DIP IATA", cell: (row) => money(row.total_others), numeric: true },
    { label: isEn ? "Total Cost" : "Total Biaya", cell: (row) => <strong>{money(row.total_cost)}</strong>, numeric: true },
    {
      label: isEn ? "Details" : "Rincian",
      cell: (row) => (
        <button
          type="button"
          title={isEn ? "View details" : "Lihat rincian"}
          aria-label={isEn ? `View details for ${row.company_name}` : `Lihat rincian ${row.company_name}`}
          onClick={() => setDetail(row.company_name)}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-sky-50 hover:text-sky-700"
        >
          <Eye size={16} />
        </button>
      ),
    },
  ];

  const vatTotal = data ? amount(data.totals.vat_amount) : 0;
  const vat1_1Total = data
    ? readAmount(data.totals as unknown as Record<string, unknown>, ["vat_1_1", "vat_1_1_amount"])
    : 0;
  const pph23Total = data ? amount(data.totals.pph23_amount) : 0;
  const othersTaxTotal = data ? amount(data.totals.others_cost) : 0;
  const totalTaxPaid = vatTotal + vat1_1Total + pph23Total + othersTaxTotal;

  const kpiItems = data
    ? [
        {
          label: isEn ? "Tax Base (DPP)" : "DPP (Dasar Pengenaan Pajak)",
          value: money(data.totals.sub_total),
          detail: isEn ? "Tax calculation basis" : "Basis perhitungan pajak",
        },
        {
          label: isEn ? "VAT (11% + 1.1%)" : "PPN (11% + 1,1%)",
          value: money(vatTotal + vat1_1Total),
          detail: isEn ? "Value-Added Tax" : "Pajak Pertambahan Nilai",
        },
        {
          label: isEn ? "WHT PPh 23 (2%)" : "PPh 23 (2%)",
          value: money(pph23Total),
          detail: isEn ? "Withheld by customer" : "Dipungut oleh pelanggan",
        },
        {
          label: isEn ? "Others Tax" : "Pajak Lainnya",
          value: money(othersTaxTotal),
          detail: isEn ? "PPh 22 / PPh 26 / other taxes" : "PPh 22 / PPh 26 / pajak lainnya",
        },
        {
          label: "DIP IATA",
          value: money(data.totals.dip_iata_cost),
          detail: isEn ? "IATA organization fees" : "Biaya organisasi IATA",
        },
        {
          label: isEn ? "Total Tax Paid" : "Total Pajak Dibayar",
          value: money(totalTaxPaid),
          detail: isEn
            ? "VAT 11% + VAT 1.1% + WHT + Others Tax"
            : "PPN 11% + PPN 1,1% + PPh 23 + Pajak Lainnya",
        },
      ]
    : [];

  const periodError = getFieldErrorMessage("period");

  return (
    <Workspace title="" description="">
      {/* Header: Judul + Tombol Refresh sejajar kanan atas (tidak ikut skeleton) */}
      <div className="-mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-[32px]">
            {isEn ? "Tax Component Tracing" : "Rekapitulasi Pajak"}
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-600">
            {isEn
              ? "Preview and verification of transaction evidence"
              : "Pratinjau dan verifikasi bukti transaksi"}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isSpinning}
          aria-label={isEn ? "Refresh data" : "Muat ulang data"}
          className="mt-0.5 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] disabled:cursor-wait disabled:opacity-80"
        >
          <RefreshCw size={14} className={isSpinning ? "animate-spin text-[#087ebd]" : ""} />
          <span>{isEn ? "Refresh" : "Muat Ulang"}</span>
        </button>
      </div>

      {loadError && <LoadState loading={false} error={loadError} onRetry={result.reload} />}

      {showSkeleton && !loadError ? (
        <TaxTracingFullSkeleton />
      ) : (
        <>
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <p className="mb-2.5 text-xs font-semibold text-slate-500">
              {isEn ? "Filter" : "Penyaring"}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={openFilterModal} className={buttonClass}>
                <SlidersHorizontal size={15} />
                {isEn ? "Apply Filter" : "Terapkan Filter"}
              </button>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                {filter.period && (
                  <span className="rounded-full bg-[#e9f1f8] px-3.5 py-1.5 font-medium text-slate-700">
                    {isEn ? "Period" : "Periode"}:{" "}
                    <strong className="text-slate-900">{formatPeriodLabel(filter.period, lang)}</strong>
                  </span>
                )}
                <span className="rounded-full bg-[#e9f1f8] px-3.5 py-1.5 font-medium text-slate-700">
                  {isEn ? "Company" : "Perusahaan"}:{" "}
                  <strong className="text-slate-900">
                    {company === "ALL" ? (isEn ? "All" : "Semua") : company}
                  </strong>
                </span>
                <span className="rounded-full bg-[#e9f1f8] px-3.5 py-1.5 font-medium text-slate-700">
                  {isEn ? "Destination" : "Destinasi"}:{" "}
                  <strong className="text-slate-900">
                    {dest === "ALL" ? (isEn ? "All" : "Semua") : dest}
                  </strong>
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setCompany("ALL");
                    setDest("ALL");
                    setDetail(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98]"
                >
                  <RotateCcw size={13} />
                  <span>Reset Filter</span>
                </button>
              </div>
            </div>
          </div>

          {!filter.period && !loadError && (
            <Notice>{isEn ? "No monthly tax data available yet." : "Belum ada data pajak bulanan."}</Notice>
          )}

          {!loadError && data && (
            <>
              {/* 6 Kartu KPI (3 kolom x 2 baris) */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {kpiItems.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_4px_14px_rgba(15,23,42,0.08)]"
                  >
                    <p className="text-xs font-medium text-slate-500">{item.label}</p>
                    <p className="mt-2 text-xl font-bold tracking-tight text-[#102846] sm:text-2xl">
                      {item.value}
                    </p>
                    <p className="mt-1.5 text-[12px] text-slate-400">{item.detail}</p>
                  </div>
                ))}
              </div>

              {/* Tabel 1: Rincian per Perusahaan */}
              <Card title={isEn ? "Breakdown per Company" : "Rincian per Perusahaan"}>
                <PaginatedTable
                  rows={companyBreakdownRows}
                  columns={companyBreakdownColumns}
                  rowKey={(row) => row.customer_code}
                  isEn={isEn}
                />
              </Card>

              {/* Tabel 2: Rincian Transaksi Laporan Penjualan Perusahaan */}
              <Card
                title={
                  isEn
                    ? "Company Sales Report Transaction Details"
                    : "Rincian Transaksi Laporan Penjualan Perusahaan"
                }
              >
                <PaginatedTable
                  rows={data.records}
                  columns={transactionColumns}
                  rowKey={(row, index) => row.record_id ?? `${row.job_number}-${index}`}
                  isEn={isEn}
                />
              </Card>

              {/* Tabel 3: Agregasi DPP, Pajak, Pajak Lainnya, dan DIP IATA per Perusahaan */}
              <Card
                title={
                  isEn
                    ? "Tax Base, VAT, WHT PPh 23, Others Tax, and DIP IATA Aggregation per Company"
                    : "Agregasi DPP, Pajak, Pajak Lainnya, dan DIP IATA per Perusahaan"
                }
              >
                <PaginatedTable
                  rows={data.companies}
                  columns={aggregationColumns}
                  rowKey={(row) => row.customer_code}
                  isEn={isEn}
                />
              </Card>
            </>
          )}
        </>
      )}

      {filterOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={() => setFilterOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="tax-filter-title"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              applyFilter();
            }}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-[#087ebd]">
                  <SlidersHorizontal size={18} />
                </div>
                <h2 id="tax-filter-title" className="text-base font-bold text-[#102846]">
                  {isEn ? "Apply Filter" : "Terapkan Filter"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label={isEn ? "Close" : "Tutup"}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="modal-filter-period"
                  className={`mb-1.5 block text-xs font-semibold ${
                    periodError ? "text-red-600" : "text-slate-700"
                  }`}
                >
                  {isEn ? "Period" : "Periode"}
                </label>
                <select
                  id="modal-filter-period"
                  name="period"
                  aria-invalid={Boolean(periodError)}
                  value={draftPeriod}
                  onChange={(event) => {
                    setDraftPeriod(event.target.value);
                    setDraftCompany("");
                    setDraftDest("");
                    clearFieldError("period");
                  }}
                  className={`${fieldClass} h-[42px] ${
                    periodError ? "border-red-400 bg-red-50/30 focus:outline-red-500" : ""
                  }`}
                >
                  <option value="">{isEn ? "Select period" : "Pilih periode"}</option>
                  {periodOptions.map((value) => (
                    <option key={value} value={value}>
                      {formatPeriodLabel(value, lang)}
                    </option>
                  ))}
                </select>
                {periodError && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                    {periodError}
                  </p>
                )}
              </div>

              <ModalSearchField
                label={isEn ? "Company" : "Perusahaan"}
                value={draftCompany}
                allLabel={allCompaniesLabel}
                options={companyOptions}
                errorMessage={getFieldErrorMessage("company")}
                onChange={(next) => {
                  setDraftCompany(next);
                  setDraftDest("");
                }}
                onClearError={() => clearFieldError("company")}
              />

              <ModalSearchField
                label={isEn ? "City / Destination" : "Kota / Destinasi"}
                value={draftDest}
                allLabel={allDestsLabel}
                options={destOptions}
                errorMessage={getFieldErrorMessage("dest")}
                onChange={setDraftDest}
                onClearError={() => clearFieldError("dest")}
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className={secondaryClass}
              >
                {isEn ? "Cancel" : "Batal"}
              </button>
              <button type="submit" className={buttonClass}>
                {isEn ? "Apply" : "Terapkan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {detail && data && (
        <Modal
          title={`${detail} · ${formatPeriodLabel(filter.period, lang)} · ${
            dest === "ALL" ? allDestsLabel : dest
          }`}
          onClose={() => setDetail(null)}
        >
          <PaginatedTable
            rows={data.records.filter((row) => row.company_name === detail)}
            columns={transactionColumns}
            rowKey={(row, index) => row.record_id ?? `${row.job_number}-${index}`}
            isEn={isEn}
          />
        </Modal>
      )}
    </Workspace>
  );
}