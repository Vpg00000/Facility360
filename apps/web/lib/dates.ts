/**
 * Timezone-aware date grouping utilities for charts and reports.
 *
 * Business dates must be computed in the property's (or organisation's)
 * configured timezone — never via `Date#toISOString()` (UTC) and never via
 * the browser's local timezone, both of which can shift a record onto the
 * wrong calendar day.
 */

/** India-first default; callers should pass the property/org timezone when known. */
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = dtfCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dtfCache.set(timeZone, f);
  }
  return f;
}

function parts(date: Date, timeZone: string) {
  const out: Record<string, string> = {};
  for (const p of formatter(timeZone).formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = p.value;
  }
  return out;
}

function toDate(input: string | number | Date | null | undefined): Date | null {
  if (input === null || input === undefined || input === "") return null;
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "YYYY-MM-DD" calendar date of `input` in `timeZone`. Null if invalid/missing. */
export function zonedDateKey(
  input: string | number | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string | null {
  const d = toDate(input);
  if (!d) return null;
  try {
    const p = parts(d, timeZone);
    return `${p.year}-${p.month}-${p.day}`;
  } catch {
    return null;
  }
}

/** "YYYY-MM" calendar month of `input` in `timeZone`. Null if invalid/missing. */
export function zonedMonthKey(
  input: string | number | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string | null {
  const d = toDate(input);
  if (!d) return null;
  try {
    const p = parts(d, timeZone);
    return `${p.year}-${p.month}`;
  } catch {
    return null;
  }
}

/**
 * The last `n` calendar day keys ending today, all in `timeZone`.
 * Returned oldest → newest. Bucket keys are timezone-independent labels.
 */
export function recentDayKeys(n: number, timeZone: string = DEFAULT_TIMEZONE, end = new Date()): string[] {
  const todayKey = zonedDateKey(end, timeZone);
  if (!todayKey) return [];
  const [y, m, d] = todayKey.split("-").map(Number);
  const endUtc = Date.UTC(y, m - 1, d);
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    keys.push(new Date(endUtc - i * 86_400_000).toISOString().slice(0, 10));
  }
  return keys;
}

/** Human label for a timezone, e.g. "Asia/Kolkata" → "IST". */
export function timezoneLabel(timeZone: string = DEFAULT_TIMEZONE): string {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName")?.value;
    return name ?? timeZone;
  } catch {
    return timeZone;
  }
}

/** Safe numeric coercion — null/blank/non-numeric become null, never NaN. */
export function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}
