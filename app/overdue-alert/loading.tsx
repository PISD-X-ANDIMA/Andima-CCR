import Header from "@/components/Header";
import { OverdueAlertFullSkeleton } from "@/components/skeletons/FullContentSkeletons";

export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <Header pageName="Overdue Alert" />
      <OverdueAlertFullSkeleton isInnerOnly />
    </div>
  );
}
