import React from "react";
import {
  Skeleton,
  SkeletonMetricGrid,
  SkeletonNavbar,
  SkeletonPaginationBar,
  SkeletonTableRows,
} from "@/components/ui/Skeleton";

interface FullSkeletonProps {
  isInnerOnly?: boolean;
}

export function SalesOverviewFullSkeleton({ isInnerOnly = false }: FullSkeletonProps) {
  const content = (
    <main
      className="min-h-screen min-w-0 overflow-x-clip bg-slate-50 p-3.5 sm:p-6 lg:p-8"
      aria-label="Loading Sales Overview"
      aria-busy="true"
    >
      <div className="mx-auto w-full space-y-6">
        {/* Header & Controls Skeleton */}
        <header className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center animate-pulse">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48 rounded-lg" />
            <Skeleton className="h-3.5 w-80 max-w-full bg-slate-100" />
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto lg:justify-end">
            <div className="flex w-full sm:w-auto items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1">
              <Skeleton className="h-8 flex-1 sm:w-24 rounded-md" />
              <Skeleton className="h-8 flex-1 sm:w-32 rounded-md bg-slate-100" />
              <Skeleton className="h-8 flex-1 sm:w-24 rounded-md bg-slate-100" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center w-full sm:w-auto">
              <Skeleton className="h-9 sm:w-44 rounded-md bg-white border border-slate-200" />
              <Skeleton className="h-9 sm:w-28 rounded-md bg-blue-200" />
            </div>
          </div>
        </header>

        {/* Single Full-Width Sales & Cost Performance Trend Chart Skeleton */}
        <section aria-label="Sales Overview Charts" className="grid grid-cols-1 gap-6">
          <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm animate-pulse">
            <div className="border-b border-slate-100 px-6 py-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-56" />
                  <Skeleton className="h-3.5 w-40 bg-slate-100" />
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="h-8 w-56 rounded-lg bg-slate-100" />
                  <Skeleton className="size-4 rounded-full" />
                </div>
              </div>
              <div className="flex items-center gap-4 pt-1">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-14 bg-slate-100" />
                <Skeleton className="h-3 w-20 bg-slate-100" />
              </div>
            </div>
            <div className="px-3 py-5 sm:px-6">
              <div className="h-[380px] rounded-lg bg-gradient-to-r from-slate-100 via-slate-200 to-slate-100" />
            </div>
            <div className="border-t border-slate-100 px-6 py-4">
              <Skeleton className="h-4 w-36" />
            </div>
          </div>
        </section>

        {/* 2-Column Company Cost Share (%) & Cost Comparison Skeleton */}
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-2 animate-pulse">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <Skeleton className="mb-4 h-5 w-48" />
            <div className="flex flex-wrap items-center gap-6">
              <div className="mx-auto flex h-52 w-52 shrink-0 items-center justify-center rounded-full bg-slate-200">
                <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-white p-4 shadow-inner">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="mt-2 h-4 w-24" />
                </div>
              </div>
              <div className="min-w-44 flex-1 space-y-2.5 pr-1">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-1.5">
                    <div className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-200" />
                    <Skeleton className="h-3.5 flex-1 bg-slate-100" />
                    <Skeleton className="h-3.5 w-10" />
                  </div>
                ))}
              </div>
            </div>
            <Skeleton className="mt-4 h-3 w-3/4 bg-slate-100" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <Skeleton className="mb-4 h-5 w-56" />
            <div className="space-y-3.5 pr-1">
              {[90, 72, 58, 44, 30].map((width, idx) => (
                <div key={idx} className="p-1.5">
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <Skeleton className="h-3.5 w-44 bg-slate-100" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-slate-200" style={{ width: `${width}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 10 Macro & Tax KPI Cards Skeleton (2x5) */}
        <section>
          <SkeletonMetricGrid count={10} columnsClass="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5" />
        </section>

        {/* Recent Documents Table Skeleton */}
        <section className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm animate-pulse">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 sm:px-5">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3 w-32 bg-slate-100" />
            </div>
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="w-full overflow-x-auto">
            <table className="min-w-[680px] w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {["w-6 mx-auto", "w-32", "w-20", "w-16", "w-24", "w-20", "w-12", "w-8 ml-auto"].map((w, idx) => (
                    <th key={idx} className="px-5 py-3">
                      <Skeleton className={`h-3 ${w}`} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <SkeletonTableRows
                  rows={5}
                  columns={8}
                  columnWidths={["w-6 mx-auto", "w-44", "w-24", "w-20", "w-28", "w-20 rounded-full", "w-12", "w-8 ml-auto"]}
                />
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );

  if (isInnerOnly) return content;

  return (
    <div className="min-h-screen min-w-0 overflow-x-clip bg-slate-50">
      <SkeletonNavbar />
      {content}
    </div>
  );
}

export function CustomerAnalyticsFullSkeleton({ isInnerOnly = false }: FullSkeletonProps) {
  const mainContent = (
    <main className="mx-auto w-full flex-1 space-y-6 p-3.5 sm:p-6 lg:p-8" aria-label="Loading Customer Analytics" aria-busy="true">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center animate-pulse">
        <div className="space-y-2">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-3.5 w-72 max-w-full bg-slate-100" />
        </div>
        <Skeleton className="h-9 w-28 rounded-xl bg-blue-200" />
      </div>

      <SkeletonMetricGrid
        count={4}
        columnsClass="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        cardClassName="h-32 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
      />

      {/* Search & Sort Toolbar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs animate-pulse">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Skeleton className="h-10 w-full lg:w-96 rounded-xl bg-slate-100" />
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <Skeleton className="h-9 w-full sm:w-[160px] rounded-full" />
            <Skeleton className="h-9 w-28 rounded-full bg-slate-100" />
          </div>
        </div>
      </section>

      {/* Table Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs animate-pulse">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="w-12 sm:w-14 px-3 sm:px-4 py-3.5">
                  <Skeleton className="mx-auto h-3 w-6" />
                </th>
                <th className="px-3 sm:px-6 py-3.5">
                  <Skeleton className="h-3 w-24" />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Array.from({ length: 10 }).map((_, index) => (
                <tr key={index}>
                  <td className="px-3 sm:px-4 py-4 text-center">
                    <Skeleton className="mx-auto h-4 w-6" />
                  </td>
                  <td className="px-3 sm:px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="size-9 shrink-0 rounded-lg bg-blue-100" />
                      <Skeleton className="h-4 w-52 max-w-full" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-200 bg-slate-50 px-6 py-4">
          <SkeletonPaginationBar />
        </div>
      </section>
    </main>
  );

  if (isInnerOnly) return mainContent;

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans">
      <div className="flex min-h-screen flex-col">
        <SkeletonNavbar />
        {mainContent}
      </div>
    </div>
  );
}

export function CustomerDetailFullSkeleton({ isInnerOnly = false }: FullSkeletonProps) {
  const mainContent = (
    <main className="mx-auto flex w-full flex-1 flex-col gap-6 p-3.5 sm:p-6 lg:p-8 animate-pulse" aria-label="Loading Customer Detail" aria-busy="true">
      {/* Back Button Skeleton */}
      <Skeleton className="h-8 w-48 rounded-xl" />
      {/* Top Company Title */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-7 w-64 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1">
            <Skeleton className="h-8 w-24 rounded-md" />
            <Skeleton className="h-8 w-32 rounded-md bg-slate-100" />
            <Skeleton className="h-8 w-24 rounded-md bg-slate-100" />
          </div>
          <Skeleton className="h-9 w-32 rounded-xl bg-white border border-slate-200" />
          <Skeleton className="h-9 w-24 rounded-xl bg-blue-200" />
        </div>
      </div>

      {/* Customer Invoices Table Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-64 max-w-full bg-slate-100" />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
            <Skeleton className="h-9 w-full sm:w-80 rounded-xl bg-slate-100" />
            <Skeleton className="h-9 w-full sm:w-[170px] rounded-full bg-slate-100" />
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {["w-6 mx-auto", "w-24", "w-20", "w-28", "w-20", "w-20", "w-16"].map((w, idx) => (
                    <th key={idx} className="px-4 py-3">
                      <Skeleton className={`h-3 ${w}`} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <SkeletonTableRows
                  rows={5}
                  columns={7}
                  columnWidths={["w-6 mx-auto", "w-28", "w-20", "w-44", "w-24", "w-20", "w-16 rounded-full"]}
                />
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
            <SkeletonPaginationBar />
          </div>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {[1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="h-28 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-3 w-20 bg-slate-100" />
          </div>
        ))}
      </div>

      {/* Payment Trend Chart Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-48 bg-slate-100" />
          </div>
          <Skeleton className="h-8 w-36 rounded-xl bg-blue-100" />
        </div>
        <div className="h-[260px] rounded-xl bg-gradient-to-r from-slate-100 via-slate-200 to-slate-100" />
      </div>

      {/* Overdue Invoices Skeleton */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-64 max-w-full bg-slate-100" />
          </div>
          <Skeleton className="size-5 rounded bg-slate-100" />
        </div>
        <div className="space-y-3">
          {[1, 2].map((item) => (
            <div key={item} className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24 bg-slate-100" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
                {[1, 2, 3, 4].map((col) => (
                  <div key={col} className="space-y-1">
                    <Skeleton className="h-3 w-16 bg-slate-100" />
                    <Skeleton className="h-4 w-24" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );

  if (isInnerOnly) return mainContent;

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans">
      <div className="flex min-h-screen flex-col">
        <SkeletonNavbar />
        {mainContent}
      </div>
    </div>
  );
}

export function OverdueAlertFullSkeleton({ isInnerOnly = false }: FullSkeletonProps) {
  const mainContent = (
    <main className="mx-auto w-full space-y-5 p-3.5 sm:p-6 lg:p-7" aria-label="Loading Overdue Alerts" aria-busy="true">
      {/* Header Strip */}
      <section className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between animate-pulse">
        <div className="space-y-2">
          <Skeleton className="h-7 w-72 max-w-full" />
          <Skeleton className="h-3.5 w-80 max-w-full bg-slate-100" />
        </div>
        <Skeleton className="h-9 w-28 rounded-md bg-blue-200" />
      </section>

      {/* 4 KPI Cards */}
      <SkeletonMetricGrid
        count={4}
        columnsClass="grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        cardClassName="h-32 rounded-lg border border-slate-200 bg-white p-4"
      />

      {/* Search & Filters */}
      <section className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4 shadow-sm animate-pulse">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Skeleton className="h-10 w-full lg:max-w-md rounded-md bg-slate-100" />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Skeleton className="h-9 w-full sm:w-44 rounded-full" />
            <Skeleton className="h-9 w-full sm:w-44 rounded-full" />
          </div>
        </div>
      </section>

      {/* Overdue Table Card */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm animate-pulse">
        <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3 space-y-1.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-36 bg-slate-100" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] border-collapse text-left">
            <thead className="bg-slate-100 border-b border-slate-200">
              <tr>
                {["w-6 mx-auto", "w-20", "w-28", "w-24 ml-auto", "w-16 mx-auto", "w-20 mx-auto", "w-12 mx-auto"].map((w, idx) => (
                  <th key={idx} className="px-3 py-3">
                    <Skeleton className={`h-3 ${w}`} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <SkeletonTableRows
                rows={10}
                columns={7}
                columnWidths={["w-6 mx-auto", "w-28", "w-40", "w-24 ml-auto", "w-16 mx-auto", "w-20 mx-auto rounded-full", "w-8 h-8 mx-auto rounded-full"]}
              />
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-200 px-4 py-3">
          <SkeletonPaginationBar />
        </div>
      </section>
    </main>
  );

  if (isInnerOnly) return mainContent;

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <SkeletonNavbar />
      {mainContent}
    </div>
  );
}

export function UploadedDocumentsFullSkeleton({ isInnerOnly = false }: FullSkeletonProps) {
  const mainContent = (
    <main className="mx-auto w-full space-y-6 p-3.5 sm:p-6 lg:p-8" aria-label="Loading Upload Documents" aria-busy="true">
      <div className="flex flex-wrap items-center justify-between gap-4 animate-pulse">
        <div className="space-y-2">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-3.5 w-64 bg-slate-100" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-28 rounded-md bg-blue-200" />
          <Skeleton className="h-9 w-36 rounded-md bg-blue-200" />
        </div>
      </div>

      {/* 3 Summary Stat Cards */}
      <SkeletonMetricGrid
        count={3}
        columnsClass="grid-cols-1 gap-4 sm:grid-cols-3"
        cardClassName="min-h-32 rounded-xl border border-slate-100 bg-white p-5 shadow-sm"
      />

      {/* Table Section */}
      <section className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm animate-pulse">
        <div className="border-b border-slate-100 px-4 py-3">
          <Skeleton className="h-5 w-40" />
        </div>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Skeleton className="h-10 w-full lg:max-w-lg rounded-xl bg-slate-100" />
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <Skeleton className="h-10 w-full sm:w-[180px] rounded-full" />
            <Skeleton className="h-10 w-full sm:w-[150px] rounded-full" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[1050px] w-full text-left">
            <thead className="bg-slate-50">
              <tr>
                {["w-6 mx-auto", "w-32", "w-20", "w-16", "w-14", "w-24", "w-16", "w-12", "w-20"].map((w, idx) => (
                  <th key={idx} className="px-4 py-3">
                    <Skeleton className={`h-3 ${w}`} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <SkeletonTableRows
                rows={10}
                columns={9}
                columnWidths={["w-6 mx-auto", "w-44", "w-24", "w-20", "w-12", "w-28", "w-20 rounded", "w-12", "w-24"]}
              />
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 px-4 py-3">
          <SkeletonPaginationBar />
        </div>
      </section>
    </main>
  );

  if (isInnerOnly) return mainContent;

  return (
    <div className="min-h-screen bg-slate-50">
      <SkeletonNavbar />
      {mainContent}
    </div>
  );
}

export function LandingPageFullSkeleton() {
  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#07111F]" aria-label="Loading Landing Page" aria-busy="true">
      <header className="sticky top-0 z-50 flex w-full items-center justify-between gap-4 border-b border-white/10 bg-[#0f2038]/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-12 animate-pulse">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-slate-700" />
          <div className="h-4 w-48 rounded bg-slate-700" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-7 w-16 rounded-full bg-slate-700" />
          <div className="hidden sm:block space-y-1">
            <div className="h-3.5 w-24 rounded bg-slate-700" />
            <div className="h-2.5 w-16 ml-auto rounded bg-slate-800" />
          </div>
          <div className="h-9 w-24 rounded-full bg-rose-900/50" />
        </div>
      </header>
      <section className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-12 lg:px-12 animate-pulse">
        <div className="w-full max-w-6xl space-y-10">
          <div className="space-y-3">
            <div className="h-6 w-44 rounded-full bg-blue-900/50" />
            <div className="h-10 w-80 max-w-full rounded-lg bg-slate-700" />
            <div className="h-4 w-96 max-w-full rounded bg-slate-800" />
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="flex h-60 flex-col justify-between rounded-2xl border border-slate-700/60 bg-slate-800/40 p-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="size-12 rounded-xl bg-slate-700" />
                    <div className="h-6 w-20 rounded-lg bg-slate-700" />
                  </div>
                  <div className="h-5 w-48 rounded bg-slate-700" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-full rounded bg-slate-700/70" />
                    <div className="h-3 w-4/5 rounded bg-slate-700/70" />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-700/50 pt-4">
                  <div className="h-3.5 w-24 rounded bg-slate-700" />
                  <div className="size-8 rounded-full bg-slate-700" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function CustomerCodeDetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading code details" aria-busy="true">
      {/* Alias Pills */}
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-6 w-44 rounded-md bg-blue-100" />
        <Skeleton className="h-6 w-36 rounded-md bg-blue-100" />
      </div>

      {/* 7 Sales Summary Metric Cards */}
      <section className="space-y-3">
        <Skeleton className="h-4 w-44" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </section>

      {/* Sales Report Table Skeleton */}
      <section className="space-y-3">
        <Skeleton className="h-4 w-40" />
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full">
            <thead className="bg-slate-100 border-b border-slate-200">
              <tr>
                {["w-6 mx-auto", "w-16", "w-28", "w-20", "w-20", "w-20"].map((w, idx) => (
                  <th key={idx} className="px-3 py-3">
                    <Skeleton className={`h-3 ${w}`} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <SkeletonTableRows rows={4} columns={6} columnWidths={["w-6 mx-auto", "w-20", "w-44", "w-24", "w-24", "w-24"]} />
            </tbody>
          </table>
        </div>
      </section>

      {/* Outstanding Report Table Skeleton */}
      <section className="space-y-3">
        <Skeleton className="h-4 w-48" />
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full">
            <thead className="bg-slate-100 border-b border-slate-200">
              <tr>
                {["w-6 mx-auto", "w-20", "w-28", "w-20", "w-20", "w-16"].map((w, idx) => (
                  <th key={idx} className="px-3 py-3">
                    <Skeleton className={`h-3 ${w}`} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <SkeletonTableRows rows={3} columns={6} columnWidths={["w-6 mx-auto", "w-28", "w-40", "w-24", "w-24", "w-20"]} />
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function RecentPaymentsTableSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 animate-pulse" aria-label="Loading recent payments" aria-busy="true">
      <table className="w-full text-left">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {["w-6 mx-auto", "w-24", "w-24 ml-auto", "w-20", "w-20", "w-16 mx-auto"].map((w, idx) => (
              <th key={idx} className="px-4 py-3">
                <Skeleton className={`h-3 ${w}`} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          <SkeletonTableRows
            rows={5}
            columns={6}
            columnWidths={["w-6 mx-auto", "w-28", "w-24 ml-auto", "w-20", "w-24", "w-16 mx-auto rounded-full"]}
          />
        </tbody>
      </table>
    </div>
  );
}

export function DocumentPreviewBodySkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Loading preview" aria-busy="true">
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-24 bg-slate-100" />
        <Skeleton className="h-4 w-28 bg-slate-100" />
      </div>
      <div className="space-y-2.5">
        <Skeleton className="h-4 w-36" />
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                {[1, 2, 3, 4, 5].map((col) => (
                  <th key={col} className="px-3 py-2.5">
                    <Skeleton className="h-3 w-20" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <SkeletonTableRows rows={6} columns={5} columnWidths={["w-12", "w-24", "w-44", "w-24", "w-24"]} />
            </tbody>
          </table>
        </div>
        <SkeletonPaginationBar className="pt-2" />
      </div>
    </div>
  );
}

export function UploadPreviewSkeleton() {
  return (
    <div aria-label="Preparing preview" aria-busy="true" className="space-y-4 animate-pulse">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-4 w-32" />
        <div className="flex gap-2">
          <Skeleton className="h-6 w-16 rounded bg-teal-100" />
          <Skeleton className="h-6 w-16 rounded bg-rose-100" />
          <Skeleton className="h-6 w-20 rounded bg-slate-100" />
        </div>
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              {[1, 2, 3, 4, 5].map((col) => (
                <th key={col} className="px-3 py-2.5">
                  <Skeleton className="h-3 w-20" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <SkeletonTableRows rows={5} columns={5} columnWidths={["w-14 rounded", "w-10", "w-32", "w-24", "w-20"]} />
          </tbody>
        </table>
      </div>
      <SkeletonPaginationBar />
    </div>
  );
}
