"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/server";
import { learnRuleFromManualEdit, reclassifyAll } from "@/classify";

const Input = z.object({
  transactionId: z.string().min(1),
  categoryId: z.string().min(1),
});

export type UpdateResult =
  | { ok: true; cascadedCount: number }
  | { ok: false; message: string };

export async function updateTransactionCategory(
  input: z.infer<typeof Input>,
): Promise<UpdateResult> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid input" };
  }
  const { transactionId, categoryId } = parsed.data;

  const sb = createServiceClient();

  const { data: tx, error: getErr } = await sb
    .from("transactions")
    .select("id, description_raw, category_id")
    .eq("id", transactionId)
    .single();
  if (getErr || !tx) {
    return { ok: false, message: getErr?.message ?? "Transaction not found" };
  }

  // Apply the manual override.
  const { error: updErr } = await sb
    .from("transactions")
    .update({
      category_id: categoryId,
      classification_source: "manual",
      classification_confidence: 1.0,
      classification_rule_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", transactionId);
  if (updErr) return { ok: false, message: updErr.message };

  await sb.from("classification_history").insert({
    transaction_id: transactionId,
    category_id: categoryId,
    source: "manual",
    rule_id: null,
    confidence: 1.0,
  });

  // Promote the merchant token to a rule and cascade across all rows.
  const learned = await learnRuleFromManualEdit({
    description_raw: tx.description_raw,
    category_id: categoryId,
  });

  if (learned) {
    await sb
      .from("transactions")
      .update({ classification_rule_id: learned.rule_id })
      .eq("id", transactionId);
  }

  const { updated } = await reclassifyAll();

  revalidatePath("/records");
  revalidatePath("/trends");
  revalidatePath("/import");

  return { ok: true, cascadedCount: updated };
}
