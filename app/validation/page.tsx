"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import {
  Workspace,
  Filters,
  LoadState,
  Card,
  HistoryTable,
  DataTable,
  Modal,
  Notice,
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
  type Audit,
  type ValidationData,
  type UserInfo,
} from "@/lib/c2-client";
import { formatPeriodLabel, formatTimestamp, useLang } from "@/lib/c2-i18n";

function splitValidator(
  name?: string | null,
  role?: string | null,
  isEn = false
): { name: string; role: string } {
  const cleanName = (name ?? "").trim();
  const cleanRole = (role ?? "").trim();
  if (!cleanName && !cleanRole) {
    return { name: isEn ? "Not recorded" : "Belum tercatat", role: "" };
  }
  const match = cleanName.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (match) {
    return { name: match[1].trim(), role: cleanRole || match[2].trim() };
  }
  return { name: cleanName || cleanRole, role: cleanName ? cleanRole : "" };
}

function ValidationContentSkeleton() {
  const { isEn } = useLang();
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={isEn ? "Loading validation" : "Memuat validasi"}
      className="space-y-6 animate-[pulse_0.9s_ease-in-out_infinite]"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="h-5 w-56 rounded bg-slate-200" />
          <div className="h-6 w-32 rounded-md bg-emerald-100/80" />
        </div>
        <div className="h-4 w-80 max-w-full rounded bg-slate-200/80" />
        <div className="mt-4 space-y-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-4">
          <div className="h-3.5 w-2/3 rounded bg-slate-200" />
          <div className="h-3.5 w-1/3 rounded bg-slate-200/80" />
          <div className="h-3.5 w-1/2 rounded bg-slate-200/80" />
        </div>
        <div className="mt-4 h-10 w-36 rounded-lg bg-slate-200" />
      </div>

      {/* 6 Tile KPI (3 kolom x 2 baris) */}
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

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 h-5 w-72 max-w-full rounded bg-slate-200" />
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <div className="grid grid-cols-7 gap-4 bg-slate-50 px-4 py-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-3.5 rounded bg-slate-200" />
            ))}
          </div>
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 4 }).map((_, rowIdx) => (
              <div key={rowIdx} className="grid grid-cols-7 items-center gap-4 px-4 py-3.5">
                {Array.from({ length: 7 }).map((__, colIdx) => (
                  <div key={colIdx} className="h-3.5 rounded bg-slate-200/80" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 h-5 w-52 rounded bg-slate-200" />
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <div className="grid grid-cols-6 gap-4 bg-slate-50 px-4 py-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-3.5 rounded bg-slate-200" />
            ))}
          </div>
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 3 }).map((_, rowIdx) => (
              <div key={rowIdx} className="grid grid-cols-6 items-center gap-4 px-4 py-3.5">
                {Array.from({ length: 6 }).map((__, colIdx) => (
                  <div key={colIdx} className="h-3.5 rounded bg-slate-200/80" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ValidationPage() {
  const { lang, isEn } = useLang();
  const filter = usePeriod();
  const user = useApi<UserInfo>("/api/auth/me");
  const result = useApi<ValidationData>(
    filter.period ? query("/api/v1/cost-validation/summary", { period: filter.period }) : null
  );
  const audit = useApi<Audit[]>(
    filter.period ? query("/api/v1/cost-validation/audit-logs", { period: filter.period }) : null
  );

  const [confirm, setConfirm] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [successPeriod, setSuccessPeriod] = useState<string | null>(null);

  const data = result.data;
  const isLoading = filter.loading || result.loading;
  const loadError = filter.error || result.error;
  const locked = Boolean(data?.validation?.is_validated);
  const periodLabel = formatPeriodLabel(filter.period, lang);
  const validator = splitValidator(
    data?.validation?.validated_by,
    data?.validation?.validated_by_role,
    isEn
  );

  useEffect(() => {
    if (!successPeriod) return;
    const timer = window.setTimeout(() => setSuccessPeriod(null), 3000);
    return () => window.clearTimeout(timer);
  }, [successPeriod]);

  const sum = (
    key: "sum_sub_total" | "sum_vat" | "sum_pph23" | "sum_others" | "sum_dip_iata" | "sum_total_cost"
  ) => data?.companies.reduce((total, row) => total + amount(row[key]), 0) ?? 0;

  const vat11 = sum("sum_vat");
  const vat1_1 = (data?.companies ?? []).reduce((total, row) => {
    const raw = (row as unknown as Record<string, unknown>).sum_vat_1_1;
    const val = typeof raw === "number" || typeof raw === "string" ? Number(raw) : 0;
    return total + (Number.isFinite(val) ? val : 0);
  }, 0);
  const pph23 = sum("sum_pph23");
  const othersTax = sum("sum_others");
  const totalTaxPaid = vat11 + vat1_1 + pph23 + othersTax;

  const kpiItems = [
    {
      label: isEn ? "Tax Base (DPP)" : "DPP (Dasar Pengenaan Pajak)",
      value: money(sum("sum_sub_total")),
      detail: isEn ? "Tax calculation basis" : "Basis perhitungan pajak",
    },
    {
      label: isEn ? "VAT (11% + 1.1%)" : "PPN (11% + 1,1%)",
      value: money(vat11 + vat1_1),
      detail: isEn ? "Value-Added Tax" : "Pajak Pertambahan Nilai",
    },
    {
      label: isEn ? "WHT PPh 23 (2%)" : "PPh 23 (2%)",
      value: money(pph23),
      detail: isEn ? "Withheld by customer" : "Dipungut oleh pelanggan",
    },
    {
      label: isEn ? "Others Tax" : "Pajak Lainnya",
      value: money(othersTax),
      detail: isEn ? "PPh 22 / PPh 26 / other taxes" : "PPh 22 / PPh 26 / pajak lainnya",
    },
    {
      label: "DIP IATA",
      value: money(sum("sum_dip_iata")),
      detail: isEn ? "IATA organization fees" : "Biaya organisasi IATA",
    },
    {
      label: isEn ? "Total Tax Paid" : "Total Pajak Dibayar",
      value: money(totalTaxPaid),
      detail: isEn
        ? "VAT 11% + VAT 1.1% + WHT + Others Tax"
        : "PPN 11% + PPN 1,1% + PPh 23 + Pajak Lainnya",
    },
  ];

  const totalDocs = data?.history.length ?? 0;
  const totalJobs =
    data?.companies.reduce((total, row) => total + Number(row.total_jobs_count), 0) ?? 0;

  async function lock() {
    if (busy || !data || locked) return;
    setBusy(true);
    setError(undefined);
    try {
      await api("/api/v1/cost-validation/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period: filter.period, notes }),
      });
      setConfirm(false);
      setNotes("");
      setSuccessPeriod(filter.period);
      result.reload();
      audit.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : isEn ? "Validation failed." : "Validasi gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Workspace title="" description="">
      {successPeriod && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-20 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-emerald-400/80 bg-emerald-50/90 px-5 py-4 shadow-lg shadow-emerald-950/5 backdrop-blur-md sm:right-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-emerald-950">
                {isEn ? "SUCCEED" : "BERHASIL"}
              </p>
              <p className="mt-1 text-sm font-medium text-emerald-800">
                {isEn
                  ? `Period ${formatPeriodLabel(successPeriod, lang)} has been successfully validated and locked!`
                  : `Periode ${formatPeriodLabel(successPeriod, lang)} berhasil divalidasi dan dikunci!`}
              </p>
              <p className="mt-0.5 text-sm text-emerald-700">
                {isEn
                  ? "Cost data and document evidence for this period are now permanently locked."
                  : "Data biaya dan bukti dokumen periode ini kini telah terkunci permanen."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSuccessPeriod(null)}
              aria-label={isEn ? "Close notification" : "Tutup notifikasi"}
              className="rounded-lg p-1 text-emerald-700/70 transition-colors hover:bg-emerald-200/50 hover:text-emerald-950"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Header disamakan persis dengan Tax Component Tracing */}
      <div className="-mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-[32px]">
            {isEn ? "Validation" : "Validasi"}
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-600">
            {isEn
              ? "Preview, verification, and locking of monthly transaction evidence"
              : "Pratinjau, verifikasi, dan penguncian bukti transaksi bulanan"}
          </p>
        </div>
      </div>

      <Filters
        {...filter}
        loading={isLoading || audit.loading}
        onPeriod={(value) => {
          filter.setPeriod(value);
          setNotes("");
          setSuccessPeriod(null);
          setError(undefined);
        }}
        refresh={() => {
          filter.reload();
          result.reload();
          audit.reload();
          user.reload();
        }}
      />

      {loadError && (
        <LoadState
          loading={false}
          error={loadError}
          onRetry={() => {
            result.reload();
            user.reload();
          }}
        />
      )}

      {error && !confirm && <Notice error>{error}</Notice>}

      {isLoading && !loadError ? (
        <ValidationContentSkeleton />
      ) : (
        <>
          {!loadError && !filter.period && (
            <Notice>
              {isEn ? "No periods available to review yet." : "Belum ada periode yang dapat diperiksa."}
            </Notice>
          )}

          {!loadError && data && (
            <>
              <Card
                title={`${isEn ? "Period Status" : "Status Periode"} · ${periodLabel}`}
                action={<Status validated={locked} />}
              >
                <p className="text-xs text-slate-600 sm:text-sm">
                  {totalDocs > 0
                    ? isEn
                      ? `${totalDocs} uploaded ${totalDocs === 1 ? "document" : "documents"} recorded, covering ${number(
                          totalJobs
                        )} cost ${totalJobs === 1 ? "record" : "records"}.`
                      : `${totalDocs} dokumen unggahan tercatat, mencakup ${number(totalJobs)} rincian biaya.`
                    : isEn
                    ? "No Company Sales Report uploaded for this period yet."
                    : "Belum ada Laporan Penjualan Perusahaan pada periode ini."}
                </p>

                {locked ? (
                  <div className="mt-4 space-y-4">
                    <dl className="grid gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-3">
                      <div>
                        <dt className="text-[12px] font-medium text-slate-500">
                          {isEn ? "Validated by" : "Disahkan oleh"}
                        </dt>
                        <dd className="mt-1 space-y-0.5">
                          <p className="text-xs font-semibold text-slate-900">{validator.name}</p>
                          {validator.role && (
                            <p className="text-[12px] leading-tight text-slate-500">{validator.role}</p>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] font-medium text-slate-500">
                          {isEn ? "Validated at" : "Waktu pengesahan"}
                        </dt>
                        <dd className="mt-1 text-xs font-medium text-slate-900">
                          {formatTimestamp(data.validation?.validated_at, lang)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] font-medium text-slate-500">
                          {isEn ? "Notes" : "Catatan"}
                        </dt>
                        <dd className="mt-1 text-xs font-medium text-slate-900">
                          {data.validation?.validation_notes || (isEn ? "No notes" : "Tidak ada catatan")}
                        </dd>
                      </div>
                    </dl>

                    <div>
                      <Link className={buttonClass} href={query("/export-report", { period: filter.period })}>
                        {isEn ? "Open Report" : "Buka Laporan"}
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4">
                    {user.loading ? (
                      <div className="h-10 w-44 animate-[pulse_0.9s_ease-in-out_infinite] rounded-lg bg-slate-200" />
                    ) : user.data?.canValidate ? (
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={busy || !data.companies.length || !data.history.length}
                        onClick={() => {
                          setConfirm(true);
                          setError(undefined);
                        }}
                      >
                        {isEn ? "Validate & Lock Data" : "Validasi & Kunci Data"}
                      </button>
                    ) : (
                      <p className="text-sm text-slate-500">
                        {isEn
                          ? "Validation is available for Manager of Accounting, Tax Manager, and Director of Finance, Accounting & Digital Transformation."
                          : "Pengesahan tersedia untuk Manager of Accounting, Tax Manager, dan Director of Finance, Accounting & Digital Transformation."}
                      </p>
                    )}
                  </div>
                )}
              </Card>

              {/* 6 Kartu KPI (ukuran & gaya sama persis dengan Tax Component Tracing) */}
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

              <Card
                title={
                  isEn
                    ? "Document Evidence Timestamp Verification"
                    : "Pemeriksaan Stempel Waktu Bukti Dokumen"
                }
              >
                <HistoryTable rows={data.history} />
              </Card>

              <Card title={isEn ? "Validation Audit Trail" : "Jejak Audit Pengesahan"}>
                <LoadState
                  loading={audit.loading}
                  error={audit.error}
                  onRetry={audit.reload}
                  variant="table-inner"
                  rows={3}
                />
                {!audit.loading && audit.data && (
                  <DataTable
                    rows={audit.data}
                    rowKey={(row) => row.log_id}
                    columns={[
                      { label: isEn ? "Time" : "Waktu", cell: (row) => formatTimestamp(row.action_timestamp, lang) },
                      {
                        label: isEn ? "Validator" : "Pengesah",
                        cell: (row) => row.actor_name || (isEn ? "Not recorded" : "Belum tercatat"),
                      },
                      {
                        label: isEn ? "Role" : "Jabatan",
                        cell: (row) => row.actor_role || (isEn ? "Not recorded" : "Belum tercatat"),
                      },
                      {
                        label: isEn ? "Action" : "Tindakan",
                        cell: (row) =>
                          row.action_type === "VALIDATE_PERIOD"
                            ? isEn
                              ? "Validate Period"
                              : "Validasi Periode"
                            : row.action_type,
                      },
                      { label: isEn ? "Total Cost" : "Total Biaya", cell: (row) => money(row.total_cost_amount), numeric: true },
                      { label: isEn ? "Notes" : "Catatan", cell: (row) => row.validation_notes || "—" },
                    ]}
                  />
                )}
              </Card>
            </>
          )}
        </>
      )}

      {confirm && data && (
        <Modal
          title={`${isEn ? "Validate & Lock Data" : "Validasi & Kunci Data"} · ${periodLabel}`}
          onClose={() => setConfirm(false)}
          busy={busy}
        >
          <Notice>
            {isEn
              ? `Once validated, cost details, document evidence, and the status of this period cannot be modified. Total reviewed cost: ${money(
                  sum("sum_total_cost")
                )} (Total Tax Paid: ${money(totalTaxPaid)}).`
              : `Setelah disahkan, rincian biaya, bukti dokumen, dan status periode ini tidak dapat diubah. Total biaya yang diperiksa: ${money(
                  sum("sum_total_cost")
                )} (Total Pajak Dibayar: ${money(totalTaxPaid)}).`}
          </Notice>
          <label htmlFor="validation-notes" className="block text-sm font-medium">
            {isEn ? "Validation notes" : "Catatan pengesahan"}
            <textarea
              id="validation-notes"
              name="validation_notes"
              className={`${fieldClass} mt-2`}
              rows={4}
              value={notes}
              maxLength={1000}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          {error && <Notice error>{error}</Notice>}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className={secondaryClass}
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              {isEn ? "Back" : "Kembali"}
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={busy || !notes.trim()}
              onClick={() => void lock()}
            >
              {busy
                ? isEn
                  ? "Validating…"
                  : "Mengesahkan…"
                : isEn
                ? "Validate & Lock Data"
                : "Validasi & Kunci Data"}
            </button>
          </div>
        </Modal>
      )}
    </Workspace>
  );
}