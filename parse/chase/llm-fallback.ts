import "server-only";

import { getAnthropicClient, getAnthropicModel } from "@/lib/anthropic";
import type { RawTxnLine } from "./regex";

const SYSTEM = `You are an expert at extracting credit card transactions from
plain-text Chase statement sections. Output JSON only, no prose. Each
transaction needs date (MM/DD), description (the merchant string as printed),
and amount (string preserving sign / parens / commas / $).`;

type LlmTxn = { date: string; description: string; amount: string };

export async function llmExtractSection(
  sectionText: string,
): Promise<RawTxnLine[]> {
  const client = getAnthropicClient();
  const model = getAnthropicModel();

  const trimmed = sectionText.trim().slice(0, 30000);
  if (!trimmed) return [];

  const response = await client.messages.create({
    model,
    max_tokens: 4096,
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `Extract every transaction from this section. Return JSON only:
{
  "transactions": [
    { "date": "MM/DD", "description": "...", "amount": "..." }
  ]
}

Section:
"""
${trimmed}
"""`,
      },
    ],
  });

  const text = response.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();

  const json = stripCodeFence(text);
  let parsed: { transactions?: LlmTxn[] };
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }

  const txns = parsed.transactions ?? [];
  return txns
    .filter(
      (t) => typeof t.date === "string" && typeof t.description === "string" && typeof t.amount === "string",
    )
    .map((t) => ({
      shortDate: t.date,
      description: t.description.trim(),
      amount: t.amount,
    }));
}

function stripCodeFence(s: string): string {
  if (s.startsWith("```")) {
    return s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  }
  return s;
}
