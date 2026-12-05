// slug 生成与校验（§9.5）：原名罗马字优先；纯中/日文转写不出或只剩纯数字时，
// 由调用方回退到数字 ID（条目 /anime/{id}、系列 /series/{id}）。
/** §9.5 slug 转写：小写罗马字，非字母数字段折叠为 -；无可转写内容 → 空串 */
export function romanizeSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** 转写结果是否可用作 slug（至少含一个字母；纯数字留给 ID 回退） */
export function slugHasLetter(slug: string): boolean {
  return /[a-z]/.test(slug);
}

/** 后台可编辑 slug 的合法格式（允许纯数字，即 ID 回退形态） */
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
