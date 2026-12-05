import { Suspense } from "react";
import { getPvReviewData } from "@/lib/admin-queries";
import PvReview from "./pv-review";

export const metadata = { title: "PV 候选审核" };

function Skeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="h-16 animate-pulse rounded-xl border border-neutral-200 bg-white" />
      <div className="h-64 animate-pulse rounded-xl border border-neutral-200 bg-white" />
    </div>
  );
}

async function PvContent() {
  const data = await getPvReviewData();
  return <PvReview data={data} />;
}

export default function PvPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <PvContent />
    </Suspense>
  );
}
