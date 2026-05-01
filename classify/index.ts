import "server-only";

import { loadActiveRules, matchRules } from "./rules";
import type { ClassifyResult, Rule } from "./types";

const FALLBACK_LABEL = "other";

// Classifies a single description. Pass `rules` to skip the per-call
// rule reload (used by reclassifyAll). LLM fallback lands in commit 13.

export async function classify(
  description: string,
  rules?: Rule[],
): Promise<ClassifyResult> {
  const ruleset = rules ?? (await loadActiveRules());
  const matched = matchRules(description, ruleset);
  if (matched) return matched;

  return {
    label: FALLBACK_LABEL,
    confidence: 0,
    source: "rule",
  };
}

export { loadActiveRules } from "./rules";
export { learnRuleFromManualEdit } from "./learn-rule";
export { reclassifyAll } from "./reclassify";
export type { ClassifyResult, Rule, MatchType } from "./types";
