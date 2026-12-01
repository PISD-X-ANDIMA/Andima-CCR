import React from "react";

export function Skeleton({
  className = "",
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-slate-200 ${className}`}
      {...props}
    />
  );
}

export function SkeletonNavbar() {
  return (
    <header
      aria-hidden="true"
      className="h-[58px] bg-white border-b border-[#E2E8F0] flex items-center justify-between shrink-0 sticky top-0 z-20"
    >
      <div className="flex items-center h-full min-w-0">
        <div className="h-full px-3.5 flex items-center justify-center border-r border-[#F1F5F9] shrink-0">
          <div className="w-[28px] h-[28px] rounded-[6px] bg-blue-200 animate-pulse" />
        </div>
        <div className="pl-3 sm:pl-4 pr-2 sm:pr-3 flex items-center gap-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="hidden md:block h-3.5 w-36 bg-slate-100" />
        </div>
      </div>
      <div className="flex items-center h-full shrink-0">
        <div className="h-full px-3 flex items-center justify-center border-l border-[#E2E8F0]">
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
        <div className="h-full px-3 sm:px-4 flex items-center justify-center border-l border-[#E2E8F0]">
          <Skeleton className="size-6 rounded-lg" />
        </div>
        <div className="h-full px-2.5 sm:px-4 flex items-center gap-2.5 border-l border-[#E2E8F0]">
          <Skeleton className="size-8 rounded-full bg-blue-100" />
          <div className="hidden sm:flex flex-col gap-1">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-14 bg-slate-100" />
          </div>
        </div>
      </div>
    </header>
  );
}

export function SkeletonMetricGrid({
  count = 4,
  columnsClass = "grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4",
  cardClassName = "min-h-32 rounded-xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm",
}: {
  count?: number;
  columnsClass?: string;
  cardClassName?: string;
}) {
  return (
    <div className={columnsClass} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <article key={index} className={`animate-pulse ${cardClassName}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-28 rounded bg-slate-200" />
              <div className="h-2.5 w-24 rounded bg-slate-100" />
            </div>
            <div className="size-7 shrink-0 rounded bg-slate-100" />
          </div>
          <div className="mt-4 h-7 w-36 max-w-full rounded bg-slate-200" />
          <div className="mt-3 flex items-center gap-1.5">
            <div className="size-3.5 rounded-full bg-slate-100" />
            <div className="h-3 w-20 rounded bg-slate-100" />
          </div>
        </article>
      ))}
    </div>
  );
}

export function SkeletonPaginationBar({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`flex w-full flex-col sm:flex-row items-center justify-between gap-3 animate-pulse ${className}`}
    >
      <div className="flex items-center gap-2">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="h-4 w-16 rounded bg-slate-100" />
        <div className="h-7 w-14 rounded-xl bg-slate-200" />
      </div>
      <div className="h-8 w-44 rounded-full bg-slate-200" />
    </div>
  );
}

export function SkeletonTableRows({
  rows = 5,
  columns = 6,
  columnWidths,
}: {
  rows?: number;
  columns?: number;
  columnWidths?: string[];
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <tr key={rowIndex} aria-hidden="true" className="animate-pulse">
          {Array.from({ length: columns }).map((__, colIndex) => {
            const widthClass = columnWidths?.[colIndex] ?? (colIndex === 0 ? "w-6 mx-auto" : "w-24");
            return (
              <td key={colIndex} className="px-4 py-3">
                <div className={`h-4 rounded bg-slate-200/80 ${widthClass}`} />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

export default Skeleton;
