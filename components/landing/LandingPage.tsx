"use client";

import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { ArrowRight, BarChart3, Briefcase, Building2, HeartHandshake, Lock, ShieldCheck, UserCheck, Wallet } from "lucide-react";
import LandingLogoutButton from "@/components/landing/LandingLogoutButton";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type ModuleCard = {
  id: string;
  /** true = modul ada di web gabungan ini. */
  available?: boolean;
  href?: string;
  code: { id: string; en: string };
  title: { id: string; en: string };
  description: { id: string; en: string };
  icon: ReactNode;
  bgLight: string;
  borderColor: string;
  accentColor: string;
  textColor: string;
};

const MODULES: ModuleCard[] = [
  {
    id: "mid",
    code: { id: "MID", en: "MID" },
    title: { id: "Dasbor Informasi Manajemen", en: "Management Information Dashboard" },
    description: { id: "Analisis kinerja bisnis secara menyeluruh, laba perusahaan, dan laporan eksekutif.", en: "Company-wide business performance, profit analysis, and executive reports." },
    icon: <BarChart3 className="h-7 w-7 text-[#3B6FF5]" />,
    bgLight: "#EFF6FF",
    borderColor: "#BFDBFE",
    accentColor: "#3B6FF5",
    textColor: "#1E40AF",
  },
  {
    id: "commercial",
    code: { id: "Komersial", en: "Commercial" },
    title: { id: "Departemen Komersial", en: "Commercial Department" },
    description: { id: "Pengelolaan data peluang penjualan, klien korporat, dan strategi penjualan perusahaan.", en: "Manage sales opportunities, corporate clients, and the company sales strategy." },
    icon: <Briefcase className="h-7 w-7 text-[#10B981]" />,
    bgLight: "#E6F9F0",
    borderColor: "#BDF2D5",
    accentColor: "#10B981",
    textColor: "#065F46",
  },
  {
    id: "customer_success",
    code: { id: "Layanan Pelanggan", en: "Customer Success" },
    title: { id: "Departemen Layanan Pelanggan", en: "Customer Success Department" },
    description: { id: "Pengelolaan kepuasan pelanggan, retensi klien, dan penanganan layanan dukungan.", en: "Manage customer satisfaction, client retention, and support services." },
    icon: <HeartHandshake className="h-7 w-7 text-[#0EA5E9]" />,
    bgLight: "#E0F2FE",
    borderColor: "#BAE6FD",
    accentColor: "#0EA5E9",
    textColor: "#0369A1",
  },
  {
    id: "hr",
    code: { id: "Sumber Daya Manusia", en: "Human Resources" },
    title: { id: "Manajemen Sumber Daya Manusia", en: "Human Capital & Management" },
    description: { id: "Pengelolaan data karyawan, kehadiran, struktur divisi, dan penggajian.", en: "Employee data, attendance, division structure, and payroll." },
    icon: <UserCheck className="h-7 w-7 text-[#EF4444]" />,
    bgLight: "#FEF2F2",
    borderColor: "#FCA5A5",
    accentColor: "#EF4444",
    textColor: "#991B1B",
  },
  {
    id: "it",
    code: { id: "Teknologi Informasi", en: "IT" },
    title: { id: "Manajemen Keamanan Informasi", en: "Information Security Management" },
    description: { id: "Pengelolaan keamanan informasi, catatan audit aktivitas, dan status keaktifan akun sistem.", en: "Information security, activity audit logs, and system account status." },
    icon: <ShieldCheck className="h-7 w-7 text-[#A855F7]" />,
    bgLight: "#FAF5FF",
    borderColor: "#E9D5FF",
    accentColor: "#A855F7",
    textColor: "#6B21A8",
  },
  {
    id: "finance",
    available: true,
    href: "/sales-overview",
    code: { id: "Keuangan", en: "Finance" },
    title: { id: "Keuangan, Akuntansi & Perpajakan", en: "Finance, Accounting & Tax" },
    description: { id: "Pengelolaan arus kas, laporan pajak perusahaan, penagihan, dan pembuatan faktur.", en: "Cash flow, corporate tax reports, billing, and invoicing." },
    icon: <Wallet className="h-7 w-7 text-[#F97316]" />,
    bgLight: "#FFF7ED",
    borderColor: "#FFEDD5",
    accentColor: "#F97316",
    textColor: "#9A3412",
  },
];

type LandingPageProps = {
  userName: string;
  roleLabel: string;
  canAccessCcr?: boolean;
  accessDenied?: boolean;
};

const COPY = {
  en: {
    badge: "Enterprise Landing Page",
    welcome: "Welcome to",
    hello: "Hello",
    intro: "Choose a division module below to open your operational dashboard; module access follows your position and department.",
    denied: "That page is only available to authorized users. You can open features from the available module below.",
    enter: "Open Module",
    unavailable: "Not available yet",
    noAccess: "No access (Manager only)",
    enterAria: "Open module",
    unavailableTitle: "This module is not available in the web app yet",
    noAccessTitle: "Only Manager accounts can access the Finance / CCR module.",
  },
  id: {
    badge: "Halaman Utama Perusahaan",
    welcome: "Selamat Datang di",
    hello: "Halo",
    intro: "Pilih modul divisi di bawah ini untuk masuk ke dasbor operasional Anda. Hak akses modul disesuaikan dengan jabatan dan departemen Anda.",
    denied: "Halaman tersebut hanya dapat diakses oleh pengguna yang berwenang. Anda dapat membuka modul yang tersedia di bawah ini.",
    enter: "Buka Modul",
    unavailable: "Belum tersedia",
    noAccess: "Anda tidak memiliki akses (Khusus Manager)",
    enterAria: "Buka modul",
    unavailableTitle: "Modul ini belum tersedia pada aplikasi web ini",
    noAccessTitle: "Hanya akun level Manager yang dapat mengakses modul Keuangan / CCR.",
  },
} as const;

