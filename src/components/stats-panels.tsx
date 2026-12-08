"use client";

// /stats 四个统计区块：季度收录柱状图、标签趋势（Top N 堆叠面积）、形式趋势、改编来源趋势。
// 趋势图形式对标 aniShark（stacked area + smooth + axis cross 指针）。
// 布局与配色遵守 docs/design/openai 设计规范（发丝描边卡片、500 字重标题、图表色板 §3.4）。
// 数据由服务端一次性聚合（StatsData），客户端仅做渲染与 Top N 切换。

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  EChart,
  useChartTheme,
  type ChartOption,
  type ChartTheme,
} from "./stats-charts";
import type { SeasonSlice, StatsData, TrendSeries } from "@/lib/stats-clean";

// ---------- 图表 option ----------

/** aniShark 式堆叠面积图：stack total + smooth + 无 symbol + axis cross 指针 */
function stackAreaOption(
  theme: ChartTheme,
  categories: string[],
  series: TrendSeries[],
  yName: string,
): ChartOption {
  return {
    color: [...theme.palette],
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "cross" },
      backgroundColor: theme.tooltipBg,
      borderColor: theme.tooltipBorder,
      textStyle: { color: theme.textEmphasis, fontSize: 12 },
    },
    legend: {
      type: "scroll",
      top: 10,
      textStyle: { color: theme.textSecondary, fontSize: 12 },
    },
    grid: { left: "3%", right: "4%", top: 48, bottom: "15%", containLabel: true },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: categories,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisLabel: { color: theme.textTertiary, fontSize: 10, interval: 0, rotate: 45 },
    },
    yAxis: {
      type: "value",
      name: yName,
      nameTextStyle: { color: theme.textSecondary, fontSize: 11 },
      splitLine: { lineStyle: { color: theme.splitLine } },
      axisLabel: { color: theme.textTertiary, fontSize: 11 },
    },
    series: series.map((s) => ({
      name: s.name,
      type: "line",
      stack: "total",
      smooth: true,
      symbol: "none",
      lineStyle: { width: 1 },
      areaStyle: {},
      emphasis: { focus: "series" },
      data: s.counts,
    })),
  };
}

/**
 * 收录柱状图：纵向渐变柱（顶部亮绿 → 底部饱和绿）。
 * 色相取 docs/design/openai 图表色板 green 组，鲜明档位（2026-12-08 用户反馈原深绿过暗）。
 */
function barOption(theme: ChartTheme, seasons: SeasonSlice[]): ChartOption {
  const gradient = (from: string, to: string) => ({
    type: "linear" as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: from },
      { offset: 1, color: to },
    ],
  });
  const [top, bottom] = theme.dark ? ["#5fc98a", "#2ea763"] : ["#4db874", "#239453"];
  const [topHover, bottomHover] = theme.dark
    ? ["#79d89f", "#3bb874"]
    : ["#66cb8d", "#2fa865"];
  return {
    grid: { left: 8, right: 8, top: 20, bottom: 4, containLabel: true },
    tooltip: {
      trigger: "axis",
      backgroundColor: theme.tooltipBg,
      borderColor: theme.tooltipBorder,
      textStyle: { color: theme.textEmphasis, fontSize: 12 },
      formatter: (params: unknown) => {
        const p = (Array.isArray(params) ? params[0] : params) as {
          name: string;
          value: number;
        };
        return `${p.name}：${p.value} 部`;
      },
    },
    xAxis: {
      type: "category",
      data: seasons.map((s) => s.label),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisLabel: {
        color: theme.textTertiary,
        fontSize: 11,
        interval: "auto",
        hideOverlap: true,
      },
    },
    yAxis: {
      type: "value",
      splitLine: { lineStyle: { color: theme.splitLine } },
      axisLabel: { color: theme.textTertiary, fontSize: 11 },
    },
    series: [
      {
        type: "bar",
        data: seasons.map((s) => s.count),
        barMaxWidth: 26,
        itemStyle: { color: gradient(top, bottom), borderRadius: [3, 3, 0, 0] },
        emphasis: { itemStyle: { color: gradient(topHover, bottomHover) } },
      },
    ],
  };
}

// ---------- 局部组件 ----------

