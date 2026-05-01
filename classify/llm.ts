import "server-only";

import { getAnthropicClient, getAnthropicModel } from "@/lib/anthropic";
import { createServiceClient } from "@/lib/supabase/server";
import { normalizeDescription } from "@/lib/normalize-description";
import type { ClassifyResult } from "./types";

type CategoryRow = { id: string; label: string };

let categoriesCache: CategoryRow[] | null = null;
let categoriesCacheTime = 0;
const CATEGORIES_TTL_MS = 60_000;

async function getCategories(): Promise<CategoryRow[]> {
  if (categoriesCache && Date.now() - categoriesCacheTime < CATEGORIES_TTL_MS) {
    return categoriesCache;
  }
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("categories")
    .select("id, label")
    .eq("is_archived", false)
    .order("sort_order");
  if (error) throw new Error(`Failed to load categories: ${error.message}`);
  categoriesCache = data ?? [];
  categoriesCacheTime = Date.now();
  return categoriesCache;
}

export async function llmClassify(
  rawDescription: string,
): Promise<ClassifyResult> {
  const description = normalizeDescription(rawDescription);
  const categories = await getCategories();
  if (categories.length === 0) {
    return { label: "other", confidence: 0, source: "llm" };
  }

  const client = getAnthropicClient();
  const model = getAnthropicModel();

  const labels = categories.map((c) => `- ${c.id}: ${c.label}`).join("\n");

  const response = await client.messages.create({
    model,
    max_tokens: 100,
    system: `You classify credit card merchant strings into spending categories.
Output JSON only with shape: { "label": "<category-id>", "confidence": 0.0-1.0 }.
Use exactly one of the provided category ids. If unsure, choose "other" with low confidence.`,
    messages: [
      {
        role: "user",
        content: `Categories:
${labels}

Merchant: "${description}"

JSON:`,
      },
    ],
  });

  const text = response.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();

  const json = stripCodeFence(text);
  let parsed: { label?: string; confidence?: number };
  try {
    parsed = JSON.parse(json);
  } catch {
    return { label: "other", confidence: 0, source: "llm" };
  }

  const validIds = new Set(categories.map((c) => c.id));
  const label = parsed.label && validIds.has(parsed.label) ? parsed.label : "other";
  const rawConfidence = Number(parsed.confidence);
  const confidence = Number.isFinite(rawConfidence)
    ? Math.max(0, Math.min(1, rawConfidence))
    : 0;

  if (label === "other" && confidence < 0.5) {
    return { label: "other", confidence, source: "llm" };
  }
  if (confidence < 0.5) {
    return { label: "other", confidence, source: "llm" };
  }
  return { label, confidence, source: "llm" };
}

function stripCodeFence(s: string): string {
  if (s.startsWith("```")) {
    return s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  }
  return s;
}
