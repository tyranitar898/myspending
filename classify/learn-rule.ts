import "server-only";

import { createServiceClient } from "@/lib/supabase/server";
import {
  firstMerchantToken,
  normalizeDescription,
} from "@/lib/normalize-description";

export type LearnedRule = {
  rule_id: string;
  pattern: string;
  confidence: number;
};

// Called when the user manually changes a transaction's category. We
// derive a new prefix rule on the merchant token, deactivating any
// prior conflicting rule for the same pattern+match_type.

export async function learnRuleFromManualEdit(input: {
  description_raw: string;
  category_id: string;
}): Promise<LearnedRule | null> {
  const normalized = normalizeDescription(input.description_raw);
  const pattern = firstMerchantToken(normalized);
  if (!pattern) return null;

  const sb = createServiceClient();

  // Deactivate any active rule with the same pattern+match_type.
  // Different category? doesn't matter — the user just told us the
  // right category for this merchant.
  const { error: deactivateErr } = await sb
    .from("classification_rules")
    .update({ is_active: false })
    .eq("pattern", pattern)
    .eq("match_type", "prefix")
    .eq("is_active", true);
  if (deactivateErr) {
    throw new Error(`Failed to deactivate prior rules: ${deactivateErr.message}`);
  }

  const confidence = 0.85;
  const { data, error } = await sb
    .from("classification_rules")
    .insert({
      pattern,
      match_type: "prefix",
      category_id: input.category_id,
      confidence,
      source: "manual",
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(`Failed to insert classification rule: ${error?.message}`);
  }

  return { rule_id: data.id, pattern, confidence };
}
