# OpenAI 官网设计风格提炼

> 数据采集：2026-12-05，样本为 `openai.com/`、`/research/`、`/api/` 三个页面共 **246 个 CSS chunk / 4.3 MB**。
> 所有数值均从 `:root` 作用域的权威变量中提取（组件级覆盖单独标注），不是印象总结。
> 配套文件：[`openai-tokens.css`](./openai-tokens.css)（可直接引入的 Tailwind v4 token）、[`openai-design-board.html`](./openai-design-board.html)（可视化看板）。

---

## 一、一句话概括

OpenAI 的"好看"不来自配色和特效，而来自**极端克制**：一个墨色原点、一套透明度阶梯、一条主缓动曲线、两种字重（400/500）。所有的"高级感"来自**减法**——没有分割线堆叠、没有渐变按钮、没有圆角卡片阴影矩阵。

但真正让它显得"贵"的，是三个容易被忽略的工程细节：

1. **字重不用 700 做标题**——标题和按钮统一 500，靠字号和负字距（`-0.01em ~ -0.03em`）拉开层级，天然显得轻、贵。
2. **描边用 oklab 透明度而不是固定灰**（`oklab(15.9066% 0 0 / .1)`），所以同一条边框在任何底色上等效，主题切换不需要重调。
3. **明暗主题不是"加个深色滤镜"，而是把主色阶整个反色**：亮色下主色是黑色透明度阶梯，暗色下变成白色透明度阶梯，`--color-primary-100` 从 `#000` 变成 `#fff`。

---

## 二、五条设计原则（附实测证据）

### 原则 1：一个墨色原点，层级靠透明度表达

全站没有品牌蓝作为主色。主色阶是**同一个黑色按 7 档透明度**：

| 变量 | 亮色 | 暗色 | 实际用途 |
|---|---|---|---|
| `--color-primary-2` | `#00000005` | `#ffffff14` | 极淡填充 |
| `--color-primary-4` | `#0000000a` | `#ffffff1f` | hover 底色（幽灵按钮） |
| `--color-primary-12` | `#0000001f` | `#fff3` | 发丝描边、焦点环 |
| `--color-primary-44` | `#00000070` | `#ffffff70` | 强描边、图标 focus 圈 |
| `--color-primary-60` | `#0009` | `#fff9` | 次要文字、禁用态 |
| `--color-primary-80` | `#000c` | `#fffc` | 主按钮 hover |
| `--color-primary-100` | `#000` | `#fff` | 主按钮底色、正文强调色 |

> **可迁移的规则**：新页面不要新增色相来表达层级，先问"这是第几级墨色"。色相（`#ed6079` 红、`#29bdfd` 蓝、`#8fac39` 绿、`#c759ab` 品红、`#e2a727` 黄）只在"状态/分类"这种语义上使用。

### 原则 2：文字层级靠 size + tracking，不靠字重堆叠

字重只用三档：`--font-weight-normal: 400`、`--font-weight-medium: 500`、`--font-weight-semibold: 600`。**所有标题（h1~h6、display）字重都是 500**，包括 4rem 的大标题。

字距随字号反向收紧：

| 级别 | 字号 | 行高 | 字距 | 字重 |
|---|---|---|---|---|
| display | `clamp(4rem, …, 7rem)` | 同字号 | `-0.02em` | 500 |
| h1 | `clamp(2rem, …, 4rem)` | `clamp(2.28rem, …, 4rem)` | `-0.03em` | 500 |
| h2 | `clamp(2rem, …, 3rem)` | `clamp(2.28rem, …, 3.48rem)` | `-0.03em → -0.01em`（随视口） | 500 |
| h2.5 | `clamp(1.5rem, …, 2.38rem)` | `clamp(1.725rem, …, 2.737rem)` | `-0.02em` | 500 |
| h3 | `clamp(1.5rem, …, 1.875rem)` | `clamp(1.98rem, …, 2.475rem)` | `-0.01em` | 500 |
| h4 | `clamp(1.25rem, …, 1.375rem)` | `clamp(1.5rem, …, 1.7325rem)` | `-0.01em` | 500 |
| h5 / h6 | `clamp(1rem, …, 1.125rem)` | `clamp(1.25rem, …, 1.485rem)` | `-0.01em` | 500 |
| p1（正文） | `1.0625rem` (17px) | `1.74994rem` (28px) | `-0.01em` | 400 |
| p2 | `0.875rem` (14px) | `1.435rem` (23px) | `-0.01em` | 400 |
| meta | `0.875rem` | `1.225rem` | `0` | 500 |
| cta（按钮） | `0.875rem` | `0.875rem` | `0` | 500 |
| caption | `0.875rem` | `1.435rem` | `0` | 400 |
| code | `clamp(0.8125rem, …, 0.875rem)` | `clamp(1.3325rem, …, 1.435rem)` | `0` | 400 |
| nav | `clamp(0.875rem, …, 1rem)` | `clamp(1.25rem, …, 1.435rem)` | `0` | 500 |
| xs | `0.625rem` | `0.825rem` | 随视口 `0 → -0.01em` | 400 |
| 2xs | `0.5rem` | `0.66rem` | 随视口 `0 → -0.01em` | 400 |

