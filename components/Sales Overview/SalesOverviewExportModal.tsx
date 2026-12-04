"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Square,
  Table,
  X,
} from "lucide-react";
import type { AlertRow, MacroPoint, MacroSummary, RecentDocument, TaxSummary } from "./SalesOverview";
import type { CustomerCostBreakdownItem } from "./CustomerCostCharts";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { showError, showToast } from "@/lib/swal";

export type ExportFormat = "PDF" | "XLSX" | "CSV";

interface SalesOverviewExportModalProps {
  open: boolean;
  onClose: () => void;
  summary: MacroSummary;
  taxSummary?: TaxSummary | null;
  costBreakdown?: CustomerCostBreakdownItem[];
  series: MacroPoint[];
  startPeriod: string;
  endPeriod: string;
  alerts?: AlertRow[];
  documents?: RecentDocument[];
  defaultFormat?: ExportFormat;
}

type PdfColumnDef = {
  title: string;
  width: number;
  align: "left" | "center" | "right";
};

const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function periodParts(period: string) {
  const [year, month] = (period || "").split("-").map(Number);
  return { year: year || 2026, month: month || 1 };
}

function periodLabel(period: string) {
  if (!period) return "-";
  const { year, month } = periodParts(period);
  return `${monthNames[(month || 1) - 1]} ${year}`;
}

