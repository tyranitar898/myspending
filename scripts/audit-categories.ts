import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
}

const sb = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function pct(n: number, d: number): string {
  return d === 0 ? "0%" : `${Math.round((n / d) * 100)}%`;
}

async function main() {
  const { data: cats, error: catsErr } = await sb
    .from("categories")
    .select("id, label");
  if (catsErr) {
    console.error(`categories query failed: ${catsErr.message}`);
    process.exit(1);
  }
  const catNameById = new Map<string, string>();
  for (const c of cats ?? []) catNameById.set(c.id, c.label);
  console.log(`categories: ${cats?.length ?? 0}`);

  const { data: stmts, error: stmtsErr } = await sb
    .from("statements")
    .select("id, filename, period_from, period_to, txn_count, status, account_last4")
    .order("period_from", { ascending: true });
  if (stmtsErr) {
    console.error(`statements query failed: ${stmtsErr.message}`);
    process.exit(1);
  }
  console.log(`\nstatements: ${stmts?.length ?? 0}`);
  for (const s of stmts ?? []) {
    console.log(
      `  ${s.filename}  ${s.period_from} → ${s.period_to}  acct=${s.account_last4 ?? "?"}  txns=${s.txn_count}  status=${s.status}`,
    );
  }

  const { data: txns, error: txErr } = await sb
    .from("transactions")
    .select(
      "id, statement_id, posted_date, description_normalized, description_raw, amount_cents, category_id, classification_source, classification_confidence",
    );
  if (txErr) {
    console.error(`transactions query failed: ${txErr.message}`);
    process.exit(1);
  }
  const all = txns ?? [];
  console.log(`\ntransactions: ${all.length}`);

  if (all.length === 0) {
    console.log("(no transactions yet)");
    return;
  }

  const perStatement = new Map<string, number>();
  for (const t of all) perStatement.set(t.statement_id, (perStatement.get(t.statement_id) ?? 0) + 1);
  console.log("\nper statement:");
  for (const s of stmts ?? []) {
    console.log(`  ${s.filename}: ${perStatement.get(s.id) ?? 0}`);
  }

  const uncategorized = all.filter((t) => !t.category_id).length;
  const categorized = all.length - uncategorized;
  console.log(`\ncategorized:   ${categorized} / ${all.length}  (${pct(categorized, all.length)})`);
  console.log(`uncategorized: ${uncategorized} / ${all.length}  (${pct(uncategorized, all.length)})`);

  const bySource = new Map<string, number>();
  for (const t of all) bySource.set(t.classification_source, (bySource.get(t.classification_source) ?? 0) + 1);
  console.log("\nby source:");
  for (const [src, n] of [...bySource.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${src.padEnd(12)} ${String(n).padStart(4)}  ${pct(n, all.length)}`);
  }

  const byCat = new Map<string, number>();
  for (const t of all) {
    const key = t.category_id ?? "__uncategorized__";
    byCat.set(key, (byCat.get(key) ?? 0) + 1);
  }
  const samplesByCat = new Map<string, string[]>();
  for (const t of all) {
    const key = t.category_id ?? "__uncategorized__";
    const arr = samplesByCat.get(key) ?? [];
    if (arr.length < 5) {
      arr.push(t.description_normalized || t.description_raw);
      samplesByCat.set(key, arr);
    }
  }
  console.log("\nby category:");
  for (const [cid, n] of [...byCat.entries()].sort((a, b) => b[1] - a[1])) {
    const label = cid === "__uncategorized__" ? "(uncategorized)" : (catNameById.get(cid) ?? cid);
    console.log(`  ${label.padEnd(28)} ${String(n).padStart(4)}  ${pct(n, all.length)}`);
    for (const sample of samplesByCat.get(cid) ?? []) {
      console.log(`    • ${sample.slice(0, 80)}`);
    }
  }

  const { data: monthly, error: mErr } = await sb
    .from("monthly_category_totals")
    .select("month, category_id, total_cents")
    .order("month", { ascending: true });
  if (mErr) {
    console.log(`\nmonthly_category_totals query failed: ${mErr.message}`);
  } else {
    const months = new Set<string>();
    for (const r of monthly ?? []) months.add(r.month);
    console.log(`\nmonthly_category_totals: ${monthly?.length ?? 0} rows across ${months.size} months`);
    console.log(`  months: ${[...months].sort().join(", ")}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
