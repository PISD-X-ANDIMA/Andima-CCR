"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import Link from "next/link";
import { UploadCloud, X } from "lucide-react";
import {
  Workspace,
  Filters,
  Card,
  LoadState,
  Notice,
  SalesTable,
  HistoryTable,
  Modal,
  Status,
  buttonClass,
  secondaryClass,
  fieldClass,
} from "@/components/c2-workspace";
import {
  api,
  amount,
  money,
  number,
  query,
  useApi,
  usePeriod,
  type Evidence,
  type SalesRecord,
  type ValidationData,
  type UserInfo,
} from "@/lib/c2-client";
import { formatPeriodLabel, useLang } from "@/lib/c2-i18n";

const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function getCurrentMaxMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function formatToIndonesianPeriod(val: string): string {
  if (!val) return "";
  const iso = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(val.trim());
  if (iso) {
    const monthIdx = Number(iso[2]) - 1;
    return `${MONTHS_ID[monthIdx]} ${iso[1]}`;
  }
  return val;
}

function toMonthInputValue(periodStr: string): string {
  if (!periodStr) return "";
  const parts = periodStr.trim().split(" ");
  if (parts.length === 2) {
    const idx = MONTHS_ID.findIndex((m) => m.toLowerCase() === parts[0].toLowerCase());
    if (idx >= 0) {
      const monthNum = String(idx + 1).padStart(2, "0");
      return `${parts[1]}-${monthNum}`;
    }
  }
  if (/^\d{4}-\d{2}$/.test(periodStr)) return periodStr;
  return "";
}