> **关键洞察**：正文用 17px（`1.0625rem`）而不是 16px，行高 28px。中文正文建议 16–17px + 1.7 行高。

### 原则 3：响应式是"流体 clamp"，且插值区间写死

所有标题的 `clamp()` 都用同一套公式：

```css
clamp(2rem, calc(2rem + 2 * ((100vw - 23.4375rem) / 66.5625)), 4rem)
/*            ↑ 375px 起点                    ↑ 1440px 终点            ↑ 上限 */
```

即：**在 375px → 1440px 之间线性插值**，之上取上限、之下取下限。字号没有用 `@media` 断点逐档改写。
布局断点沿用 Tailwind 的 `md`（768px）/ `lg`（1024px），OpenAI 自己另有一个 `--breakpoint-nav-desktop: 63.75rem`（1020px）用于切换桌面导航。

### 原则 4：动效快且克制，且尊重 `prefers-reduced-motion`

| 变量 | 值 | 用途 |
|---|---|---|
| `--transition-duration-fast` | `.1s` | 颜色类 hover |
| `--transition-duration-short` | `.2s` | **默认**：按钮、链接、边框 |
| `--transition-duration-medium` | `.3s` | 面板展开 |
| `--transition-duration-long` | `.4s` | 高度变化（搜索框） |
| `--transition-duration-sidebar` | `.64s` | 侧栏滑入 |
| `--transition-delay-fast/normal/slow` | `.1s / .3s / .8s` | 分组出场 |

缓动曲线：

| 变量 | 值 | 用途 |
|---|---|---|
| `--transition-timing-function-primary` | `cubic-bezier(.17, .17, .3, 1)` | **主曲线**：进场、弹层、遮罩 |
| `--transition-timing-function-curve-a` | `cubic-bezier(0, 0, 1, 1)` | **按钮/链接 hover**（几乎线性） |
| `--transition-timing-function-curve-e` | `cubic-bezier(.5, 1.25, 0, 1)` | 回弹（overshoot > 1） |
| `--transition-timing-function-out-cubic` | `cubic-bezier(.33, 1, .68, 1)` | 展开 / 收起 |
| `--transition-timing-function-curve-sidebar` | `cubic-bezier(.22, 1, .36, 1)` | 侧栏 |

> 所有动效都带 `motion-reduce:transition-none`，这是无障碍底线，也是"克制"的一部分。

### 原则 5：容器与留白有明确的最大宽度

| 变量 | 值 | 含义 |
|---|---|---|
| `--gutter-size` | `max(20px, calc((100dvw - 68rem) / 2))` | 正文栏最大 **1088px**，左右至少 20px |
| `--media-gutter-size` | `max(20px, calc((100dvw - 1728px) / 2))` | 媒体/全宽区最大 **1728px** |
| `--max-width-container-desktop` | `90rem` | 页面容器最大 **1440px** |
| `--header-h` | `3.375rem` | 顶栏高 **54px** |
| `--spacing` | `.25rem` | 间距基数 **4px** |
| `--spacing-nav-l2-width` | `15.625rem` | 二级导航 **250px** |

实际页面容器类名：`mx-auto w-full px-6 md:px-8 lg:max-w-container-desktop` → 移动端 24px、桌面 32px 内边距。

---

## 三、色彩系统

### 3.1 中性面（亮色 → 暗色）

| 角色 | 亮色 | 暗色 |
|---|---|---|
| `background` | `#fff` | `#000` |
| `surface` | `#fff` | `#000` |
| `surface-secondary` | `#f9f9f9` | `#1f1f1f` |
| `surface-tertiary` | `#f3f3f3` | `#333` |
| `text` | `#282828` | `#ccc` |
| `text-emphasis` | `#0d0d0d` | `#fff` |
| `text-secondary` | `#5d5d5d` | `#999` |
| `text-tertiary` | `#595959` | `#999` |
| `border` | `oklab(15.9066% 0 0 / .1)` | `#fff3` |
| `border-strong` | `oklab(15.9066% 0 0 / .15)` | `#ffffff70` |
| `border-subtle` | `oklab(15.9066% 0 0 / .05)` | `#ffffff1f` |

### 3.2 交互态

