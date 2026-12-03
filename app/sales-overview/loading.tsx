import Header from "@/components/Header";
import { SalesOverviewFullSkeleton } from "@/components/skeletons/FullContentSkeletons";

export default function Loading() {
  return (
    <>
      <Header pageName="Sales Overview" />
      <SalesOverviewFullSkeleton isInnerOnly />
    </>
  );
}
