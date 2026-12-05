// Server Action 统一返回契约（§6.4）
import { isAdminAuthed } from "./auth";

export type ActionErrorCode =
  | "auth"
  | "validation"
  | "not_found"
  | "conflict"
  | "internal";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: ActionErrorCode;
      message: string;
      fieldErrors?: Record<string, string>;
    };

export function actionOk<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function actionErr(
  code: ActionErrorCode,
  message: string,
  fieldErrors?: Record<string, string>,
): ActionResult<never> {
  return fieldErrors ? { ok: false, code, message, fieldErrors } : { ok: false, code, message };
}

/** 每个写 Action 首行调用：未登录返回 auth 错误（不抛异常） */
export async function requireAdminAction(): Promise<ActionResult<never> | null> {
  return (await isAdminAuthed()) ? null : actionErr("auth", "请先登录");
}