| 角色 | 亮色 | 暗色 |
|---|---|---|
| 主按钮底 | `#181818` | `#fff` |
| 主按钮 hover | `#303030` | `#ccc` |
| 幽灵 hover 底 | `oklab(15.9066% 0 0 / .08)` | `#ffffff1f` |
| 遮罩 | `#00000059` | 同 |

### 3.3 语义色（少用）

`--color-hue-red: #ed6079`、`--color-hue-lime: #8fac39`、`--color-hue-magenta: #c759ab`、`--color-hue-blue: #29bdfd`、`--color-hue-yellow: #e2a727`（暗色下各自略微降饱和）。
另有 `--color-supply-accent: #00f`（亮）/ `#4da3ff`（暗）。

### 3.4 图表色板（官网图表用，可直接借用）

每组 6 级 + 1 个 ink 版本：blue `#173e76 → #f6fafe`、green `#1f4e25 → #effaf3`、orange `#653218 → #fdf5f1`、red `#92201d → #fff4f3`、purple `#4e2f88 → #f8f5fd`、pink `#663049 → #fef8fb`、yellow `#734615 → #fefbee`、gray `#303030 → #f9f9f9`。

### 3.5 阴影

`--drop-shadow-sm: 0 1px 2px #00000026`、`0 1px 3px #0003`、`0 10px 30px #0000000d`（浮层）、暗色下 `0 8px 28px rgba(0,0,0,.45)`。
—— **阴影只用于浮层，卡片靠描边不靠阴影。**

---

## 四、组件配方（实测类名）

### 4.1 主按钮（胶囊，黑底白字）

```html
<a class="transition duration-short ease-curve-a rounded-[2.5rem] text-cta
          bg-primary-100 text-secondary-100 px-5 h-9 flex items-center
          hover:bg-primary-80 focus:bg-primary-80 focus:outline-primary-12
          disabled:bg-primary-4 disabled:text-primary-60">
  Try ChatGPT
</a>
```

- 圆角 `2.5rem`（不是 9999px），高度 36–40px，内边距 `px-5`（20px）
- 文字 `text-cta` = 14px / 500 / line-height 1
- hover 用 `--color-primary-80`（12% 透明黑）——**不是变亮，而是变淡**

### 4.2 次级按钮（幽灵描边）

```html
<a class="transition ease-curve-a duration-250 border-primary-12 hover:bg-primary-4
          text-cta flex h-10 items-center !rounded-full border border-solid
          bg-transparent px-3 leading-none">
  View all
</a>
```

### 4.3 输入框（胶囊、透明底、16px 起步）

```html
<input class="w-full rounded-full bg-transparent py-2.5 ps-12 pe-6 text-[16px]
              transition-[height] duration-long outline-none h-10 w-[500px]" />
```

> 输入框字号写死 `16px` 而非 14px——iOS Safari 聚焦小于 16px 会自动放大页面。这是移动端表单必须遵守的细节。

### 4.4 顶栏（固定 + 毛玻璃）

```html
<div class="group/header-bar inset-x-0 top-0 flex h-header-h items-start
            transition-[background-color] motion-reduce:transition-none
            right-scroll-bar-position z-51 fixed bg-secondary-100" />
```

配合 `backdrop-filter: blur(12px)` 与 `background: color-mix(in srgb, var(--color-background) 86%, transparent)`。

### 4.5 导航（hover 时其余项变暗）

```html
<ul class="flex h-full items-baseline [&:has(>li:hover)>li:not(:hover)>*]:text-primary-60">
```

用 `:has()` 实现"当前聚焦项高亮、兄弟项降为 60% 透明度"，**不需要 JS**。

### 4.6 焦点环（不用 `outline: auto`，用 1px 边框模拟）

```html
<span class="relative inline-flex items-center after:absolute after:-inset-x-1
             after:border after:border-transparent after:content-['']
             group-focus-visible/header-brand:after:border-primary-44">
```

外层 focus 环用 `focus:outline outline-offset-2` + `focus:outline-primary-12`。

### 4.7 移动端抽屉（用 clip-path 而不是 transform）

```html
<div class="ease-curve-out-cubic fixed inset-x-0 top-header-h bottom-0
            transition-[clip-path] duration-short
            [clip-path:inset(0_0_100%_0)] overflow-y-auto" />
```

`clip-path: inset(0 0 100% 0) → inset(0 0 0 0)` 即"从上方揭开"，比 `translateY` 更自然。

---

## 五、形状与材质

| 令牌 | 值 | 场景 |
|---|---|---|
| `--radius-xs` | `.125rem` (2px) | 极小元素 |
| `--radius-sm` | `.25rem` (4px) | 输入、标签 |
| `--radius-md` | `.38rem` (6px) | 小卡片 |
| `--radius-lg` | `1rem` (16px) | 卡片、面板 |
| `--radius-xl / 4xl` | `2rem` | 大面板 |
| `--radius-3xl` | `1.5rem` | 媒体块 |
| `--radius-full` | `9999px` | 胶囊、头像 |
| `--radius-pill`（按钮） | `2.5rem` | 按钮端点一致 |

