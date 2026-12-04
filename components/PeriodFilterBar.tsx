"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Calendar } from "lucide-react";
import { QUICK_PERIODS, matchingQuickPeriod, quickPeriodRange } from "@/lib/salesOverviewPeriod";
import { useLanguage } from "@/lib/i18n/LanguageContext";

const monthNamesEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthNamesId = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function periodParts(period: string) {
  const [year, month] = period.split("-").map(Number);
  return { year: year || new Date().getUTCFullYear(), month: month || 1 };
}

function periodIndex(period: string) {
  const { year, month } = periodParts(period);
  return year * 12 + month;
}

function periodLabel(period: string, isIndonesian = false) {
  const { year, month } = periodParts(period);
  const names = isIndonesian ? monthNamesId : monthNamesEn;
  return `${names[(month || 1) - 1]} ${year}`;
}

export function MonthRangePicker({
  startPeriod,
  endPeriod,
  onStartPeriodChange,
  onEndPeriodChange,
  disabled,
  buttonLabel,
  isActive = false,
}: {
  startPeriod: string;
  endPeriod: string;
  onStartPeriodChange: (value: string) => void;
  onEndPeriodChange: (value: string) => void;
  disabled: boolean;
  buttonLabel?: string;
  isActive?: boolean;
}) {
  const { t, language } = useLanguage();
  const isId = language === "id";
  const monthNames = isId ? monthNamesId : monthNamesEn;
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
      if (event.key === "Escape") {
        setIsOpen(false);
        setSelecting("start");
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [isOpen]);

  function cancelPicker() {
    setDraftStart(startPeriod);
    setDraftEnd(endPeriod);
    setSelecting("start");
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function openPicker() {
    if (isOpen) {
      cancelPicker();
      return;
    }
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
      <button
        ref={triggerRef}
        type="button"
        onClick={openPicker}
        disabled={disabled}
        className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap ${
          isActive
            ? "border-[#3B6FF5] bg-[#3B6FF5] text-white shadow-sm"
            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
        }`}
        aria-label={buttonLabel ? `${buttonLabel}: ${periodLabel(startPeriod, isId)} - ${periodLabel(endPeriod, isId)}` : undefined}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <Calendar className={`size-4 shrink-0 ${isActive ? "text-white" : "text-blue-600"}`} />
        <span>{buttonLabel ?? `${periodLabel(startPeriod, isId)} - ${periodLabel(endPeriod, isId)}`}</span>
      </button>
      {isOpen && (
        <div className="absolute right-0 top-full z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 shadow-xl" role="dialog" aria-label="Select month range">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setCalendarYear((year) => year - 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer" aria-label="Previous year">
              <ArrowLeft className="size-4" />
            </button>
            <span className="text-sm font-bold text-slate-900 font-heading">{calendarYear}</span>
            <button type="button" onClick={() => setCalendarYear((year) => year + 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer" aria-label="Next year">
              <ArrowRight className="size-4" />
            </button>
          </div>
          <p className="text-xs font-semibold text-slate-700">
            {selecting === "start" ? t("salesOverview.selectStartMonth", "Select start month") : t("salesOverview.selectEndMonth", "Select end month")}
          </p>
          <p className="mb-3 text-[11px] text-slate-500">
            {t("salesOverview.customInstruction", "Click start month, then click end month to select period range.")}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {monthNames.map((name, index) => {
              const value = `${calendarYear}-${String(index + 1).padStart(2, "0")}`;
              const isStart = value === draftStart;
              const isEnd = value === draftEnd;
              const inRange = draftStart && draftEnd && periodIndex(value) > periodIndex(draftStart) && periodIndex(value) < periodIndex(draftEnd);
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => chooseMonth(index + 1)}
                  className={`rounded-md px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isEnd ? "bg-[#3B6FF5] text-white" : isStart ? "bg-blue-200 text-blue-900" : inRange ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[10px] text-slate-500">
            <span>
              <i className="mr-1 inline-block size-2 rounded-sm bg-blue-200" />
              {t("salesOverview.start", "Start")}
            </span>
            <span>
              <i className="mr-1 inline-block size-2 rounded-sm bg-[#3B6FF5]" />
              {t("salesOverview.end", "End")}
            </span>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            {selecting === "end" && (
              <button
                type="button"
                onClick={() => {
                  setSelecting("start");
                  setDraftStart(startPeriod);
                  setDraftEnd(endPeriod);
                }}
                className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t("common.back", "Back")}
              </button>
            )}
            <button type="button" onClick={cancelPicker} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer">
              {t("common.cancel", "Cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function QuickPeriodFilters({
  startPeriod,
  endPeriod,
  onStartPeriodChange,
  onEndPeriodChange,
  disabled,
  showAllOption = false,
  isAllActive = false,
  onSelectAll,
  anchorMonth,
}: {
  startPeriod: string;
  endPeriod: string;
  onStartPeriodChange: (value: string) => void;
  onEndPeriodChange: (value: string) => void;
  disabled: boolean;
  showAllOption?: boolean;
  isAllActive?: boolean;
  onSelectAll?: () => void;
  anchorMonth?: string;
}) {
  const { t } = useLanguage();
  const activeMonths = isAllActive ? null : matchingQuickPeriod(startPeriod, endPeriod);
  const isCustomActive = !isAllActive && activeMonths === null;
  const referencePeriod = anchorMonth ?? endPeriod;

  return (
    <div className="flex w-full sm:w-auto flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1" role="group" aria-label="Quick period filters">
      {showAllOption && onSelectAll && (
        <button
          type="button"
          onClick={onSelectAll}
          disabled={disabled}
          aria-pressed={isAllActive}
          className={`flex-1 sm:flex-none whitespace-nowrap rounded-md px-2.5 py-2 sm:py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
            isAllActive ? "bg-[#3B6FF5] text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          {t("common.all", "All")}
        </button>
      )}
      {QUICK_PERIODS.map((period) => {
        const active = !isAllActive && activeMonths === period.months;
        const label = period.months === 1
          ? t("salesOverview.thisMonth", "This Month")
          : t("salesOverview.previousMonths", "Previous Months");
        return (
          <button
            key={period.months}
            type="button"
            onClick={() => {
              const range = quickPeriodRange(referencePeriod, period.months);
              onStartPeriodChange(range.startPeriod);
              onEndPeriodChange(range.endPeriod);
            }}
            disabled={disabled}
            aria-pressed={active}
            className={`flex-1 sm:flex-none whitespace-nowrap rounded-md px-2.5 py-2 sm:py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
              active ? "bg-[#3B6FF5] text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        );
      })}
      <div className="flex-1 sm:flex-none">
        <MonthRangePicker
          startPeriod={startPeriod}
          endPeriod={endPeriod}
          onStartPeriodChange={onStartPeriodChange}
          onEndPeriodChange={onEndPeriodChange}
          disabled={disabled}
          buttonLabel={t("salesOverview.custom", "Custom")}
          isActive={isCustomActive}
        />
      </div>
    </div>
  );
}
