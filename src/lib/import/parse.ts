// 收集表解析：xlsx（ExcelJS，读「条目」「PV清单」两个 Sheet）与 CSV（「条目」「PV清单」两个文件）
// 只读取单元格值，不执行公式 / 宏；单文件 ≤10MB，单 Sheet ≤2000 行（设计稿 5.1 / 9 节）

import { Workbook } from "exceljs";

export const MAX_SHEET_ROWS = 2000;

/** 一张表：表头 + 数据行（key 为原始表头文本） */
export type SheetTable = {
  headers: string[];
  rows: Record<string, string>[];
};

export type ParsedTables = {
  entries: SheetTable | null;
  pvList: SheetTable | null;
};

export type InputFile = { name: string; buffer: Buffer };

/** ExcelJS Worksheet 的最小结构（避免引入完整类型依赖） */
type SimpleSheet = {
  name: string;
  rowCount: number;
  getRow(n: number): { values: unknown[] };
  eachRow(
    opts: { includeEmpty: boolean },
    cb: (row: { number: number; values: unknown[] }) => void,
  ): void;
};

/** 单元格值 → 文本（富文本 / 公式结果 / 超链接 / 日期均取显示值） */
function cellText(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "是" : "否";
  if (v instanceof Date) {
    const hasTime = v.getHours() + v.getMinutes() + v.getSeconds() > 0;
    const pad = (n: number) => String(n).padStart(2, "0");
    return hasTime
      ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())} ${pad(v.getHours())}:${pad(v.getMinutes())}`
      : `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  }
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) {
      return o.richText
        .map((t) =>
          typeof t === "object" && t ? String((t as { text?: string }).text ?? "") : "",
        )
        .join("")
        .trim();
    }
    if ("result" in o) return cellText(o.result); // 公式缓存结果
    if ("text" in o) return String(o.text ?? "").trim(); // 超链接单元格
    if ("error" in o) return "";
  }
  return String(v).trim();
}

/** worksheet → SheetTable（首行为表头；丢弃全空行） */
function sheetToTable(ws: SimpleSheet): SheetTable {
  const headerValues = ws.getRow(1).values ?? [];
  const headers: string[] = [];
  for (let c = 1; c < headerValues.length; c++) {
    const h = cellText(headerValues[c]);
    if (h) headers.push(h);
  }
  const rows: Record<string, string>[] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    if (row.number <= 1) return;
    const rec: Record<string, string> = {};
    let hasValue = false;
    for (let c = 1; c <= headers.length; c++) {
      const text = cellText(row.values[c]);
      rec[headers[c - 1]] = text;
      if (text) hasValue = true;
    }
    if (hasValue) rows.push(rec);
  });
  return { headers, rows };
}

/** xlsx：按 Sheet 名读「条目」「PV清单」；无「条目」Sheet 时回退第一个非 PV Sheet */
async function parseXlsx(buffer: Buffer): Promise<ParsedTables> {
  const wb = new Workbook();
  await wb.xlsx.load(buffer as unknown as Parameters<Workbook["xlsx"]["load"]>[0]);

  const sheets = new Map<string, SimpleSheet>();
  wb.eachSheet((ws) => sheets.set(ws.name.trim(), ws as unknown as SimpleSheet));

  const entryName = sheets.has("条目")
    ? "条目"
    : ([...sheets.keys()].find((n) => !n.includes("PV")) ?? [...sheets.keys()][0]);
  const entriesWs = entryName ? sheets.get(entryName) : undefined;
  const pvWs = sheets.get("PV清单") ?? null;

  if (!entriesWs) throw new Error("xlsx 中未找到「条目」Sheet");
  if (entriesWs.rowCount - 1 > MAX_SHEET_ROWS) {
    throw new Error(`「条目」Sheet 超过 ${MAX_SHEET_ROWS} 行上限`);
  }
  return {
    entries: sheetToTable(entriesWs),
    pvList: pvWs ? sheetToTable(pvWs) : null,
  };
}

/** RFC4180 风格 CSV 解析（支持引号、转义引号、\r\n、BOM） */
function parseCsvRows(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      pushField();
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      pushRow();
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) pushRow();
  return rows;
}

function csvToTable(text: string): SheetTable {
  const matrix = parseCsvRows(text);
  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h) => h.trim()).filter(Boolean);
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const rec: Record<string, string> = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c++) {
      const value = (matrix[r][c] ?? "").trim();
      rec[headers[c]] = value;
      if (value) hasValue = true;
    }
    if (hasValue) rows.push(rec);
  }
  return { headers, rows };
}

/** 判断 CSV 文件角色：表头含「条目原名」→ PV清单；含「原名」→ 条目 */
function detectCsvKind(table: SheetTable): "entry" | "pv" | null {
  const joined = table.headers.join("|");
  if (joined.includes("条目原名")) return "pv";
  if (joined.includes("原名")) return "entry";
  return null;
}

/** 解析上传文件（1 个 xlsx，或 1–2 个 CSV：条目 + PV清单） */
export async function parseFiles(files: InputFile[]): Promise<ParsedTables> {
  const result: ParsedTables = { entries: null, pvList: null };

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm") || lower.endsWith(".xls")) {
      const tables = await parseXlsx(file.buffer);
      if (tables.entries) result.entries = tables.entries;
      if (tables.pvList) result.pvList = tables.pvList;
    } else if (lower.endsWith(".csv")) {
      const table = csvToTable(file.buffer.toString("utf8"));
      const kind = detectCsvKind(table);
      if (kind === "entry") {
        result.entries = result.entries ?? table;
      } else if (kind === "pv") {
        result.pvList = result.pvList ?? table;
      } else {
        throw new Error(
          `${file.name}：无法识别表头（「条目」文件需含「原名」列，「PV清单」文件需含「条目原名」列）`,
        );
      }
    } else {
      throw new Error(`${file.name}：仅支持 xlsx / CSV 文件`);
    }
  }

  return result;
}
