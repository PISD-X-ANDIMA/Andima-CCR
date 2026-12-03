import Header from "@/components/Header";
import { UploadedDocumentsFullSkeleton } from "@/components/skeletons/FullContentSkeletons";

export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Header pageName="Upload Documents" />
      <UploadedDocumentsFullSkeleton isInnerOnly />
    </div>
  );
}
