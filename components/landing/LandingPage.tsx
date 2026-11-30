"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, BarChart3, Briefcase, Building2, HeartHandshake, Lock, ShieldAlert, ShieldCheck, UserCheck, Wallet } from "lucide-react";
import LandingLogoutButton from "@/components/landing/LandingLogoutButton";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type ModuleCard = {
  id: string;
  available?: boolean;
  href?: string;
  code: string;
  title: string;
  description: { id: string; en: string };
  icon: ReactNode;
  bgLight: string;
  borderColor: string;
  accentColor: string;
  textColor: string;
};

const MODULES: ModuleCard[] = [
  {
    id: "ccr",
    available: true,
    href: "/sales-overview",
    code: "CCR",
    title: "Customer Credit Risk",
    description: {
      id: "Manajemen limit kredit pelanggan, pemantauan sales, invoice overdue, dan analisis risiko kredit.",
      en: "Customer credit limit management, sales overview, overdue invoices, and credit risk analytics.",
    },
    icon: <ShieldAlert className="h-7 w-7 text-[#1565D8]" />,
    bgLight: "#EFF6FF",
    borderColor: "#BFDBFE",
    accentColor: "#1565D8",
    textColor: "#1E40AF",
  },
  {
    id: "mid",
    code: "MID",
    title: "Management Information Dashboard",
    description: {
      id: "Analisis performa bisnis menyeluruh, profit perusahaan, dan laporan eksekutif.",
      en: "Company-wide business performance, profit analysis, and executive reports.",
    },
    icon: <BarChart3 className="h-7 w-7 text-[#3B6FF5]" />,
    bgLight: "#EFF6FF",
    borderColor: "#BFDBFE",
    accentColor: "#3B6FF5",
    textColor: "#1E40AF",
  },
  {
    id: "commercial",
    code: "Commercial",
    title: "Commercial Department",
    description: {
      id: "Kelola data peluang penjualan, klien korporat, dan strategi sales perusahaan.",
      en: "Manage sales opportunities, corporate clients, and the company sales strategy.",
    },
    icon: <Briefcase className="h-7 w-7 text-[#10B981]" />,
    bgLight: "#E6F9F0",
    borderColor: "#BDF2D5",
    accentColor: "#10B981",
    textColor: "#065F46",
  },
  {
    id: "customer_success",
    code: "Customer Success",
    title: "Customer Success Department",
    description: {
      id: "Kelola kepuasan pelanggan, retensi klien, dan penanganan layanan dukungan.",
      en: "Manage customer satisfaction, client retention, and support services.",
    },
    icon: <HeartHandshake className="h-7 w-7 text-[#0EA5E9]" />,
    bgLight: "#E0F2FE",
    borderColor: "#BAE6FD",
    accentColor: "#0EA5E9",
    textColor: "#0369A1",
  },
  {
    id: "hr",
    code: "Human Resources",
    title: "Human Capital & Management",
    description: {
      id: "Pengelolaan data karyawan, absensi, struktur divisi, dan penggajian.",
      en: "Employee data, attendance, division structure, and payroll.",
    },
    icon: <UserCheck className="h-7 w-7 text-[#EF4444]" />,
    bgLight: "#FEF2F2",
    borderColor: "#FCA5A5",
    accentColor: "#EF4444",
    textColor: "#991B1B",
  },
  {
    id: "it",
    code: "IT",
    title: "Information Security Management",
    description: {
      id: "Manajemen keamanan informasi, audit log aktivitas, dan keaktifan akun sistem.",
      en: "Information security, activity audit logs, and system account status.",
    },
    icon: <ShieldCheck className="h-7 w-7 text-[#A855F7]" />,
    bgLight: "#FAF5FF",
    borderColor: "#E9D5FF",
    accentColor: "#A855F7",
    textColor: "#6B21A8",
  },
  {
    id: "finance",
    code: "Finance",
    title: "Finance, Accounting & Tax",
    description: {
      id: "Manajemen arus kas, laporan pajak perusahaan, billing, dan invoicing.",
      en: "Cash flow, corporate tax reports, billing, and invoicing.",
    },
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
};

const COPY = {
  en: {
    badge: "Enterprise Landing Page",
    welcome: "Welcome to",
    hello: "Hello",
    intro: "Choose a division module below to open your operational dashboard; module access follows your position and department.",
    enter: "Open Module",
    unavailable: "Not available yet",
    enterAria: "Open module",
    unavailableTitle: "This module is not available in the CCR web app yet",
  },
  id: {
    badge: "Enterprise Landing Page",
    welcome: "Selamat Datang di",
    hello: "Halo",
    intro: "Pilih modul divisi di bawah ini untuk masuk ke dashboard operasional Anda; hak akses modul disesuaikan dengan posisi jabatan dan departemen Anda.",
    enter: "Masuk Modul",
    unavailable: "Belum tersedia",
    enterAria: "Masuk modul",
    unavailableTitle: "Modul ini belum tersedia di web CCR",
  },
} as const;

export default function LandingPage({ userName, roleLabel }: LandingPageProps) {
  const { language, setLanguage } = useLanguage();
  const copy = COPY[language === "id" ? "id" : "en"];

  return (
    <main className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#07111F] font-sans text-slate-100">
      {/* Background with dark gradient overlay */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <img
          src="https://images.unsplash.com/photo-1578575437130-527eed3abbec?q=80&w=1600&auto=format&fit=crop"
          alt=""
          className="h-full w-full object-cover object-right opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07111F] via-[#07111F]/90 to-[#07111F]/70" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07111F]/80 via-transparent to-[#07111F]" />
      </div>

      <header className="sticky top-0 z-50 flex w-full items-center justify-between gap-4 border-b border-white/10 bg-[#0f2038]/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-12">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <img
              src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Logo-ANDIMA-wzx4gpZx20EFE5IYcH3jqabixELIo3.png"
              alt="Logo ANDIMA"
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="truncate text-sm font-extrabold tracking-wider text-white sm:text-base">
            PT. ANDIMA TRANSPORTINDO
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {/* Language Toggle */}
          <div
            role="group"
            aria-label="Language selection"
            className="flex items-center rounded-lg border border-white/20 bg-white/10 p-0.5 text-xs font-semibold backdrop-blur-sm"
          >
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={`rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                language === "en"
                  ? "bg-white text-blue-900 shadow-xs font-bold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage("id")}
              className={`rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                language === "id"
                  ? "bg-white text-blue-900 shadow-xs font-bold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              ID
            </button>
          </div>

          <div className="hidden text-right leading-tight sm:block">
            <p className="max-w-[200px] truncate text-sm font-semibold text-white">{userName}</p>
            <p className="text-xs text-slate-400">{roleLabel}</p>
          </div>
          <LandingLogoutButton language={language === "id" ? "id" : "en"} />
        </div>
      </header>

      <section className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-12 lg:px-12">
        <div className="w-full max-w-6xl">
          <div className="mb-10 text-center sm:text-left">
            <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-300 backdrop-blur-sm">
              <Building2 className="h-3.5 w-3.5" /> {copy.badge}
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {copy.welcome} <span className="text-blue-400">ANDIMA</span>
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm font-medium text-slate-300 sm:mx-0">
              {copy.hello}, <span className="font-semibold text-white">{userName}</span>. {copy.intro}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((module) => {
              const card = (
                <>
                  <div>
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/80 shadow-sm">
                        {module.icon}
                      </div>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide uppercase"
                        style={{ backgroundColor: module.bgLight, color: module.textColor }}
                      >
                        {module.code}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                      {module.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {language === "id" ? module.description.id : module.description.en}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                    {module.available ? (
                      <>
                        <span className="text-xs font-bold text-blue-600">{copy.enter}</span>
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-transform group-hover:translate-x-1">
                          <ArrowRight className="h-4 w-4" />
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                        <Lock className="h-3.5 w-3.5" />
                        <span>{copy.unavailable}</span>
                      </div>
                    )}
                  </div>
                </>
              );

              if (module.available && module.href) {
                return (
                  <Link
                    key={module.id}
                    href={module.href}
                    aria-label={`${copy.enterAria}: ${module.title}`}
                    className="group relative flex flex-col justify-between rounded-2xl border border-white/80 bg-white/95 p-6 shadow-xl backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:border-blue-400"
                  >
                    {card}
                  </Link>
                );
              }

              return (
                <div
                  key={module.id}
                  title={copy.unavailableTitle}
                  className="relative flex flex-col justify-between rounded-2xl border border-white/20 bg-white/70 p-6 opacity-75 backdrop-blur-md cursor-not-allowed"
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
