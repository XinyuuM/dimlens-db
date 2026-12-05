"use client";

// 别名管理（§8.6 区块二）：列表 + 删除（行内 void action）+ 添加表单
import { useActionState } from "react";
import { addAliasAction, deleteAliasAction } from "./actions";
import { AdminTable, btnPrimary, inputCls, TD, TH } from "@/components/admin-ui";

const SOURCE_LABEL: Record<string, string> = { bangumi: "Bangumi", ai: "AI", manual: "人工", import: "导入" };

export function AliasPanel({
  subjectId,
  aliases,
}: {
  subjectId: string;
  aliases: { id: string; alias: string; lang: string | null; source: string }[];
}) {
  const [state, formAction, pending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, fd: FormData) => {
      const res = await addAliasAction(null, fd);
      return { ok: res.ok, message: res.ok ? res.data : res.message };
    },
    null,
  );

  return (
    <div className="space-y-4">
      <form action={formAction} className="flex items-end gap-2">
        <input type="hidden" name="subjectId" value={subjectId} />
        <div className="min-w-0 flex-1">
          <label className="mb-1 block text-xs font-medium text-text-secondary">添加别名</label>
          <input name="alias" required maxLength={191} placeholder="别名文本" className={inputCls} />
        </div>
        <div className="w-24">
          <label className="mb-1 block text-xs font-medium text-text-secondary">语言</label>
          <input name="lang" maxLength={16} placeholder="如 ja" className={inputCls} />
        </div>
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "添加中…" : "添加"}
        </button>
      </form>
      {state && !state.ok && <p className="text-sm text-hue-red">{state.message}</p>}
      {state?.ok && <p className="text-sm text-[#3a843f] dark:text-hue-lime">{state.message}</p>}

      {aliases.length === 0 ? (
        <p className="text-sm text-text-tertiary">暂无别名</p>
      ) : (
        <AdminTable
          head={
            <tr>
              <th className={TH}>别名</th>
              <th className={TH}>语言</th>
              <th className={TH}>来源</th>
              <th className={TH}>操作</th>
            </tr>
          }
        >
          {aliases.map((a) => (
            <tr key={a.id}>
              <td className={TD + " text-text-emphasis"}>{a.alias}</td>
              <td className={TD}>{a.lang ?? "—"}</td>
              <td className={TD}>{SOURCE_LABEL[a.source] ?? a.source}</td>
              <td className={TD}>
                <form action={deleteAliasAction}>
                  <input type="hidden" name="aliasId" value={a.id} />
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
