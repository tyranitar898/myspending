import "server-only";

import { createServiceClient } from "@/lib/supabase/server";
import { loadActiveRules, matchRules } from "./rules";

const BATCH_SIZE = 500;

// Re-runs the classifier across every transaction. Manual rows are
// preserved unless the new rule's confidence strictly exceeds the
// row's existing classification_confidence (which is set to 1.0 on
// manual edits, so manual rows almost always stick).

export async function reclassifyAll(): Promise<{ updated: number }> {
  const sb = createServiceClient();
  const rules = await loadActiveRules();

  let updated = 0;
  let from = 0;

  while (true) {
    const { data, error } = await sb
      .from("transactions")
      .select(
        "id, description_normalized, description_raw, category_id, classification_source, classification_confidence",
      )
      .order("id", { ascending: true })
      .range(from, from + BATCH_SIZE - 1);

    if (error) throw new Error(`Reclassify scan failed: ${error.message}`);
    if (!data || data.length === 0) break;

    for (const row of data) {
      const result = matchRules(row.description_raw ?? row.description_normalized, rules);
      if (!result) continue;
      if (result.label === row.category_id) continue;

      // Protect manual overrides unless the rule strictly outranks them.
      if (
        row.classification_source === "manual" &&
        Number(row.classification_confidence ?? 0) >= result.confidence
      ) {
        continue;
      }

      const { error: updErr } = await sb
        .from("transactions")
        .update({
          category_id: result.label,
          classification_source: "rule",
          classification_confidence: result.confidence,
          classification_rule_id: result.rule_id ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (updErr) throw new Error(`Reclassify update failed: ${updErr.message}`);

      const { error: histErr } = await sb.from("classification_history").insert({
        transaction_id: row.id,
        category_id: result.label,
        source: "cascade",
        rule_id: result.rule_id ?? null,
        confidence: result.confidence,
      });
      if (histErr) throw new Error(`Reclassify history failed: ${histErr.message}`);

      updated++;
    }

    if (data.length < BATCH_SIZE) break;
    from += BATCH_SIZE;
  }

  return { updated };
}
