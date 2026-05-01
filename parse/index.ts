import "server-only";

import { extractPdfText } from "./pdf-text";
import { splitSections } from "./chase/sections";
import {
  extractAccountLast4,
  extractStatementPeriod,
  extractTxnLines,
  type RawTxnLine,
} from "./chase/regex";
import {
  normalizeDescription,
  parseAmountToCents,
  parseShortDate,
} from "./chase/normalize";
import { dedupeKey } from "./dedupe";
import type { ParsedStatement, Tx } from "./types";

export async function parseChaseStatement(buffer: Buffer): Promise<ParsedStatement> {
  const { text } = await extractPdfText(buffer);
  const sections = splitSections(text);

  const period = extractStatementPeriod(sections.headerBlock);
  if (!period) {
    throw new Error(
      "Could not find statement period (Opening/Closing dates) in PDF header",
    );
  }
  const accountLast4 = extractAccountLast4(sections.headerBlock);

  const warnings: string[] = [];
  const llmSections: string[] = [];

  // For v1 (no LLM yet), we only run the regex parser. Commit 13 wires
  // the LLM fallback for sections whose regex haul looks suspicious.
  const purchases = collectFromSection(sections.purchases, period, false);
  const payments = collectFromSection(sections.payments, period, true);

  const txns = dedupeWithin([...purchases.txns, ...payments.txns]);

  if (purchases.suspicious) {
    warnings.push("purchases section parsed sparsely");
    llmSections.push("purchases");
  }
  if (payments.suspicious) {
    warnings.push("payments section parsed sparsely");
    llmSections.push("payments");
  }

  return {
    transactions: txns,
    statementPeriod: period,
    accountLast4,
    parserNotes: { llmSections, warnings },
  };
}

function collectFromSection(
  sectionText: string,
  period: { from: string; to: string },
  isPaymentSection: boolean,
): { txns: Tx[]; suspicious: boolean } {
  if (!sectionText.trim()) return { txns: [], suspicious: false };

  const raw = extractTxnLines(sectionText);
  const txns = raw.map((r) => toTx(r, period, isPaymentSection));

  // Heuristic: count lines containing a dollar-amount pattern; if our
  // extracted count is materially less than the raw $-bearing line
  // count, flag the section as suspicious so the LLM fallback can
  // re-run it later.
  const dollarLines = sectionText
    .split(/\r?\n/)
    .filter((l) => /\d+\.\d{2}/.test(l)).length;
  const suspicious = dollarLines >= 3 && raw.length < Math.floor(dollarLines * 0.6);

  return { txns, suspicious };
}

function toTx(
  raw: RawTxnLine,
  period: { from: string; to: string },
  isPaymentSection: boolean,
): Tx {
  const posted_date = parseShortDate(raw.shortDate, period.from, period.to);
  const description_raw = raw.description;
  const description_normalized = normalizeDescription(raw.description);
  let amount_cents = parseAmountToCents(raw.amount);

  // Payments-section amounts are always credits. Some statements print
  // them without a leading "-"; force the sign.
  if (isPaymentSection && amount_cents > 0) {
    amount_cents = -amount_cents;
  }

  return {
    posted_date,
    description_raw,
    description_normalized,
    amount_cents,
    dedupe_key: dedupeKey({ posted_date, amount_cents, description_normalized }),
  };
}

function dedupeWithin(txns: Tx[]): Tx[] {
  const seen = new Set<string>();
  const out: Tx[] = [];
  for (const t of txns) {
    if (seen.has(t.dedupe_key)) continue;
    seen.add(t.dedupe_key);
    out.push(t);
  }
  return out;
}

export type { ParsedStatement, Tx } from "./types";
