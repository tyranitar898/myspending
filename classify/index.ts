// Public surface for the transaction classifier.
// Implementation lands in commit 8.

import type { ClassifyResult } from "./types";

export async function classify(_description: string): Promise<ClassifyResult> {
  throw new Error("classify not implemented yet");
}

export type { ClassifyResult, Rule, MatchType } from "./types";
