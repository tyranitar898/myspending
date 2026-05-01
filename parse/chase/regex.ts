// Line-level regex for Chase statement transactions.
//
// Typical line shapes (single line per transaction):
//   "01/16 AMAZON.COM AMZN.COM/BILL WA 45.67"
//   "02/03 AUTOMATIC PAYMENT - THANK YOU -1,234.56"
//   "12/30 STARBUCKS #5421 SAN FRANCISCO CA 6.45"
//
// Amounts may have a leading "-" or be wrapped in parens for negatives,
// and may include "$" and thousands commas.

const TXN_LINE_RE =
  /^\s*(\d{1,2}\/\d{1,2})\s+(.+?)\s+(\(?-?\$?[\d,]+\.\d{2}\)?)\s*$/;

export type RawTxnLine = {
  shortDate: string;
  description: string;
  amount: string;
};

export function parseTxnLine(line: string): RawTxnLine | null {
  const m = line.match(TXN_LINE_RE);
  if (!m) return null;
  return { shortDate: m[1], description: m[2].trim(), amount: m[3] };
}

export function extractTxnLines(sectionText: string): RawTxnLine[] {
  const lines = sectionText.split(/\r?\n/);
  const out: RawTxnLine[] = [];
  for (const line of lines) {
    const parsed = parseTxnLine(line);
    if (parsed) out.push(parsed);
  }
  return out;
}

// Statement period from header block.
// Chase formats vary; we try a few:
//   "Opening/Closing Date 01/04/25 - 02/03/25"
//   "Statement Date: 02/03/2025"
//   "Mar 03, 2025 - Apr 02, 2025"

const PERIOD_SLASH_RE =
  /(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*[-–]\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/;

export function extractStatementPeriod(
  headerBlock: string,
): { from: string; to: string } | null {
  const m = headerBlock.match(PERIOD_SLASH_RE);
  if (!m) return null;
  const fromYear = normalizeYear(m[3]);
  const toYear = normalizeYear(m[6]);
  return {
    from: `${fromYear}-${pad2(m[1])}-${pad2(m[2])}`,
    to: `${toYear}-${pad2(m[4])}-${pad2(m[5])}`,
  };
}

const ACCOUNT_LAST4_RE = /(?:Account|Acct)[^\d]{0,40}(\d{4})\b/i;

export function extractAccountLast4(headerBlock: string): string | null {
  const m = headerBlock.match(ACCOUNT_LAST4_RE);
  return m ? m[1] : null;
}

function pad2(n: string | number): string {
  return String(n).padStart(2, "0");
}

function normalizeYear(y: string): string {
  if (y.length === 4) return y;
  // Two-digit year: assume 20xx
  return `20${y.padStart(2, "0")}`;
}
