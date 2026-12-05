"use client";

// 基本信息表单（§8.6 区块一）：字段可编辑，右侧锁定开关写 field_override（useActionState 独立表单）
import { useActionState } from "react";
import { saveSubjectAction, toggleLockAction } from "./actions";
import { btnPrimary, FormField, inputCls, selectCls, textareaCls } from "@/components/admin-ui";

type Msg = {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
} | null;

export type SubjectFormValues = {
  slug: string;
  name: string;
  nameCn: string;
  summary: string;
  medium: string;
  dataStatus: string;
  date: string; // YYYY-MM-DD 或 ""
  airWeekday: string; // "1".."7" 或 ""
  airTime: string; // "HH:mm" 或 ""
  eps: string;
  totalEpisodes: string;
  platform: string;
  coverUrl: string;
  heroUrl: string;
  nsfw: boolean;
};

/** 字段锁定开关：独立 form，action 返回消息直接显示在按钮 title */
function LockToggle({ subjectId, fieldName, locked }: { subjectId: string; fieldName: string; locked: boolean }) {
  const [state, formAction, pending] = useActionState(toggleLockAction, null);
  return (
    <form action={formAction} className="shrink-0 self-end pb-0.5">
      <input type="hidden" name="subjectId" value={subjectId} />
      <input type="hidden" name="fieldName" value={fieldName} />
      <button
        type="submit"
        disabled={pending}
        title={state ? (state.ok ? state.data : state.message) : locked ? "点击解锁该字段（同步将可覆盖）" : "点击锁定该字段（同步不可覆盖）"}
        className={`inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-xs transition-colors duration-short motion-reduce:transition-none ${
          locked
            ? "bg-primary-100 font-medium text-secondary-100"
            : "border border-hairline text-text-tertiary hover:bg-primary-2 hover:text-text-emphasis"
        }`}
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          {locked ? (
            <><rect x="4" y="11" width="16" height="10" rx="1.5" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>
          ) : (
            <><rect x="4" y="11" width="16" height="10" rx="1.5" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>
          )}
        </svg>
        {locked ? "已锁" : "锁定"}
      </button>
    </form>
  );
}

function Field({
  label, htmlFor, hint, lockable, subjectId, locked, error, children,
}: {
  label: string; htmlFor?: string; hint?: string; lockable: boolean; subjectId: string; locked: boolean; error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <FormField label={label} htmlFor={htmlFor} hint={hint} error={error} className="min-w-0 flex-1">
        {children}
      </FormField>
      {lockable && <LockToggle subjectId={subjectId} fieldName={htmlFor ?? ""} locked={locked} />}
    </div>
  );
}

