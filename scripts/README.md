# 同步脚本使用说明

数据同步 CLI 集合（§8.11 A-SYNC：同步由 CLI 执行，Web 端 `/admin/sync` 只读展示结果）。

| 脚本 | 数据源 | 写入目标 |
|---|---|---|
| `sync-bangumi-info.mjs` | Bangumi OpenAPI（api.bgm.tv） | 派生子表 6 张：infobox / tag / episode / character(+subject_character) / character_actor / subject_relation |
| `sync-bangumi-rating.mjs` | Bangumi OpenAPI（api.bgm.tv） | subject 评分字段 + rating_snapshot 快照 |
| `sync-bilibili-pv.mjs` | B 站投稿列表 API | Pv 候选（candidate + auto）+ UP 主游标 |

## 共同约定

- 自动加载项目根目录 `.env.local` / `.env`（取 `DATABASE_URL` 连库）
- 每次运行写一条 `sync_log`（`--dry-run` 除外），可在 `/admin/sync` 查看
- 锁定契约（§9.4）：人工 `is_locked` 的字段一律跳过；info 脚本不写 subject 主表业务字段
- bangumi 系列需代理可达（Node ≥ 24 内置代理支持），见下文「服务器端运行」

## sync-bangumi-info.mjs / sync-bangumi-rating.mjs

两者参数一致：

```bash
node scripts/sync-bangumi-info.mjs                    # 全量（所有含 bangumi 映射的条目）
node scripts/sync-bangumi-info.mjs --limit 5          # 试运行：只取前 5 条
node scripts/sync-bangumi-info.mjs --ids 84,73        # 指定内部条目 id（逗号分隔）
node scripts/sync-bangumi-info.mjs --season current   # 只同步当季条目
node scripts/sync-bangumi-info.mjs --season 2026-Q4   # 只同步指定季度
node scripts/sync-bangumi-info.mjs --interval 800     # 请求间隔 ms（默认 500，下限 200）
node scripts/sync-bangumi-info.mjs --dry-run          # 只拉取计数，不落库
```

### --season 按季度同步（推荐常态使用）

- `--season current`：按**北京时间**推导当前季度（1–3 月 Q1 / 4–6 月 Q2 / 7–9 月 Q3 / 10–12 月 Q4）
- `--season YYYY-QN`：指定历史季度，季度收尾补刷用（如 `2026-Q3`）
- 可与 `--limit` / `--ids` 叠加；季度不存在时直接报错退出，不会误跑全量
- 不带 `--season` 仍为全量兜底
- **API 压力对比**：当季约 66 条 = 264 请求，全量 844 条 = 3376 请求（info），**降约 69%**；评分脚本同理（210 → 66）
- 背景：评分/收藏在播出当季变动最快，旧季度数据基本冻结，常态只需刷当季

### 本地运行（需代理）

```powershell
$env:HTTPS_PROXY='http://127.0.0.1:7897'
node --use-env-proxy scripts/sync-bangumi-info.mjs --season current
```

## sync-bilibili-pv.mjs

遍历启用中的 UP 主（`bilibili_uploader`），按 pubdate 倒序扫描投稿列表，遇到 `last_bvid` 游标即停——**天然增量**，请求量只与上次以来新增投稿相关，无需季度参数。

```bash
node scripts/sync-bilibili-pv.mjs                       # 同步所有启用中的 UP 主
node scripts/sync-bilibili-pv.mjs --uploader 346671188  # 只抓指定 mid（停用的也可显式指定）
node scripts/sync-bilibili-pv.mjs --pages 5             # 每个 UP 最多扫描页数（默认 3）
node scripts/sync-bilibili-pv.mjs --dry-run             # 只匹配不落库（不动游标 / 不写日志）
node scripts/sync-bilibili-pv.mjs --interval 2000       # 请求间隔 ms（默认 1200）
```

鉴权：B 站接口强制登录态，需提供账号 Cookie（浏览器 DevTools 复制 Cookie 头）：

```powershell
$env:BILI_COOKIE='SESSDATA=xxx; buvid3=xxx; ...'
node scripts/sync-bilibili-pv.mjs
# 或：node scripts/sync-bilibili-pv.mjs --cookie "SESSDATA=..."
```

## 服务器端运行

脚本随仓库部署在 `/opt/nodeRUNTIME/bgm-service/scripts/`（容器内 bind mount 为 `/app/scripts`，改完即生效，无需重启容器）。服务器直连 bgm.tv 被墙，**必须走 Windows 侧 Clash 代理**：

```bash
docker exec -e HTTPS_PROXY=http://192.168.9.102:7897 bgm-service \
  node --use-env-proxy scripts/sync-bangumi-info.mjs --season current
```

依赖：Windows Clash 开启「允许局域网连接」且常开。

### 计划任务模板（cron）

```cron
# Bangumi 信息同步（当季）——每天 04:10
10 4 * * * docker exec -e HTTPS_PROXY=http://192.168.9.102:7897 bgm-service node --use-env-proxy /app/scripts/sync-bangumi-info.mjs --season current >> /var/log/dl-sync-info.log 2>&1
# Bangumi 评分同步（当季）——每天 04:40
40 4 * * * docker exec -e HTTPS_PROXY=http://192.168.9.102:7897 bgm-service node --use-env-proxy /app/scripts/sync-bangumi-rating.mjs --season current >> /var/log/dl-sync-rating.log 2>&1
# B 站 PV 候选抓取——每天 05:10（Cookie 过期需更新 .env.local 后 docker cp 进容器）
10 5 * * * docker exec bgm-service node /app/scripts/sync-bilibili-pv.mjs >> /var/log/dl-sync-pv.log 2>&1
```

季度切换（1/4/7/10 月初）手动补一次上一季度收尾：`--season 2026-Q4`。
