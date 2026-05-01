export type Tx = {
  posted_date: string; // ISO yyyy-mm-dd
  description_raw: string;
  description_normalized: string;
  amount_cents: number; // negative = credit/payment/refund
  dedupe_key: string;
};

export type ParsedStatement = {
  transactions: Tx[];
  statementPeriod: { from: string; to: string };
  accountLast4: string | null;
  parserNotes: { llmSections: string[]; warnings: string[] };
};
