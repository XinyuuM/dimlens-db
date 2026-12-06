"use client";

// 研究博文编辑器（§8.13）：布局与操作排同公告编辑器；标题 / slug（自动建议）/ 封面图（banner 16:9 + 方卡 1:1 预览）/ 正文 + 实时预览（debounce 450ms）
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  deleteResearchPostAction,
  previewResearchPostAction,
  saveResearchPostAction,
  setResearchPostStatusAction,
} from "./actions";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { btnGhost, btnPrimary, FormField, inputCls, textareaCls } from "@/components/admin-ui";

type Msg = { ok: boolean; message: string; fieldErrors?: Record<string, string> } | null;

export function ResearchEditor({
  postId, // "" = 新建
  title,
  slug,
  coverUrl,
  contentMd,
  status,
  publishedAt,
}: {
  postId: string;
  title: string;
  slug: string;
  coverUrl: string | null;
  contentMd: string;
  status: string;
  publishedAt: string | null;
}) {
  const [saveState, saveAction, savePending] = useActionState(
    async (prev: Msg, fd: FormData) => {
      const res = await saveResearchPostAction(null, fd); // 成功时 Action 内 redirect
      return res.ok ? { ok: true, message: res.data } : { ok: false, message: res.message, fieldErrors: res.fieldErrors };
    },
    null,
  );
  const [statusState, statusAction, statusPending] = useActionState(
    async (prev: Msg, fd: FormData) => {
      const res = await setResearchPostStatusAction(null, fd);
      return res.ok ? { ok: true, message: res.data } : { ok: false, message: res.message };
    },
    null,
  );
  const [delState, delAction, delPending] = useActionState(
    async (prev: Msg, fd: FormData) => {
      const res = await deleteResearchPostAction(null, fd); // 成功时 Action 内 redirect
      return res.ok ? { ok: true, message: res.data } : { ok: false, message: res.message };
    },
    null,
  );

  // 实时预览：450ms debounce 调 server action（与前台共用 renderMarkdown 管线）
  const [previewHtml, setPreviewHtml] = useState("");
  const [isPreviewing, startPreview] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const onDraftChange = (value: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      startPreview(async () => {
        const { html } = await previewResearchPostAction(value);
        setPreviewHtml(html);
      });
    }, 450);
  };

  // 封面图草稿：输入即预览两种裁切（16:9 banner / 1:1 方卡）；key 随 URL 变化重建以复位加载失败隐藏
  const [coverDraft, setCoverDraft] = useState(coverUrl ?? "");

  const feedback = statusState ?? saveState; // 发布 / 撤回结果优先展示
  const slugValue = slug;
  const suggested = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      {/* 编辑区（表单 + 操作排同属一个网格单元） */}
      <div className="space-y-4">
      <form id="res-edit-form" action={saveAction} className="space-y-4">
        <input type="hidden" name="researchPostId" value={postId} />
        <FormField label="标题 *" htmlFor="res-title" error={saveState && !saveState.ok ? saveState.fieldErrors?.title : undefined}>
          <input id="res-title" name="title" defaultValue={title} required maxLength={191} className={inputCls} />
        </FormField>
        <FormField
          label="slug *"
          htmlFor="res-slug"
          hint={suggested && !slugValue ? `建议：${suggested}` : "公开页 /research/{slug}"}
          error={saveState && !saveState.ok ? saveState.fieldErrors?.slug : undefined}
        >
          <input
            id="res-slug"
            name="slug"
            defaultValue={slugValue || undefined}
            required
            maxLength={191}
            className={`${inputCls} font-mono`}
            placeholder={suggested || "research-slug"}
          />
        </FormField>
        <FormField
          label="封面图 URL"
          htmlFor="res-cover"
          hint="选填；http(s) 链接。首页 banner 按 16:9、研究区块方形卡片按 1:1 居中裁切展示"
          error={saveState && !saveState.ok ? saveState.fieldErrors?.coverUrl : undefined}
        >
          <input
            id="res-cover"
            name="coverUrl"
            defaultValue={coverUrl || undefined}
            maxLength={1024}
            className={`${inputCls} font-mono`}
            placeholder="https://…"
            onChange={(e) => setCoverDraft(e.target.value)}
          />
        </FormField>
        {coverDraft && (
          <div className="flex items-start gap-3" aria-label="封面预览">
            <div className="relative aspect-video w-44 overflow-hidden rounded-md bg-surface-tertiary">
              <img
                key={`wide-${coverDraft}`}
                src={coverDraft}
                alt="banner 裁切预览"
                className="size-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
            <div className="relative aspect-square w-24 overflow-hidden rounded-md bg-surface-tertiary">
              <img
                key={`sq-${coverDraft}`}
                src={coverDraft}
                alt="方形卡片裁切预览"
                className="size-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
          </div>
        )}
        <FormField
          label="正文（Markdown）"
          htmlFor="res-content"
          error={saveState && !saveState.ok ? saveState.fieldErrors?.contentMd : undefined}
        >
          <textarea
            id="res-content"
            name="contentMd"
            defaultValue={contentMd}
            onChange={(e) => onDraftChange(e.target.value)}
            rows={16}
            className={`${textareaCls} min-h-64 font-mono`}
          />
        </FormField>

      </form>

      {/* 操作排：保存 / 发布撤回 / 删除各自独立表单（ConfirmSubmit 靠 requestSubmit 触发所在表单默认 action，
          因此删除不能与保存共处一个 form，否则会误触保存） */}
      <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-4">
        <button type="submit" form="res-edit-form" disabled={savePending} className={postId ? btnGhost : btnPrimary}>
          {savePending ? "保存中…" : "保存"}
        </button>
        {postId && (
          <form action={statusAction} className="contents">
            <input type="hidden" name="researchPostId" value={postId} />
            {status === "published" ? (
              <button type="submit" name="status" value="draft" disabled={statusPending} className={btnGhost}>
                {statusPending ? "处理中…" : "撤回为草稿"}
              </button>
            ) : (
              <button type="submit" name="status" value="published" disabled={statusPending} className={btnPrimary}>
                {statusPending ? "发布中…" : "发布"}
              </button>
            )}
          </form>
        )}
        {postId && (
          <form action={delAction}>
            <input type="hidden" name="researchPostId" value={postId} />
            <ConfirmSubmit
              label="删除文章"
              title="确认删除该文章？"
              message="物理删除，不可撤销；前台对应页面将 404。"
              pending={delPending}
            />
          </form>
        )}
        <span className="text-xs text-text-tertiary">
          状态：{status === "published" ? "已发布" : "草稿"}
          {publishedAt ? ` · 发布于 ${publishedAt}` : ""}
        </span>
        {feedback && (
          <p className={`text-sm ${feedback.ok ? "text-[#3a843f] dark:text-hue-lime" : "text-hue-red"}`}>{feedback.message}</p>
        )}
        {delState && !delState.ok && <p className="text-sm text-hue-red">{delState.message}</p>}
      </div>
      </div>

      {/* 预览区（桌面双栏右列，移动端在下） */}
      <section className="rounded-md border border-hairline bg-surface" aria-label="预览">
        <header className="flex items-center justify-between border-b border-hairline px-4 py-2.5">
          <span className="text-xs font-medium text-text-secondary">实时预览</span>
          {isPreviewing && <span className="text-xs text-text-tertiary">渲染中…</span>}
        </header>
        <div
          className="md-body max-h-[36rem] overflow-y-auto px-4 py-3"
          // 预览 HTML 来自站内 renderMarkdown（净化后），非用户直注
          dangerouslySetInnerHTML={{ __html: previewHtml }}
        />
      </section>
    </div>
  );
}
