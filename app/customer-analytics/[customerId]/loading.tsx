import Header from "@/components/Header";
import { CustomerDetailFullSkeleton } from "@/components/skeletons/FullContentSkeletons";

export default function Loading() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans">
      <div className="flex min-h-screen flex-col">
        <Header pageName="Customer Analytics" />
        <CustomerDetailFullSkeleton isInnerOnly />
      </div>
    </div>
  );
}
