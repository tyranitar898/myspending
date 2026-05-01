import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createServiceClient } from "@/lib/supabase/server";
import {
  monthLabel,
  monthStart,
  previousMonth,
  weekLabel,
  weekStart,
  nextWeek,
  previousWeek,
} from "@/lib/date";
import { ChartToggle } from "./chart-toggle";
import { TrendChart, type ChartCategory, type ChartRow } from "./trend-chart";
import { CategoryTotalsPanel } from "./category-totals-panel";
import { RangeFields } from "./range-fields";
import { PersistTrendsParams } from "./persist-params";
import { GranularityToggle, type Granularity } from "./granularity-toggle";

type SearchParams = Promise<{
  from?: string;
  to?: string;
  mode?: string;
  granularity?: string;
  hidden?: string;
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

  const granularity: Granularity = params.granularity === "week" ? "week" : "month";

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const bucketStart = granularity === "week" ? weekStart : monthStart;
  const previousBucket = granularity === "week" ? previousWeek : previousMonth;
  const bucketLabel = granularity === "week" ? weekLabel : monthLabel;

  const defaultTo = bucketStart(todayIso);
  let from = params.from ? bucketStart(params.from) : null;
  const to = params.to ? bucketStart(params.to) : defaultTo;
  if (!from) {
    if (granularity === "week") {
      // Default to last 12 weeks.
      let cursor = defaultTo;
      for (let i = 0; i < 11; i++) cursor = previousWeek(cursor);
      from = cursor;
    } else {
      // Default to last 6 months ending current month.
      const six = new Date(today);
      six.setMonth(six.getMonth() - 5);
      from = `${six.getFullYear()}-${String(six.getMonth() + 1).padStart(2, "0")}-01`;
    }
  }

  const mode: "lines" | "stacked" | "small" =
    params.mode === "stacked" || params.mode === "small" ? params.mode : "lines";

  const hidden = new Set(
    (params.hidden ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

  const view = granularity === "week" ? "weekly_category_totals" : "monthly_category_totals";
  const bucketCol = granularity === "week" ? "week" : "month";

  const [catRes, totalsRes] = await Promise.all([
    sb
      .from("categories")
      .select("id, label, color, sort_order")
      .eq("is_archived", false)
      .order("sort_order"),
    sb
      .from(view)
      .select(`${bucketCol}, category_id, total_cents`)
      .gte(bucketCol, from)
      .lte(bucketCol, to)
      .order(bucketCol),
  ]);

  const categories: ChartCategory[] = (catRes.data ?? []).map((c, i) => ({
    id: c.id,
    label: c.label,
    color: c.color || DEFAULT_PALETTE[i % DEFAULT_PALETTE.length],
  }));

  const buckets = enumerateBuckets(from, to, granularity);

  const byBucket = new Map<string, ChartRow>();
  for (const b of buckets) {
    const row: ChartRow = { month: bucketLabel(b) };
    for (const c of categories) row[c.id] = 0;
    byBucket.set(b, row);
  }

  type TotalRow = { category_id: string; total_cents: number | string } & Record<string, unknown>;
  const totalsRows = (totalsRes.data ?? []) as TotalRow[];
  for (const t of totalsRows) {
    const bucketIso = String(t[bucketCol]).slice(0, 10);
    const row = byBucket.get(bucketIso);
    if (!row) continue;
    row[t.category_id] = Number(t.total_cents) / 100;
  }

  const rows: ChartRow[] = buckets.map((b) => byBucket.get(b)!);

  // Last bucket vs prior — MoM for monthly, WoW for weekly.
  const lastBucket = buckets[buckets.length - 1];
  const priorBucket = previousBucket(lastBucket);
  const totals = categories.map((c) => {
    const totalCents = totalsRows
      .filter((t) => t.category_id === c.id)
      .reduce((acc, t) => acc + Number(t.total_cents), 0);

    const lastCents = totalsRows
      .filter((t) => t.category_id === c.id && String(t[bucketCol]).slice(0, 10) === lastBucket)
      .reduce((acc, t) => acc + Number(t.total_cents), 0);
    const priorCents = totalsRows
      .filter((t) => t.category_id === c.id && String(t[bucketCol]).slice(0, 10) === priorBucket)
      .reduce((acc, t) => acc + Number(t.total_cents), 0);

    const deltaPct =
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
      momPct: deltaPct,
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <PersistTrendsParams />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Trends</CardTitle>
          <div className="flex items-center gap-2">
            <GranularityToggle granularity={granularity} />
            <ChartToggle mode={mode} />
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <RangeFields from={from} to={to} granularity={granularity} />
            <p className="text-xs text-muted-foreground">
              {granularity === "week"
                ? "Range is inclusive, weekly buckets (Mon–Sun). Defaults to the last 12 weeks."
                : "Range is inclusive, monthly granularity. Defaults to the last 6 months."}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
            <TrendChart
              rows={rows}
              categories={categories.filter((c) => !hidden.has(c.id))}
              mode={mode}
            />
            <CategoryTotalsPanel totals={totals} hidden={hidden} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function enumerateBuckets(
  fromIso: string,
  toIso: string,
  granularity: Granularity,
): string[] {
  if (granularity === "week") {
    const out: string[] = [];
    let cursor = fromIso;
    while (cursor <= toIso) {
      out.push(cursor);
      cursor = nextWeek(cursor);
    }
    return out;
  }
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
