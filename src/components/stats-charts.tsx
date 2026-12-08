"use client";

// ECharts 按需注册 + 明暗主题基建：/stats 各图表共用。
// 主题色只读取 zrender 可解析的格式（hex/rgba）；--oai-border 系为 oklab()，
// canvas 不支持，画布内线条/描边一律用固定 rgba。

import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
  AxisPointerComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type {
  ComposeOption,
} from "echarts/core";
import * as echarts from "echarts/core";
import type {
  BarSeriesOption,
  LineSeriesOption,
  PieSeriesOption,
} from "echarts/charts";
import type {
  GridComponentOption,
  LegendComponentOption,
  TooltipComponentOption,
} from "echarts/components";

echarts.use([
  PieChart,
  BarChart,
  LineChart,
  TooltipComponent,
  AxisPointerComponent,
  LegendComponent,
  GridComponent,
  CanvasRenderer,
]);

export type ChartOption = ComposeOption<
  | PieSeriesOption
  | BarSeriesOption
  | LineSeriesOption
  | TooltipComponentOption
  | LegendComponentOption
  | GridComponentOption
>;

/**
 * 分类色板：依据 docs/design/openai README §3.4 图表色板的 8 组色相（blue/green/orange/red/
 * purple/pink/yellow + teal 替代 gray——灰色区分度低不适合做系列色），取鲜明饱和档位供 canvas
 * 系列填充（2026-12-08 用户反馈中深档过暗后整体提亮）；亮色主题白底用、暗色主题黑底用。
 */
export const CHART_PALETTE_LIGHT = [
  "#2e7fd0",
  "#34a05e",
  "#ec8b33",
  "#e05650",
  "#8a63d6",
  "#d75f9d",
  "#e3b53a",
  "#1fb3a8",
] as const;

export const CHART_PALETTE_DARK = [
  "#4d9df0",
  "#43c671",
  "#f2a455",
  "#ef7a72",
  "#a486e8",
  "#e982b8",
  "#eec765",
  "#2cc9be",
] as const;

export type ChartTheme = {
  dark: boolean;
  /** 当前主题的图表系列色板 */
  palette: readonly string[];
  /** 卡片底色（--oai-surface-secondary，hex）——饼图扇区描边与其同色形成留白 */
  surface: string;
  textEmphasis: string;
  textSecondary: string;
  textTertiary: string;
  tooltipBg: string;
  tooltipBorder: string;
  axisLine: string;
  splitLine: string;
};

/** SSR 预渲染期占位主题（无 document；图表实际渲染在客户端 effect 中） */
const FALLBACK_THEME: ChartTheme = {
  dark: false,
  palette: CHART_PALETTE_LIGHT,
  surface: "#f9f9f9",
  textEmphasis: "#0f0f0f",
  textSecondary: "#5d5d5d",
  textTertiary: "#8f8f8f",
  tooltipBg: "#ffffff",
  tooltipBorder: "rgba(128,128,128,.35)",
  axisLine: "rgba(0,0,0,.15)",
  splitLine: "rgba(0,0,0,.08)",
};

/** 从 documentElement 读取当前主题下的可用色值（token 缺失时回退固定值） */
function readTheme(dark: boolean): ChartTheme {
  if (typeof document === "undefined") return { ...FALLBACK_THEME, dark };

  const style = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => {
    const v = style.getPropertyValue(name).trim();
    return v || fallback;
  };
  return {
    dark,
    palette: dark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT,
    // 文本/背景 token 均为 hex（openai-tokens.css），zrender 可解析；
    // oklab 系（--oai-border）不可解析，故画布内线条用下方固定 rgba
    surface: pick("--oai-surface-secondary", dark ? "#1f1f1f" : "#f9f9f9"),
    textEmphasis: pick("--oai-text-emphasis", dark ? "#f2f2f2" : "#0f0f0f"),
    textSecondary: pick("--oai-text-secondary", dark ? "#999999" : "#5d5d5d"),
    textTertiary: pick("--oai-text-tertiary", dark ? "#7a7a7a" : "#8f8f8f"),
    tooltipBg: dark ? "#1e1e1e" : "#ffffff",
    tooltipBorder: "rgba(128,128,128,.35)",
    axisLine: dark ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.15)",
    splitLine: dark ? "rgba(255,255,255,.09)" : "rgba(0,0,0,.08)",
  };
}

/** 跟随 html.classList 的明暗切换（MutationObserver），返回当前图表主题 */
export function useChartTheme(): ChartTheme {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return useMemo(() => readTheme(dark), [dark]);
}

/** 图表宿主：mount 时 init + ResizeObserver，unmount 时 dispose；option 变化 notMerge 重建 */
export function EChart({
  option,
  height,
  className,
  ariaLabel,
}: {
  option: ChartOption;
  height?: number | string;
  className?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.EChartsType | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.init(el);
    chartRef.current = chart;
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return (
    <div
      ref={ref}
      style={height !== undefined ? { height } : undefined}
      className={className}
      role="img"
      aria-label={ariaLabel}
    />
  );
}
