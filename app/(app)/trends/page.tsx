import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createServiceClient } from "@/lib/supabase/server";
import { monthLabel, monthStart, previousMonth } from "@/lib/date";
import { ChartToggle } from "./chart-toggle";
import { TrendChart, type ChartCategory, type ChartRow } from "./trend-chart";
import { CategoryTotalsPanel } from "./category-totals-panel";
import { RangeFields } from "./range-fields";

type SearchParams = Promise<{
  from?: string;
  to?: string;
  mode?: string;
}>;

const DEFAULT_PALETTE = [
  "#2563eb", "#dc2626", "#16a34a", "#ca8a04",
  "#9333ea", "#0891b2", "#db2777", "#65a30d",
  "#ea580c", "#475569", "#4338ca",
];

export default async function TrendsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const sb = createServiceClient();

  // Default: last 6 months ending current month.
  const today = new Date();
  const defaultTo = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
  let from = params.from ? monthStart(params.from) : null;
  let to = params.to ? monthStart(params.to) : defaultTo;
  if (!from) {
    const six = new Date(today);
    six.setMonth(six.getMonth() - 5);
    from = `${six.getFullYear()}-${String(six.getMonth() + 1).padStart(2, "0")}-01`;
  }

  const mode: "lines" | "stacked" | "small" =
    params.mode === "stacked" || params.mode === "small" ? params.mode : "lines";

  const [catRes, totalsRes] = await Promise.all([
    sb
      .from("categories")
      .select("id, label, color, sort_order")
      .eq("is_archived", false)
      .order("sort_order"),
    sb
      .from("monthly_category_totals")
      .select("month, category_id, total_cents")
      .gte("month", from)
      .lte("month", to)
      .order("month"),
  ]);

  const categories: ChartCategory[] = (catRes.data ?? []).map((c, i) => ({
    id: c.id,
    label: c.label,
    color: c.color || DEFAULT_PALETTE[i % DEFAULT_PALETTE.length],
  }));

  // Build month list from..to inclusive
  const months = enumerateMonths(from, to);

  // Initialize rows with $0 for every category.
  const byMonth = new Map<string, ChartRow>();
  for (const m of months) {
    const row: ChartRow = { month: monthLabel(m) };
    for (const c of categories) row[c.id] = 0;
    byMonth.set(m, row);
  }

  for (const t of totalsRes.data ?? []) {
    const monthIso = String(t.month).slice(0, 10); // safety
    const row = byMonth.get(monthIso);
    if (!row) continue;
    row[t.category_id] = Number(t.total_cents) / 100;
  }

  const rows: ChartRow[] = months.map((m) => byMonth.get(m)!);

  // Per-category totals + MoM (last month in range vs the one before).
  const lastMonth = months[months.length - 1];
  const priorMonth = previousMonth(lastMonth);
  const totals = categories.map((c) => {
    const totalCents = (totalsRes.data ?? [])
      .filter((t) => t.category_id === c.id)
      .reduce((acc, t) => acc + Number(t.total_cents), 0);

    const lastCents = (totalsRes.data ?? [])
      .filter((t) => t.category_id === c.id && String(t.month).slice(0, 10) === lastMonth)
      .reduce((acc, t) => acc + Number(t.total_cents), 0);
    const priorCents = (totalsRes.data ?? [])
      .filter((t) => t.category_id === c.id && String(t.month).slice(0, 10) === priorMonth)
      .reduce((acc, t) => acc + Number(t.total_cents), 0);

    const momPct =
      priorCents === 0
        ? lastCents === 0
          ? 0
          : null
        : ((lastCents - priorCents) / priorCents) * 100;

    return {
      id: c.id,
      label: c.label,
      color: c.color,
      cents: totalCents,
      momPct,
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Trends</CardTitle>
          <ChartToggle mode={mode} />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <RangeFields from={from} to={to} />
            <p className="text-xs text-muted-foreground">
              Range is inclusive, monthly granularity. Defaults to the last 6 months.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
            <TrendChart rows={rows} categories={categories} mode={mode} />
            <CategoryTotalsPanel totals={totals} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function enumerateMonths(fromIso: string, toIso: string): string[] {
  const months: string[] = [];
  const [fy, fm] = fromIso.split("-").map(Number);
  const [ty, tm] = toIso.split("-").map(Number);
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    months.push(`${y}-${String(m).padStart(2, "0")}-01`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return months;
}
