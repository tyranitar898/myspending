// Re-runs LLM classification (serially) on rows that came back uncategorized.
// Needed because the live upload action fires LLM classifications via
// Promise.all, which rate-limits on big statements and silently leaves rows
// uncategorized. We want the audit to reflect classifier QUALITY, not
// upload-pipeline concurrency issues.

import { createClient } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";
import { normalizeDescription } from "../lib/normalize-description";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const anth = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";

async function classifyOne(desc: string, catBlock: string, validIds: Set<string>) {
  const r = await anth.messages.create({
    model, max_tokens: 100,
    system: `You classify credit card merchant strings into spending categories.
Output JSON only with shape: { "label": "<category-id>", "confidence": 0.0-1.0 }.
Use exactly one of the provided category ids. If unsure, choose "other" with low confidence.`,
    messages: [{ role: "user", content: `Categories:\n${catBlock}\n\nMerchant: "${desc}"\n\nJSON:` }],
  });
  const t = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
  const json = t.startsWith("```") ? t.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "") : t;
  let parsed: { label?: string; confidence?: number };
  try { parsed = JSON.parse(json); } catch { return { label: "other", confidence: 0 }; }
  const label = parsed.label && validIds.has(parsed.label) ? parsed.label : "other";
  const raw = Number(parsed.confidence);
  const confidence = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
  if (confidence < 0.5) return { label: "other", confidence };
  return { label, confidence };
}

async function main() {
  const { data: cats } = await sb.from("categories").select("id, label").eq("is_archived", false).order("sort_order");
  const validIds = new Set((cats ?? []).map((c) => c.id));
  const catBlock = (cats ?? []).map((c) => `- ${c.id}: ${c.label}`).join("\n");

  const { data: rows, error } = await sb
    .from("transactions")
    .select("id, description_raw, classification_source, classification_confidence, category_id")
    .is("category_id", null);
  if (error) throw new Error(error.message);
  console.log(`reclassifying ${rows?.length ?? 0} uncategorized rows`);

  let i = 0;
  for (const row of rows ?? []) {
    i++;
    const desc = normalizeDescription(row.description_raw);
    let result;
    try {
      result = await classifyOne(desc, catBlock, validIds);
    } catch (e: any) {
      console.log(`  [${i}] ERR ${desc.slice(0,40)} → ${e.status}/${e.message}`);
      continue;
    }
    const newCat = result.confidence > 0 ? result.label : null;
    await sb.from("transactions").update({
      category_id: newCat,
      classification_source: "llm",
      classification_confidence: result.confidence,
    }).eq("id", row.id);
    await sb.from("classification_history").insert({
      transaction_id: row.id,
      category_id: newCat,
      source: "llm",
      rule_id: null,
      confidence: result.confidence,
    });
    if (i % 20 === 0) console.log(`  [${i}/${rows?.length}] ${desc.slice(0,40)} → ${newCat}/${result.confidence.toFixed(2)}`);
  }
  console.log("done");
}
main().catch((e) => { console.error(e); process.exit(1); });
