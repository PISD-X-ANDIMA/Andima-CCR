"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Bell, CheckCircle2, ChevronDown, Clock, FileText, Menu, Wallet, X } from "lucide-react";
import { formatPeriodLabel, formatTimestamp, useLang } from "@/lib/c2-i18n";

type SidebarProps = {
  userName?: string;
  userRole?: string;
  userInitials?: string;
  onSignOut?: () => void;
  isSigningOut?: boolean;
};

type Account = { name: string; role: string; initials: string };

type NotificationItem = {
  id: string;
  href: string;
  type: "open" | "validated" | "upload";
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
  time?: string | null;
};

const MENU_ITEMS: { href: string; id: string; en: string }[] = [
  { href: "/dashboard", id: "Beranda", en: "Dashboard" },
  { href: "/data-upload", id: "Unggah Data", en: "Data Upload" },
  { href: "/tax-tracing", id: "Rekapitulasi Pajak", en: "Tax Component Tracing" },
  { href: "/evidence", id: "Bukti Dokumen", en: "Evidence" },
  { href: "/validation", id: "Validasi", en: "Validation" },
  { href: "/export-report", id: "Laporan", en: "Report" },
];

function SidebarNavLink({ label, href }: { label: string; href: string }) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors ${
        isActive ? "bg-[#B0C6D4] font-bold text-[#0f2324]" : "text-[#d9e2fc]/80 hover:bg-[#1e3765] hover:text-white"
      }`}
    >
      {isActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />}
      <span>{label}</span>
    </Link>
  );
}

export default function Sidebar({
  userName,
  userRole,
  userInitials,
  onSignOut,
  isSigningOut = false,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, isEn } = useLang();
  const isPublicRoute = pathname === "/login" || pathname === "/register" || pathname.startsWith("/auth/");

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);

  const isC2Route = MENU_ITEMS.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const [isCcrOpen, setIsCcrOpen] = useState(true);
  const [isInternalSigningOut, setIsInternalSigningOut] = useState(false);
  const [loadedAccount, setLoadedAccount] = useState<Account | null>(null);

  const fallbackAccount: Account = {
    name: isEn ? "Profile not loaded" : "Profil belum dimuat",
    role: "",
    initials: "—",
  };
  const hasSuppliedAccount = Boolean(userName && userRole && userInitials);
  const suppliedAccount = hasSuppliedAccount ? { name: userName!, role: userRole!, initials: userInitials! } : null;
  const account = suppliedAccount ?? loadedAccount ?? fallbackAccount;

  const matchedItem = MENU_ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const currentPageTitle = matchedItem ? matchedItem[lang] : isEn ? "CCR Module" : "Modul CCR";

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("andima-sidebar-collapse", { detail: isCollapsed }));
  }, [isCollapsed]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  function toggleCollapse() {
    setIsCollapsed((prev) => !prev);
  }

  useEffect(() => {
    if (isPublicRoute || hasSuppliedAccount) return;
    let isMounted = true;
    async function loadAccount() {
      try {
        if (isC2Route) {
          const response = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
          const result = await response.json();
          if (!response.ok || !result.success) {
            if (isMounted) setLoadedAccount({ name: "Sesi/peran perlu diperiksa", role: "", initials: "—" });
            return;
          }
          const name = String(result.data.name);
          if (isMounted) {
            setLoadedAccount({
              name,
              role: String(result.data.role),
              initials: name.split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase(),
            });
          }
          return;
        }
        const supabase = createClient();
        const { data: userData } = await supabase.auth.getUser();
        const user = userData.user;
        if (!user || !isMounted) return;

        const { data: access } = await supabase
          .from("d3_user_access")
          .select("app_role, d3_employee!d3_user_access_employee_id_fkey(full_name)")
          .eq("auth_user_id", user.id)
          .maybeSingle();

        const accountAccess = access as unknown as {
          app_role: string | null;
          d3_employee: { full_name: string } | null;
        } | null;

        const metadataName = user.user_metadata?.full_name;
        const registeredName =
          typeof metadataName === "string" && metadataName.trim()
            ? metadataName.trim()
            : user.email?.split("@")[0] ?? "Andima User";

        const name = accountAccess?.d3_employee?.full_name?.trim() || registeredName;
        const role =
          accountAccess?.app_role === "HR"
            ? "HR"
            : accountAccess?.app_role === "MANAGER"
            ? "Manager"
            : accountAccess?.app_role === "EMPLOYEE"
            ? "Employee"
            : "CCR User";

        const initials =
          name.split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "AU";

        if (isMounted) setLoadedAccount({ name, role, initials });
      } catch {
        // Navigasi tetap berjalan meskipun profil pengguna gagal dimuat.
      }
    }
    void loadAccount();
    return () => {
      isMounted = false;
    };
  }, [hasSuppliedAccount, isPublicRoute, isC2Route]);

  useEffect(() => {
    if (isPublicRoute || !isC2Route) return;
    let isMounted = true;
    async function loadNotifications() {
      try {
        const [periodsRes, historyRes] = await Promise.all([
          fetch("/api/v1/cost-analytics/periods", { credentials: "same-origin", cache: "no-store" }),
          fetch("/api/v1/cost-evidence/history", { credentials: "same-origin", cache: "no-store" }),
        ]);

        const items: NotificationItem[] = [];

        if (periodsRes.ok) {
          const periodsBody = await periodsRes.json().catch(() => null);
          const latestPeriod = Array.isArray(periodsBody?.data) ? periodsBody.data[0] : null;
          if (typeof latestPeriod === "string" && latestPeriod) {
            const valRes = await fetch(
              `/api/v1/cost-validation/summary?period=${encodeURIComponent(latestPeriod)}`,
              { credentials: "same-origin", cache: "no-store" }
            );
            if (valRes.ok) {
              const valBody = await valRes.json().catch(() => null);
              const isValidated = Boolean(valBody?.data?.validation?.is_validated);
              const periodId = formatPeriodLabel(latestPeriod, "id");
              const periodEn = formatPeriodLabel(latestPeriod, "en");
              if (isValidated) {
                items.push({
                  id: `val-${latestPeriod}`,
                  href: `/export-report?period=${encodeURIComponent(latestPeriod)}`,
                  type: "validated",
                  titleId: `Periode ${periodId} telah disahkan`,
                  titleEn: `${periodEn} period validated`,
                  descId: "Laporan Excel & CSV siap diunduh pada menu Laporan.",
                  descEn: "Excel & CSV reports are ready to download in Report.",
                  time: valBody?.data?.validation?.validated_at ?? null,
                });
              } else {
                items.push({
                  id: `open-${latestPeriod}`,
                  href: `/validation?period=${encodeURIComponent(latestPeriod)}`,
                  type: "open",
                  titleId: `Periode ${periodId} menunggu validasi`,
                  titleEn: `${periodEn} pending validation`,
                  descId: "Periksa kelengkapan dokumen dan lakukan pengesahan data.",
                  descEn: "Review uploaded documents and complete data validation.",
                  time: null,
                });
              }
            }
          }
        }

        if (historyRes.ok) {
          const historyBody = await historyRes.json().catch(() => null);
          const uploads = Array.isArray(historyBody?.data) ? historyBody.data.slice(0, 3) : [];
          for (const row of uploads) {
            const fileName = String(row.file_name || "Dokumen");
            const uploader = String(row.uploaded_by_name || "Staf FAT");
            const periodId = formatPeriodLabel(String(row.period_month || ""), "id");
            const periodEn = formatPeriodLabel(String(row.period_month || ""), "en");
            items.push({
              id: `up-${row.upload_id}`,
              href: `/evidence?period=${encodeURIComponent(String(row.period_month || ""))}`,
              type: "upload",
              titleId: `Unggahan baru · ${periodId}`,
              titleEn: `New upload · ${periodEn}`,
              descId: `${fileName} diunggah oleh ${uploader}.`,
              descEn: `${fileName} uploaded by ${uploader}.`,
              time: row.uploaded_at ?? null,
            });
          }
        }

        if (isMounted) setNotifications(items);
      } catch {
        // Biarkan panel notifikasi tetap aman bila gagal dimuat.
      }
    }
    void loadNotifications();
    return () => {
      isMounted = false;
    };
  }, [isPublicRoute, isC2Route]);

  const unreadCount = notifications.filter((item) => !readIds.includes(item.id)).length;

  async function handleSignOut() {
    if (onSignOut) {
      onSignOut();
      return;
    }
    setIsInternalSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => null);
      await createClient().auth.signOut({ scope: "local" }).catch(() => null);
      router.replace("/login");
      router.refresh();
    } finally {
      setIsInternalSigningOut(false);
    }
  }

  if (isPublicRoute) return null;

  return (
    <>
      <header
        className={`fixed right-0 top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white pl-3 pr-4 transition-[left] duration-200 sm:pl-4 sm:pr-8 ${
          isCollapsed ? "left-0 lg:left-0" : "left-0 lg:left-[260px]"
        }`}
      >
        <div className="flex items-center gap-3">
          {/* Tombol garis 3 untuk mobile */}
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#155cfd] text-white shadow-sm hover:bg-[#124fd9] lg:hidden"
            aria-label={isEn ? "Open navigation" : "Buka navigasi"}
          >
            <Menu size={16} />
          </button>

          {/* Tombol garis 3 selalu tampil di desktop untuk buka/tutup sidebar */}
          <button
            type="button"
            onClick={toggleCollapse}
            className="hidden h-8 w-8 items-center justify-center rounded-lg bg-[#155cfd] text-white shadow-sm hover:bg-[#124fd9] lg:inline-flex"
            aria-label={
              isCollapsed
                ? isEn
                  ? "Show sidebar"
                  : "Tampilkan sidebar"
                : isEn
                ? "Hide sidebar"
                : "Sembunyikan sidebar"
            }
            title={
              isCollapsed
                ? isEn
                  ? "Show sidebar"
                  : "Tampilkan sidebar"
                : isEn
                ? "Hide sidebar"
                : "Sembunyikan sidebar"
            }
          >
            <Menu size={16} />
          </button>

          <div className="flex items-center gap-2.5 text-sm">
            <span className="font-bold tracking-tight text-slate-900">ANDIMA CCR</span>
            <span className="text-slate-300">|</span>
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="text-slate-500">CCR</span>
              <span className="text-slate-400">/</span>
              <span className="text-slate-700">{currentPageTitle}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          {/* Toggle Bahasa EN | ID */}
          <div
            role="group"
            aria-label={isEn ? "Language switcher" : "Pengalih bahasa"}
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={isEn}
              className={`rounded-full px-2.5 py-1 transition-all ${
                isEn ? "bg-white text-[#155cfd] shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("id")}
              aria-pressed={!isEn}
              className={`rounded-full px-2.5 py-1 transition-all ${
                !isEn ? "bg-white text-[#155cfd] shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              ID
            </button>
          </div>

          <span className="hidden h-6 w-px bg-slate-200 sm:block" aria-hidden="true" />

          {/* Tombol Lonceng Notifikasi */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setIsNotifOpen((prev) => !prev)}
              aria-label={isEn ? "Notifications" : "Notifikasi"}
              aria-expanded={isNotifOpen}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isEn ? "Notifications" : "Notifikasi"}
                  </h3>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setReadIds(notifications.map((item) => item.id))}
                      className="text-xs font-medium text-[#155cfd] hover:underline"
                    >
                      {isEn ? "Mark all as read" : "Tandai semua dibaca"}
                    </button>
                  )}
                </div>

                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-slate-500">
                      {isEn ? "No notifications yet." : "Belum ada notifikasi terbaru."}
                    </p>
                  ) : (
                    notifications.map((item) => {
                      const isUnread = !readIds.includes(item.id);
                      return (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={() => {
                            setReadIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
                            setIsNotifOpen(false);
                          }}
                          className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50 ${
                            isUnread ? "bg-sky-50/40" : ""
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              item.type === "validated"
                                ? "bg-emerald-100 text-emerald-700"
                                : item.type === "open"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-sky-100 text-sky-700"
                            }`}
                          >
                            {item.type === "validated" ? (
                              <CheckCircle2 size={14} />
                            ) : item.type === "open" ? (
                              <Clock size={14} />
                            ) : (
                              <FileText size={14} />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900">
                              {isEn ? item.titleEn : item.titleId}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                              {isEn ? item.descEn : item.descId}
                            </p>
                            {item.time && (
                              <p className="mt-1 text-[11px] text-slate-400">
                                {formatTimestamp(item.time, lang)}
                              </p>
                            )}
                          </div>
                          {isUnread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#155cfd]" />}
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
              {account.initials}
            </div>
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold leading-tight text-slate-900">{account.name}</p>
              {account.role && <p className="mt-0.5 text-[11px] leading-tight text-slate-500">{account.role}</p>}
            </div>
          </div>
        </div>
      </header>

      {isSidebarOpen && (
        <div className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={() => setIsSidebarOpen(false)} />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[#0f2342] px-4 py-5 text-[#d9e2fc] shadow-lg transition-transform duration-200 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        } ${isCollapsed ? "lg:-translate-x-full" : "lg:translate-x-0"}`}
      >
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <img
              src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Logo-ANDIMA-wzx4gpZx20EFE5IYcH3jqabixELIo3.png"
              alt="Logo ANDIMA"
              width="400"
              height="246"
              className="h-10 w-auto shrink-0 object-contain"
            />
            <div>
              <p className="text-xl font-bold tracking-[-0.5px] text-white">ANDIMA</p>
              <p className="text-xs text-[#d9e2fc]/80">Logistics Suite</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="rounded-md p-1.5 text-[#d9e2fc]/80 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
            aria-label={isEn ? "Close navigation" : "Tutup navigasi"}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="mt-8 space-y-1.5 text-sm font-semibold">
          <div>
            <button
              type="button"
              onClick={() => setIsCcrOpen((value) => !value)}
              className="flex w-full items-center justify-between rounded-lg bg-[#155cfd] px-3 py-2.5 text-white shadow-sm"
            >
              <span className="flex items-center gap-2.5">
                <Wallet size={16} />
                <span>CCR</span>
              </span>
              <ChevronDown size={16} className={`transition-transform ${isCcrOpen ? "rotate-0" : "-rotate-90"}`} />
            </button>

            {isCcrOpen && (
              <div className="ml-5 mt-2 space-y-1 border-l border-[#d9e2fc]/20 pl-3">
                {MENU_ITEMS.map((item) => (
                  <SidebarNavLink key={item.href} label={item[lang]} href={item.href} />
                ))}
              </div>
            )}
          </div>
        </nav>

        <div className="mt-auto space-y-3">
          <div className="flex items-center gap-2 rounded-lg px-2 py-1.5">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={isSigningOut || isInternalSigningOut}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-600 px-3 py-1.5 text-red-500 transition-colors hover:bg-red-600 hover:text-white active:bg-red-700 active:text-white disabled:opacity-50"
              aria-label={isEn ? "Logout" : "Keluar"}
              title={`${account.name} (${account.role}) - ${isEn ? "Logout" : "Keluar"}`}
            >
              <span className="text-center text-sm font-bold">{isEn ? "Logout" : "Keluar"}</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