export default function LandingPage({ userName, roleLabel, canAccessCcr = true, accessDenied = false }: LandingPageProps) {
  const { language, setLanguage } = useLanguage();
  const currentLang = language === "id" ? "id" : "en";
  const copy = COPY[currentLang];

  return (
    <main className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#07111F] font-sans text-slate-100">
      {/* Latar foto pelabuhan dengan gradasi gelap */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <img
          src="https://images.unsplash.com/photo-1578575437130-527eed3abbec?q=80&w=1600&auto=format&fit=crop"
          alt=""
          decoding="async"
          className="h-full w-full object-cover object-right opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07111F] via-[#07111F]/90 to-[#07111F]/70" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07111F]/80 via-transparent to-[#07111F]" />
      </div>

      <header className="sticky top-0 z-50 flex w-full items-center justify-between gap-4 border-b border-white/10 bg-[#0f2038]/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-12">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <Image
              src="/images/Logo ANDIMA.png"
              alt="Logo ANDIMA"
              width={40}
              height={40}
              priority
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="truncate text-sm font-extrabold tracking-wider text-white sm:text-base">PT. ANDIMA TRANSPORTINDO</h1>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {/* Toggle bahasa bersama (gaya HRMS pill toggle) */}
          <div
            role="group"
            aria-label="Language selection"
            className="inline-flex shrink-0 items-center rounded-full border border-[#e2e8f0] bg-[#f1f5f9] p-[3px] text-[12px] font-medium"
          >
            <button
              type="button"
              onClick={() => setLanguage("en")}
              aria-pressed={currentLang === "en"}
              title="English"
              className={`cursor-pointer rounded-full px-[8px] py-[2px] text-[12px] font-medium transition-all ${
                currentLang === "en" ? "bg-white font-semibold text-[#191b22] shadow-2xs" : "text-[#424753] hover:text-[#191b22]"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage("id")}
              aria-pressed={currentLang === "id"}
              title="Bahasa Indonesia"
              className={`cursor-pointer rounded-full px-[8px] py-[2px] text-[12px] font-medium transition-all ${
                currentLang === "id" ? "bg-white font-semibold text-[#191b22] shadow-2xs" : "text-[#424753] hover:text-[#191b22]"
              }`}
            >
              ID
            </button>
          </div>

          <div className="hidden text-right leading-tight sm:block">
            <p className="max-w-[200px] truncate text-sm font-semibold text-white">{userName}</p>
            <p className="text-xs text-slate-400">{roleLabel}</p>
          </div>
          <LandingLogoutButton language={currentLang} />
        </div>
      </header>

      <section className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-12 lg:px-12">
        <div className="w-full max-w-[1600px]">
          <div className="mb-10 text-center sm:text-left">
            <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-300 backdrop-blur-sm">
              <Building2 className="h-3.5 w-3.5" /> {copy.badge}
            </span>
            <h2 className="text-[32px] font-extrabold tracking-tight text-white sm:text-[36px]">
              {copy.welcome} <span className="text-blue-400">ANDIMA</span>
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm font-medium text-slate-300 sm:mx-0">
              {copy.hello}, <span className="font-semibold text-white">{userName}</span>. {copy.intro}
            </p>
          </div>

          {accessDenied && (
            <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{copy.denied}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((module) => {
              const isFinanceRestricted = module.id === "finance" && !canAccessCcr;
              const canOpen = Boolean(module.available && module.href && !isFinanceRestricted);
              const footerLabel = isFinanceRestricted
                ? copy.noAccess
                : module.available
                  ? copy.enter
                  : copy.unavailable;
              const card = (
                <>
                  <div>
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/80 shadow-sm">
                        {module.icon}
                      </div>
                      <span
                        style={{ color: module.textColor, backgroundColor: `${module.accentColor}20` }}
                        className="rounded-lg px-2.5 py-1 text-xs font-extrabold tracking-wider"
                      >
                        {module.code[currentLang]}
                      </span>
                    </div>

                    <h3 className={`text-xl font-bold text-slate-900 transition-colors ${canOpen ? "group-hover:text-blue-600" : ""}`}>{module.title[currentLang]}</h3>
                    <p className="mt-2 text-xs font-medium leading-relaxed text-slate-600">{module.description[currentLang]}</p>
                  </div>

                  <div className="mt-6 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-4">
                    <span className={`text-xs font-bold ${isFinanceRestricted ? "text-rose-700" : "text-slate-700"}`}>{footerLabel}</span>
                    <div
                      style={{ backgroundColor: canOpen ? module.accentColor : "#94A3B8" }}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-md transition-transform duration-300 ${canOpen ? "group-hover:translate-x-1" : ""}`}
                    >
                      {canOpen ? <ArrowRight className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                    </div>
                  </div>
                </>
              );

              const cardClass = "group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-6 shadow-xl transition-all duration-300 ease-in-out";
              const cardStyle = { backgroundColor: module.bgLight, borderColor: module.borderColor };

              return canOpen && module.href ? (
                <Link
                  key={module.id}
                  href={module.href}
                  aria-label={`${copy.enterAria} ${module.title[currentLang]}`}
                  style={cardStyle}
                  className={`${cardClass} hover:-translate-y-1.5 hover:shadow-2xl`}
                >
                  {card}
                </Link>
              ) : (
                <div
                  key={module.id}
                  aria-disabled="true"
                  title={isFinanceRestricted ? copy.noAccessTitle : copy.unavailableTitle}
                  style={cardStyle}
                  className={`${cardClass} cursor-not-allowed opacity-65`}
                >
                  {card}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
