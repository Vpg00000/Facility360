/** Minimal CSV export — real data only, no backend round-trip needed. */

// Spreadsheet formula injection: a cell whose first meaningful character is
// =, +, - or @ is executed as a formula by Excel/Sheets/LibreOffice. Leading
// whitespace and control characters (incl. tab/CR smuggling) are ignored when
// detecting the prefix. Numeric values are never quoted as strings here, so
// legitimate negative amounts pass through untouched.
const FORMULA_PREFIX = /^[\s\u0000-\u001F]*[=+\-@]/;

function escapeCell(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  let s = value === null || value === undefined ? "" : String(value);
  if (FORMULA_PREFIX.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(","));
  }
  return lines.join("\r\n");
}

/** Strip characters that are illegal or dangerous in download filenames. */
export function safeFilename(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001F]/g, "_").trim();
  return cleaned || "export.csv";
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const blob = new Blob(["\uFEFF" + toCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeFilename(filename);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke asynchronously — revoking synchronously can cancel the download
  // before the browser has consumed the blob URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
