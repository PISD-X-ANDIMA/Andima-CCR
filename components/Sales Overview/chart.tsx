"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  AreaChart as RechartsAreaChart,
} from "recharts";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { MacroPoint } from "./SalesOverview";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export type Metric = "revenue" | "cost" | "total_outstanding";

const chartConfig: Record<Metric, { color: string; fill: string }> = {
  revenue: { color: "#2563eb", fill: "#60a5fa" },
  cost: { color: "#d97706", fill: "#fbbf24" },
  total_outstanding: { color: "#0f766e", fill: "#2dd4bf" },
};

const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const monthNamesEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthNamesId = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function periodParts(period: string) {
  const [year, month] = period.split("-").map(Number);
  return { year: year || 2026, month: month || 1 };
}

function monthLabel(period: string, isIndonesian = false) {
  const { year, month } = periodParts(period);
  const names = isIndonesian ? monthNamesId : monthNamesEn;
  return `${names[(month || 1) - 1]} ${year}`;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

function getMetricLabel(metric: Metric, t: (key: string, fallback?: string) => string) {
  if (metric === "revenue") return t("salesOverview.revenue", "Revenue");
  if (metric === "cost") return t("salesOverview.cost", "Cost");
  return t("common.outstanding", "Outstanding");
}

function MacroTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ dataKey?: string | number; value?: number | string; color?: string; name?: string }>;
  label?: string;
}) {
  const { t, language } = useLanguage();
  const isId = language === "id";
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[160px] max-w-[calc(100vw-2.5rem)] rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="mb-1.5 font-semibold text-slate-900">{label ? monthLabel(label, isId) : t("common.period", "Period")}</p>
      {payload.map((entry, index) => {
        const key = String(entry.dataKey ?? entry.name ?? "metric") as Metric;
        const config = chartConfig[key] ?? { color: entry.color ?? "#64748b" };
        const labelText = key in chartConfig ? getMetricLabel(key, t) : String(entry.name ?? key);
        return (
          <div key={`${key}-${index}`} className="flex items-center gap-2 py-1">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: config.color }} />
            <span className="truncate text-slate-500">{labelText}</span>
            <span className="ml-auto shrink-0 pl-2 font-mono font-medium text-slate-900">{money.format(Number(entry.value ?? 0))}</span>
          </div>
        );
      })}
    </div>
  );
}

function ChartLegend({ metrics }: { metrics: Metric[] }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-semibold text-slate-500">
      {metrics.map((metric) => (
        <span key={metric} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ backgroundColor: chartConfig[metric].color }} />
          {getMetricLabel(metric, t)}
        </span>
      ))}
    </div>
  );
}

