/**
 * Spreadsheet reading for the Library: .xlsx workbooks and delimited text (.csv / .tsv).
 *
 * Pure functions (no DOM) so the same code runs in the browser preview and in the Node tests. It
 * reads only what a preview needs: sheet names, the first rows of each sheet, and real row counts.
 * Formulas are never evaluated — the cached value stored in the file is shown.
 */
import { unzipSync } from "fflate";

export interface SheetTable {
  name: string;
  /** First `maxRows` rows, each padded to the same width (at most `maxCols`). */
  rows: string[][];
  /** Rows in the whole sheet (exact for delimited text; from the sheet's own range for xlsx). */
  totalRows: number;
  totalCols: number;
  truncated: boolean;
}

export const PREVIEW_MAX_ROWS = 200;
export const PREVIEW_MAX_COLS = 26;
export const PREVIEW_MAX_SHEETS = 20;
/** Refuse single archive entries that would expand to more than this (zip bombs). */
const MAX_ENTRY_BYTES = 60 * 1024 * 1024;

const td = new TextDecoder("utf-8");

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeFromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeFromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function safeFromCodePoint(n: number): string {
  try {
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  } catch {
    return "";
  }
}

/** Text of every <t> run inside a fragment (shared strings and inline strings, rich text too). */
function textRuns(xml: string): string {
  let out = "";
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += m[1];
  return decodeEntities(out);
}

/** "AB" → 28 (1-based). */
export function columnIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

const attr = (tag: string, name: string): string | undefined =>
  tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

// ── Dates ───────────────────────────────────────────────────────────────────────────────────

/** Built-in number-format ids that Excel renders as dates / times. */
const BUILTIN_DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function isDateFormatCode(code: string): boolean {
  // Drop quoted literals, escaped chars and [colour]/[$-locale] sections before looking for d/m/y/h/s.
  const stripped = code
    .replace(/"[^"]*"/g, "")
    .replace(/\\./g, "")
    .replace(/\[[^\]]*\]/g, "");
  return /[dmyhs]/i.test(stripped) && !/^[#0?,.%\s]*$/.test(stripped);
}

/** Excel serial (1900 system) → "YYYY-MM-DD" or "YYYY-MM-DD HH:MM". */
export function excelSerialToText(serial: number, epoch1904 = false): string {
  if (!Number.isFinite(serial)) return String(serial);
  const base = epoch1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const ms = Math.round(serial * 86_400_000);
  const d = new Date(base + ms);
  if (Number.isNaN(d.getTime())) return String(serial);
  const iso = d.toISOString();
  const hasTime = Math.abs(serial - Math.floor(serial)) > 1e-9;
  if (serial >= 0 && serial < 1) return iso.slice(11, 16); // a bare time of day
  return hasTime ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10);
}

function formatNumber(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  // Trim floating point noise (0.30000000000000004) without losing real precision.
  return String(parseFloat(n.toPrecision(12)));
}

// ── xlsx ────────────────────────────────────────────────────────────────────────────────────

interface Workbook {
  sheets: { name: string; path: string }[];
  shared: string[];
  dateStyles: Set<number>;
  epoch1904: boolean;
  files: Record<string, Uint8Array>;
}

function unzipXlsx(bytes: Uint8Array): Record<string, Uint8Array> {
  try {
    return unzipSync(bytes, {
      filter: (e) =>
        e.originalSize <= MAX_ENTRY_BYTES &&
        (e.name === "xl/workbook.xml" ||
          e.name === "xl/_rels/workbook.xml.rels" ||
          e.name === "xl/sharedStrings.xml" ||
          e.name === "xl/styles.xml" ||
          /^xl\/worksheets\/[^/]+\.xml$/.test(e.name)),
    });
  } catch {
    throw new Error("This spreadsheet is damaged and cannot be opened.");
  }
}

