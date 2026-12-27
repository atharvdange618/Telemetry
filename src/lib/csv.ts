export type CsvValue = string | number | Date | null | undefined;

// Spreadsheets run a cell that starts with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r]/;

export function toCsvCell(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  // ISO 8601 so spreadsheets parse it as a date and it sorts as text.
  let str = value instanceof Date ? value.toISOString() : String(value);
  if (typeof value === "string" && FORMULA_START.test(value)) str = `'${str}`;
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}