function isFuturePeriod(periodStr: string): boolean {
  const ym = toMonthInputValue(periodStr);
  if (!ym) return false;
  const maxYm = getCurrentMaxMonth();
  return ym > maxYm;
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

function translateServerError(text: string, isEn: boolean): string {
  if (!isEn) return text;
  return text
    .replace(/Baris\s+(\d+)\s*:\s*Header harus tepat (\d+) kolom/gi, "Row $1: Header must contain exactly $2 columns")
    .replace(/Header harus tepat (\d+) kolom/gi, "Header must contain exactly $1 columns")
    .replace(/Periode harus menjadi kolom pada setiap baris\.?/gi, "Periode must be included as a column on every row.")
    .replace(/Berkas yang sama sudah disimpan untuk periode ini\.?/gi, "The same file has already been saved for this period.")
    .replace(/Periode sudah divalidasi dan tidak dapat dimutasi\.?/gi, "This period has been validated and cannot be modified.")
    .replace(/Hanya CSV atau XLSX dengan tipe berkas yang sesuai dapat diunggah\.?/gi, "Only CSV or XLSX files with a valid file type can be uploaded.")
    .replace(/Isi Company Sales Report tidak valid\.?/gi, "Company Sales Report content is invalid.")
    .replace(/Ukuran berkas maksimum 25 MB\.?/gi, "Maximum file size is 25 MB.")
    .replace(/Berkas wajib dilampirkan\.?/gi, "A file attachment is required.")
    .replace(/\bBaris\s+(\d+)\s*:/gi, "Row $1:");
}

function UploadErrorNotice({ message, isEn }: { message: string; isEn: boolean }) {
  const headerMatch = message.match(/^(.*?kolom)\s*:\s*([\s\S]+)$/i);

  if (headerMatch) {
    const heading = translateServerError(headerMatch[1].trim(), isEn);
    const rest = headerMatch[2].trim();
    const sentenceSplit = rest.split(/(?<!No)\.\s+(?=[A-Z])/);
    const rawColumns = sentenceSplit[0] ?? "";
    const extraNotes = sentenceSplit
      .slice(1)
      .map((item) => translateServerError(item.trim(), isEn))
      .filter(Boolean);

    const columns = rawColumns
      .replace(/\.$/, "")
      .split(",")
      .map((col) => col.trim())
      .filter(Boolean);

    return (
      <Notice error>
        <div className="space-y-2.5 text-sm">
          <p className="font-semibold">{heading}:</p>
          {columns.length > 0 && (
            <ol className="columns-1 gap-x-8 space-y-1 sm:columns-2 lg:columns-3">
              {columns.map((col, idx) => (
                <li key={`${col}-${idx}`} className="flex items-baseline gap-2 break-inside-avoid">
                  <span className="w-6 shrink-0 text-right font-medium tabular-nums">{idx + 1}.</span>
                  <span>{col}</span>
                </li>
              ))}
            </ol>
          )}
          {extraNotes.length > 0 && (
            <ul className="list-disc space-y-1 border-t border-red-200/80 pl-5 pt-2">
              {extraNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      </Notice>
    );
  }

  const translated = translateServerError(message, isEn);
  const points = translated
    .split(/\n+|;\s+|(?<!No)\.\s+(?=[A-Z])/)
    .map((item) => item.trim().replace(/\.$/, ""))
    .filter(Boolean);

  if (points.length > 1) {
    return (
      <Notice error>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {points.map((point, idx) => (
            <li key={idx}>{point}.</li>
          ))}
        </ul>
      </Notice>
    );
  }

  return <Notice error>{translated}</Notice>;
}

function SuccessToast({
  title,
  lines,
  onClose,
}: {
  title: string;
  lines: string[];
  onClose: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-6 top-20 z-50 w-[min(92vw,380px)] rounded-xl border border-[#74d6a8] bg-[#d6efe2] px-4 py-3.5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#064e3b]">{title}</p>
          <div className="mt-1 space-y-0.5 text-sm leading-snug text-[#047857]">
            {lines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="rounded-md p-1 text-[#064e3b]/70 transition-colors hover:bg-emerald-200/60 hover:text-[#064e3b]"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

interface Draft {
  draftId: string;
  upload_id: string;
  period: string;
  records: SalesRecord[];
  warnings: string[];
}

export default function DataUploadPage() {
  const { lang, isEn } = useLang();
  const filter = usePeriod();
  const user = useApi<UserInfo>("/api/auth/me");
  const history = useApi<Evidence[]>(
    filter.period ? query("/api/v1/cost-evidence/history", { period: filter.period }) : null
  );
  const status = useApi<ValidationData>(
    filter.period ? query("/api/v1/cost-validation/summary", { period: filter.period }) : null
  );

  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [toastLines, setToastLines] = useState<string[] | null>(null);

  useEffect(() => {
    if (!toastLines) return;
    const timer = window.setTimeout(() => setToastLines(null), 2000);
    return () => window.clearTimeout(timer);
  }, [toastLines]);

  const maxAllowedMonth = useMemo(() => getCurrentMaxMonth(), []);
  const maxAllowedLabel = useMemo(
    () => formatPeriodLabel(formatToIndonesianPeriod(maxAllowedMonth), lang),
    [maxAllowedMonth, lang]
  );
  const currentMonthValue = useMemo(() => toMonthInputValue(filter.period), [filter.period]);
  const futureBlocked = useMemo(() => isFuturePeriod(filter.period), [filter.period]);

  const locked = Boolean(status.data?.validation?.is_validated);
  const isInitialLoading = filter.loading || status.loading || user.loading;
  const loadError = filter.error || status.error || user.error;

  const disabled =
    busy ||
    locked ||
    futureBlocked ||
    !filter.period ||
    isInitialLoading ||
    Boolean(status.error) ||
    !user.data;

  function changePeriod(value: string) {
    if (busy) return;
    const formatted = formatToIndonesianPeriod(value);
    const displayLabel = formatPeriodLabel(formatted, lang);
    setDraft(null);
    setFileName("");
    setNotice(undefined);

    if (isFuturePeriod(formatted)) {
      filter.setPeriod(formatted);
      setError(
        isEn
          ? `Period ${displayLabel} has not started yet. Data uploads are only allowed up to the current month (${maxAllowedLabel}).`
          : `Periode ${displayLabel} belum berjalan. Unggahan data hanya diizinkan maksimal sampai bulan berjalan (${maxAllowedLabel}).`
      );
      return;
    }

    setError(undefined);
    filter.setPeriod(formatted);
  }

  async function preview(file: File | undefined) {
    if (!file || disabled) return;
    if (isFuturePeriod(filter.period)) {
      const displayPeriod = formatPeriodLabel(filter.period, lang);
      setError(
        isEn
          ? `Cannot upload data for a future month (${displayPeriod}). Maximum allowed period is ${maxAllowedLabel}.`
          : `Tidak dapat mengunggah data untuk bulan mendatang (${displayPeriod}). Maksimal periode yang diizinkan adalah ${maxAllowedLabel}.`
      );
      return;
    }

    setError(undefined);
    setNotice(undefined);
    setDraft(null);
    setFileName(file.name);

    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      setError(
        isEn
          ? "Please select a Company Sales Report file in .csv or .xlsx format."
          : "Pilih berkas Laporan Penjualan Perusahaan berformat .csv atau .xlsx."
      );
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError(isEn ? "Maximum file size is 25 MB." : "Ukuran berkas maksimal 25 MB.");
      return;
    }

    const form = new FormData();
    form.set("file", file);
    form.set("period", formatToIndonesianPeriod(filter.period));

    setBusy(true);
    try {
      const res = await api<Draft>("/api/v1/cost-ingestion/upload", {
        method: "POST",
        body: form,
      });
      if (isFuturePeriod(res.period)) {
        const resDisplay = formatPeriodLabel(res.period, lang);
        setError(
          isEn
            ? `File rejected: File contents indicate a future month (${resDisplay}). Maximum allowed period is ${maxAllowedLabel}.`
            : `Berkas ditolak: Isi berkas menunjukkan bulan mendatang (${resDisplay}). Maksimal periode yang diizinkan adalah ${maxAllowedLabel}.`
        );
        return;
      }
      setDraft(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : isEn ? "Failed to generate preview." : "Pratinjau gagal dibuat."
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function commit() {
    if (!draft || busy || isFuturePeriod(draft.period)) return;
    setBusy(true);
    setError(undefined);
    try {
      const saved = await api<{ upload_id: string; inserted_rows: number }>("/api/v1/cost-ingestion/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftId: draft.draftId }),
      });
      const totalRows = saved.inserted_rows ?? draft.records.length;
      const periodLabel = formatPeriodLabel(draft.period, lang);
      setNotice(
        isEn
          ? `Saved successfully: ${number(totalRows)} rows. Upload ID: ${saved.upload_id}. Upload timestamp is recorded in history.`
          : `Penyimpanan berhasil: ${number(totalRows)} baris. ID unggahan: ${saved.upload_id}. Waktu unggah tercatat pada riwayat.`
      );
      setToastLines(
        isEn
          ? [
              `You have successfully uploaded ${number(totalRows)} rows for ${periodLabel}!`,
              "Please check the upload history table for details.",
            ]
          : [
              `Data sebanyak ${number(totalRows)} baris untuk ${periodLabel} berhasil diunggah!`,
              "Silakan periksa tabel riwayat unggahan untuk rinciannya.",
            ]
      );
      setDraft(null);
      setConfirm(false);
      history.reload();
      status.reload();
      filter.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : isEn ? "Save failed." : "Penyimpanan gagal.");
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  const draftSum = (
    key: "sub_total" | "vat_amount" | "pph23_amount" | "others_cost" | "dip_iata_cost" | "total_cost"
  ) => draft?.records.reduce((total, row) => total + amount(row[key]), 0) ?? 0;

  const draftVat1_1 =
    draft?.records.reduce(
      (total, row) =>
        total + readAmount(row as unknown as Record<string, unknown>, ["vat_1_1", "vat_1_1_amount"]),
      0
    ) ?? 0;

  const draftVatTotal = draftSum("vat_amount") + draftVat1_1;
  const draftPph23Total = draftSum("pph23_amount");
  const draftOthersTaxTotal = draftSum("others_cost");
  const draftTotalTaxPaid = draftVatTotal + draftPph23Total + draftOthersTaxTotal;

  const draftKpiItems = draft
    ? [
        {
          label: isEn ? "Tax Base (DPP)" : "DPP (Dasar Pengenaan Pajak)",
          value: money(draftSum("sub_total")),
          detail: isEn ? "Tax calculation basis" : "Basis perhitungan pajak",
        },
        {
          label: isEn ? "VAT (11% + 1.1%)" : "PPN (11% + 1,1%)",
          value: money(draftVatTotal),
          detail: isEn ? "Value-Added Tax" : "Pajak Pertambahan Nilai",
        },
        {
          label: isEn ? "WHT PPh 23 (2%)" : "PPh 23 (2%)",
          value: money(draftPph23Total),
          detail: isEn ? "Withheld by customer" : "Dipungut oleh pelanggan",
        },
        {
          label: isEn ? "Others Tax" : "Pajak Lainnya",
          value: money(draftOthersTaxTotal),
          detail: isEn ? "PPh 22 / PPh 26 / other taxes" : "PPh 22 / PPh 26 / pajak lainnya",
        },
        {
          label: "DIP IATA",
          value: money(draftSum("dip_iata_cost")),
          detail: isEn ? "IATA organization fees" : "Biaya organisasi IATA",
        },
        {
          label: isEn ? "Total Tax Paid" : "Total Pajak Dibayar",
          value: money(draftTotalTaxPaid),
          detail: isEn
            ? "VAT 11% + VAT 1.1% + WHT + Others Tax"
            : "PPN 11% + PPN 1,1% + PPh 23 + Pajak Lainnya",
        },
      ]
    : [];

  return (
    <Workspace title="" description="">
      {toastLines && (
        <SuccessToast
          title={isEn ? "SUCCEED" : "BERHASIL"}
          lines={toastLines}
          onClose={() => setToastLines(null)}
        />
      )}

      {/* Header disamakan persis dengan Tax Component Tracing */}
      <div className="-mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-[32px]">
            {isEn ? "Data Upload" : "Unggah Data"}
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-600">
            {isEn
              ? "Import monthly cost data via CSV or Excel"
              : "Impor data biaya bulanan melalui CSV atau Excel"}
          </p>
        </div>
        <Link href="/evidence" className={`${buttonClass} mt-0.5 shrink-0`}>
          {isEn ? "View Evidence" : "Lihat Bukti Dokumen"}
        </Link>
      </div>

      <Filters
        {...filter}
        periods={filter.periods.filter((p) => !isFuturePeriod(p))}
        loading={isInitialLoading || history.loading}
        onPeriod={changePeriod}
        refresh={() => {
          filter.reload();
          history.reload();
          status.reload();
        }}
      />

      <Card title={isEn ? "Calendar" : "Kalender"}>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <label htmlFor="report-calendar-month" className="text-xs font-semibold text-slate-600">
            {isEn ? "Report calendar" : "Periode laporan"}
            <input
              id="report-calendar-month"
              name="report_calendar"
              type="month"
              value={currentMonthValue}
              max={maxAllowedMonth}
              className={`${fieldClass} mt-1.5 h-[42px] min-w-[210px]`}
              disabled={busy || isInitialLoading}
              onChange={(event) => {
                if (event.target.value) changePeriod(event.target.value);
              }}
            />
          </label>

          <div className="flex min-h-[54px] flex-col items-end justify-end text-xs font-medium text-slate-600">
            {isInitialLoading ? (
              <div className="animate-[pulse_0.9s_ease-in-out_infinite] space-y-2">
                <div className="h-4 w-48 rounded bg-slate-200" />
                <div className="ml-auto h-6 w-28 rounded-md bg-slate-200" />
              </div>
            ) : (
              <>
                {user.data && (
                  <p>
                    {user.data.name} · {user.data.role}
                  </p>
                )}
                {status.data && (
                  <div className="mt-1.5">
                    <Status validated={locked} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {loadError && (
          <LoadState
            loading={false}
            error={loadError}
            onRetry={() => {
              status.reload();
              user.reload();
            }}
          />
        )}

        {isInitialLoading ? (
          <Notice>
            {isEn
              ? "Checking period status and upload permissions..."
              : "Memeriksa status periode dan izin unggahan..."}
          </Notice>
        ) : futureBlocked ? (
          <Notice error>
            {isEn
              ? `Period ${formatPeriodLabel(filter.period, lang)} has not started yet. Uploads for future months are locked (maximum allowed period: ${maxAllowedLabel}).`
              : `Periode ${formatPeriodLabel(filter.period, lang)} belum berjalan. Sistem mengunci unggahan untuk bulan mendatang (maksimal periode yang diizinkan: ${maxAllowedLabel}).`}
          </Notice>
        ) : locked ? (
          <Notice>
            {isEn
              ? "This period has been validated and locked. New uploads cannot be saved to a locked period."
              : "Periode ini telah disahkan dan dikunci. Unggahan baru tidak dapat disimpan pada periode yang sudah terkunci."}
          </Notice>
        ) : (
          <Notice>
            {isEn
              ? "This period is open and ready to receive CSV or XLSX uploads."
              : "Periode ini masih terbuka dan siap menerima unggahan berkas CSV atau XLSX."}
          </Notice>
        )}

        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (event.dataTransfer.files.length > 1) {
              setError(isEn ? "Upload one file at a time." : "Unggah satu berkas setiap kali.");
            } else {
              void preview(event.dataTransfer.files[0]);
            }
          }}
          className={`mt-4 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragging
              ? "border-sky-600 bg-sky-100"
              : disabled
              ? "border-slate-200 bg-slate-100/70 opacity-75"
              : "border-slate-300 bg-slate-50"
          }`}
        >
          <UploadCloud className="mx-auto mb-3 text-sky-700" size={36} />
          <p className="text-sm font-semibold text-slate-800">
            {isEn
              ? "Drag & drop your Company Sales Report file here"
              : "Tarik berkas Laporan Penjualan Perusahaan ke sini"}
          </p>
          <p className="mb-4 mt-1.5 text-xs text-slate-500">
            {isEn
              ? "CSV or XLSX · max 25 MB · current or past months only"
              : "CSV atau XLSX · maksimal 25 MB · maksimal periode bulan ini"}
          </p>
          <input
            ref={input}
            id="sales-report-file"
            name="sales_report_file"
            type="file"
            className="sr-only"
            accept=".csv,.xlsx"
            aria-label={isEn ? "Select Company Sales Report" : "Pilih Laporan Penjualan Perusahaan"}
            disabled={disabled}
            onChange={(event) => void preview(event.target.files?.[0])}
          />
          <button
            type="button"
            className={buttonClass}
            disabled={disabled}
            onClick={() => input.current?.click()}
          >
            {busy ? (isEn ? "Processing…" : "Memproses…") : isEn ? "Choose file" : "Pilih berkas"}
          </button>
          <p className="mt-3 min-h-[20px] break-all text-xs font-medium text-slate-700">{fileName}</p>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          {isEn
            ? "Required columns: Period, Job Number, Company, MAWB No., CW, Destination, Invoice Nominal, Tax Base (Sub Total), VAT (11% + 1.1%), WHT PPh 23, Others Tax, DIP IATA, Total Cost, and Profit."
            : "Kolom wajib: Periode, Nomor Pekerjaan, Perusahaan, No. MAWB, CW, Destinasi, Nominal Faktur, DPP (Sub Total), PPN (11% + 1,1%), PPh 23, Pajak Lainnya, DIP IATA, Total Biaya, dan Keuntungan."}
        </p>
      </Card>

      {error && <UploadErrorNotice message={error} isEn={isEn} />}
      {notice && <Notice>{notice}</Notice>}

      {draft && (
        <>
          {/* 6 Kartu KPI Pratinjau (ukuran & gaya sama persis dengan Tax Component Tracing) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {draftKpiItems.map((item) => (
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

          {draft.warnings?.map((warning, index) => (
            <Notice key={index}>{warning}</Notice>
          ))}

          <Card
            title={
              isEn
                ? `14-Column Preview · ${formatPeriodLabel(draft.period, lang)}`
                : `Pratinjau 14 Kolom · ${formatPeriodLabel(draft.period, lang)}`
            }
            action={
              <button
                type="button"
                className={buttonClass}
                disabled={busy || locked || futureBlocked}
                onClick={() => setConfirm(true)}
              >
                {isEn ? "Confirm Save" : "Konfirmasi Penyimpanan"}
              </button>
            }
          >
            <SalesTable records={draft.records} />
          </Card>
        </>
      )}

      <Card title={isEn ? "Period Upload History" : "Riwayat Unggahan Periode"}>
        <LoadState
          loading={isInitialLoading || history.loading}
          error={!isInitialLoading ? history.error : undefined}
          onRetry={history.reload}
          variant="table-inner"
          rows={4}
        />
        {!isInitialLoading && !history.loading && history.data && <HistoryTable rows={history.data} />}
      </Card>

      {confirm && draft && (
        <Modal
          title={
            isEn
              ? "Confirm Company Sales Report Save"
              : "Konfirmasi Penyimpanan Laporan Penjualan Perusahaan"
          }
          onClose={() => setConfirm(false)}
          busy={busy}
        >
          <p className="text-sm leading-relaxed text-slate-700">
            {isEn ? (
              <>
                Save <strong>{number(draft.records.length)} rows</strong> from <strong>{fileName}</strong> for period{" "}
                <strong>{formatPeriodLabel(draft.period, lang)}</strong>? Cost records and upload history will be
                saved together.
              </>
            ) : (
              <>
                Simpan <strong>{number(draft.records.length)} baris</strong> dari <strong>{fileName}</strong> untuk
                periode <strong>{formatPeriodLabel(draft.period, lang)}</strong>? Data biaya dan riwayat unggahan
                akan disimpan bersama.
              </>
            )}
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className={secondaryClass} disabled={busy} onClick={() => setConfirm(false)}>
              {isEn ? "Back to preview" : "Kembali ke pratinjau"}
            </button>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => void commit()}>
              {busy ? (isEn ? "Saving…" : "Menyimpan…") : isEn ? "Save data" : "Simpan data"}
            </button>
          </div>
        </Modal>
      )}
    </Workspace>
  );
}