export function SubjectForm({
  subjectId,
  values,
  lockedFields,
}: {
  subjectId: string;
  values: SubjectFormValues;
  lockedFields: Record<string, boolean>;
}) {
  const [state, formAction, pending] = useActionState<Msg, FormData>(
    async (_prev, fd) => {
      const res = await saveSubjectAction(null, fd);
      return res.ok
        ? { ok: true, message: res.data }
        : { ok: false, message: res.message, fieldErrors: res.fieldErrors };
    },
    null,
  );
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="subjectId" value={subjectId} />

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="中文名" htmlFor="nameCn" lockable subjectId={subjectId} locked={!!lockedFields.nameCn}>
          <input id="nameCn" name="nameCn" defaultValue={values.nameCn} className={inputCls} placeholder="中文名（可空）" />
        </Field>
        <Field label="原名 *" htmlFor="name" lockable subjectId={subjectId} locked={!!lockedFields.name} error={err("name")}>
          <input id="name" name="name" defaultValue={values.name} required className={inputCls} />
        </Field>
      </div>

      <FormField
        label="URL slug"
        htmlFor="slug"
        hint="小写字母、数字与连字符；纯数字 = ID 回退形态。改后旧链接不保留"
        error={err("slug")}
      >
        <input
          id="slug"
          name="slug"
          defaultValue={values.slug}
          required
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          className={`${inputCls} font-mono`}
        />
      </FormField>

      <Field label="简介" htmlFor="summary" lockable subjectId={subjectId} locked={!!lockedFields.summary}>
        <textarea id="summary" name="summary" defaultValue={values.summary} rows={5} className={textareaCls} />
      </Field>

      <div className="grid gap-4 md:grid-cols-4">
        <Field label="首播日期" htmlFor="date" hint="YYYY-MM-DD，空 = 未定档" lockable subjectId={subjectId} locked={!!lockedFields.date}>
          <input id="date" name="date" type="date" defaultValue={values.date} className={inputCls} />
        </Field>
        <Field label="放送星期" htmlFor="airWeekday" lockable subjectId={subjectId} locked={!!lockedFields.airWeekday}>
          <select id="airWeekday" name="airWeekday" defaultValue={values.airWeekday} className={`${selectCls} w-full`}>
            <option value="">未定</option>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <option key={d} value={d}>{["周一", "周二", "周三", "周四", "周五", "周六", "周日"][d - 1]}</option>
            ))}
          </select>
        </Field>
        <Field label="放送时间" htmlFor="airTime" hint="日本时间 HH:mm" lockable subjectId={subjectId} locked={!!lockedFields.airTime}>
          <input id="airTime" name="airTime" defaultValue={values.airTime} placeholder="24:00" className={inputCls} />
        </Field>
        <Field label="平台" htmlFor="platform" lockable subjectId={subjectId} locked={!!lockedFields.platform}>
          <input id="platform" name="platform" defaultValue={values.platform} className={inputCls} placeholder="TV / 剧场版…" />
        </Field>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Field label="话数（当前）" htmlFor="eps" lockable subjectId={subjectId} locked={!!lockedFields.eps}>
          <input id="eps" name="eps" type="number" min={0} defaultValue={values.eps} className={inputCls} />
        </Field>
        <Field label="总话数" htmlFor="totalEpisodes" lockable subjectId={subjectId} locked={!!lockedFields.totalEpisodes}>
          <input id="totalEpisodes" name="totalEpisodes" type="number" min={0} defaultValue={values.totalEpisodes} className={inputCls} />
        </Field>
        <FormField label="类型" htmlFor="medium">
          <select id="medium" name="medium" defaultValue={values.medium} className={`${selectCls} w-full`}>
            <option value="tv">TV</option>
            <option value="movie">剧场版</option>
            <option value="ova">OVA</option>
            <option value="ona">ONA</option>
            <option value="special">特别篇</option>
            <option value="other">其他</option>
          </select>
        </FormField>
        <FormField label="可见性" htmlFor="dataStatus" hint="published 前台可见；hidden 下架">
          <select id="dataStatus" name="dataStatus" defaultValue={values.dataStatus} className={`${selectCls} w-full`}>
            <option value="draft">草稿</option>
            <option value="reviewing">复核中</option>
            <option value="published">已发布</option>
            <option value="hidden">已下架</option>
          </select>
        </FormField>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="封面 URL（竖版 2:3）" htmlFor="coverUrl" lockable subjectId={subjectId} locked={!!lockedFields.coverUrl}>
          <input id="coverUrl" name="coverUrl" defaultValue={values.coverUrl} className={inputCls} placeholder="https://…" />
        </Field>
        <Field label="头图 URL（横版）" htmlFor="heroUrl" lockable subjectId={subjectId} locked={!!lockedFields.heroUrl}>
          <input id="heroUrl" name="heroUrl" defaultValue={values.heroUrl} className={inputCls} placeholder="https://…" />
        </Field>
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-text-secondary">
        <input type="checkbox" name="nsfw" defaultChecked={values.nsfw} className="size-4 accent-[var(--oai-bg-primary)]" />
        NSFW 标记
      </label>

      <div className="flex items-center gap-3 border-t border-hairline pt-4">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "保存中…" : "保存修改"}
        </button>
        {state && (
          <p className={`text-sm ${state.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>{state.message}</p>
        )}
      </div>
    </form>
  );
}