function loadWorkbook(bytes: Uint8Array): Workbook {
  const files = unzipXlsx(bytes);
  const wbXml = files["xl/workbook.xml"];
  if (!wbXml) throw new Error("This file has no workbook — it is not a valid .xlsx spreadsheet.");
  const wb = td.decode(wbXml);

  const rels = new Map<string, string>();
  const relsXml = files["xl/_rels/workbook.xml.rels"];
  if (relsXml) {
    for (const m of td.decode(relsXml).matchAll(/<Relationship\b[^>]*>/g)) {
      const id = attr(m[0], "Id");
      const target = attr(m[0], "Target");
      if (id && target) {
        rels.set(
          id,
          target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`,
        );
      }
    }
  }

  const sheets: Workbook["sheets"] = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], "name");
    const rid = m[0].match(/\br:id="([^"]*)"/)?.[1];
    if (!name) continue;
    const path = (rid && rels.get(rid)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
    sheets.push({ name: decodeEntities(name), path });
  }
  if (sheets.length === 0) throw new Error("This workbook has no sheets.");

  const shared: string[] = [];
  const ssXml = files["xl/sharedStrings.xml"];
  if (ssXml) {
    for (const m of td.decode(ssXml).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)) {
      shared.push(m[1] ? textRuns(m[1]) : "");
    }
  }

  const dateStyles = new Set<number>();
  const stXml = files["xl/styles.xml"];
  if (stXml) {
    const st = td.decode(stXml);
    const customDate = new Set<number>();
    for (const m of st.matchAll(/<numFmt\b[^>]*>/g)) {
      const id = Number(attr(m[0], "numFmtId"));
      const code = decodeEntities(attr(m[0], "formatCode") ?? "");
      if (Number.isFinite(id) && isDateFormatCode(code)) customDate.add(id);
    }
    const cellXfs = st.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? "";
    let i = 0;
    for (const m of cellXfs.matchAll(/<xf\b[^>]*>/g)) {
      const fmt = Number(attr(m[0], "numFmtId"));
      if (BUILTIN_DATE_IDS.has(fmt) || customDate.has(fmt)) dateStyles.add(i);
      i++;
    }
  }

  return { sheets, shared, dateStyles, epoch1904: /\bdate1904="(?:1|true)"/i.test(wb), files };
}

/** Sheet names, without reading any cell. Throws a readable Error for damaged workbooks. */
export function listXlsxSheets(bytes: Uint8Array): string[] {
  return loadWorkbook(bytes).sheets.map((s) => s.name);
}

function readSheet(wb: Workbook, name: string, path: string, maxRows: number): SheetTable {
  const xmlBytes = wb.files[path];
  if (!xmlBytes) return { name, rows: [], totalRows: 0, totalCols: 0, truncated: false };
  const xml = td.decode(xmlBytes);

  const dim = xml.match(/<dimension\b[^>]*\bref="([^"]+)"/)?.[1];
  let dimRows = 0;
  let dimCols = 0;
  if (dim) {
    const parts = dim.split(":");
    const first = parts[0].match(/^([A-Za-z]+)(\d+)$/);
    const last = (parts[1] ?? parts[0]).match(/^([A-Za-z]+)(\d+)$/);
    if (first && last) {
      dimRows = Number(last[2]) - Number(first[2]) + 1;
      dimCols = columnIndex(last[1]) - columnIndex(first[1]) + 1;
    }
  }

  const rows: string[][] = [];
  let width = 0;
  let seen = 0;
  let maxColSeen = 0;
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    seen++;
    if (rows.length >= maxRows) continue; // keep counting rows, stop collecting
    const cells: string[] = [];
    for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const head = cm[1];
      const ref = head.match(/\br="([A-Za-z]+)\d+"/)?.[1];
      const col = ref ? columnIndex(ref) - 1 : cells.length;
      maxColSeen = Math.max(maxColSeen, col + 1);
      if (col >= PREVIEW_MAX_COLS) continue;
      const type = attr(head, "t");
      const style = Number(attr(head, "s") ?? "0");
      const body = cm[2] ?? "";
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let text = "";
      if (type === "s") text = wb.shared[Number(v)] ?? "";
      else if (type === "inlineStr") text = textRuns(body);
      else if (type === "str") text = decodeEntities(v ?? "");
      else if (type === "b") text = v === "1" ? "TRUE" : "FALSE";
      else if (type === "e") text = decodeEntities(v ?? "");
      else if (v !== undefined) {
        text = wb.dateStyles.has(style)
          ? excelSerialToText(Number(v), wb.epoch1904)
          : formatNumber(decodeEntities(v));
      }
      while (cells.length < col) cells.push("");
      cells[col] = text;
    }
    width = Math.max(width, cells.length);
    rows.push(cells);
  }
  for (const r of rows) while (r.length < width) r.push("");

  return {
    name,
    rows,
    // A sheet with no <row> elements is empty, whatever its default <dimension ref="A1"/> says.
    totalRows: seen === 0 ? 0 : Math.max(seen, dimRows),
    totalCols: seen === 0 ? 0 : Math.max(maxColSeen, dimCols, width),
    truncated: seen > rows.length || maxColSeen > PREVIEW_MAX_COLS,
  };
}

/** Preview of every sheet in an .xlsx (first `maxRows` rows each, at most PREVIEW_MAX_SHEETS sheets). */
export function parseXlsx(
  bytes: Uint8Array,
  maxRows = PREVIEW_MAX_ROWS,
): { sheets: SheetTable[]; sheetCount: number } {
  const wb = loadWorkbook(bytes);
  const sheets = wb.sheets
    .slice(0, PREVIEW_MAX_SHEETS)
    .map((s) => readSheet(wb, s.name, s.path, maxRows));
  return { sheets, sheetCount: wb.sheets.length };
}

// ── delimited text ──────────────────────────────────────────────────────────────────────────

/** Comma, semicolon or tab — whichever separates the header line most often (outside quotes). */
export function detectDelimiter(text: string, hint?: string): string {
  if (hint === "\t" || hint === ",") return hint;
  const line = text.slice(0, 4096).split(/\r?\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = 0;
  for (const d of [",", ";", "\t"]) {
    let count = 0;
    let inQuotes = false;
    for (const ch of line) {
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === d && !inQuotes) count++;
    }
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

/** RFC 4180 style parser: quoted fields, doubled quotes, CRLF / LF, UTF-8 BOM. */
export function parseDelimited(
  input: string,
  delimiter = ",",
  maxRows = PREVIEW_MAX_ROWS,
): SheetTable {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let total = 0;
  let maxCols = 0;
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  let pending = false; // a row has started (some char consumed) but not been closed

  const endRow = () => {
    row.push(field);
    field = "";
    pending = false;
    // A completely blank line is not a data row.
    const blank = row.length === 1 && row[0] === "";
    if (!blank) {
      total++;
      maxCols = Math.max(maxCols, row.length);
      if (rows.length < maxRows) rows.push(row);
    }
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") {
      inQuotes = true;
      pending = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
      pending = true;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else {
      field += ch;
      pending = true;
    }
  }
  if (pending || field !== "" || row.length > 0) endRow();

  const shown = rows.map((r) => {
    const cut = r.slice(0, PREVIEW_MAX_COLS);
    while (cut.length < Math.min(maxCols, PREVIEW_MAX_COLS)) cut.push("");
    return cut;
  });
  return {
    name: "Data",
    rows: shown,
    totalRows: total,
    totalCols: maxCols,
    truncated: total > rows.length || maxCols > PREVIEW_MAX_COLS,
  };
}
