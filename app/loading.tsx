"use client";

import { usePathname } from "next/navigation";
import Header from "@/components/Header";
import {
  CustomerAnalyticsFullSkeleton,
  CustomerDetailFullSkeleton,
  LandingPageFullSkeleton,
  OverdueAlertFullSkeleton,
  SalesOverviewFullSkeleton,
  UploadedDocumentsFullSkeleton,
} from "@/components/skeletons/FullContentSkeletons";

export default function Loading() {
  const pathname = usePathname();

  if (pathname === "/overdue-alert") {
    return (
      <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
        <Header pageName="Overdue Alert" />
        <OverdueAlertFullSkeleton isInnerOnly />
      </div>
    );
  }
  if (pathname === "/sales-overview") {
    return (
      <>
        <Header pageName="Sales Overview" />
        <SalesOverviewFullSkeleton isInnerOnly />
      </>
    );
  }
  if (pathname === "/uploaded-documents") {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header pageName="Upload Documents" />
        <UploadedDocumentsFullSkeleton isInnerOnly />
      </div>
    );
  }
  if (pathname === "/customer-analytics") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] font-sans">
        <div className="flex min-h-screen flex-col">
          <Header pageName="Customer Analytics" />
          <CustomerAnalyticsFullSkeleton isInnerOnly />
        </div>
      </div>
    );
  }
  if (pathname?.startsWith("/customer-analytics/")) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] font-sans">
        <div className="flex min-h-screen flex-col">
          <Header pageName="Customer Analytics" />
          <CustomerDetailFullSkeleton isInnerOnly />
        </div>
      </div>
    );
  }
  if (pathname && pathname !== "/") {
    return <div className="min-h-screen bg-slate-50" aria-busy="true" />;
  }

  return <LandingPageFullSkeleton />;
}
