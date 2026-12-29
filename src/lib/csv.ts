/** CSV building shared by every admin export. */

/** What makes Excel, Google Sheets or LibreOffice read a cell as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;
/** A plain number (or a +251… phone number) is harmless and must stay as it is. */
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

/** One quoted cell. Text that a student typed can never run as a formula in a spreadsheet. */
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = FORMULA_START.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const csvRow = (cells: readonly unknown[]): string => cells.map(csvCell).join(",");
