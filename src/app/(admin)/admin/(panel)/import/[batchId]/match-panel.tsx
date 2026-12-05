"use client";

// 行级 Bangumi 匹配面板：已匹配展示与补全字段；未匹配提供搜索 / 建议 / 手动 ID 确认

import { useActionState, useState, useTransition } from "react";
import {
  confirmMatchAction,
  clearMatchAction,
  refreshCompletionAction,
  searchBangumiAction,
  type ConfirmMatchState,
  type SearchCandidates,
} from "./match-actions";
import SubmitButton from "./submit-button";
import type { StagingRowView } from "@/lib/admin-queries";
import type { BgmCandidate } from "@/lib/import/match";
import { WEEKDAY_CN } from "@/lib/format";

// 候选 / 建议列表的表单：client 包装调用 server action（form action 需返回 void）
const confirmFormAction = async (formData: FormData) => {
  await confirmMatchAction({}, formData);
};

const FILL_LABEL: Record<string, string> = {
  name_cn: "中文名",
  cover_url: "海报",
  summary: "简介",
  date: "放送日期",
  air_weekday: "放送星期",
  total_episodes: "话数",
  website: "官网",
  studios: "制作公司",
  rating_score: "评分",
  rating_total: "评分人数",
  rating_rank: "排名",
  rating_count: "评分分布",
  collection: "收藏数",
};

function fillText(key: string, value: unknown): string {
  switch (key) {
    case "air_weekday":
      return typeof value === "number"
        ? WEEKDAY_CN[value - 1] ?? String(value)
        : String(value);
    case "summary":
    case "cover_url":
    case "website":
      return String(value).slice(0, 120);
    case "rating_count":
    case "collection":
      return JSON.stringify(value);
    case "studios":
      return Array.isArray(value) ? value.join(" / ") : String(value);
    default:
      return String(value);
  }
}

const BY_LABEL: Record<string, string> = {
  id: "按 Bangumi ID",
  search: "搜索命中",
  manual: "人工确认",
};

function CandidateRow({ rowId, c }: { rowId: string; c: BgmCandidate }) {
  return (
    <li className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-2">
      {c.image && (
        <img
          src={c.image}
          alt=""
          loading="lazy"
          className="h-12 w-9 shrink-0 rounded object-cover"
        />
      )}
      <div className="min-w-0 grow">
        <p className="truncate text-sm text-neutral-900">
          {c.name}
          {c.name_cn && c.name_cn !== c.name && (
            <span className="ml-1 text-xs text-neutral-500">{c.name_cn}</span>
          )}
        </p>
        <p className="text-xs text-neutral-500">
          #{c.id}
          {c.date ? ` · ${c.date}` : ""}
          {c.eps != null ? ` · ${c.eps} 话` : ""}
          {` · 相似度 ${(c.score * 100).toFixed(0)}%`}
        </p>
      </div>
      <form action={confirmFormAction} className="shrink-0">
        <input type="hidden" name="rowId" value={rowId} />
        <input type="hidden" name="bgmId" value={c.id} />
        <input type="hidden" name="by" value="search" />
        <input type="hidden" name="score" value={c.score} />
        <SubmitButton
          className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          pendingLabel="确认中…"
        >
          确认匹配
        </SubmitButton>
      </form>
    </li>
  );
}

