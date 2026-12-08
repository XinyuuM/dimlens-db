import Link from "next/link";
import { CoverImage } from "./cover-image";
import { Badge } from "./ui";

// ---------- 元数据（infobox） ----------

const INFOBOX_PRIORITY = [
  "中文名",
  "别名",
  "话数",
  "放送开始",
  "放送星期",
  "官方网站",
  "播放平台",
  "动画制作",
  "Copyright",
];

type InfoboxRow = { id: number; key: string; value: unknown };

function renderInfoboxValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.map((v) => (typeof v === "object" && v ? String((v as { v?: string }).v ?? "") : String(v))).join(" / ");
  }
  if (typeof value === "object") {
    const v = (value as { v?: unknown }).v;
    return v == null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  }
  return String(value);
}

/** infobox：常见字段置顶，其余按 sync 顺序 */
export function InfoboxList({ rows }: { rows: InfoboxRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-text-tertiary">暂无元数据</p>;

  const ordered = [...rows].sort((a, b) => {
    const ia = INFOBOX_PRIORITY.indexOf(a.key);
    const ib = INFOBOX_PRIORITY.indexOf(b.key);
    if (ia === -1 && ib === -1) return 0;
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  return (
    <dl className="overflow-hidden rounded-lg border border-hairline">
      {ordered.map((row, i) => (
        <div
          key={row.id}
          className={`grid grid-cols-7 gap-3 px-4 py-2.5 text-sm max-md:grid-cols-1 max-md:gap-0.5 ${
            i % 2 === 0 ? "bg-surface" : "bg-surface-secondary"
          }`}
        >
          <dt className="col-span-2 text-text-tertiary">{row.key}</dt>
          <dd className="col-span-5 break-words text-text">{renderInfoboxValue(row.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 标签云 */
export function TagCloud({ tags }: { tags: Array<{ id: number; name: string; count: number }> }) {
  if (tags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {tags.map((t) => (
        <span
          key={t.id}
          className="rounded-full bg-primary-4 px-2.5 py-1 text-xs text-text-secondary"
          title={`${t.count} 人使用`}
        >
          {t.name}
        </span>
      ))}
    </div>
  );
}

// ---------- CAST / STAFF ----------

type CastRow = {
  id: number;
  role: string;
  character: {
    id: number;
    name: string;
    actors: Array<{ person: { id: number; name: string } }>;
  };
};

/** CAST：按 主角 /配角 分组；每行 = 角色名 + CV */
export function CastList({ rows }: { rows: CastRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-text-tertiary">暂无制作信息</p>;
  }
  const main = rows.filter((r) => r.role === "main");
  const support = rows.filter((r) => r.role !== "main");

  return (
    <div className="flex flex-col gap-4">
      {[
        { label: "主角", items: main },
        { label: "配角", items: support },
      ].map(
        (group) =>
          group.items.length > 0 && (
            <div key={group.label}>
              <p className="mb-2 text-xs text-text-tertiary">{group.label}</p>
              <ul className="grid grid-cols-1 gap-x-8 gap-y-0 md:grid-cols-2">
                {group.items.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-baseline justify-between gap-4 border-b border-hairline py-2.5 last:border-b-0"
                  >
                    <span className="text-sm text-text-emphasis">
                      {r.character.name}
                    </span>
                    <span className="text-sm text-text-secondary">
                      {r.character.actors.map((a) => a.person.name).join(" / ") || "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ),
      )}
    </div>
  );
}

type StaffRow = { id: number; relation: string; person: { id: number; name: string } };

/** STAFF：按 relation 分组（制作总指挥 / 系列 / 剧本 等） */
export function StaffList({ rows }: { rows: StaffRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-text-tertiary">暂无制作信息</p>;
  }
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!groups.has(r.relation)) groups.set(r.relation, []);
    groups.get(r.relation)!.push(r);
  }

  return (
    <div className="flex flex-col gap-4">
      {[...groups.entries()].map(([relation, items]) => (
        <div key={relation}>
          <p className="mb-2 text-xs text-text-tertiary">{relation}</p>
          <ul className="grid grid-cols-1 gap-x-8 gap-y-0 md:grid-cols-2">
            {items.map((r) => (
              <li
                key={r.id}
                className="border-b border-hairline py-2.5 text-sm text-text-emphasis last:border-b-0"
              >
                {r.person.name}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function StudioList({ rows }: { rows: StaffRow[] }) {
  if (rows.length === 0) return null;
  return (
    <p className="text-sm text-text">
      <span className="text-text-tertiary">制作公司：</span>
      {rows.map((r) => r.person.name).join(" / ")}
    </p>
  );
}

// ---------- 关联条目 ----------

type RelationEdge = {
  id: number;
  relation: string;
  relationGroup: string;
  subject: {
    slug: string;
    name: string;
    nameCn: string | null;
    coverUrl: string | null;
    dataStatus: string;
  } | null;
};

/** 关联条目分组：前作/续作（MAIN）、改编（ADAPTATION）、其他关联（BRANCH）、其他（OTHER 折叠） */
export function RelationGroups({
  from,
  to,
}: {
  from: RelationEdge[];
  to: RelationEdge[];
}) {
  // 统一展开为「对方条目 + 关系文案 + 分组」，过滤未公开条目
  type Flat = { id: string; label: string; group: string; s: NonNullable<RelationEdge["subject"]> };
  const flat: Flat[] = [];

  // 入边 relation 是 Bangumi 源条目视角（对方声明「本条目是我的前传/续集」），
  // 展示在本条目页面时需反转方向词，否则续作会显示成「前传」
  const REL_INVERT: Record<string, string> = { 前传: "续作", 续集: "前传", 续作: "前传" };

  for (const e of from) {
    const s = e.subject;
    if (!s || s.dataStatus !== "published") continue;
    flat.push({
      id: `${e.id}-${s.slug}`,
      label: e.relation || e.relationGroup,
      group: e.relationGroup,
      s,
    });
  }
  for (const e of to) {
    const s = e.subject;
    if (!s || s.dataStatus !== "published") continue;
    flat.push({
      id: `${e.id}-${s.slug}`,
      label: REL_INVERT[e.relation] ?? (e.relation || e.relationGroup),
      group: e.relationGroup,
      s,
    });
  }

  const groups: Array<{ key: string; title: string; items: Flat[]; collapsed?: boolean }> = [
    { key: "MAIN", title: "前作 / 续作", items: flat.filter((f) => f.group === "MAIN") },
    { key: "ADAPTATION", title: "改编", items: flat.filter((f) => f.group === "ADAPTATION") },
    { key: "BRANCH", title: "其他关联", items: flat.filter((f) => f.group === "BRANCH") },
    {
      key: "OTHER",
      title: "其他",
      items: flat.filter((f) => f.group === "OTHER" || !["MAIN", "ADAPTATION", "BRANCH"].includes(f.group)),
      collapsed: true,
    },
  ].filter((g) => g.items.length > 0);

  if (groups.length === 0) return null;

  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => {
        const grid = (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {g.items.map((item) => (
              <Link
                key={item.id}
                href={`/anime/${item.s.slug}`}
                className="group flex flex-col"
              >
                <div className="relative aspect-2/3 overflow-hidden rounded-md border border-hairline bg-surface-tertiary">
                  <CoverImage
                    src={item.s.coverUrl}
                    alt={item.s.nameCn || item.s.name}
                    sizes="160px"
                  />
                </div>
                <p className="mt-2 line-clamp-1 text-sm text-text-emphasis">
                  {item.s.nameCn || item.s.name}
                </p>
                <p className="mt-0.5 line-clamp-1 text-xs text-text-tertiary">
                  <Badge>{item.label}</Badge>
                </p>
              </Link>
            ))}
          </div>
        );

        if (g.collapsed) {
          return (
            <details key={g.key}>
              <summary className="cursor-pointer text-sm text-text-secondary select-none hover:text-text-emphasis">
                {g.title}（{g.items.length}）
              </summary>
              <div className="mt-3">{grid}</div>
            </details>
          );
        }
        return (
          <div key={g.key}>
            <p className="mb-2 text-xs text-text-tertiary">{g.title}</p>
            {grid}
          </div>
        );
      })}
    </div>
  );
}