export function ChartAreaStacked({
  title,
  series,
  metrics,
  startPeriod,
  endPeriod,
  loading,
  error,
}: {
  title: string;
  series: MacroPoint[];
  metrics: Metric[];
  startPeriod: string;
  endPeriod: string;
  loading: boolean;
  error: string | null;
}) {
  const { t, language } = useLanguage();
  const isId = language === "id";
  const compactMoney = useMemo(
    () => new Intl.NumberFormat(language === "id" ? "id-ID" : "en-US", { notation: "compact", maximumFractionDigits: 1 }),
    [language]
  );
  const reduceMotion = useReducedMotion();
  const ordered = [...series].sort((a, b) => a.period_month.localeCompare(b.period_month));
  const maximum = Math.max(0, ...ordered.flatMap((point) => metrics.map((metric) => point[metric])));
  const yMaximum = maximum > 0 ? maximum * 1.18 : 1;
  const trendMetric = metrics.includes("revenue") ? "revenue" : metrics[0];
  const latest = ordered.at(-1);
  const previous = ordered.at(-2);
  const change = latest && previous && previous[trendMetric] !== 0
    ? ((latest[trendMetric] - previous[trendMetric]) / previous[trendMetric]) * 100
    : null;
  const Trend = change !== null && change < 0 ? TrendingDown : TrendingUp;
  const chartId = `sales-chart-${metrics.join("-")}`;

  return (
    <Card className="min-w-0 overflow-hidden rounded-xl border-slate-200 bg-white py-4 sm:py-6 shadow-sm">
      <CardHeader className="gap-2.5 sm:gap-3 border-b border-slate-100 bg-white px-4 sm:px-6 pb-4">
        {loading ? (
          <div className="space-y-3" aria-hidden="true">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2 min-w-0">
                <div className="h-5 w-48 max-w-full animate-pulse rounded bg-slate-200" />
                <div className="h-3.5 w-36 max-w-full animate-pulse rounded bg-slate-100" />
              </div>
              <div className="size-4 shrink-0 animate-pulse rounded-full bg-slate-200" />
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              {metrics.map((m) => (
                <div key={m} className="flex items-center gap-1.5">
                  <div className="size-2 animate-pulse rounded-full bg-slate-200" />
                  <div className="h-3 w-16 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="leading-snug">{title}</CardTitle>
                <CardDescription className="mt-1">{t("salesOverview.chartsSubtitle", "Monthly validated upload data")}</CardDescription>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Activity className="size-4 text-slate-400" aria-hidden="true" />
              </div>
            </div>
            <ChartLegend metrics={metrics} />
          </>
        )}
      </CardHeader>
      <CardContent className="px-2.5 pt-4 sm:px-6 sm:pt-5">
        {loading ? (
          <div aria-label="Loading chart" className="h-64 sm:h-72 animate-pulse rounded-lg bg-gradient-to-r from-slate-100 via-slate-200 to-slate-100" />
        ) : error ? (
          <div role="alert" className="flex h-64 sm:h-72 items-center justify-center rounded-lg border border-red-100 bg-red-50 px-4 text-center text-sm text-red-700">
            {t("salesOverview.chartLoadError", "Chart could not be loaded.")}
          </div>
        ) : !ordered.length ? (
          <div className="flex h-64 sm:h-72 items-center justify-center rounded-lg border border-dashed border-slate-300 px-4 text-center text-sm text-slate-500">
            {t("salesOverview.noChartData", "No chart data available for this period.")}
          </div>
        ) : (
          <div className="h-64 sm:h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsAreaChart data={ordered} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  {metrics.map((metric) => (
                    <linearGradient key={metric} id={`${chartId}-${metric}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartConfig[metric].fill} stopOpacity={0.42} />
                      <stop offset="92%" stopColor={chartConfig[metric].fill} stopOpacity={0.03} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="4 4" />
                <XAxis
                  dataKey="period_month"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  height={38}
                  padding={{ left: 10, right: 10 }}
                  interval="preserveStartEnd"
                  minTickGap={28}
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  tickFormatter={(p: string) => monthLabel(p, isId)}
                />
                <YAxis
                  width={64}
                  domain={[0, yMaximum]}
                  tickCount={5}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={6}
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  tickFormatter={(value: number) => `Rp ${compactMoney.format(value)}`}
                />
                <Tooltip
                  wrapperStyle={{ zIndex: 30, maxWidth: "calc(100vw - 2rem)" }}
                  cursor={{ stroke: "#94a3b8", strokeOpacity: 0.35, strokeDasharray: "4 4" }}
                  content={<MacroTooltip />}
                />
                {metrics.map((metric) => (
                  <Area
                    key={metric}
                    type="monotone"
                    dataKey={metric}
                    name={getMetricLabel(metric, t)}
                    stroke={chartConfig[metric].color}
                    strokeWidth={2.2}
                    fill={`url(#${chartId}-${metric})`}
                    fillOpacity={1}
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
                    dot={false}
                    isAnimationActive={!reduceMotion}
                    animationDuration={650}
                  />
                ))}
              </RechartsAreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
      <CardFooter className="border-t border-slate-100 bg-white px-4 pt-4 sm:px-6 sm:pt-5">
        {loading ? (
          <div className="grid gap-2 text-sm" aria-hidden="true">
            <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
            <div className="h-3.5 w-28 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          <div className="grid gap-1.5 sm:gap-2 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 font-medium leading-snug text-slate-700">
              {error || change === null ? (
                t("salesOverview.changeUnavailable", "Change unavailable")
              ) : (
                <>
                  {getMetricLabel(trendMetric, t)}{" "}
                  {change > 0 ? t("salesOverview.trendUp", "up") : change < 0 ? t("salesOverview.trendDown", "down") : t("salesOverview.trendFlat", "flat")}{" "}
                  {Math.abs(change).toFixed(1)}%
                  <Trend className="size-4 shrink-0" />
                </>
              )}
            </div>
            <div className="leading-snug text-slate-500">
              {monthLabel(startPeriod, isId)} - {monthLabel(endPeriod, isId)}
            </div>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