export default function MatchPanel({ row }: { row: StagingRowView }) {
  const state = row.bangumi;
  const [confirmState, formAction] = useActionState<ConfirmMatchState, FormData>(
    confirmMatchAction,
    {},
  );
  const [search, setSearch] = useState<SearchCandidates | null>(null);
  const [keyword, setKeyword] = useState("");
  const [searching, startSearch] = useTransition();

  const doSearch = () => {
    startSearch(async () => {
      setSearch(await searchBangumiAction(row.id, keyword));
    });
  };

  const fills = Object.entries(state?.fills ?? {});

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
      <p className="text-xs font-bold text-neutral-500">Bangumi 匹配</p>

      {state?.matched ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3 rounded-lg bg-emerald-50 px-3 py-2.5">
            {state.bgm_image && (
              <img
                src={state.bgm_image}
                alt=""
                loading="lazy"
                className="h-16 w-12 shrink-0 rounded object-cover"
              />
            )}
            <div className="min-w-0 grow text-sm">
              <p className="font-medium text-neutral-900">
                {state.bgm_name_cn || state.bgm_name}
                {state.bgm_name_cn && state.bgm_name && (
                  <span className="ml-1 text-xs font-normal text-neutral-500">
                    {state.bgm_name}
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-xs text-neutral-600">
                #{state.bgm_id}
                {state.bgm_date ? ` · ${state.bgm_date}` : ""}
                {state.bgm_eps != null ? ` · ${state.bgm_eps} 话` : ""}
                {` · ${BY_LABEL[state.by ?? ""] ?? "人工确认"}`}
                {state.score != null ? `（${(state.score * 100).toFixed(0)}%）` : ""}
              </p>
              <p className="text-xs text-neutral-500">
                补全 {fills.length} 个字段
                <a
                  href={`https://bgm.tv/subject/${state.bgm_id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 text-sky-600 hover:underline"
                >
                  bgm.tv 查看 ↗
                </a>
              </p>
            </div>
          </div>

          {fills.length > 0 && (
            <details className="rounded-lg border border-neutral-200 px-3 py-2">
              <summary className="cursor-pointer text-xs font-medium text-neutral-600">
                补全字段明细（{fills.length}）
              </summary>
              <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs md:grid-cols-2">
                {fills.map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="shrink-0 text-neutral-500">{FILL_LABEL[k] ?? k}</dt>
                    <dd className="min-w-0 break-all text-neutral-800">{fillText(k, v)}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}

          <div className="flex flex-wrap gap-2">
            <form action={refreshCompletionAction}>
              <input type="hidden" name="rowId" value={row.id} />
              <SubmitButton
                className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-50"
                pendingLabel="补全中…"
              >
                重新补全
              </SubmitButton>
            </form>
            <form action={clearMatchAction}>
              <input type="hidden" name="rowId" value={row.id} />
              <SubmitButton
                className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-50"
                confirmText="清除匹配？该行的 Bangumi 匹配与补全数据将被移除。"
              >
                清除匹配
              </SubmitButton>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {state?.suggestion && (
            <div className="flex flex-col gap-2 rounded-lg bg-amber-50 px-3 py-2.5">
              <p className="text-xs text-amber-700">自动匹配未达阈值，建议候选：</p>
              <ul>
                <CandidateRow rowId={row.id} c={state.suggestion} />
              </ul>
            </div>
          )}
          {state?.error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {state.error}
            </p>
          )}
          {row.matchNote && !state?.error && (
            <p className="text-xs text-neutral-500">{row.matchNote}</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={row.title}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  doSearch();
                }
              }}
              className="w-56 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={doSearch}
              disabled={searching}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
            >
              {searching ? "搜索中…" : "搜索 Bangumi"}
            </button>
          </div>

          {search?.error && <p className="text-xs text-red-600">{search.error}</p>}
          {search?.candidates && search.candidates.length > 0 && (
            <ul className="flex flex-col gap-2">
              {search.candidates.map((c) => (
                <CandidateRow key={c.id} rowId={row.id} c={c} />
              ))}
            </ul>
          )}
          {search?.candidates && search.candidates.length === 0 && !search.error && (
            <p className="text-xs text-neutral-500">没有搜索结果</p>
          )}

          <form action={formAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="rowId" value={row.id} />
            <input type="hidden" name="by" value="manual" />
            <input
              name="bgmId"
              inputMode="numeric"
              placeholder="手动输入 Bangumi ID"
              className="w-44 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm"
            />
            <SubmitButton
              className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
              pendingLabel="确认中…"
            >
              按 ID 匹配
            </SubmitButton>
            {confirmState.error && (
              <span className="text-xs text-red-600">{confirmState.error}</span>
            )}
            {confirmState.ok && (
              <span className="text-xs text-emerald-700">{confirmState.ok}</span>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
