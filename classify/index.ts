import "server-only";

import { loadActiveRules, matchRules } from "./rules";
import { llmClassify } from "./llm";
import type { ClassifyResult, Rule } from "./types";

const FALLBACK_LABEL = "other";

// Classifies a single description. Pass `rules` to skip the per-call
// rule reload (used by reclassifyAll). Falls back to Claude Haiku when
// no rule matches and ANTHROPIC_API_KEY is configured.

export async function classify(
  description: string,
  rules?: Rule[],
): Promise<ClassifyResult> {
  const ruleset = rules ?? (await loadActiveRules());
  const matched = matchRules(description, ruleset);
  if (matched) return matched;

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      return await llmClassify(description);
    } catch {
      // Fall through to safe default if the LLM call fails.
    }
  }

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
