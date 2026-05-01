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

// Week helpers — match Postgres `date_trunc('week', ...)`, which returns the
// Monday of the week containing the date.

function isoToUTC(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function utcToIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function weekStart(iso: string): string {
  const d = isoToUTC(iso);
  // getUTCDay: 0 = Sunday ... 6 = Saturday. We want Monday-based.
  const dow = d.getUTCDay();
  const offset = (dow + 6) % 7; // days since Monday
  d.setUTCDate(d.getUTCDate() - offset);
  return utcToIso(d);
}

export function nextWeek(iso: string): string {
  const d = isoToUTC(iso);
  d.setUTCDate(d.getUTCDate() + 7);
  return utcToIso(d);
}

export function previousWeek(iso: string): string {
  const d = isoToUTC(iso);
  d.setUTCDate(d.getUTCDate() - 7);
  return utcToIso(d);
}

export function weekLabel(iso: string): string {
  // "2026-03-02" -> "Mar 2"
  const d = isoToUTC(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
