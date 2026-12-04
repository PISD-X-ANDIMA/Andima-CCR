"use client";

import React from "react";
import { AlertCircle, Receipt, TrendingUp, Users } from "lucide-react";
import { KpiSummary } from "@/types/customer";
import { useLanguage } from "@/lib/i18n/LanguageContext";

interface KpiSummaryCardsProps {
  kpi: KpiSummary;
}

const formatRupiah = (value: number) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
}).format(value);

const displayRupiah = (value: number | null | undefined) => value == null ? "-" : formatRupiah(value);

export default function KpiSummaryCards({ kpi }: KpiSummaryCardsProps) {
  const { t, language } = useLanguage();
  const numberLocale = language === "id" ? "id-ID" : "en-US";
  const cards = [
    {
      id: "total-customers",
      label: t("customerAnalytics.totalCustomer", "Total Customer"),
      value: (kpi.totalCustomers ?? kpi.totalActiveCustomers ?? 0).toLocaleString(numberLocale),
      detail: t("customerAnalytics.totalCustomerDetail", "All registered customers"),
      color: "text-blue-700",
      icon: <Users className="size-4 text-blue-600" />,
      iconBg: "bg-blue-50",
    },
    {
      id: "sales-profit",
      label: t("customerAnalytics.salesProfit", "Sales Profit"),
      value: displayRupiah((kpi.totalRevenue ?? 0) - (kpi.totalCost ?? 0)),
      detail: t("customerAnalytics.salesProfitDetail", "Total profit across all records"),
      color: "text-emerald-700",
      icon: <TrendingUp className="size-4 text-emerald-600" />,
      iconBg: "bg-emerald-50",
    },
    {
      id: "cost",
      label: t("customerAnalytics.cost", "Cost"),
      value: displayRupiah(kpi.totalCost ?? kpi.currentMonthCost),
      detail: t("customerAnalytics.costDetail", "Total operational cost across all records"),
      color: "text-amber-700",
      icon: <Receipt className="size-4 text-amber-600" />,
      iconBg: "bg-amber-50",
    },
    {
      id: "total-outstanding",
      label: t("customerAnalytics.totalOutstanding", "Total Outstanding"),
      value: displayRupiah(kpi.totalOutstanding),
      detail: t("customerAnalytics.totalOutstandingDetail", "Outstanding balance from validated uploads"),
      color: "text-slate-800",
      icon: <AlertCircle className="size-4 text-slate-600" />,
      iconBg: "bg-slate-100",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 font-sans sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <section key={card.id} className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="mb-2 text-xs font-semibold text-slate-500 font-heading">{card.label}</p>
              <p className={`break-words text-lg sm:text-xl font-bold tracking-tight tabular-nums font-heading ${card.color}`}>{card.value}</p>
            </div>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}>{card.icon}</span>
          </div>
          <p className="mt-4 text-[11px] font-medium text-slate-500">{card.detail}</p>
        </section>
      ))}
    </div>
  );
}
