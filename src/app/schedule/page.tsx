import { Suspense } from "react";
import { redirect } from "next/navigation";
import { seasonPath } from "@/lib/format";
import { getSeasonRef } from "@/lib/queries";

export const metadata = { title: "季度排期" };

async function ScheduleRedirect() {
  const ref = await getSeasonRef();
  if (!ref) {
    return (
      <div className="p-10 text-center text-sm text-neutral-500">
        暂无季度数据，请先在后台导入季度收集表。
      </div>
    );
  }
  redirect(seasonPath(ref.season.year, ref.season.quarter));
}

/** /schedule → 跳转到当前季度深链 /schedule/{year}/{quarter} */
export default function SchedulePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-neutral-400">加载中…</div>}>
      <ScheduleRedirect />
    </Suspense>
  );
}
