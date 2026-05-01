import "server-only";

import { extractPdfText } from "./pdf-text";
import { splitSections } from "./chase/sections";
import {
  extractAccountLast4,
  extractStatementPeriod,
  extractTxnLines,
  type RawTxnLine,
} from "./chase/regex";
import { llmExtractSection } from "./chase/llm-fallback";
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

  const purchases = collectFromSection(sections.purchases, period, false);
  const payments = collectFromSection(sections.payments, period, true);
  // Some Chase PDFs put the section divider lines AFTER the transaction
  // rows in pdf-parse's text output, so the rows land in headerBlock and
  // get orphaned. Pick those up too — sign of the amount already
  // distinguishes credits from purchases, so we can treat them as purchases.
  const orphans = collectFromSection(sections.headerBlock, period, false);

  // LLM fallback for any section the regex parsed sparsely.
  const useLlm = Boolean(process.env.ANTHROPIC_API_KEY);
  if (useLlm && purchases.suspicious) {
    try {
      const extra = await llmFallbackForSection(sections.purchases, period, false);
      purchases.txns.push(...extra);
      llmSections.push("purchases");
    } catch (e) {
      warnings.push(
        `purchases LLM fallback failed: ${e instanceof Error ? e.message : "unknown"}`,
      );
    }
  } else if (purchases.suspicious) {
    warnings.push("purchases section parsed sparsely (no LLM key configured)");
    llmSections.push("purchases");
  }

  if (useLlm && payments.suspicious) {
    try {
      const extra = await llmFallbackForSection(sections.payments, period, true);
      payments.txns.push(...extra);
      llmSections.push("payments");
    } catch (e) {
      warnings.push(
        `payments LLM fallback failed: ${e instanceof Error ? e.message : "unknown"}`,
      );
    }
  } else if (payments.suspicious) {
    warnings.push("payments section parsed sparsely (no LLM key configured)");
    llmSections.push("payments");
  }

  const txns = dedupeWithin([...purchases.txns, ...payments.txns, ...orphans.txns]);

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

async function llmFallbackForSection(
  sectionText: string,
  period: { from: string; to: string },
  isPaymentSection: boolean,
): Promise<Tx[]> {
  const raw = await llmExtractSection(sectionText);
  return raw.map((r) => toTx(r, period, isPaymentSection));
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
