// 系列编辑页（§8.7 A-FRAN-E）：系列头 + 成员排序表 + 合并面板 + 危险区
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader, SectionCard } from "@/components/admin-ui";
import { getFranchiseAdmin, listFranchises } from "@/lib/queries/admin";
import { FranchiseForm } from "./franchise-form";
import { MembersEditor } from "./members-editor";
import { DeleteFranchiseZone, MergeFranchisePanel } from "./franchise-actions-panels";

export default async function FranchiseAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [franchise, all] = await Promise.all([getFranchiseAdmin(BigInt(id)), listFranchises()]);
  if (!franchise) notFound();

  const members = franchise.franchiseMembers.map((m) => ({
    id: m.id.toString(),
    name: m.subject.nameCn || m.subject.name,
    seasonNo: m.seasonNo,
    partNo: m.partNo,
    entryType: m.entryType,
    timelineOrder: m.timelineOrder,
    releaseOrder: m.releaseOrder,
    isMain: m.isMain,
    coverUrl: m.subject.coverUrl,
    date: m.subject.date ? m.subject.date.toISOString().slice(0, 10) : null,
  }));
  const others = all
    .filter((f) => f.id !== franchise.id)
    .map((f) => ({ id: f.id.toString(), name: f.name }));

  return (
    <>
      <AdminPageHeader
        title={franchise.name}
        caption={`/series/${franchise.slug} · ${franchise.franchiseMembers.length} 个成员 · ${franchise.source === "manual" ? "人工" : "自动"}创建`}
      >
        <Link href={`/series/${franchise.slug}`} target="_blank" className="text-sm text-text-secondary hover:text-text-emphasis">
          查看前台 ↗
        </Link>
      </AdminPageHeader>

      <div className="grid items-start gap-5">
        <SectionCard title="系列信息">
          <FranchiseForm
            franchiseId={id}
            name={franchise.name}
            slug={franchise.slug}
            description={franchise.description ?? ""}
            coverSubject={
              franchise.coverSubject
                ? { id: franchise.coverSubject.id.toString(), name: franchise.coverSubject.nameCn || franchise.coverSubject.name }
                : null
            }
          />
        </SectionCard>

        <SectionCard title="成员管理" action={<span className="text-xs text-text-tertiary">按时间线序排列</span>}>
          <MembersEditor franchiseId={id} members={members} />
        </SectionCard>

        <SectionCard title="合并其他系列">
          <MergeFranchisePanel franchiseId={id} franchiseName={franchise.name} others={others} />
        </SectionCard>

        <SectionCard title="危险区" className="border-hue-red/30">
          <DeleteFranchiseZone franchiseId={id} franchiseName={franchise.name} />
        </SectionCard>
      </div>
    </>
  );
}
