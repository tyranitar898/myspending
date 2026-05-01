// Splits a Chase statement's plaintext into named sections by header.
// The text we get from pdf-parse is line-based; we walk top-to-bottom
// and switch sections when we see a known header phrase.

export type Sections = {
  headerBlock: string;
  payments: string;
  purchases: string;
  fees: string;
  interest: string;
};

type SectionKey = keyof Sections;

// Match the real section dividers, which are standalone all-caps lines.
// Case-insensitive matching here would also fire on the mixed-case summary
// lines near the top of the statement (e.g. "Purchases +$241.36",
// "Fees Charged $0.00"), which would push the period line out of headerBlock
// and break extractStatementPeriod.
const HEADERS: { pattern: RegExp; section: SectionKey }[] = [
  { pattern: /^\s*PAYMENTS?,?\s*CREDITS?\s*AND\s*ADJUSTMENTS?\s*$/, section: "payments" },
  { pattern: /^\s*PAYMENTS?\s*AND\s*OTHER\s*CREDITS?\s*$/, section: "payments" },
  { pattern: /^\s*PURCHASES?\s*$/, section: "purchases" },
  { pattern: /^\s*FEES?\s*CHARGED\s*$/, section: "fees" },
  { pattern: /^\s*INTEREST\s*CHARGED\s*$/, section: "interest" },
];

export function splitSections(rawText: string): Sections {
  const lines = rawText.split(/\r?\n/);
  const buckets: Sections = {
    headerBlock: "",
    payments: "",
    purchases: "",
    fees: "",
    interest: "",
  };

  let current: SectionKey = "headerBlock";

  for (const line of lines) {
    const matched = HEADERS.find(({ pattern }) => pattern.test(line));
    if (matched) {
      current = matched.section;
      continue;
    }
    buckets[current] += line + "\n";
  }

  return buckets;
}
