import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { sha256 } from "../lib/hash";
import { parseChaseStatement } from "../parse";
import { classify, loadActiveRules } from "../classify";

const PDF_PATHS = [
  "/Users/ryanchang/Downloads/C794F47D-D3D9-4F9D-A943-439B1C1E9858-list.pdf",
  "/Users/ryanchang/Downloads/85B07DA5-8294-4F31-ACB9-C2B78BBF85A3-list.pdf",
  "/Users/ryanchang/Downloads/8D295E9A-451E-4E93-9BBC-227BE53612AC-list.pdf",
  "/Users/ryanchang/Downloads/D41D3F70-A856-42B2-890E-021ABBCE73F0-list.pdf",
];

const STORAGE_BUCKET = "statements";
const INSERT_BATCH = 200;

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env",
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function importOne(sb: ReturnType<typeof getSupabase>, pdfPath: string) {
  const filename = path.basename(pdfPath);
  console.log(`\n=== ${filename} ===`);

  const buffer = readFileSync(pdfPath);
  const hash = sha256(buffer);

  const { data: existing } = await sb
    .from("statements")
    .select("id")
    .eq("pdf_hash", hash)
    .maybeSingle();
  if (existing) {
    console.log(`  Already imported (statement_id=${existing.id}), skipping.`);
    return existing.id;
  }

  const parsed = await parseChaseStatement(buffer);
  console.log(`  Parsed: ${parsed.transactions.length} transactions`);
  console.log(
    `  Period: ${parsed.statementPeriod.from} → ${parsed.statementPeriod.to}`,
  );
  console.log(`  Account last4: ${parsed.accountLast4 ?? "?"}`);
  if (parsed.parserNotes.warnings.length) {
    console.log(`  Warnings: ${parsed.parserNotes.warnings.join("; ")}`);
  }

  const storagePath = `${hash}.pdf`;
  const { error: uploadErr } = await sb.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, buffer, { contentType: "application/pdf", upsert: false });
  if (uploadErr && !uploadErr.message.includes("already exists")) {
    throw new Error(`storage upload failed: ${uploadErr.message}`);
  }

  const status = parsed.parserNotes.warnings.length > 0 ? "partial" : "parsed";
  const { data: stmt, error: stmtErr } = await sb
    .from("statements")
    .insert({
      pdf_hash: hash,
      storage_path: `${STORAGE_BUCKET}/${storagePath}`,
      filename,
      account_last4: parsed.accountLast4,
      period_from: parsed.statementPeriod.from,
      period_to: parsed.statementPeriod.to,
      txn_count: parsed.transactions.length,
      status,
      parser_notes: parsed.parserNotes,
    })
    .select("id")
    .single();
  if (stmtErr || !stmt) throw new Error(`insert statement failed: ${stmtErr?.message}`);

  if (parsed.transactions.length === 0) {
    console.log("  No transactions to classify.");
    return stmt.id;
  }

  const rules = await loadActiveRules();
  const txRows = await Promise.all(
    parsed.transactions.map(async (t) => {
      const c = await classify(t.description_raw, rules);
      return {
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
      };
    }),
  );

  for (let i = 0; i < txRows.length; i += INSERT_BATCH) {
    const slice = txRows.slice(i, i + INSERT_BATCH);
    const { data: inserted, error } = await sb
      .from("transactions")
      .insert(slice)
      .select("id, category_id, classification_source, classification_confidence, classification_rule_id");
    if (error) throw new Error(`insert txns failed: ${error.message}`);
    if (inserted) {
      const histRows = inserted.map((row) => ({
        transaction_id: row.id,
        category_id: row.category_id,
        source: row.classification_source,
        rule_id: row.classification_rule_id,
        confidence: row.classification_confidence,
      }));
      await sb.from("classification_history").insert(histRows);
    }
  }

  console.log(`  Inserted ${txRows.length} transactions.`);
  return stmt.id;
}

async function reportClassificationQuality(sb: ReturnType<typeof getSupabase>) {
  console.log("\n=== Classification quality ===");

  const { data: txns, error } = await sb
    .from("transactions")
    .select(
      "id, description_raw, description_normalized, category_id, classification_source, classification_confidence, amount_cents",
    );
  if (error) throw new Error(error.message);
  if (!txns || txns.length === 0) {
    console.log("  No transactions in DB.");
    return;
  }

  const total = txns.length;
  const byCategory = new Map<string, number>();
  const bySource = new Map<string, number>();
  let highConfCount = 0; // >=0.7
  let unclassified = 0;
  const samplesByCategory = new Map<string, string[]>();

  for (const t of txns) {
    const cat = t.category_id ?? "unclassified";
    byCategory.set(cat, (byCategory.get(cat) ?? 0) + 1);
    bySource.set(t.classification_source, (bySource.get(t.classification_source) ?? 0) + 1);
    if (Number(t.classification_confidence ?? 0) >= 0.7) highConfCount++;
    if (!t.category_id) unclassified++;
    const samples = samplesByCategory.get(cat) ?? [];
    if (samples.length < 5) {
      samples.push(`${t.description_normalized || t.description_raw}`);
      samplesByCategory.set(cat, samples);
    }
  }

  console.log(`  Total transactions: ${total}`);
  console.log(`  Unclassified: ${unclassified} (${pct(unclassified, total)})`);
  console.log(`  High-confidence (>=0.7): ${highConfCount} (${pct(highConfCount, total)})`);

  console.log("\n  By source:");
  for (const [src, n] of bySource.entries()) {
    console.log(`    ${src.padEnd(10)} ${n.toString().padStart(4)}  ${pct(n, total)}`);
  }

  console.log("\n  By category:");
  const sorted = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  for (const [cat, n] of sorted) {
    console.log(`    ${cat.padEnd(16)} ${n.toString().padStart(4)}  ${pct(n, total)}`);
    const samples = samplesByCategory.get(cat) ?? [];
    for (const s of samples.slice(0, 3)) {
      console.log(`      • ${s.slice(0, 80)}`);
    }
  }
}

function pct(n: number, total: number): string {
  if (total === 0) return "0%";
  return `${Math.round((n / total) * 100)}%`;
}

async function main() {
  const sb = getSupabase();

  // Sanity: make sure the schema exists.
  const { error: catErr } = await sb.from("categories").select("id").limit(1);
  if (catErr) {
    throw new Error(
      `Schema not applied? Failed to query categories: ${catErr.message}\n\n` +
        `Run: supabase link --project-ref <ref> && supabase db push`,
    );
  }

  for (const p of PDF_PATHS) {
    try {
      await importOne(sb, p);
    } catch (e) {
      console.error(`  FAILED: ${e instanceof Error ? e.message : e}`);
    }
  }

  await reportClassificationQuality(sb);
  console.log("\nDone. Visit http://localhost:3000/records and /trends to verify visually.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
