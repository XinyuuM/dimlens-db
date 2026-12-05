"use client";

// 成员编辑（§8.7 A-FRAN-E）：行内编辑数值批量保存 + 新增成员 + 移除
import { useActionState, useState } from "react";
import { addMembershipAction, removeMembershipAction, updateMembershipOrderAction } from "../actions";
import { SubjectSearchSelect, type SubjectHit } from "@/app/(admin)/admin/(panel)/subject-search-select";
import { AdminTable, btnPrimary, selectCls, TD, TH } from "@/components/admin-ui";

const ENTRY_OPTIONS = [
  ["tv", "TV"],
  ["movie", "剧场版"],
  ["ova", "OVA"],
  ["ona", "ONA"],
  ["special", "特别篇"],
  ["spinoff", "衍生"],
] as const;

export type MemberRow = {
  id: string;
  name: string;
  seasonNo: number | null;
  partNo: number;
  entryType: string;
  timelineOrder: number;
  releaseOrder: number;
  isMain: boolean;
  coverUrl: string | null;
  date: string | null;
};

const numCls = "h-8 w-16 rounded-md border border-hairline bg-surface px-2 text-base text-text-emphasis focus:border-primary-44 focus:outline-none";

export function MembersEditor({ franchiseId, members }: { franchiseId: string; members: MemberRow[] }) {
  const [picked, setPicked] = useState<SubjectHit | null>(null);
  const [addState, addAction, addPending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await addMembershipAction(null, fd);
      if (res.ok) setPicked(null);
      return { ok: res.ok, message: res.ok ? res.data : res.message };
    },
    null,
  );
  const [batchState, batchAction, batchPending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await updateMembershipOrderAction(null, fd);
      return { ok: res.ok, message: res.ok ? res.data : res.message };
    },
    null,
  );

  return (
    <div className="space-y-5">
      {/* 新增成员 */}
      <form action={addAction} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <input type="hidden" name="franchiseId" value={franchiseId} />
        <input type="hidden" name="subjectId" value={picked?.id ?? ""} />
        <div>
          <span className="mb-1 block text-xs font-medium text-text-secondary">添加成员条目 *</span>
          {picked ? (
            <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-hairline bg-primary-2 px-3">
              <span className="truncate text-sm text-text-emphasis">{picked.nameCn || picked.name}</span>
              <button type="button" onClick={() => setPicked(null)} className="shrink-0 text-xs text-text-tertiary hover:text-hue-red">
                移除
              </button>
            </div>
          ) : (
            <SubjectSearchSelect onPick={setPicked} />
          )}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-text-secondary">
            季序
            <input name="seasonNo" type="number" min={0} placeholder="—" className={`${numCls} ms-1`} />
          </label>
          <label className="text-xs text-text-secondary">
            部
            <input name="partNo" type="number" min={1} defaultValue={1} className={`${numCls} ms-1`} />
          </label>
          <label className="text-xs text-text-secondary">
            类型
            <select name="entryType" defaultValue="tv" className={`${selectCls} ms-1`}>
              {ENTRY_OPTIONS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-text-secondary">
            <input type="checkbox" name="isMain" defaultChecked className="ms-1 size-4 accent-[var(--oai-bg-primary)]" /> 主线
          </label>
          <button type="submit" disabled={addPending || !picked} className={btnPrimary}>
            {addPending ? "添加中…" : "加入"}
          </button>
        </div>
        {(addState || batchState) && (
          <p className={`text-sm md:col-span-2 ${((addState?.ok ?? batchState?.ok) === true) ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>
            {(addState ?? batchState)?.message}
          </p>
        )}
      </form>

      {members.length === 0 ? (
        <p className="text-sm text-text-tertiary">暂无成员</p>
      ) : (
        <>
          {/* 批量保存的虚拟表单容器：行内 input 用 form= 属性关联 */}
          <form action={batchAction} id="members-batch-form">
            <input type="hidden" name="franchiseId" value={franchiseId} />
            <button type="submit" disabled={batchPending} className={btnPrimary}>
              {batchPending ? "保存中…" : "保存全部行"}
            </button>
            {batchState && (
              <span className={`ms-3 text-sm ${batchState.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>
                {batchState.message}
              </span>
            )}
          </form>

          <AdminTable
            head={
              <tr>
                <th className={TH}>成员</th>
                <th className={TH}>季序</th>
                <th className={TH}>部</th>
                <th className={TH}>类型</th>
                <th className={TH}>时间线序</th>
                <th className={TH}>放送序</th>
                <th className={TH}>主线</th>
                <th className={TH}>操作</th>
              </tr>
            }
          >
            {members.map((m) => (
              <tr key={m.id}>
                <td className={TD}>
                  <span className="flex items-center gap-2">
                    {m.coverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.coverUrl} alt="" className="h-12 w-8 rounded-sm border border-hairline object-cover" />
                    )}
                    <span className="text-text-emphasis">{m.name}</span>
                  </span>
                </td>
                <td className={TD}><input name={`rows[${m.id}].seasonNo`} form="members-batch-form" type="number" min={0} defaultValue={m.seasonNo ?? ""} className={numCls} /></td>
                <td className={TD}><input name={`rows[${m.id}].partNo`} form="members-batch-form" type="number" min={1} defaultValue={m.partNo} className={numCls} /></td>
                <td className={TD}>
                  <select name={`rows[${m.id}].entryType`} form="members-batch-form" defaultValue={m.entryType} className={selectCls}>
                    {ENTRY_OPTIONS.map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                </td>
                <td className={TD}><input name={`rows[${m.id}].timelineOrder`} form="members-batch-form" type="number" min={0} defaultValue={m.timelineOrder} className={numCls} /></td>
                <td className={TD}><input name={`rows[${m.id}].releaseOrder`} form="members-batch-form" type="number" min={0} defaultValue={m.releaseOrder} className={numCls} /></td>
                <td className={TD}><input name={`rows[${m.id}].isMain`} form="members-batch-form" type="checkbox" defaultChecked={m.isMain} className="size-4 accent-[var(--oai-bg-primary)]" /></td>
                <td className={TD}>
                  <form action={removeMembershipAction}>
                    <input type="hidden" name="membershipId" value={m.id} />
                    <button type="submit" className="text-sm text-hue-red hover:underline">移出</button>
                  </form>
                </td>
              </tr>
            ))}
          </AdminTable>
          <p className="text-xs text-text-tertiary">
            分割放送（第二クール）不递增季序，只递增「部」；时间线序 / 放送序决定系列页排序。点击「保存全部行」生效。
          </p>
        </>
      )}
    </div>
  );
}