function Panel({
  title,
  desc,
  header,
  className,
  children,
}: {
  title: string;
  desc?: string;
  header?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`rounded-xl border border-hairline bg-[var(--oai-surface-secondary)] p-5 max-md:p-4 ${className ?? ""}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] font-medium tracking-[-0.01em] text-text-emphasis">
            {title}
          </h2>
          {desc ? (
            <p className="mt-1 text-[13px] leading-snug text-text-tertiary">{desc}</p>
          ) : null}
        </div>
        {header}
      </div>
      {children}
    </section>
  );
}

/** chevron 下拉 */
function Select({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  options: Array<{ value: number; label: string }>;
  ariaLabel: string;
}) {
  return (
    <select
      className="select-chevron rounded-md border border-hairline bg-transparent py-1.5 pe-8 ps-3 text-sm text-text-emphasis"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={ariaLabel}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** 通用趋势面板：改编来源 / 形式 的堆叠面积 */
function TrendPanel({
  title,
  desc,
  ariaLabel,
  categories,
  trend,
  yName,
  height = 360,
  className,
}: {
  title: string;
  desc: string;
  ariaLabel: string;
  categories: string[];
  trend: TrendSeries[];
  yName: string;
  height?: number;
  className?: string;
}) {
  const theme = useChartTheme();
  const option = useMemo(
    () => stackAreaOption(theme, categories, trend, yName),
    [theme, categories, trend, yName],
  );

  return (
    <Panel title={title} desc={desc} className={className}>
      <EChart
        option={option}
        height={height}
        className="w-full"
        ariaLabel={ariaLabel}
      />
    </Panel>
  );
}

/** 标签趋势：全局 Top N 堆叠面积（N 可切换 5/10/15/20，数据为全库 Top 20） */
function TagTrendPanel({
  categories,
  trend,
}: {
  categories: string[];
  trend: TrendSeries[];
}) {
  const theme = useChartTheme();
  const [topN, setTopN] = useState(10);
  const option = useMemo(
    () => stackAreaOption(theme, categories, trend.slice(0, topN), "出现次数"),
    [theme, categories, trend, topN],
  );

  return (
    <Panel
      title="标签趋势"
      desc="已排除元标签与改编来源标签并合并近义词；展示全库累计出现次数 Top 20 标签的各季出现次数"
      header={
        <Select
          value={topN}
          onChange={setTopN}
          options={[5, 10, 15, 20].map((n) => ({ value: n, label: `Top ${n}` }))}
          ariaLabel="选择显示的标签数量"
        />
      }
    >
      <EChart
        option={option}
        height={400}
        className="w-full"
        ariaLabel="各季度内容标签出现次数堆叠面积图"
      />
    </Panel>
  );
}

// ---------- 顶层 ----------

export function StatsPanels({ data }: { data: StatsData }) {
  const theme = useChartTheme();
  const seasons = data.seasons;
  const bar = useMemo(() => barOption(theme, seasons), [theme, seasons]);
  const categories = useMemo(() => seasons.map((s) => s.label), [seasons]);

  if (seasons.length === 0) {
    return <p className="text-sm text-text-tertiary">暂无季度数据。</p>;
  }

  return (
    // 网格布局：收录柱状图与改编来源趋势独占一排，标签趋势与形式趋势并排
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 1. 季度收录条目数（独占一排） */}
      <Panel
        title="季度收录条目数"
        desc={`${seasons[0].label} – ${seasons[seasons.length - 1].label}，共 ${seasons.length} 个季度`}
        className="lg:col-span-2"
      >
        <EChart
          option={bar}
          height={320}
          className="w-full"
          ariaLabel="各季度收录条目数柱状图"
        />
      </Panel>

      {/* 2. 标签趋势（Top N 堆叠面积，半宽） */}
      <TagTrendPanel categories={categories} trend={data.tagTrend} />

      {/* 3. 形式趋势（半宽） */}
      <TrendPanel
        title="形式趋势"
        desc="全部已发布条目按媒介类型（TV / ONA / OVA / 剧场版 / WEB）的季度分布"
        ariaLabel="各季度形式分布堆叠面积图"
        categories={categories}
        trend={data.mediumTrend}
        yName="条目数"
        height={400}
      />

      {/* 4. 改编来源趋势（独占一排） */}
      <TrendPanel
        title="改编来源趋势"
        desc="每条目按标签集判定来源（多标签时优先级：轻小说改 > 漫改 > 小说改 > 游戏改）；未注明为无改编来源标签"
        ariaLabel="各季度改编来源堆叠面积图"
        categories={categories}
        trend={data.sourceTrend}
        yName="条目数"
        className="lg:col-span-2"
      />

      {/* 5. 流媒体平台趋势（独占一排） */}
      <TrendPanel
        title="流媒体平台趋势"
        desc="条目渠道信息（平台字段与播放电视台等配信渠道）中识别的线上流媒体平台收录数；一条目多平台分别计入，仅展示库内有数据的平台"
        ariaLabel="各季度流媒体平台收录数堆叠面积图"
        categories={categories}
        trend={data.platformTrend}
        yName="收录数"
        className="lg:col-span-2"
      />
    </div>
  );
}
