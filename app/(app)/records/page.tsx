import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createServiceClient } from "@/lib/supabase/server";
import { FiltersBar } from "./filters-bar";
import { RecordsTable, type RecordRow } from "./records-table";

type SearchParams = Promise<{
  category?: string;
  statement?: string;
  from?: string;
  to?: string;
  minConfidence?: string;
}>;

export default async function RecordsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const sb = createServiceClient();

  const [categoriesRes, statementsRes] = await Promise.all([
    sb
      .from("categories")
      .select("id, label, sort_order")
      .eq("is_archived", false)
      .order("sort_order"),
    sb
      .from("statements")
      .select("id, filename, period_from")
      .order("uploaded_at", { ascending: false }),
  ]);

  const categories = (categoriesRes.data ?? []).map((c) => ({
    id: c.id,
    label: c.label,
  }));
  const statements = statementsRes.data ?? [];

  let q = sb
    .from("transactions")
    .select(
      "id, posted_date, description_raw, description_normalized, amount_cents, category_id, classification_source, classification_confidence",
    )
    .order("posted_date", { ascending: false })
    .limit(1000);

  if (params.category) q = q.eq("category_id", params.category);
  if (params.statement) q = q.eq("statement_id", params.statement);
  if (params.from) q = q.gte("posted_date", params.from);
  if (params.to) q = q.lte("posted_date", params.to);
  if (params.minConfidence) {
    const min = Number(params.minConfidence);
    if (Number.isFinite(min) && min > 0) {
      q = q.gte("classification_confidence", min);
    }
  }

  const { data, error } = await q;
  const rows: RecordRow[] = (data ?? []) as RecordRow[];

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Records</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FiltersBar categories={categories} statements={statements} />
          {error ? (
            <p className="text-sm text-destructive">
              Failed to load: {error.message}
            </p>
          ) : (
            <RecordsTable rows={rows} categories={categories} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
