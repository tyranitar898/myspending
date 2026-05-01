// Local PDF importer that drives the same parse + classify logic as the
// live app, but bypasses the server-only files (parse/index.ts wrapper,
// classify/index.ts wrapper) that prevent us from running them under tsx.
// We import the inner modules (sections, regex, normalize, dedupe,
// classify/rules' matchRules implementation re-derived inline since
// rules.ts itself is server-only).

import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFParse } from "pdf-parse";
import { createClient } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";

import { sha256 } from "../lib/hash";
import { normalizeDescription } from "../lib/normalize-description";
import { splitSections } from "../parse/chase/sections";
import {
  extractAccountLast4,
  extractStatementPeriod,
  extractTxnLines,
} from "../parse/chase/regex";
import {
  parseAmountToCents,
  parseShortDate,
} from "../parse/chase/normalize";
import { dedupeKey } from "../parse/dedupe";

const PDF_PATHS = [
  "/Users/ryanchang/Downloads/C794F47D-D3D9-4F9D-A943-439B1C1E9858-list.pdf",
  "/Users/ryanchang/Downloads/85B07DA5-8294-4F31-ACB9-C2B78BBF85A3-list.pdf",
  "/Users/ryanchang/Downloads/8D295E9A-451E-4E93-9BBC-227BE53612AC-list.pdf",
  "/Users/ryanchang/Downloads/D41D3F70-A856-42B2-890E-021ABBCE73F0-list.pdf",
];

const STORAGE_BUCKET = "statements";
const INSERT_BATCH = 200;

type Rule = {
  id: string;
  pattern: string;
  match_type: "exact" | "prefix" | "contains";
  category_id: string;
  confidence: number;
  is_active: boolean;
  created_at: string;
};

function getSb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase env");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function scoreRule(desc: string, pattern: string, type: Rule["match_type"]): number | null {
  if (!pattern) return null;
  switch (type) {
    case "exact":   return desc === pattern ? 1.0 : null;
    case "prefix":  return desc.startsWith(pattern) ? 0.85 : null;
    case "contains":return desc.includes(pattern) ? 0.6 : null;
  }
}

function matchRules(rawDescription: string, rules: Rule[]) {
  const desc = normalizeDescription(rawDescription);
  if (!desc) return null;
  let best: { rule: Rule; confidence: number } | null = null;
  for (const rule of rules) {
    const score = scoreRule(desc, rule.pattern, rule.match_type);
    if (score == null) continue;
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
    rule_id: best.rule.id,
  };
}

async function parsePdf(buffer: Buffer) {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  let text: string;
  try { text = (await parser.getText()).text; }
  finally { await parser.destroy(); }

  const sections = splitSections(text);
  const period = extractStatementPeriod(sections.headerBlock);
  if (!period) throw new Error("No statement period in header");
  const accountLast4 = extractAccountLast4(sections.headerBlock);

  const sectionTexts = [sections.purchases, sections.payments, sections.headerBlock];
  const rawTxns: ReturnType<typeof extractTxnLines> = [];
  for (const s of sectionTexts) rawTxns.push(...extractTxnLines(s));

  const txns = rawTxns.map((r) => {
    const amount_cents = parseAmountToCents(r.amount);
    const description_normalized = normalizeDescription(r.description);
    const posted_date = parseShortDate(r.shortDate, period.from, period.to);
    return {
      posted_date,
      description_raw: r.description,
      description_normalized,
      amount_cents,
      dedupe_key: dedupeKey({ posted_date, amount_cents, description_normalized }),
    };
  });

  const seen = new Set<string>();
  const deduped = [];
  for (const t of txns) {
    if (seen.has(t.dedupe_key)) continue;
    seen.add(t.dedupe_key);
    deduped.push(t);
  }
  return { transactions: deduped, statementPeriod: period, accountLast4, parserNotes: { llmSections: [], warnings: [] } };
}

type Category = { id: string; label: string };

let anthropic: Anthropic | null = null;
function getAnthropic() {
  if (!anthropic) anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  return anthropic;
}

async function llmClassify(rawDescription: string, categories: Category[]) {
  const description = normalizeDescription(rawDescription);
  if (categories.length === 0) return { label: "other", confidence: 0, source: "llm" as const };
  const labels = categories.map((c) => `- ${c.id}: ${c.label}`).join("\n");
  const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";
  const resp = await getAnthropic().messages.create({
    model,
    max_tokens: 100,
    system: `You classify credit card merchant strings into spending categories.
Output JSON only with shape: { "label": "<category-id>", "confidence": 0.0-1.0 }.
Use exactly one of the provided category ids. If unsure, choose "other" with low confidence.`,
    messages: [{ role: "user", content: `Categories:\n${labels}\n\nMerchant: "${description}"\n\nJSON:` }],
  });
  const text = resp.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
  const json = text.startsWith("```") ? text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "") : text;
  let parsed: { label?: string; confidence?: number };
  try { parsed = JSON.parse(json); } catch { return { label: "other", confidence: 0, source: "llm" as const }; }
  const valid = new Set(categories.map((c) => c.id));
  const label = parsed.label && valid.has(parsed.label) ? parsed.label : "other";
  const raw = Number(parsed.confidence);
  const confidence = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
  if (confidence < 0.5) return { label: "other", confidence, source: "llm" as const };
  return { label, confidence, source: "llm" as const };
}

