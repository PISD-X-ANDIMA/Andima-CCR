"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  BadgeDollarSign,
  Calculator,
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
import { CustomDropdown, type DropdownItem } from "@/components/CustomDropdown";
import { Pagination } from "@/components/Pagination";
import {
  Skeleton,
  SkeletonMetricGrid,
  SkeletonPaginationBar,
  SkeletonTableRows,
} from "@/components/ui/Skeleton";
import {
  amount,
  money,
  number,
  query,
  useApi,
  useFilter,
  usePeriod,
  type CustomerData,
  type SalesRecord,
  type TaxData,
  type TaxSummary,
} from "@/lib/c2-client";
import { formatPeriodLabel } from "@/lib/c2-i18n";
import { useLanguage } from "@/lib/i18n/LanguageContext";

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
      <div className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-10 w-52 rounded-lg" />
          <Skeleton className="h-10 w-60 rounded-lg bg-slate-100" />
          <Skeleton className="h-10 flex-1 min-w-[200px] rounded-lg bg-slate-100" />
          <Skeleton className="h-10 w-28 rounded-lg bg-slate-100" />
        </div>
      </div>

      <SkeletonMetricGrid count={6} columnsClass="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" />

      {[1, 2].map((tbl) => (
        <div key={tbl} className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-4 w-16 bg-slate-100" />
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-[820px] w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {["w-8 mx-auto", "w-36", "w-14", "w-24", "w-24", "w-24", "w-24", "w-24"].map(
                    (w, i) => (
                      <th key={i} className="px-4 py-3">
                        <Skeleton className={`h-3 ${w}`} />
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <SkeletonTableRows
                  rows={5}
                  columns={8}
                  columnWidths={["w-8 mx-auto", "w-44", "w-12", "w-24", "w-24", "w-24", "w-24", "w-20"]}
                />
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-3">
            <SkeletonPaginationBar />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TaxTracingPage() {
  const { language, t } = useLanguage();
  const lang = language === "id" ? "id" : "en";
  const isEn = lang === "en";

  const filter = usePeriod("c1");
  const [company, setCompany] = useFilter("company");
  const [searchQuery, setSearchQuery] = useState("");
  const [detail, setDetail] = useState<string | null>(null);
  const [isManualSpinning, setIsManualSpinning] = useState(false);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  const options = useApi<CustomerData>(
    filter.period
      ? query("/api/v1/cost-analytics/customers", {
          period: filter.period,
          company: "ALL",
          source: "c1",
        })
      : null
  );

  const result = useApi<TaxData>(
    filter.period
      ? query("/api/v1/cost-tax/company-tracing", {
          period: filter.period,
          company,
          dest: "ALL",
          source: "c1",
        })
      : null
  );

  const data = result.data;
  const showSkeleton = (!filter.period && filter.loading) || result.loading;
  const isSpinning = showSkeleton || options.loading || isManualSpinning;
  const loadError = filter.error || result.error || options.error;

  const periodItems = useMemo<DropdownItem[]>(() => {
    const periodsList = [...new Set([filter.period, ...filter.periods].filter(Boolean))];
    return periodsList.map((p) => ({
      id: p,
      label: formatPeriodLabel(p, lang),
    }));
  }, [filter.period, filter.periods, lang]);

  const companyItems = useMemo<DropdownItem[]>(() => {
    const unique = [
      ...new Map((options.data?.companies ?? []).map((row) => [row.company_name, row])).values(),
    ];
    return [
      { id: "ALL", label: isEn ? "All Companies" : "Semua Perusahaan" },
      ...unique.map((row) => ({
        id: row.company_name,
        label: row.company_name,
        subLabel: row.customer_code,
      })),
    ];
  }, [options.data?.companies, isEn]);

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
  }, [filteredRecords, data?.companies, options.data?.records]);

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
          label: t("salesOverview.taxBaseDpp", "Tax Base (DPP)"),
          value: money(data.totals.sub_total),
          detail: t("salesOverview.taxBaseDppDetail", "Tax calculation basis"),
          icon: <Calculator className="size-4" />,
        },
        {
          label: t("salesOverview.vat11", "VAT (11%)"),
          value: money(vatTotal + vat1_1Total),
          detail: t("salesOverview.vat11Detail", "Value-Added Tax"),
          icon: <Percent className="size-4" />,
        },
        {
          label: t("salesOverview.whtPph23", "WHT PPh 23 (2%)"),
          value: money(pph23Total),
          detail: t("salesOverview.whtPph23Detail", "Withheld by Customer"),
          icon: <FileSpreadsheet className="size-4" />,
        },
        {
          label: t("salesOverview.otherTax", "Other Tax"),
          value: money(othersTaxTotal),
          detail: t("salesOverview.otherTaxDetail", "PPh 22 / PPh 26 / Other Taxes"),
          icon: <Landmark className="size-4" />,
        },
        {
          label: t("salesOverview.dipIata", "DIP IATA"),
          value: money(data.totals.dip_iata_cost),
          detail: t("salesOverview.dipIataDetail", "IATA Organization"),
          icon: <Plane className="size-4" />,
        },
        {
          label: t("salesOverview.totalTaxPaid", "Total Tax Paid"),
          value: money(totalTaxPaid),
          detail: t("salesOverview.totalTaxPaidDetail", "VAT 11% + VAT 1.1% + WHT + Others Tax"),
          icon: <BadgeDollarSign className="size-4" />,
        },
      ]
    : [];

  return (
    <>
      <Header pageName={t("nav.taxTracing", "Tax Component Tracing")} />
      <main className="min-h-screen min-w-0 overflow-x-clip bg-slate-50 p-3.5 font-sans text-slate-800 sm:p-6 lg:p-8">
        <div className="mx-auto w-full space-y-6">
          {/* Header: Matching Sales Overview, Upload Documents, Customer Analytics & Overdue Alert */}
          <header className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-heading">
                {t("nav.taxTracing", "Tax Component Tracing")}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                {isEn
                  ? "Track and verify Tax Base (DPP), VAT, WHT PPh 23, and other tax components per customer."
                  : "Lacak dan verifikasi DPP, PPN, PPh 23, dan komponen pajak lainnya per pelanggan."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isSpinning}
                className="inline-flex items-center gap-2 rounded-md bg-[#3B6FF5] px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={isSpinning ? "size-4 animate-spin" : "size-4"} />
                {t("common.refresh", "Refresh")}
              </button>
            </div>
          </header>

          {loadError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-center text-sm text-red-700">
              <AlertCircle className="mx-auto mb-2 size-5" />
              <span>{loadError}</span>
              <button
                type="button"
                onClick={handleRefresh}
                className="ml-2 inline-flex items-center gap-1 font-bold underline cursor-pointer"
              >
                <RefreshCw className="size-3" />
                {t("common.retry", "Retry")}
              </button>
            </div>
          )}

          {showSkeleton && !loadError ? (
            <TaxTracingSkeleton />
          ) : (
            <>
              {/* C1 Inline Filter Bar with CustomDropdown & Search */}
              <section
                aria-label={isEn ? "Filter controls" : "Kontrol penyaring"}
                className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
                  <div className="lg:col-span-3">
                    <CustomDropdown
                      id="tax-tracing-period-filter"
                      ariaLabel={isEn ? "Select period" : "Pilih periode"}
                      categoryTitle={isEn ? "Period" : "Periode"}
                      placeholder={isEn ? "Select Period" : "Pilih Periode"}
                      items={periodItems}
                      value={filter.period}
                      onChange={(item) => {
                        filter.setPeriod(String(item.id));
                        setDetail(null);
                      }}
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <CustomDropdown
                      id="tax-tracing-company-filter"
                      ariaLabel={isEn ? "Select company" : "Pilih perusahaan"}
                      categoryTitle={isEn ? "Company" : "Perusahaan"}
                      placeholder={isEn ? "All Companies" : "Semua Perusahaan"}
                      items={companyItems}
                      value={company}
                      onChange={(item) => {
                        setCompany(String(item.id));
                        setDetail(null);
                      }}
                    />
                  </div>
                  <div className="relative lg:col-span-4">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={isEn ? "Search company or code..." : "Cari perusahaan atau kode..."}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#3B6FF5] focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label={isEn ? "Clear search" : "Hapus pencarian"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="lg:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setCompany("ALL");
                        setSearchQuery("");
                        setDetail(null);
                      }}
                      className="inline-flex w-full lg:w-auto items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>{t("common.reset", "Reset")}</span>
                    </button>
                  </div>
                </div>
              </section>

              {!filter.period && !loadError && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
                  {isEn ? "No validated C1 monthly tax data available yet." : "Belum ada data pajak bulanan dari dokumen C1 tervalidasi."}
                </div>
              )}

              {!loadError && data && (
                <>
                  {/* 6 C1-styled KPI Cards */}
                  <section aria-label={isEn ? "Tax summary cards" : "Kartu ringkasan pajak"}>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {kpiItems.map((item) => (
                        <article
                          key={item.label}
                          className="flex min-w-0 min-h-32 flex-col justify-between rounded-xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-semibold text-slate-700 font-heading">
                                {item.label}
                              </h3>
                              <p className="mt-0.5 text-[12px] text-slate-400">{item.detail}</p>
                            </div>
                            <span className="shrink-0 rounded bg-blue-50 p-1.5 text-blue-600">
                              {item.icon}
                            </span>
                          </div>
                          <p className="mt-3 text-xl sm:text-2xl font-bold tracking-tight tabular-nums font-sans text-slate-900">
                            {item.value}
                          </p>
                        </article>
                      ))}
                    </div>
                  </section>

                  <C1TableCard
                    title={isEn ? "Breakdown per Company" : "Rincian per Perusahaan"}
                    rows={companyBreakdownRows}
                    columns={companyBreakdownColumns}
                    rowKey={(row) => row.customer_code}
                    emptyLabel={isEn ? "No company tax data for this filter." : "Tidak ada data pajak perusahaan untuk filter ini."}
                  />

                  <C1TableCard
                    title={
                      isEn
                        ? "Company Sales Report Transaction Details"
                        : "Rincian Transaksi Laporan Penjualan Perusahaan"
                    }
                    rows={filteredRecords}
                    columns={transactionColumns}
                    rowKey={(row, index) => row.record_id ?? `${row.job_number}-${index}`}
                    emptyLabel={isEn ? "No transaction records found." : "Tidak ada rincian transaksi."}
                  />

                  <C1TableCard
                    title={
                      isEn
                        ? "Tax Base, VAT, WHT PPh 23, Others Tax, and DIP IATA Aggregation per Company"
                        : "Agregasi DPP, Pajak, Pajak Lainnya, dan DIP IATA per Perusahaan"
                    }
                    rows={filteredCompanies}
                    columns={aggregationColumns}
                    rowKey={(row) => row.customer_code}
                    emptyLabel={isEn ? "No aggregated company rows found." : "Tidak ada data agregasi perusahaan."}
                  />
                </>
              )}
            </>
          )}
        </div>

        {/* Company Detail Modal (C1 Modal Styling) */}
        {detail && data && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tax-detail-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
            onClick={() => setDetail(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-6 py-4">
                <div>
                  <h2
                    id="tax-detail-modal-title"
                    className="text-xl font-bold text-slate-900 font-heading"
                  >
                    {isEn ? `Transaction Details — ${detail}` : `Rincian Transaksi — ${detail}`}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatPeriodLabel(filter.period, lang)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetail(null)}
                  aria-label={t("common.close", "Close")}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>
              <div className="overflow-y-auto p-6">
                <C1TableCard
                  title={isEn ? "Validated C1 Line Items" : "Baris Data C1 Tervalidasi"}
                  rows={data.records.filter((row) => row.company_name === detail)}
                  columns={transactionColumns}
                  rowKey={(row, index) => row.record_id ?? `${row.job_number}-${index}`}
                  emptyLabel={isEn ? "No records for this company." : "Tidak ada rincian untuk perusahaan ini."}
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