**材质手法**：`backdrop-filter: blur(8px / 12px / 14px / 17px)` 配合 `color-mix(... transparent)` 做半透明层；滚动区域边缘用 `linear-gradient` 渐隐遮罩（`linear-gradient(to right, transparent, black var(--scrollable-edge-fade), …)`）提示还有内容。

---

## 六、Do / Don't 清单

| ✅ 该做 | ❌ 别做 |
|---|---|
| 一个墨色原点 + 透明度阶梯 | 每个语义配一个色相 |
| 标题字重 500，正文 400 | 用 700/900 制造"层级感" |
| 大字号收紧字距（-0.01em ~ -0.03em） | 全站统一 `letter-spacing: 0` |
| 描边用 oklab 透明度 | 写死 `#e5e5e5` 这类固定灰 |
| 卡片用 1px 发丝描边 | 给卡片加明显投影 |
| 动效 0.15–0.3s，主曲线 `(.17,.17,.3,1)` | 0.5s+ 的"高级感"慢动画 |
| 按钮 hover 变淡（primary-80） | hover 变亮/变蓝 |
| 输入框 16px 起步 | 输入框用 14px |
| 字号用 clamp 流体插值 | 每档字号配一堆 media query |
| `motion-reduce:transition-none` | 忽略 `prefers-reduced-motion` |
| `:has()` 做兄弟项联动 | 写 JS 监听 hover 切换 class |

---

## 七、落地到 dimlens-db（Next.js 16 + Tailwind v4）

1. **引入 token**：在 `src/app/globals.css` 顶部 `@import "tailwindcss";` 之后加 `@import "../../docs/design/openai/openai-tokens.css";`（或把该文件移入 `src/app/` 再相对引用）。
2. **暗色模式**：官方用 `.dark` 类，本文件已配 `@custom-variant dark (&:where(.dark, .dark *))`，在 `<html>` 上切换 `dark` 类即可。
3. **字体**：不要引 OpenAI Sans（专有字体）。项目可用 `system-ui` + `"PingFang SC"` 组合，或 `Inter` + `Noto Sans SC`，并保留 `font-feature-settings: "liga" on, "calt" on`。
4. **管理后台适配建议**：表格与表单密度比官网高，建议
   - 表格正文用 `text-p2`（14px/23px），行高比官网的 23px 再紧一点
   - 圆角从官网的 `--radius-lg`（16px）降到 `--radius-md`（6–8px），更"工具感"
   - 主色仍用墨色阶梯；状态色用官网语义色（绿 `#8fac39` 偏暗，亮色下建议用更深的 `#3a843f`）
5. **不要照抄的部分**：官网是营销站，强调留白与大字号；后台强调信息密度。留白比例与字号刻度按 `/3` 压缩即可。

---

## 八、数据来源与局限

**采集方式**：`openai.com/`、`/research/`、`/api/` 三页 HTML → 提取全部 `/_next/static/*.css`（每页 82 个）→ 本地缓存 4.3 MB → 正则提取 `:root` 作用域变量 → 与组件级作用域（`.q1z3Wq_root` 等哈希类）比对，剔除 Tailwind v4 内置调色板。

**局限**：

1. **OpenAI Sans 是专有字体**，不能直接商用；本文件只保留字体名与 fallback。
2. 官网部分区块有自己的主题覆写，例如暖灰专题（`#141413` / `#f8f8f5`）与 CRT 绿磷主题（`--crt-foreground: #0acd51`），属于**分区皮肤**而非全站 token，本文按全站 token 记录。
3. 样本为营销站 3 个页面，`chatgpt.com` 应用端（侧栏、对话框、代码块）未纳入。
4. 组件类名带构建哈希（`.q1z3Wq_root`），本文已转写为可读的选择器配方。
5. 看板已在浏览器实测：1920px 与 375px 两种视口、明暗两套主题均无横向溢出；组件计算样式与官网实测值一致（主按钮 `rgb(24,24,24)` / 白字 / 圆角 40px / 高 36px / 14px 500，h1 64px/500/-1.92px，正文 17px/28px）。
6. `openai-tokens.css` 已用真实 **Tailwind CSS v4.3.3** 编译验证（`@theme` + `@custom-variant dark`）：20/20 工具类（`bg-primary-100`、`text-h1`、`rounded-pill`、`ease-primary`、`max-w-2xl`…）与 13/13 主题变量均正常生成，`.dark` 作用域正确反色主色阶。
