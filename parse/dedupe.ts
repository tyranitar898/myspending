import { sha1 } from "@/lib/hash";

// Stable per-transaction key. Used both within a statement (collapse
// identicals before insert) and at insert time via the
// unique(statement_id, dedupe_key) constraint on `transactions`.

export function dedupeKey(input: {
  posted_date: string;
  amount_cents: number;
  description_normalized: string;
}): string {
  return sha1(
    `${input.posted_date}|${input.amount_cents}|${input.description_normalized}`,
  );
}