export default function SalesOverviewExportModal({
  open,
  onClose,
  summary,
  taxSummary = null,
  costBreakdown = [],
  series,
  startPeriod,
  endPeriod,
  alerts = [],
  documents = [],
  defaultFormat = "PDF",
}: SalesOverviewExportModalProps) {
  const { t, language } = useLanguage();
  // Export Format State
  const [exportFormat, setExportFormat] = useState<ExportFormat>(defaultFormat);

  // Checklist states (10 KPI cards)
  const [selectedCards, setSelectedCards] = useState({
    revenue: true,
    cost: true,
    salesProfit: true,
    outstanding: true,
    taxBaseDpp: true,
    vat11: true,
    whtPph23: true,
    otherTax: true,
    dipIata: true,
    totalTaxPaid: true,
  });

  // Section 2: Unified Monthly Financial Performance Trend (1 checklist)
  const [includePerformanceTrend, setIncludePerformanceTrend] = useState(true);

  // Section 3, 4 & 5
  const [includeAlerts, setIncludeAlerts] = useState(true);
  const [includeDocuments, setIncludeDocuments] = useState(true);
  const [includeCustomerCostBreakdown, setIncludeCustomerCostBreakdown] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  // Filter series to the active period
  const filteredSeries = useMemo(() => {
    return series
      .filter((p) => p.period_month >= startPeriod && p.period_month <= endPeriod)
      .sort((a, b) => a.period_month.localeCompare(b.period_month));
  }, [series, startPeriod, endPeriod]);

  const allCardsChecked = Object.values(selectedCards).every(Boolean);

  const toggleAllCards = () => {
    const nextState = !allCardsChecked;
    setSelectedCards({
      revenue: nextState,
      cost: nextState,
      salesProfit: nextState,
      outstanding: nextState,
      taxBaseDpp: nextState,
      vat11: nextState,
      whtPph23: nextState,
      otherTax: nextState,
      dipIata: nextState,
      totalTaxPaid: nextState,
    });
  };

  const selectAllEverything = () => {
    setSelectedCards({
      revenue: true,
      cost: true,
      salesProfit: true,
      outstanding: true,
      taxBaseDpp: true,
      vat11: true,
      whtPph23: true,
      otherTax: true,
      dipIata: true,
      totalTaxPaid: true,
    });
    setIncludePerformanceTrend(true);
    setIncludeAlerts(true);
    setIncludeDocuments(true);
    setIncludeCustomerCostBreakdown(true);
  };

  const deselectAllEverything = () => {
    setSelectedCards({
      revenue: false,
      cost: false,
      salesProfit: false,
      outstanding: false,
      taxBaseDpp: false,
      vat11: false,
      whtPph23: false,
      otherTax: false,
      dipIata: false,
      totalTaxPaid: false,
    });
    setIncludePerformanceTrend(false);
    setIncludeAlerts(false);
    setIncludeDocuments(false);
    setIncludeCustomerCostBreakdown(false);
  };

  const totalSelectableCount = 14; // 10 cards + 1 trend + 1 alerts + 1 documents + 1 customer cost breakdown
  const selectedCount =
    Object.values(selectedCards).filter(Boolean).length +
    (includePerformanceTrend ? 1 : 0) +
    (includeAlerts ? 1 : 0) +
    (includeDocuments ? 1 : 0) +
    (includeCustomerCostBreakdown ? 1 : 0);

  const isAllSelected = selectedCount === totalSelectableCount;
  const isPartiallySelected = selectedCount > 0 && selectedCount < totalSelectableCount;

  const toggleMasterSelectAll = () => {
    if (isAllSelected) {
      deselectAllEverything();
    } else {
      selectAllEverything();
    }
  };

  const anyCardsSelected = Object.values(selectedCards).some(Boolean);

  type PreviewSectionKey = "cards" | "charts" | "alerts" | "documents" | "customerCost";

  const previewPages = useMemo(() => {
    const active: PreviewSectionKey[] = [];
    if (anyCardsSelected && (summary || taxSummary)) active.push("cards");
    if (includePerformanceTrend && filteredSeries.length > 0) active.push("charts");
    if (includeCustomerCostBreakdown && costBreakdown.length > 0) active.push("customerCost");
    if (includeAlerts && alerts.length > 0) active.push("alerts");
    if (includeDocuments && documents.length > 0) active.push("documents");

    if (active.length <= 2) {
      return [active];
    }

    const pages: PreviewSectionKey[][] = [];
    for (let i = 0; i < active.length; i += 2) {
      pages.push(active.slice(i, i + 2));
    }
    return pages;
  }, [anyCardsSelected, summary, taxSummary, includePerformanceTrend, filteredSeries, includeCustomerCostBreakdown, costBreakdown, includeAlerts, alerts, includeDocuments, documents]);

  if (!open) return null;

  // ==========================================
  // 1. PDF EXPORT (All Black, No Table BG, All Data)
  // ==========================================
  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
      const left = 14;
      const right = 196;
      let y = 16;

      const checkPageBreak = (neededHeight: number) => {
        if (y + neededHeight > 275) {
          pdf.addPage();
          y = 16;
          // Mini running continuation header in pure black
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(8);
          pdf.setTextColor(0, 0, 0);
          pdf.text(
            `PT ANDIMA TRANSPORTINDO - SALES OVERVIEW REPORT (${t("salesOverview.continued", "Continued")})`,
            left,
            y
          );
          pdf.setFont("helvetica", "normal");
          pdf.text(`${periodLabel(startPeriod)} - ${periodLabel(endPeriod)}`, right, y, { align: "right" });
          pdf.setDrawColor(0, 0, 0);
          pdf.setLineWidth(0.2);
          pdf.line(left, y + 2, right, y + 2);
          y += 8;
        }
      };

      // Header Banner (Black & White Minimalist)
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(14);
      pdf.setTextColor(0, 0, 0);
      pdf.text("PT ANDIMA TRANSPORTINDO", left, y);

      pdf.setFontSize(8.5);
      pdf.setTextColor(0, 0, 0);
      pdf.setFont("helvetica", "normal");
      const todayStr = new Date().toLocaleDateString(language === "id" ? "id-ID" : "en-US", { day: "2-digit", month: "short", year: "numeric" });
      pdf.text(`Generated: ${todayStr}`, right, y, { align: "right" });
      y += 6;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(0, 0, 0);
      pdf.text("SALES OVERVIEW REPORT", left, y);
      y += 5;

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(0, 0, 0);
      pdf.text(`${t("salesOverview.evaluationPeriod", "Evaluation Period")}: ${periodLabel(startPeriod)} - ${periodLabel(endPeriod)}`, left, y);
      y += 3;

      // Divider (Clean Black Line)
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.6);
      pdf.line(left, y, right, y);
      pdf.setLineWidth(0.2);
      y += 7;

      // 1. CARDS SECTION (Clean Box Borders, No Fill, All Black Text)
      if (anyCardsSelected && (summary || taxSummary)) {
        checkPageBreak(38);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(0, 0, 0);
        pdf.text("1. FINANCIAL & TAX METRICS SUMMARY", left, y);
        y += 5;

        const cardItems: Array<{ label: string; value: string; note: string }> = [];
        if (selectedCards.revenue) {
          cardItems.push({ label: "REVENUE", value: money.format(summary?.revenue ?? 0), note: "Total Validated Sales Revenue" });
        }
        if (selectedCards.cost) {
          cardItems.push({ label: "COST", value: money.format(summary?.cost ?? 0), note: "Total Operational Cost" });
        }
        if (selectedCards.salesProfit) {
          cardItems.push({ label: "PROFIT", value: money.format(summary?.sales_profit ?? 0), note: "Total Revenue - Cost" });
        }
        if (selectedCards.outstanding) {
          cardItems.push({ label: "OUTSTANDING", value: money.format(summary?.total_outstanding ?? 0), note: "Total Uncollected Invoices" });
        }
        if (selectedCards.taxBaseDpp) {
          cardItems.push({ label: "TAX BASE (DPP)", value: money.format(taxSummary?.tax_base_dpp ?? 0), note: "Tax Calculation Basis" });
        }
        if (selectedCards.vat11) {
          cardItems.push({ label: "VAT (11%)", value: money.format(taxSummary?.vat_amount ?? 0), note: "Value-Added Tax" });
        }
        if (selectedCards.whtPph23) {
          cardItems.push({ label: "WHT PPH 23 (2%)", value: money.format(taxSummary?.pph23_amount ?? 0), note: "Withheld by Customer" });
        }
        if (selectedCards.otherTax) {
          cardItems.push({ label: "OTHER TAX", value: money.format(taxSummary?.other_tax_amount ?? 0), note: "PPh 22 / PPh 26 / Other Taxes" });
        }
        if (selectedCards.dipIata) {
          cardItems.push({ label: "DIP IATA", value: money.format(taxSummary?.dip_iata_amount ?? 0), note: "IATA Organization" });
        }
        if (selectedCards.totalTaxPaid) {
          cardItems.push({ label: "TOTAL TAX PAID", value: money.format(taxSummary?.total_tax_paid ?? 0), note: "VAT + WHT + Others Tax" });
        }

        const cols = cardItems.length === 1 ? 1 : cardItems.length === 2 ? 2 : 3;
        const boxWidth = (right - left - (cols - 1) * 4) / cols;
        const boxHeight = 18;

        for (let i = 0; i < cardItems.length; i++) {
          const colIndex = i % cols;
          if (colIndex === 0 && i > 0) {
            y += boxHeight + 4;
            checkPageBreak(boxHeight + 6);
          }
          const bx = left + colIndex * (boxWidth + 4);
          const by = y;

          pdf.setDrawColor(0, 0, 0);
          pdf.setLineWidth(0.25);
          pdf.roundedRect(bx, by, boxWidth, boxHeight, 1, 1, "S");

          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(7);
          pdf.setTextColor(0, 0, 0);
          pdf.text(cardItems[i].label, bx + 3, by + 5);

          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(9.5);
          pdf.setTextColor(0, 0, 0);
          pdf.text(cardItems[i].value, bx + 3, by + 11);

          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(6.5);
          pdf.setTextColor(0, 0, 0);
          pdf.text(cardItems[i].note, bx + 3, by + 15);
        }

        if (cardItems.length > 0) {
          y += boxHeight + 6;
        }
      }

      // 2. MONTHLY FINANCIAL PERFORMANCE TREND (Clean Lines, No Background)
      if (includePerformanceTrend && filteredSeries.length > 0) {
        checkPageBreak(40);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(0, 0, 0);
        pdf.text("2. MONTHLY FINANCIAL PERFORMANCE TREND", left, y);
        y += 5;

        // Table Header
        const tableCols: PdfColumnDef[] = [
          { title: "Period", width: 30, align: "left" },
          { title: "Revenue", width: 38, align: "right" },
          { title: "Cost", width: 38, align: "right" },
          { title: "Sales Profit", width: 38, align: "right" },
          { title: "Outstanding", width: 38, align: "right" },
        ];

        // Adjust column widths to fill table width exactly
        const totalDefinedWidth = tableCols.reduce((sum, c) => sum + c.width, 0);
        const scaleFactor = (right - left) / totalDefinedWidth;
        tableCols.forEach((c) => (c.width = c.width * scaleFactor));

        // Draw Table Header (Border Lines, No Background Fill)
        pdf.setDrawColor(0, 0, 0);
        pdf.setLineWidth(0.3);
        pdf.line(left, y, right, y);
        pdf.line(left, y + 6.5, right, y + 6.5);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7.5);
        pdf.setTextColor(0, 0, 0);

        let curX = left;
        for (const col of tableCols) {
          const tx = col.align === "right" ? curX + col.width - 2 : curX + 2;
          pdf.text(col.title, tx, y + 4.5, { align: col.align });
          curX += col.width;
        }
        y += 6.5;

        // Draw Data Rows (No Zebra Stripe Fill, Light Horizontal Lines)
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);

        filteredSeries.forEach((pt) => {
          checkPageBreak(6.5);
          pdf.setTextColor(0, 0, 0);

          let rowX = left;
          for (const col of tableCols) {
            let val = "";
            if (col.title === "Period") val = periodLabel(pt.period_month);
            else if (col.title === "Revenue") val = money.format(pt.revenue);
            else if (col.title === "Cost") val = money.format(pt.cost);
            else if (col.title === "Sales Profit") val = money.format(pt.sales_profit);
            else if (col.title === "Outstanding") val = money.format(pt.total_outstanding);

            const tx = col.align === "right" ? rowX + col.width - 2 : rowX + 2;
            pdf.text(val, tx, y + 4.2, { align: col.align });
            rowX += col.width;
          }

          // Bottom border for row
          pdf.setDrawColor(210, 215, 220);
          pdf.setLineWidth(0.15);
          pdf.line(left, y + 6, right, y + 6);

          y += 6;
        });

        y += 4;
      }

      // 3. OVERDUE ALERTS SECTION (Prints ALL Data, No Background)
      if (includeAlerts && alerts.length > 0) {
        checkPageBreak(35);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(0, 0, 0);
        pdf.text(`3. OVERDUE ALERTS (> 30 DAYS) - Total: ${alerts.length} Invoices`, left, y);
        y += 5;

        const alertCols: PdfColumnDef[] = [
          { title: "Invoice No.", width: 34, align: "left" },
          { title: "Customer", width: 62, align: "left" },
          { title: "Due Date", width: 24, align: "center" },
          { title: "Overdue", width: 22, align: "center" },
          { title: "Total Amount", width: 40, align: "right" },
        ];

        // Draw Table Header (Border Lines, No Fill)
        pdf.setDrawColor(0, 0, 0);
        pdf.setLineWidth(0.3);
        pdf.line(left, y, right, y);
        pdf.line(left, y + 6.5, right, y + 6.5);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7.5);
        pdf.setTextColor(0, 0, 0);

        let curX = left;
        for (const col of alertCols) {
          const tx = col.align === "right" ? curX + col.width - 2 : col.align === "center" ? curX + col.width / 2 : curX + 2;
          pdf.text(col.title, tx, y + 4.5, { align: col.align });
          curX += col.width;
        }
        y += 6.5;

        // Draw Data Rows - ALL ALERTS (No slice cap)
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);

        alerts.forEach((alert) => {
          checkPageBreak(6.5);
          pdf.setTextColor(0, 0, 0);

          let rowX = left;
          alertCols.forEach((col) => {
            let val = "";
            if (col.title === "Invoice No.") val = alert.id;
            else if (col.title === "Customer") val = (alert.client || "").slice(0, 36);
            else if (col.title === "Due Date") val = alert.due;
            else if (col.title === "Overdue") val = `${alert.days} Days`;
            else if (col.title === "Total Amount") val = money.format(alert.amount);

            const tx = col.align === "right" ? rowX + col.width - 2 : col.align === "center" ? rowX + col.width / 2 : rowX + 2;
            pdf.text(val, tx, y + 4.2, { align: col.align });
            rowX += col.width;
          });

          // Bottom border for row
          pdf.setDrawColor(210, 215, 220);
          pdf.setLineWidth(0.15);
          pdf.line(left, y + 6, right, y + 6);

          y += 6;
        });

        y += 4;
      }

      // 4. RECENT DOCUMENTS SECTION (Prints ALL Data, No Background)
      if (includeDocuments && documents.length > 0) {
        checkPageBreak(35);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(0, 0, 0);
        pdf.text(`4. RECENT DOCUMENT UPLOADS (${documents.length} Documents)`, left, y);
        y += 5;

        const docCols: PdfColumnDef[] = [
          { title: "Document File Name", width: 75, align: "left" },
          { title: "Type", width: 45, align: "left" },
          { title: "Upload Date", width: 32, align: "center" },
          { title: "Status", width: 30, align: "center" },
        ];

        // Draw Table Header (Border Lines, No Fill)
        pdf.setDrawColor(0, 0, 0);
        pdf.setLineWidth(0.3);
        pdf.line(left, y, right, y);
        pdf.line(left, y + 6.5, right, y + 6.5);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7.5);
        pdf.setTextColor(0, 0, 0);

        let curX = left;
        for (const col of docCols) {
          const tx = col.align === "right" ? curX + col.width - 2 : col.align === "center" ? curX + col.width / 2 : curX + 2;
          pdf.text(col.title, tx, y + 4.5, { align: col.align });
          curX += col.width;
        }
        y += 6.5;

        // Draw Data Rows - ALL DOCUMENTS
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);

        documents.forEach((doc) => {
          checkPageBreak(6.5);
          pdf.setTextColor(0, 0, 0);

          let rowX = left;
          docCols.forEach((col) => {
            let val = "";
            if (col.title === "Document File Name") val = doc.file_name.slice(0, 42);
            else if (col.title === "Type") val = doc.document_type.replace(/_/g, " ");
            else if (col.title === "Upload Date") val = doc.uploaded_at.slice(0, 10);
            else if (col.title === "Status") val = doc.validation_status.toUpperCase();

            const tx = col.align === "right" ? rowX + col.width - 2 : col.align === "center" ? rowX + col.width / 2 : rowX + 2;
            pdf.text(val, tx, y + 4.2, { align: col.align });
            rowX += col.width;
          });

          // Bottom border for row
          pdf.setDrawColor(210, 215, 220);
          pdf.setLineWidth(0.15);
          pdf.line(left, y + 6, right, y + 6);

          y += 6;
        });
        y += 4;
      }

      // 5. CUSTOMER COST SHARE & COMPARISON (Clean Lines, No Background)
      if (includeCustomerCostBreakdown && costBreakdown.length > 0) {
        checkPageBreak(30);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(0, 0, 0);
        pdf.text(`5. CUSTOMER COST SHARE & COMPARISON (${costBreakdown.length} Customers)`, left, y);
        y += 4;

        const costCols: PdfColumnDef[] = [
          { title: "No", width: 10, align: "center" },
          { title: "Customer Name", width: 66, align: "left" },
          { title: "Total Cost (IDR)", width: 42, align: "right" },
          { title: "Tax Paid (IDR)", width: 42, align: "right" },
          { title: "Share (%)", width: 22, align: "right" },
        ];

        const drawCostHeader = () => {
          pdf.setDrawColor(0, 0, 0);
          pdf.setLineWidth(0.3);
          pdf.line(left, y, right, y);
          pdf.line(left, y + 6.5, right, y + 6.5);
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(7.5);
          pdf.setTextColor(0, 0, 0);
          let curX = left;
          for (const col of costCols) {
            const tx = col.align === "right" ? curX + col.width - 2 : col.align === "center" ? curX + col.width / 2 : curX + 2;
            pdf.text(col.title, tx, y + 4.5, { align: col.align });
            curX += col.width;
          }
          y += 6.5;
        };
        drawCostHeader();

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);
        costBreakdown.forEach((row, idx) => {
          checkPageBreak(6.5);
          pdf.setTextColor(0, 0, 0);
          const taxPaid = row.vat_amount + row.pph23_amount + row.other_tax_amount;
          const cells = [
            String(idx + 1),
            (row.customer_name || "-").slice(0, 34),
            money.format(row.total_cost),
            money.format(taxPaid),
            `${row.share_pct.toFixed(2)}%`,
          ];
          let rowX = left;
          costCols.forEach((col, colIdx) => {
            const tx = col.align === "right" ? rowX + col.width - 2 : col.align === "center" ? rowX + col.width / 2 : rowX + 2;
            pdf.text(cells[colIdx], tx, y + 4.2, { align: col.align });
            rowX += col.width;
          });
          pdf.setDrawColor(210, 215, 220);
          pdf.setLineWidth(0.15);
          pdf.line(left, y + 6, right, y + 6);
          y += 6;
        });
        y += 4;
      }

      // Footer disclaimer & page numbers on all pages (Pure Black)
      const totalPages = pdf.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        pdf.setDrawColor(0, 0, 0);
        pdf.setLineWidth(0.2);
        pdf.line(left, 287, right, 287);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.setTextColor(0, 0, 0);
        pdf.text("Confidential · PT Andima Transportindo Sales Overview Report", left, 291);
        pdf.text(`Page ${p} of ${totalPages}`, right, 291, { align: "right" });
      }

      // Save & trigger download
      pdf.save(`sales-overview-report-${startPeriod}-${endPeriod}.pdf`);
      showToast({
        title: language === "id" ? "Berkas PDF berhasil diunduh." : "PDF report downloaded successfully.",
        icon: "success",
      });
      onClose();
    } catch (err) {
      console.error("PDF export failed:", err);
      void showError({
        title: t("salesOverview.exportPdfFailed", "Failed to export PDF. Please try again."),
        language,
      });
    } finally {
      setIsExporting(false);
    }
  };

  // ==========================================
  // 2. EXCEL EXPORT (Professional Styled Table)
  // ==========================================
  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "PT Andima Transportindo";
      workbook.created = new Date();
      const worksheet = workbook.addWorksheet("Sales Overview Report");

      // Title Block
      worksheet.mergeCells("A1:E1");
      const titleCell = worksheet.getCell("A1");
      titleCell.value = "PT ANDIMA TRANSPORTINDO";
      titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF0F172A" } };

      worksheet.mergeCells("A2:E2");
      const subTitleCell = worksheet.getCell("A2");
      subTitleCell.value = "SALES OVERVIEW REPORT";
      subTitleCell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF1E293B" } };

      worksheet.mergeCells("A3:E3");
      const metaCell = worksheet.getCell("A3");
      const todayStr = new Date().toLocaleDateString(language === "id" ? "id-ID" : "en-US", { day: "2-digit", month: "short", year: "numeric" });
      metaCell.value = `Evaluation Period: ${periodLabel(startPeriod)} - ${periodLabel(endPeriod)} | Export Date: ${todayStr}`;
      metaCell.font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF64748B" } };

      let currentRow = 5;

      // Helper for styling table headers
      const styleHeaderRow = (rowNumber: number, colsCount: number) => {
        const row = worksheet.getRow(rowNumber);
        row.height = 24;
        for (let c = 1; c <= colsCount; c++) {
          const cell = row.getCell(c);
          cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF1E293B" }, // Professional Navy/Slate
          };
          cell.border = {
            top: { style: "thin", color: { argb: "FF0F172A" } },
            bottom: { style: "thin", color: { argb: "FF0F172A" } },
            left: { style: "thin", color: { argb: "FF0F172A" } },
            right: { style: "thin", color: { argb: "FF0F172A" } },
          };
          cell.alignment = { vertical: "middle" };
        }
      };

      // Helper for styling data rows
      const styleDataRow = (rowNumber: number, colsCount: number, isAlt: boolean = false) => {
        const row = worksheet.getRow(rowNumber);
        row.height = 20;
        for (let c = 1; c <= colsCount; c++) {
          const cell = row.getCell(c);
          cell.font = { name: "Calibri", size: 9.5 };
          if (isAlt) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFF8FAFC" },
            };
          }
          cell.border = {
            top: { style: "thin", color: { argb: "FFE2E8F0" } },
            bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
            left: { style: "thin", color: { argb: "FFE2E8F0" } },
            right: { style: "thin", color: { argb: "FFE2E8F0" } },
          };
          cell.alignment = { vertical: "middle" };
        }
      };

      // 1. Financial Metrics Summary
      if (anyCardsSelected && (summary || taxSummary)) {
        worksheet.getCell(`A${currentRow}`).value = "1. FINANCIAL & TAX METRICS SUMMARY";
        worksheet.getCell(`A${currentRow}`).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF0F172A" } };
        currentRow++;

        worksheet.getRow(currentRow).values = ["Metric Component", "Nominal Value", "Description"];
        styleHeaderRow(currentRow, 3);
        currentRow++;

        const metricRows: Array<[string, number | string, string, string]> = [];
        if (selectedCards.revenue) {
          metricRows.push(["Revenue", summary?.revenue ?? 0, '"Rp"#,##0', "Total Validated Sales Revenue"]);
        }
        if (selectedCards.cost) {
          metricRows.push(["Cost", summary?.cost ?? 0, '"Rp"#,##0', "Total Operational Cost"]);
        }
        if (selectedCards.salesProfit) {
          metricRows.push(["Profit", summary?.sales_profit ?? 0, '"Rp"#,##0', "Total Revenue - Cost"]);
        }
        if (selectedCards.outstanding) {
          metricRows.push(["Outstanding", summary?.total_outstanding ?? 0, '"Rp"#,##0', "Total Uncollected Invoices"]);
        }
        if (selectedCards.taxBaseDpp) {
          metricRows.push(["Tax Base (DPP)", taxSummary?.tax_base_dpp ?? 0, '"Rp"#,##0', "Tax Calculation Basis"]);
        }
        if (selectedCards.vat11) {
          metricRows.push(["VAT (11%)", taxSummary?.vat_amount ?? 0, '"Rp"#,##0', "Value-Added Tax"]);
        }
        if (selectedCards.whtPph23) {
          metricRows.push(["WHT PPh 23 (2%)", taxSummary?.pph23_amount ?? 0, '"Rp"#,##0', "Withheld by Customer"]);
        }
        if (selectedCards.otherTax) {
          metricRows.push(["Other Tax", taxSummary?.other_tax_amount ?? 0, '"Rp"#,##0', "PPh 22 / PPh 26 / Other Taxes"]);
        }
        if (selectedCards.dipIata) {
          metricRows.push(["DIP IATA", taxSummary?.dip_iata_amount ?? 0, '"Rp"#,##0', "IATA Organization"]);
        }
        if (selectedCards.totalTaxPaid) {
          metricRows.push(["Total Tax Paid", taxSummary?.total_tax_paid ?? 0, '"Rp"#,##0', "VAT + WHT + Others Tax"]);
        }

        metricRows.forEach(([label, val, fmt, note], idx) => {
          const row = worksheet.getRow(currentRow);
          row.getCell(1).value = label;
          row.getCell(2).value = val;
          row.getCell(2).numFmt = fmt;
          row.getCell(2).font = { name: "Calibri", size: 9.5, bold: true };
          row.getCell(3).value = note;
          styleDataRow(currentRow, 3, idx % 2 === 1);
          currentRow++;
        });
        currentRow += 2;
      }

      // 2. Monthly Financial Performance Trend
      if (includePerformanceTrend && filteredSeries.length > 0) {
        worksheet.getCell(`A${currentRow}`).value = "2. MONTHLY FINANCIAL PERFORMANCE TREND";
        worksheet.getCell(`A${currentRow}`).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF0F172A" } };
        currentRow++;

        worksheet.getRow(currentRow).values = ["Period", "Revenue", "Cost", "Sales Profit", "Outstanding"];
        styleHeaderRow(currentRow, 5);
        currentRow++;

        filteredSeries.forEach((pt, idx) => {
          const row = worksheet.getRow(currentRow);
          row.getCell(1).value = periodLabel(pt.period_month);
          row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };

          row.getCell(2).value = pt.revenue;
          row.getCell(2).numFmt = '"Rp"#,##0';

          row.getCell(3).value = pt.cost;
          row.getCell(3).numFmt = '"Rp"#,##0';

          row.getCell(4).value = pt.sales_profit;
          row.getCell(4).numFmt = '"Rp"#,##0';
          row.getCell(4).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF1D4ED8" } };

          row.getCell(5).value = pt.total_outstanding;
          row.getCell(5).numFmt = '"Rp"#,##0';
          row.getCell(5).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFB91C1C" } };

          styleDataRow(currentRow, 5, idx % 2 === 1);
          currentRow++;
        });
        currentRow += 2;
      }

      // 3. Overdue Alerts List (ALL DATA)
      if (includeAlerts && alerts.length > 0) {
        worksheet.getCell(`A${currentRow}`).value = `3. OVERDUE ALERTS (> 30 DAYS) - Total: ${alerts.length} Invoices`;
        worksheet.getCell(`A${currentRow}`).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF991B1B" } };
        currentRow++;

        worksheet.getRow(currentRow).values = ["Invoice No.", "Customer Name", "Due Date", "Overdue (Days)", "Total Amount"];
        styleHeaderRow(currentRow, 5);
        currentRow++;

        alerts.forEach((alert, idx) => {
          const row = worksheet.getRow(currentRow);
          row.getCell(1).value = alert.id;
          row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };

          row.getCell(2).value = alert.client;
          row.getCell(3).value = alert.due;
          row.getCell(3).alignment = { horizontal: "center", vertical: "middle" };

          row.getCell(4).value = `${alert.days} Days`;
          row.getCell(4).alignment = { horizontal: "center", vertical: "middle" };
          row.getCell(4).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFDC2626" } };

          row.getCell(5).value = alert.amount;
          row.getCell(5).numFmt = '"Rp"#,##0';
          row.getCell(5).font = { name: "Calibri", size: 9.5, bold: true };

          styleDataRow(currentRow, 5, idx % 2 === 1);
          currentRow++;
        });
        currentRow += 2;
      }

      // 4. Recent Documents (ALL DATA)
      if (includeDocuments && documents.length > 0) {
        worksheet.getCell(`A${currentRow}`).value = `4. RECENT DOCUMENT UPLOADS (${documents.length} Documents)`;
        worksheet.getCell(`A${currentRow}`).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF0F172A" } };
        currentRow++;

        worksheet.getRow(currentRow).values = ["Document File Name", "Document Type", "Upload Date", "Validation Status"];
        styleHeaderRow(currentRow, 4);
        currentRow++;

        documents.forEach((doc, idx) => {
          const row = worksheet.getRow(currentRow);
          row.getCell(1).value = doc.file_name;
          row.getCell(2).value = doc.document_type.replace(/_/g, " ");
          row.getCell(3).value = doc.uploaded_at.slice(0, 10);
          row.getCell(3).alignment = { horizontal: "center", vertical: "middle" };

          row.getCell(4).value = doc.validation_status.toUpperCase();
          row.getCell(4).alignment = { horizontal: "center", vertical: "middle" };
          row.getCell(4).font = {
            name: "Calibri",
            size: 9.5,
            bold: true,
            color: { argb: doc.validation_status === "validated" ? "FF047857" : "FFB91C1C" },
          };

          styleDataRow(currentRow, 4, idx % 2 === 1);
          currentRow++;
        });
      }

      // Auto-fit Column Widths
      worksheet.getColumn(1).width = 30;
      worksheet.getColumn(2).width = 38;
      worksheet.getColumn(3).width = 24;
      worksheet.getColumn(4).width = 22;
      worksheet.getColumn(5).width = 26;

      if (includeCustomerCostBreakdown && costBreakdown.length > 0) {
        const costSheet = workbook.addWorksheet("Customer Cost Breakdown");
        costSheet.getCell("A1").value = "CUSTOMER COST SHARE & COMPARISON";
        costSheet.getCell("A1").font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF0F172A" } };
        costSheet.getRow(3).values = [
          "No",
          "Customer Name",
          "Revenue",
          "Tax Base (DPP)",
          "VAT (11%)",
          "WHT PPh 23 (2%)",
          "Other Tax",
          "Total Cost",
          "Share (%)",
        ];
        const headerRow = costSheet.getRow(3);
        headerRow.height = 24;
        for (let c = 1; c <= 9; c++) {
          const cell = headerRow.getCell(c);
          cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
          cell.alignment = { vertical: "middle" };
        }
        costBreakdown.forEach((item, idx) => {
          const r = costSheet.getRow(idx + 4);
          r.values = [
            idx + 1,
            item.customer_name,
            item.revenue,
            item.tax_base_dpp,
            item.vat_amount,
            item.pph23_amount,
            item.other_tax_amount,
            item.total_cost,
            item.share_pct / 100,
          ];
          for (let c = 3; c <= 8; c++) r.getCell(c).numFmt = '"Rp"#,##0';
          r.getCell(9).numFmt = "0.00%";
        });
        costSheet.getColumn(1).width = 6;
        costSheet.getColumn(2).width = 34;
        for (let c = 3; c <= 8; c++) costSheet.getColumn(c).width = 18;
        costSheet.getColumn(9).width = 12;
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `sales-overview-report-${startPeriod}-${endPeriod}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast({
        title: language === "id" ? "Berkas Excel berhasil diunduh." : "Excel report downloaded successfully.",
        icon: "success",
      });
      onClose();
    } catch (err) {
      console.error("Excel export failed:", err);
      void showError({
        title: language === "id" ? "Gagal mengekspor berkas Excel. Silakan coba lagi." : "Failed to export Excel file. Please try again.",
        language,
      });
    } finally {
      setIsExporting(false);
    }
  };

  // ==========================================
  // 3. CSV EXPORT (Structured Abstract Plain Text)
  // ==========================================
  const handleExportCsv = () => {
    setIsExporting(true);
    try {
      const lines: string[] = [];
      lines.push("PT ANDIMA TRANSPORTINDO");
      lines.push("SALES OVERVIEW REPORT");
      lines.push(`Evaluation Period: ${periodLabel(startPeriod)} - ${periodLabel(endPeriod)}`);
      lines.push(`Export Date: ${new Date().toLocaleDateString(language === "id" ? "id-ID" : "en-US")}`);
      lines.push("");

      if (anyCardsSelected && (summary || taxSummary)) {
        lines.push("=== 1. FINANCIAL & TAX METRICS SUMMARY ===");
        lines.push("Metric Component,Value,Description");
        if (selectedCards.revenue) lines.push(`Revenue,${summary?.revenue ?? 0},Total Validated Sales Revenue`);
        if (selectedCards.cost) lines.push(`Cost,${summary?.cost ?? 0},Total Operational Cost`);
        if (selectedCards.salesProfit) lines.push(`Profit,${summary?.sales_profit ?? 0},Total Revenue - Cost`);
        if (selectedCards.outstanding) lines.push(`Outstanding,${summary?.total_outstanding ?? 0},Total Uncollected Invoices`);
        if (selectedCards.taxBaseDpp) lines.push(`Tax Base (DPP),${taxSummary?.tax_base_dpp ?? 0},Tax Calculation Basis`);
        if (selectedCards.vat11) lines.push(`VAT (11%),${taxSummary?.vat_amount ?? 0},Value-Added Tax`);
        if (selectedCards.whtPph23) lines.push(`WHT PPh 23 (2%),${taxSummary?.pph23_amount ?? 0},Withheld by Customer`);
        if (selectedCards.otherTax) lines.push(`Other Tax,${taxSummary?.other_tax_amount ?? 0},PPh 22 / PPh 26 / Other Taxes`);
        if (selectedCards.dipIata) lines.push(`DIP IATA,${taxSummary?.dip_iata_amount ?? 0},IATA Organization`);
        if (selectedCards.totalTaxPaid) lines.push(`Total Tax Paid,${taxSummary?.total_tax_paid ?? 0},VAT + WHT + Others Tax`);
        lines.push("");
      }

      if (includePerformanceTrend && filteredSeries.length > 0) {
        lines.push("=== 2. MONTHLY FINANCIAL PERFORMANCE TREND ===");
        lines.push("Period,Revenue,Cost,Sales Profit,Outstanding");
        filteredSeries.forEach((pt) => {
          lines.push(`"${periodLabel(pt.period_month)}",${pt.revenue},${pt.cost},${pt.sales_profit},${pt.total_outstanding}`);
        });
        lines.push("");
      }

      if (includeAlerts && alerts.length > 0) {
        lines.push(`=== 3. OVERDUE ALERTS (> 30 DAYS) (${alerts.length} Invoices) ===`);
        lines.push("Invoice No.,Customer Name,Due Date,Overdue (Days),Total Amount");
        alerts.forEach((a) => {
          const cleanClient = (a.client || "").replace(/"/g, '""');
          lines.push(`"${a.id}","${cleanClient}","${a.due}",${a.days},${a.amount}`);
        });
        lines.push("");
      }

      if (includeDocuments && documents.length > 0) {
        lines.push(`=== 4. RECENT DOCUMENT UPLOADS (${documents.length} Documents) ===`);
        lines.push("Document File Name,Document Type,Upload Date,Validation Status");
        documents.forEach((d) => {
          const cleanName = d.file_name.replace(/"/g, '""');
          lines.push(`"${cleanName}","${d.document_type}","${d.uploaded_at.slice(0, 10)}","${d.validation_status}"`);
        });
        lines.push("");
      }

      if (includeCustomerCostBreakdown && costBreakdown.length > 0) {
        lines.push(`=== 5. CUSTOMER COST SHARE & COMPARISON (${costBreakdown.length} Customers) ===`);
        lines.push("Customer Name,Revenue,Tax Base (DPP),VAT (11%),WHT PPh 23 (2%),Other Tax,Total Cost,Share (%)");
        costBreakdown.forEach((item) => {
          const cleanName = item.customer_name.replace(/"/g, '""');
          lines.push(`"${cleanName}",${item.revenue},${item.tax_base_dpp},${item.vat_amount},${item.pph23_amount},${item.other_tax_amount},${item.total_cost},${item.share_pct}`);
        });
      }

      const csvContent = lines.join("\n");
      const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `sales-overview-report-${startPeriod}-${endPeriod}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast({
        title: language === "id" ? "Berkas CSV berhasil diunduh." : "CSV report downloaded successfully.",
        icon: "success",
      });
      onClose();
    } catch (err) {
      console.error("CSV export failed:", err);
      void showError({
        title: language === "id" ? "Gagal mengekspor berkas CSV. Silakan coba lagi." : "Failed to export CSV file. Please try again.",
        language,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExport = () => {
    if (exportFormat === "PDF") return handleExportPdf();
    if (exportFormat === "XLSX") return handleExportExcel();
    if (exportFormat === "CSV") return handleExportCsv();
  };

  // ==========================================
  // PREVIEW RENDERERS
  // ==========================================
  const renderFullHeader = () => (
    <div className="border-b-2 border-slate-900 pb-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-sm font-extrabold text-slate-950 tracking-wide font-heading">
            PT ANDIMA TRANSPORTINDO
          </h1>
          <p className="text-[11px] font-bold text-slate-900 uppercase tracking-tight mt-0.5">
            Sales Overview Report
          </p>
        </div>
        <div className="text-left sm:text-right text-[10px] text-slate-500 shrink-0">
          <p>Format: {exportFormat} Document</p>
          <p>{new Date().toLocaleDateString(language === "id" ? "id-ID" : "en-US", { day: "2-digit", month: "short", year: "numeric" })}</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-slate-700 bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
        <span>{t("salesOverview.evaluationPeriod", "Evaluation Period")}: <strong>{periodLabel(startPeriod)} - {periodLabel(endPeriod)}</strong></span>
        <span>PT Andima Transportindo Internal Report</span>
      </div>
    </div>
  );

  const renderContinuationHeader = () => (
    <div className="border-b border-slate-900 pb-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-extrabold text-slate-950 tracking-wide font-heading">
            PT ANDIMA TRANSPORTINDO
          </h2>
          <p className="text-[10px] font-bold text-slate-800 uppercase tracking-tight">
            Sales Overview Report ({t("salesOverview.continued", "Continued")})
          </p>
        </div>
        <div className="text-left sm:text-right text-[9.5px] text-slate-600 shrink-0">
          <span>Period: <strong>{periodLabel(startPeriod)} - {periodLabel(endPeriod)}</strong></span>
        </div>
      </div>
    </div>
  );

  const renderPageFooter = (pageNum: number, totalPages: number) => (
    <div className="border-t border-slate-300 pt-3 text-[9px] text-slate-500 flex flex-wrap justify-between items-center gap-2 mt-6">
      <span>Confidential · PT Andima Transportindo Sales Overview Report</span>
      <span className="font-semibold text-slate-700 shrink-0">
        Page {pageNum} of {totalPages}
      </span>
    </div>
  );

  const renderCardsSection = () => {
    if (!anyCardsSelected || (!summary && !taxSummary)) return null;
    return (
      <div className="space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
          1. Financial &amp; Tax Metrics Summary
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {selectedCards.revenue && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">Revenue</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(summary?.revenue ?? 0)}</p>
              <p className="text-[9px] text-slate-500">Total Validated Sales Revenue</p>
            </div>
          )}
          {selectedCards.cost && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">Cost</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(summary?.cost ?? 0)}</p>
              <p className="text-[9px] text-slate-500">Total Operational Cost</p>
            </div>
          )}
          {selectedCards.salesProfit && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">Profit</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(summary?.sales_profit ?? 0)}</p>
              <p className="text-[9px] text-slate-500">Total Revenue - Cost</p>
            </div>
          )}
          {selectedCards.outstanding && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">Outstanding</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(summary?.total_outstanding ?? 0)}</p>
              <p className="text-[9px] text-slate-500">Total Uncollected Invoices</p>
            </div>
          )}
          {selectedCards.taxBaseDpp && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">Tax Base (DPP)</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(taxSummary?.tax_base_dpp ?? 0)}</p>
              <p className="text-[9px] text-slate-500">Tax Calculation Basis</p>
            </div>
          )}
          {selectedCards.vat11 && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">VAT (11%)</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(taxSummary?.vat_amount ?? 0)}</p>
              <p className="text-[9px] text-slate-500">Value-Added Tax</p>
            </div>
          )}
          {selectedCards.whtPph23 && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">WHT PPh 23 (2%)</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(taxSummary?.pph23_amount ?? 0)}</p>
              <p className="text-[9px] text-slate-500">Withheld by Customer</p>
            </div>
          )}
          {selectedCards.otherTax && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">Other Tax</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(taxSummary?.other_tax_amount ?? 0)}</p>
              <p className="text-[9px] text-slate-500">PPh 22 / PPh 26 / Other Taxes</p>
            </div>
          )}
          {selectedCards.dipIata && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">DIP IATA</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(taxSummary?.dip_iata_amount ?? 0)}</p>
              <p className="text-[9px] text-slate-500">IATA Organization</p>
            </div>
          )}
          {selectedCards.totalTaxPaid && (
            <div className="min-w-0 rounded border border-slate-300 bg-white p-2">
              <p className="text-[9px] font-bold uppercase text-slate-600">Total Tax Paid</p>
              <p className="text-xs font-extrabold text-slate-950 mt-0.5 break-words">{money.format(taxSummary?.total_tax_paid ?? 0)}</p>
              <p className="text-[9px] text-slate-500">VAT + WHT + Others Tax</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderCustomerCostSection = () => {
    if (!includeCustomerCostBreakdown || costBreakdown.length === 0) return null;
    return (
      <div className="space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
          5. Customer Cost Share &amp; Comparison ({costBreakdown.length})
        </h2>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full text-left text-[10px]">
            <thead className="bg-slate-100 text-slate-700 font-bold">
              <tr>
                <th className="px-2 py-1.5">Customer</th>
                <th className="px-2 py-1.5 text-right">Total Cost</th>
                <th className="px-2 py-1.5 text-right">Tax Paid</th>
                <th className="px-2 py-1.5 text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {costBreakdown.slice(0, 8).map((row) => (
                <tr key={row.customer_name}>
                  <td className="px-2 py-1 font-medium text-slate-800 truncate max-w-[160px]">{row.customer_name}</td>
                  <td className="px-2 py-1 text-right font-semibold">{money.format(row.total_cost)}</td>
                  <td className="px-2 py-1 text-right">{money.format(row.vat_amount + row.pph23_amount + row.other_tax_amount)}</td>
                  <td className="px-2 py-1 text-right font-bold">{row.share_pct.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderChartsSection = () => {
    if (!includePerformanceTrend || filteredSeries.length === 0) return null;
    return (
      <div className="space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1">
          2. Monthly Financial Performance Trend
        </h2>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full text-left text-[10px]">
            <thead className="border-b-2 border-slate-900 bg-white text-slate-900 font-bold">
              <tr>
                <th className="px-2 py-1.5">Period</th>
                <th className="px-2 py-1.5 text-right">Revenue</th>
                <th className="px-2 py-1.5 text-right">Cost</th>
                <th className="px-2 py-1.5 text-right">Sales Profit</th>
                <th className="px-2 py-1.5 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredSeries.map((row) => (
                <tr key={row.period_month} className="bg-white">
                  <td className="px-2 py-1 font-semibold">{periodLabel(row.period_month)}</td>
                  <td className="px-2 py-1 text-right">{money.format(row.revenue)}</td>
                  <td className="px-2 py-1 text-right">{money.format(row.cost)}</td>
                  <td className="px-2 py-1 text-right font-bold text-slate-950">{money.format(row.sales_profit)}</td>
                  <td className="px-2 py-1 text-right font-semibold text-slate-950">{money.format(row.total_outstanding)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderAlertsSection = () => {
    if (!includeAlerts || alerts.length === 0) return null;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between border-b border-slate-200 pb-1">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
            3. Overdue Alerts List (&gt; 30 Days)
          </h2>
          <span className="text-[10px] text-slate-700 font-semibold">{alerts.length} Invoices</span>
        </div>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full text-left text-[9.5px]">
            <thead className="border-b-2 border-slate-900 bg-white text-slate-900 font-bold">
              <tr>
                <th className="px-2 py-1.5">Invoice</th>
                <th className="px-2 py-1.5">Customer</th>
                <th className="px-2 py-1.5 text-center">Due Date</th>
                <th className="px-2 py-1.5 text-center">Overdue</th>
                <th className="px-2 py-1.5 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {alerts.slice(0, 5).map((a) => (
                <tr key={a.id} className="bg-white">
                  <td className="px-2 py-1 font-mono font-bold text-slate-950">{a.id}</td>
                  <td className="px-2 py-1 max-w-[140px] truncate">{a.client}</td>
                  <td className="px-2 py-1 text-center text-slate-700">{a.due}</td>
                  <td className="px-2 py-1 text-center font-bold text-slate-950">{a.days} Days</td>
                  <td className="px-2 py-1 text-right font-semibold text-slate-950">{money.format(a.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {alerts.length > 5 && (
          <p className="text-[9px] text-slate-500 italic">
            + {alerts.length - 5} other overdue invoices will be included in full in the exported file.
          </p>
        )}
      </div>
    );
  };

  const renderDocumentsSection = () => {
    if (!includeDocuments || documents.length === 0) return null;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between border-b border-slate-200 pb-1">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
            4. Recent Document Uploads
          </h2>
          <span className="text-[10px] text-slate-700 font-semibold">{documents.length} Documents</span>
        </div>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full text-left text-[9.5px]">
            <thead className="border-b-2 border-slate-900 bg-white text-slate-900 font-bold">
              <tr>
                <th className="px-2 py-1.5">Document Name</th>
                <th className="px-2 py-1.5">Type</th>
                <th className="px-2 py-1.5 text-center">Upload Date</th>
                <th className="px-2 py-1.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {documents.slice(0, 4).map((d) => (
                <tr key={d.id} className="bg-white">
                  <td className="px-2 py-1 font-semibold max-w-[150px] truncate text-slate-950">{d.file_name}</td>
                  <td className="px-2 py-1 text-slate-700">{d.document_type.replace(/_/g, " ")}</td>
                  <td className="px-2 py-1 text-center text-slate-700">{d.uploaded_at.slice(0, 10)}</td>
                  <td className="px-2 py-1 text-center font-bold text-slate-950">
                    {d.validation_status.toUpperCase()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 md:p-6 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="flex max-h-[94vh] sm:max-h-[92vh] h-[94vh] sm:h-[92vh] w-full max-w-6xl 2xl:max-w-7xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 bg-slate-50/80">
          <div className="min-w-0">
            <h2 id="export-modal-title" className="truncate text-sm sm:text-base font-bold text-slate-900 font-heading">
              {t("salesOverview.exportButton", "Sales Overview Export")}
            </h2>
            <p className="text-xs text-slate-500 truncate">
              {t("common.period", "Period")}: <strong className="text-slate-700">{periodLabel(startPeriod)} - {periodLabel(endPeriod)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="size-5" />
          </button>
        </header>

        {/* Modal Body: 2 Columns */}
        <div className="grid flex-1 grid-cols-1 md:grid-cols-[300px_1fr] lg:grid-cols-[360px_1fr] overflow-y-auto md:overflow-hidden">
          {/* Left Column: Checklist & Configuration */}
          <aside className="border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50 p-4 sm:p-5 md:overflow-y-auto space-y-5">
            {/* Format File Output Selector */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 font-heading">
                {t("salesOverview.exportFormatTitle", "Export Format")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setExportFormat("PDF")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition cursor-pointer ${exportFormat === "PDF"
                    ? "border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-600/20 shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  <FileText className="size-3.5 text-rose-600" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("XLSX")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition cursor-pointer ${exportFormat === "XLSX"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-600/20 shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  <FileSpreadsheet className="size-3.5 text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("CSV")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition cursor-pointer ${exportFormat === "CSV"
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-600/20 shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  <Table className="size-3.5 text-indigo-600" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Master Select All / Deselect All */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-heading">
                  {t("salesOverview.selectExportContent", "Select Report Content")}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t("salesOverview.selectedElements", "{selected} of {total} elements selected", {
                    selected: selectedCount,
                    total: totalSelectableCount,
                  })}
                </p>
              </div>
              <label
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer shadow-xs select-none whitespace-nowrap ${isAllSelected
                  ? "bg-blue-600 text-white hover:bg-blue-700"
                  : isPartiallySelected
                    ? "bg-blue-600/90 text-white hover:bg-blue-700"
                    : "border border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100"
                  }`}
              >
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = isPartiallySelected && !isAllSelected;
                  }}
                  onChange={toggleMasterSelectAll}
                  className="size-4 rounded accent-blue-600 cursor-pointer"
                />
                <span>{t("common.selectAll", "Select All")}</span>
              </label>
            </div>

            {/* 1. Metric Cards Group */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allCardsChecked}
                    onChange={toggleAllCards}
                    className="size-4 rounded accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.exportMetricCards", "1. Metric Cards")}</span>
                </label>
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                  {Object.values(selectedCards).filter(Boolean).length}/10
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 pl-5 text-xs text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.revenue}
                    onChange={(e) => setSelectedCards({ ...selectedCards, revenue: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.revenue", "Revenue")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.cost}
                    onChange={(e) => setSelectedCards({ ...selectedCards, cost: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.costRequirement", "Cost")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.salesProfit}
                    onChange={(e) => setSelectedCards({ ...selectedCards, salesProfit: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.salesProfit", "Profit")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.outstanding}
                    onChange={(e) => setSelectedCards({ ...selectedCards, outstanding: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.outstandingPeriod", "Outstanding")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.taxBaseDpp}
                    onChange={(e) => setSelectedCards({ ...selectedCards, taxBaseDpp: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.taxBaseDpp", "Tax Base (DPP)")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.vat11}
                    onChange={(e) => setSelectedCards({ ...selectedCards, vat11: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.vat11", "VAT (11%)")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.whtPph23}
                    onChange={(e) => setSelectedCards({ ...selectedCards, whtPph23: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.whtPph23", "WHT PPh 23 (2%)")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.otherTax}
                    onChange={(e) => setSelectedCards({ ...selectedCards, otherTax: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.otherTax", "Other Tax")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.dipIata}
                    onChange={(e) => setSelectedCards({ ...selectedCards, dipIata: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.dipIata", "DIP IATA")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCards.totalTaxPaid}
                    onChange={(e) => setSelectedCards({ ...selectedCards, totalTaxPaid: e.target.checked })}
                    className="size-3.5 accent-blue-600 cursor-pointer"
                  />
                  <span>{t("salesOverview.totalTaxPaid", "Total Tax Paid")}</span>
                </label>
              </div>
            </div>

            {/* 2. Monthly Financial Performance Trend (Single Unified Item) */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <label className="flex items-start justify-between gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                <div className="flex min-w-0 items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={includePerformanceTrend}
                    onChange={(e) => setIncludePerformanceTrend(e.target.checked)}
                    className="mt-0.5 size-4 shrink-0 rounded accent-blue-600 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900">{t("salesOverview.exportMonthlyPerformance", "2. Monthly Financial Performance")}</span>
                    <p className="text-[10px] font-normal text-slate-500 mt-0.5">
                      {t("salesOverview.exportMonthlyPerformanceDesc", "Monthly trend table of Revenue, Cost, Profit & Outstanding")}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                  {filteredSeries.length} {t("common.months", "Months")}
                </span>
              </label>
            </div>

            {/* 3. Overdue Alerts List */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                <div className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeAlerts}
                    onChange={(e) => setIncludeAlerts(e.target.checked)}
                    className="size-4 shrink-0 rounded accent-blue-600 cursor-pointer"
                  />
                  <span className="min-w-0">{t("salesOverview.exportOverdueAlerts", "3. Overdue Alerts List")}</span>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                  {alerts.length} {t("common.invoicesTitle", "Invoices")}
                </span>
              </label>
            </div>

            {/* 4. Recent Documents */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                <div className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeDocuments}
                    onChange={(e) => setIncludeDocuments(e.target.checked)}
                    className="size-4 shrink-0 rounded accent-blue-600 cursor-pointer"
                  />
                  <span className="min-w-0">{t("salesOverview.exportRecentDocuments", "4. Recent Documents")}</span>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  {documents.length} {t("common.files", "Files")}
                </span>
              </label>
            </div>

            {/* 5. Customer Cost Breakdown */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <label className="flex items-start justify-between gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                <div className="flex min-w-0 items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={includeCustomerCostBreakdown}
                    onChange={(e) => setIncludeCustomerCostBreakdown(e.target.checked)}
                    className="mt-0.5 size-4 shrink-0 rounded accent-blue-600 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900">{t("salesOverview.exportCustomerCost", "5. Customer Cost Breakdown")}</span>
                    <p className="text-[10px] font-normal text-slate-500 mt-0.5">
                      {t("salesOverview.exportCustomerCostDesc", "Company Cost Share (%) & Cost Comparison per Customer")}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                  {costBreakdown.length} {t("salesOverview.customersCount", "customers")}
                </span>
              </label>
            </div>
          </aside>

          {/* Right Column: Live Document Preview */}
          <section className="flex flex-col items-center bg-slate-200/70 p-3 sm:p-5 lg:p-8 overflow-y-auto">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 w-full max-w-[620px] text-xs text-slate-500 font-medium">
              <span>
                {t("salesOverview.reportPreview", "Report Document Preview")} ({exportFormat}){" "}
                <strong className="text-slate-700">
                  {exportFormat === "PDF" && `(${selectedCount === 0 ? "1" : previewPages.length} ${t("common.pages", "Pages")})`}
                </strong>
              </span>
              <span className="text-[11px] text-slate-600 font-semibold">
                {periodLabel(startPeriod)} - {periodLabel(endPeriod)}
              </span>
            </div>

            {selectedCount === 0 || previewPages.length === 0 ? (
              <article className="w-full max-w-[620px] min-h-[480px] sm:min-h-[720px] lg:min-h-[840px] rounded-sm border border-slate-300 bg-white p-4 sm:p-7 text-slate-900 shadow-xl flex flex-col justify-between text-xs font-sans">
                <div>
                  {renderFullHeader()}
                  <div className="py-16 sm:py-28 text-center text-slate-400">
                    <Square className="size-8 mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-semibold">{t("salesOverview.noContentSelected", "No content selected yet.")}</p>
                    <p className="text-[11px]">{t("salesOverview.noContentSelectedHint", "Check the components on the left menu to display them in the report.")}</p>
                  </div>
                </div>
                {renderPageFooter(1, 1)}
              </article>
            ) : (
              previewPages.map((pageSections, pageIdx) => (
                <article
                  key={pageIdx}
                  className="w-full max-w-[620px] min-h-[480px] sm:min-h-[720px] lg:min-h-[840px] rounded-sm border border-slate-300 bg-white p-4 sm:p-7 text-slate-900 shadow-xl flex flex-col justify-between text-xs font-sans mb-6 last:mb-0 transition-all"
                >
                  <div className="space-y-5">
                    {pageIdx === 0 ? renderFullHeader() : renderContinuationHeader()}
                    {pageSections.map((sec) => (
                      <React.Fragment key={sec}>
                        {sec === "cards" && renderCardsSection()}
                        {sec === "charts" && renderChartsSection()}
                        {sec === "customerCost" && renderCustomerCostSection()}
                        {sec === "alerts" && renderAlertsSection()}
                        {sec === "documents" && renderDocumentsSection()}
                      </React.Fragment>
                    ))}
                  </div>
                  {renderPageFooter(pageIdx + 1, previewPages.length)}
                </article>
              ))
            )}
          </section>
        </div>

        {/* Modal Footer Actions */}
        <footer className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 sm:py-3.5">
          <p className="text-xs text-slate-600">
            {selectedCount === 0 ? (
              <span className="text-amber-700 font-semibold">{t("salesOverview.selectAtLeastOne", "Select at least 1 component to export.")}</span>
            ) : (
              <span>
                {t("salesOverview.readyToExport", "Ready to export")}{" "}
                <strong className="text-slate-900">
                  {t("salesOverview.selectedSections", "{count} selected section(s)", { count: selectedCount })}
                </strong>{" "}
                {t("salesOverview.toFormat", "to")}{" "}
                <strong className="text-blue-700">
                  {exportFormat === "PDF" ? "PDF (.pdf)" : exportFormat === "XLSX" ? "Excel (.xlsx)" : "CSV (.csv)"}
                </strong>
                .
              </span>
            )}
          </p>
          <div className="flex w-full sm:w-auto items-center justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              className="flex-1 sm:flex-none rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              {t("common.cancel", "Cancel")}
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting || selectedCount === 0}
              className={`inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg px-4 sm:px-5 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50 transition cursor-pointer whitespace-nowrap ${exportFormat === "PDF"
                ? "bg-rose-600 hover:bg-rose-700"
                : exportFormat === "XLSX"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-indigo-600 hover:bg-indigo-700"
                }`}
            >
              <Download className="size-4" />
              {isExporting
                ? t("salesOverview.generating", "Generating {format}...", { format: exportFormat })
                : exportFormat === "PDF"
                  ? t("salesOverview.exportPdf", "Export PDF")
                  : exportFormat === "XLSX"
                    ? t("salesOverview.exportExcel", "Export Excel (.xlsx)")
                    : t("salesOverview.exportCsv", "Export CSV (.csv)")}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
