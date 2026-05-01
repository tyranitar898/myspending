import "server-only";

import { createServiceClient } from "@/lib/supabase/server";
import { normalizeDescription } from "@/lib/normalize-description";
import type { ClassifyResult, MatchType, Rule } from "./types";

export async function loadActiveRules(): Promise<Rule[]> {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("classification_rules")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load classification rules: ${error.message}`);
  return (data ?? []) as Rule[];
}

export function matchRules(
  rawDescription: string,
  rules: Rule[],
): ClassifyResult | null {
  const desc = normalizeDescription(rawDescription);
  if (!desc) return null;

  let best: { rule: Rule; confidence: number } | null = null;

  for (const rule of rules) {
    const score = scoreRule(desc, rule.pattern, rule.match_type);
    if (score == null) continue;
    // Prefer higher confidence; ties broken by created_at desc
    // (rules already arrive ordered by created_at desc).
    const effective = Math.min(score, rule.confidence);
    if (
      !best ||
      effective > best.confidence ||
      (effective === best.confidence && rule.created_at > best.rule.created_at)
    ) {
      best = { rule, confidence: effective };
    }
  }

  if (!best) return null;
  return {
    label: best.rule.category_id,
    confidence: best.confidence,
    source: "rule",
    rule_id: best.rule.id,
  };
}

function scoreRule(
  description: string,
  pattern: string,
  type: MatchType,
): number | null {
  if (!pattern) return null;
  switch (type) {
    case "exact":
      return description === pattern ? 1.0 : null;
    case "prefix":
      return description.startsWith(pattern) ? 0.85 : null;
    case "contains":
      return description.includes(pattern) ? 0.6 : null;
    default:
      return null;
  }
}
