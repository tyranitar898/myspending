"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/server";
import { sha256 } from "@/lib/hash";
import { parseChaseStatement } from "@/parse";
import { classify, loadActiveRules } from "@/classify";

export type UploadResult =
  | {
      ok: true;
      statementId: string;
      txnCount: number;
      status: "parsed" | "partial";
      period: { from: string; to: string };
    }
  | {
      ok: false;
      error: "duplicate" | "parse_failed" | "invalid_input";
      message: string;
    };

const STORAGE_BUCKET = "statements";
const INSERT_BATCH = 200;

export async function uploadStatement(formData: FormData): Promise<UploadResult> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "invalid_input", message: "No file provided" };
  }
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return { ok: false, error: "invalid_input", message: "File must be a PDF" };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const hash = sha256(buffer);
  const sb = createServiceClient();

  const { data: existing, error: dupErr } = await sb
    .from("statements")
    .select("id, uploaded_at")
    .eq("pdf_hash", hash)
    .maybeSingle();
  if (dupErr) {
    return { ok: false, error: "parse_failed", message: dupErr.message };
  }
  if (existing) {
    return {
      ok: false,
      error: "duplicate",
      message: `Already uploaded on ${new Date(existing.uploaded_at).toLocaleString()}`,
    };
  }

  let parsed;
  try {
    parsed = await parseChaseStatement(buffer);
  } catch (e) {
    return {
      ok: false,
      error: "parse_failed",
      message: e instanceof Error ? e.message : "Failed to parse PDF",
    };
  }

  const storagePath = `${hash}.pdf`;
  const { error: uploadErr } = await sb.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: "application/pdf",
      upsert: false,
    });
  if (uploadErr && !uploadErr.message.includes("already exists")) {
    return { ok: false, error: "parse_failed", message: uploadErr.message };
  }

  const status: "parsed" | "partial" =
    parsed.parserNotes.warnings.length > 0 ? "partial" : "parsed";

  const { data: stmt, error: stmtErr } = await sb
    .from("statements")
    .insert({
      pdf_hash: hash,
      storage_path: `${STORAGE_BUCKET}/${storagePath}`,
      filename: file.name,
      account_last4: parsed.accountLast4,
      period_from: parsed.statementPeriod.from,
      period_to: parsed.statementPeriod.to,
      txn_count: parsed.transactions.length,
      status,
      parser_notes: parsed.parserNotes,
    })
    .select("id")
    .single();
  if (stmtErr || !stmt) {
    return {
      ok: false,
      error: "parse_failed",
      message: stmtErr?.message ?? "Failed to insert statement",
    };
  }

  if (parsed.transactions.length > 0) {
    const rules = await loadActiveRules();
    // Serial — Promise.all here triggers Anthropic rate limits on big
    // statements (~80+ txns), which silently leaves rows uncategorized.
    const txRows: Array<{
      statement_id: string;
      posted_date: string;
      description_raw: string;
      description_normalized: string;
      amount_cents: number;
      category_id: string | null;
      classification_source: string;
      classification_confidence: number;
      classification_rule_id: string | null;
      dedupe_key: string;
    }> = [];
    for (const t of parsed.transactions) {
      const c = await classify(t.description_raw, rules);
      txRows.push({
        statement_id: stmt.id,
        posted_date: t.posted_date,
        description_raw: t.description_raw,
        description_normalized: t.description_normalized,
        amount_cents: t.amount_cents,
        category_id: c.confidence > 0 ? c.label : null,
        classification_source: c.source,
        classification_confidence: c.confidence,
        classification_rule_id: c.rule_id ?? null,
        dedupe_key: t.dedupe_key,
      });
    }

    for (let i = 0; i < txRows.length; i += INSERT_BATCH) {
      const slice = txRows.slice(i, i + INSERT_BATCH);
      const { data: inserted, error: insErr } = await sb
        .from("transactions")
        .insert(slice)
        .select("id, category_id, classification_source, classification_confidence, classification_rule_id");
      if (insErr) {
        return { ok: false, error: "parse_failed", message: insErr.message };
      }
      if (inserted && inserted.length > 0) {
        const histRows = inserted.map((row) => ({
          transaction_id: row.id,
          category_id: row.category_id,
          source: row.classification_source,
          rule_id: row.classification_rule_id,
          confidence: row.classification_confidence,
        }));
        const { error: histErr } = await sb
          .from("classification_history")
          .insert(histRows);
        if (histErr) {
          return { ok: false, error: "parse_failed", message: histErr.message };
        }
      }
    }
  }

  revalidatePath("/import");
  revalidatePath("/records");
  revalidatePath("/trends");

  return {
    ok: true,
    statementId: stmt.id,
    txnCount: parsed.transactions.length,
    status,
    period: parsed.statementPeriod,
  };
}