async function classify(rawDescription: string, rules: Rule[], categories: Category[]) {
  const m = matchRules(rawDescription, rules);
  if (m) return { ...m, source: "rule" as const };
  if (process.env.ANTHROPIC_API_KEY) {
    try { return await llmClassify(rawDescription, categories); }
    catch { /* fall through */ }
  }
  return { label: "other", confidence: 0, source: "rule" as const, rule_id: undefined };
}

async function importOne(sb: ReturnType<typeof getSb>, pdfPath: string, rules: Rule[], categories: Category[]) {
  const filename = path.basename(pdfPath);
  console.log(`\n=== ${filename} ===`);
  const buffer = readFileSync(pdfPath);
  const hash = sha256(buffer);

  const { data: existing } = await sb.from("statements").select("id").eq("pdf_hash", hash).maybeSingle();
  if (existing) {
    console.log(`  already imported (id=${existing.id})`);
    return;
  }

  const parsed = await parsePdf(buffer);
  console.log(`  parsed: ${parsed.transactions.length} txns, period ${parsed.statementPeriod.from} → ${parsed.statementPeriod.to}, last4=${parsed.accountLast4}`);

  const storagePath = `${hash}.pdf`;
  const { error: upErr } = await sb.storage.from(STORAGE_BUCKET).upload(storagePath, buffer, { contentType: "application/pdf", upsert: false });
  if (upErr && !upErr.message.includes("already exists")) throw new Error(`upload: ${upErr.message}`);

  const { data: stmt, error: stmtErr } = await sb.from("statements").insert({
    pdf_hash: hash,
    storage_path: `${STORAGE_BUCKET}/${storagePath}`,
    filename,
    account_last4: parsed.accountLast4,
    period_from: parsed.statementPeriod.from,
    period_to: parsed.statementPeriod.to,
    txn_count: parsed.transactions.length,
    status: "parsed",
    parser_notes: parsed.parserNotes,
  }).select("id").single();
  if (stmtErr || !stmt) throw new Error(`stmt insert: ${stmtErr?.message}`);

  const rows = await Promise.all(parsed.transactions.map(async (t) => {
    const c = await classify(t.description_raw, rules, categories);
    return {
      statement_id: stmt.id,
      posted_date: t.posted_date,
      description_raw: t.description_raw,
      description_normalized: t.description_normalized,
      amount_cents: t.amount_cents,
      category_id: c.confidence > 0 ? c.label : null,
      classification_source: c.source,
      classification_confidence: c.confidence,
      classification_rule_id: ("rule_id" in c ? c.rule_id : null) ?? null,
      dedupe_key: t.dedupe_key,
    };
  }));

  for (let i = 0; i < rows.length; i += INSERT_BATCH) {
    const slice = rows.slice(i, i + INSERT_BATCH);
    const { data: inserted, error } = await sb.from("transactions").insert(slice).select("id, category_id, classification_source, classification_confidence, classification_rule_id");
    if (error) throw new Error(`txn insert: ${error.message}`);
    if (inserted) {
      const hist = inserted.map((row) => ({
        transaction_id: row.id,
        category_id: row.category_id,
        source: row.classification_source,
        rule_id: row.classification_rule_id,
        confidence: row.classification_confidence,
      }));
      const { error: hErr } = await sb.from("classification_history").insert(hist);
      if (hErr) throw new Error(`hist insert: ${hErr.message}`);
    }
  }
  console.log(`  inserted ${rows.length}`);
}

async function main() {
  const sb = getSb();
  const { data: rulesData, error: rErr } = await sb
    .from("classification_rules")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  if (rErr) throw new Error(`rules: ${rErr.message}`);
  const rules = (rulesData ?? []) as Rule[];
  console.log(`loaded ${rules.length} active rules`);

  const { data: catsData, error: cErr } = await sb.from("categories").select("id, label").eq("is_archived", false).order("sort_order");
  if (cErr) throw new Error(`categories: ${cErr.message}`);
  const categories = (catsData ?? []) as Category[];
  console.log(`loaded ${categories.length} categories`);

  for (const p of PDF_PATHS) {
    try { await importOne(sb, p, rules, categories); }
    catch (e) { console.error(`  FAILED ${p}: ${e instanceof Error ? e.message : e}`); }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
