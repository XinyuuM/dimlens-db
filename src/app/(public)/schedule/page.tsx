import { permanentRedirect } from "next/navigation";
import { beijingNow, quarterToSlug } from "@/lib/format";

export const dynamic = "force-dynamic"; // 每次请求推导「当前季」，避免构建时固化

// 文档要求 301；Next 永久重定向实现为 308（语义等效，保留方法）
export default function ScheduleIndexPage() {
  const bj = beijingNow();
  permanentRedirect(`/schedule/${bj.year}/${quarterToSlug(bj.quarter)}`);
}
