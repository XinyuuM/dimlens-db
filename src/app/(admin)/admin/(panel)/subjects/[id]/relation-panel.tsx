"use client";

// 关系管理（§8.6 区块三）：现有关系表 + 新增关系（搜索条目 + relation + 分组）
import { useActionState, useState } from "react";
import { addRelationAction, removeRelationAction } from "./actions";
import { SubjectSearchSelect, type SubjectHit } from "../../subject-search-select";
import { AdminTable, btnPrimary, inputCls, selectCls, TD, TH } from "@/components/admin-ui";

const GROUP_LABEL: Record<string, string> = {
  MAIN: "主线",
  BRANCH: "分支",
  ADAPTATION: "跨媒介",
  OTHER: "其他",
};

export function RelationPanel({
  subjectId,
  relationsFrom,
  relationsTo,
}: {
  subjectId: string;
  relationsFrom: { id: string; relation: string; relationGroup: string; targetId: string; targetName: string; targetSlug: string | null }[];
  relationsTo: { id: string; relation: string; relationGroup: string; sourceId: string; sourceName: string; sourceSlug: string | null }[];
}) {
  const [picked, setPicked] = useState<SubjectHit | null>(null);
  const [state, formAction, pending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await addRelationAction(null, fd);
      if (res.ok) setPicked(null);
      return { ok: res.ok, message: res.ok ? res.data : res.message };
    },
    null,
  );

  return (
    <div className="space-y-4">
      <form action={formAction} className="space-y-3">
        <input type="hidden" name="subjectId" value={subjectId} />
        <input type="hidden" name="relatedSubjectId" value={picked?.id ?? ""} />
        <div className="grid gap-3 md:grid-cols-[1fr_180px_140px_auto] md:items-end">
          <div>
            <span className="mb-1 block text-xs font-medium text-text-secondary">关联条目</span>
            {picked ? (
              <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-hairline bg-primary-2 px-3">
                <span className="truncate text-sm text-text-emphasis">{picked.nameCn || picked.name}</span>
                <button type="button" onClick={() => setPicked(null)} className="shrink-0 text-xs text-text-tertiary hover:text-hue-red">
                  移除
                </button>
              </div>
            ) : (
              <SubjectSearchSelect onPick={setPicked} placeholder="搜索要关联的条目…" />
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">关联描述 *</label>
            <input name="relation" required maxLength={64} placeholder="续集 / 前传 / 同一世界观…" className={`${inputCls} w-full`} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">分组</label>
            <select name="relationGroup" defaultValue="OTHER" className={`${selectCls} w-full`}>
              <option value="MAIN">主线</option>
              <option value="BRANCH">分支</option>
              <option value="ADAPTATION">跨媒介</option>
              <option value="OTHER">其他</option>
            </select>
          </div>
          <button type="submit" disabled={pending || !picked} className={btnPrimary}>
            {pending ? "添加中…" : "添加关联"}
          </button>
        </div>
        {state && (
          <p className={`text-sm ${state.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>{state.message}</p>
        )}
      </form>

      {relationsFrom.length === 0 && relationsTo.length === 0 ? (
        <p className="text-sm text-text-tertiary">暂无关联条目</p>
      ) : (
        <AdminTable
          head={
            <tr>
              <th className={TH}>方向</th>
              <th className={TH}>关联条目</th>
              <th className={TH}>描述</th>
              <th className={TH}>分组</th>
              <th className={TH}>操作</th>
            </tr>
          }
        >
          {relationsFrom.map((r) => (
            <tr key={`f-${r.id}`}>
              <td className={TD}>→ 指向</td>
              <td className={TD + " text-text-emphasis"}>{r.targetName}</td>
              <td className={TD}>{r.relation}</td>
              <td className={TD}>{GROUP_LABEL[r.relationGroup] ?? r.relationGroup}</td>
              <td className={TD}>
                <form action={removeRelationAction}>
                  <input type="hidden" name="relationId" value={r.id} />
                  <button type="submit" className="text-sm text-hue-red hover:underline">删除</button>
                </form>
              </td>
            </tr>
          ))}
          {relationsTo.map((r) => (
            <tr key={`t-${r.id}`}>
              <td className={TD}>← 被指</td>
              <td className={TD + " text-text-emphasis"}>{r.sourceName}</td>
              <td className={TD}>{r.relation}</td>
              <td className={TD}>{GROUP_LABEL[r.relationGroup] ?? r.relationGroup}</td>
              <td className={TD}>
                <form action={removeRelationAction}>
                  <input type="hidden" name="relationId" value={r.id} />
                  <button type="submit" className="text-sm text-hue-red hover:underline">删除</button>
                </form>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </div>
  );
}
