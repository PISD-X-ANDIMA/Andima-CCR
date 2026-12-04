"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export type CustomerCostBreakdownItem = {
  customer_name: string;
  customer_code: string | null;
  revenue: number;
  tax_base_dpp: number;
  vat_amount: number;
  pph23_amount: number;
  other_tax_amount: number;
  dip_iata_amount: number;
  total_cost: number;
  share_pct: number;
};

type Props = {
  items: CustomerCostBreakdownItem[];
  selectedCompany: string | null;
  onSelectCompany: (companyName: string | null) => void;
};

const CHART_COLORS = [
  "#087ebd",
  "#179c77",
  "#f59e0b",
  "#7c3aed",
  "#e45c79",
  "#0891b2",
  "#4f46e5",
  "#65a30d",
];

const money = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const pctFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function CustomerCostCharts({ items, selectedCompany, onSelectCompany }: Props) {
  const { t } = useLanguage();
  const [hovered, setHovered] = useState<string | null>(null);

  const activeRows = useMemo(() => {
    if (!selectedCompany) return items;
    return items.filter((row) => row.customer_name === selectedCompany);
  }, [items, selectedCompany]);

  const chartTotal = useMemo(
    () => activeRows.reduce((sum, row) => sum + Number(row.total_cost || 0), 0),
    [activeRows]
  );

  const positive = chartTotal > 0 && activeRows.every((row) => Number(row.total_cost || 0) >= 0);

  const slices = useMemo(() => {
    if (!activeRows.length || !positive) return [];
    let runningPct = 0;
    const segments = activeRows.map((row, index) => {
      const pct = Math.max(0, Number(row.share_pct || 0));
      const start = runningPct;
      runningPct = Math.min(100, runningPct + pct);
      return `${CHART_COLORS[index % CHART_COLORS.length]} ${start}% ${runningPct}%`;
    });
    if (runningPct < 100) {
      segments.push(`#e2e8f0 ${runningPct}% 100%`);
    }
    return segments;
  }, [activeRows, positive]);

  const maximum = useMemo(() => {
    if (!activeRows.length) return 1;
    return Math.max(1, ...activeRows.map((row) => Math.abs(Number(row.total_cost || 0))));
  }, [activeRows]);

  const focused = activeRows.find((row) => row.customer_name === hovered);

  return (
    <section
      aria-label={t("salesOverview.costComparisonSection", "Customer Cost Share and Comparison")}
      className="grid grid-cols-1 gap-5 xl:grid-cols-2"
    >
      {/* Left: Company Cost Share (%) Donut Chart */}
      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 font-heading">
            {t("salesOverview.companyCostShare", "Company Cost Share (%)")}
          </h2>
          {selectedCompany && (
            <button
              type="button"
              onClick={() => onSelectCompany(null)}
              className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 cursor-pointer"
            >
              <span className="max-w-[140px] truncate">{selectedCompany}</span>
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {activeRows.length === 0 ? (
          <p className="py-14 text-center text-sm text-slate-500">
            {t("salesOverview.noCostData", "No validated cost data available for this period.")}
          </p>
        ) : positive ? (
          <div className="flex flex-wrap items-center gap-6">
            <div
              role="img"
              aria-label={t(
                "salesOverview.costShareAria",
                "Company cost distribution; values available in the list beside the chart"
              )}
              className="mx-auto flex h-52 w-52 shrink-0 items-center justify-center rounded-full"
              style={{ background: `conic-gradient(${slices.join(",")})` }}
            >
              <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-white p-4 text-center shadow-inner">
                <span className="max-w-full truncate text-xs text-slate-500">
                  {focused?.customer_name || t("salesOverview.selectedTotal", "Selected Total")}
                </span>
                <strong className="mt-1 text-sm font-bold text-slate-800">
                  {money.format(focused?.total_cost ?? chartTotal)}
                </strong>
              </div>
            </div>

            <div className="max-h-60 min-w-44 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {activeRows.map((row, index) => {
                const isSelected = selectedCompany === row.customer_name;
                return (
                  <button
                    type="button"
                    key={row.customer_name}
                    onMouseEnter={() => setHovered(row.customer_name)}
                    onFocus={() => setHovered(row.customer_name)}
                    onMouseLeave={() => setHovered(null)}
                    onBlur={() => setHovered(null)}
                    onClick={() => onSelectCompany(isSelected ? null : row.customer_name)}
                    className={`flex w-full items-center gap-2 rounded-md p-1.5 text-left text-xs transition-colors hover:bg-sky-50 cursor-pointer ${
                      hovered === row.customer_name || isSelected ? "bg-sky-50 ring-1 ring-sky-300" : ""
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
                    />
                    <span className="flex-1 truncate font-medium text-slate-700">{row.customer_name}</span>
                    <strong className="shrink-0 text-slate-900">{pctFormatter.format(row.share_pct)}%</strong>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="py-12 text-center text-sm text-slate-500">
            {t(
              "salesOverview.positiveCostOnly",
              "Share chart is available for positive total costs without negative components."
            )}
          </p>
        )}

        <p className="mt-4 text-xs text-slate-400">
          {t(
            "salesOverview.costShareNote",
            "Percentages use the total of all companies in the period. Gray area represents companies outside the filter. Click a company name to filter."
          )}
        </p>
      </article>

      {/* Right: Cost Comparison per Customer Horizontal Bar Chart */}
      <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 font-heading">
            {t("salesOverview.costComparison", "Cost Comparison per Customer")}
          </h2>
          {activeRows.length > 0 && (
            <span className="text-xs font-medium text-slate-400">
              {activeRows.length} {t("salesOverview.customersCount", "customers")}
            </span>
          )}
        </div>

        {activeRows.length === 0 ? (
          <p className="py-14 text-center text-sm text-slate-500">
            {t("salesOverview.noCostData", "No validated cost data available for this period.")}
          </p>
        ) : (
          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {activeRows.map((row) => {
              const widthPct = Math.max(4, Math.round((Math.abs(row.total_cost) / maximum) * 100));
              const isSelected = selectedCompany === row.customer_name;
              return (
                <button
                  type="button"
                  key={row.customer_name}
                  onMouseEnter={() => setHovered(row.customer_name)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectCompany(isSelected ? null : row.customer_name)}
                  className={`block w-full rounded-lg p-1.5 text-left transition-colors hover:bg-slate-50 cursor-pointer ${
                    hovered === row.customer_name || isSelected ? "bg-sky-50/70 ring-1 ring-sky-200" : ""
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-semibold text-slate-700">{row.customer_name}</span>
                    <span className="shrink-0 font-bold text-slate-900">{money.format(row.total_cost)}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#087ebd] transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </article>
    </section>
  );
}
