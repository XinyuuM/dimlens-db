// 公告 Markdown 渲染管线（§7.6）：前台详情页与后台编辑预览共用同一条管线。
// 服务端渲染：remark → rehype → sanitize（白名单）→ string；结果随 ISR 缓存。
import { unified, type Plugin } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import type { Element, Nodes } from "hast";
import type { Root as MdastRoot, Content as MdastContent } from "mdast";

const ALLOWED_TAGS = [
  "h2",
  "h3",
  "p",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "code",
  "pre",
  "blockquote",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "a",
  "img",
  "hr",
];

const sanitizeSchema = {
  ...defaultSchema,
  tagNames: ALLOWED_TAGS,
  // 链接仅保留 href；target/rel 由下方插件补充
  attributes: { ...defaultSchema.attributes, a: ["href"], img: ["src", "alt"] },
  // 链接与图片协议白名单：仅 http(s)；相对路径与 # 锚点默认放行
  protocols: { ...defaultSchema.protocols, href: ["http", "https"], src: ["http", "https"] },
};

/** sanitize 后为所有外链补 target=_blank rel=noopener */
const annotateLinks: Plugin<[], import("hast").Root> = () => (tree) => {
  const walk = (node: Nodes) => {
    if (node.type !== "element") return;
    const el = node as Element;
    if (el.tagName === "a") {
      el.properties.target = "_blank";
      el.properties.rel = ["noopener"];
    }
    for (const child of el.children) walk(child);
  };
  walk(tree);
};

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeSanitize, sanitizeSchema)
  .use(annotateLinks)
  .use(rehypeStringify);

/** Markdown → 净化后的 HTML 字符串 */
export async function renderMarkdown(md: string): Promise<string> {
  return String(await processor.process(md));
}

/** Markdown → 纯文本（摘要用）：剥离语法取 text/inlineCode，截 80 字 */
export function extractPlainText(md: string, max = 80): string {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(md) as MdastRoot;
  const parts: string[] = [];
  const walk = (node: MdastContent) => {
    if (node.type === "text" || node.type === "inlineCode") {
      parts.push(node.value);
    } else if ("children" in node && Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };
  for (const child of tree.children) walk(child);
  const text = parts.join(" ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
