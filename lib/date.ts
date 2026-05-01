// Date helpers for the parser and trends aggregation.
// Chase prints transaction dates as "MM/DD" without a year. The year is
// derived from the statement period: most txns share the period_to year,
// but Dec/Jan can straddle the boundary.

export function parseShortDate(
  short: string,
  periodFromIso: string,
  periodToIso: string,
): string {
  const m = short.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m) throw new Error(`Bad short date: ${short}`);
  const month = Number(m[1]);
  const day = Number(m[2]);

  const fromYear = Number(periodFromIso.slice(0, 4));
  const toYear = Number(periodToIso.slice(0, 4));
  const fromMonth = Number(periodFromIso.slice(5, 7));

  // If period spans Dec -> Jan, December dates use fromYear, others use toYear.
  // Otherwise everything uses toYear.
  let year: number;
  if (fromYear !== toYear && month >= fromMonth) {
    year = fromYear;
  } else {
    year = toYear;
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function monthLabel(iso: string): string {
  // "2025-03-01" -> "Mar 2025"
  const [y, m] = iso.split("-");
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function previousMonth(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  if (m === 1) return `${y - 1}-12-01`;
  return `${y}-${String(m - 1).padStart(2, "0")}-01`;
}
