import { Badge } from "@/components/ui/badge";
import { formatCents } from "@/lib/money";

type Props = {
  totals: { id: string; label: string; color: string; cents: number; momPct: number | null }[];
};

export function CategoryTotalsPanel({ totals }: Props) {
  return (
    <div className="flex flex-col gap-2">
      {totals.map((t) => (
        <div
          key={t.id}
          className="flex items-center justify-between gap-2 rounded-md border p-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-3 w-3 rounded-sm shrink-0"
              style={{ backgroundColor: t.color }}
            />
            <span className="truncate text-sm">{t.label}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="tabular-nums text-sm font-medium">
              {formatCents(t.cents)}
            </span>
            <MomBadge pct={t.momPct} />
          </div>
        </div>
      ))}
    </div>
  );
}

function MomBadge({ pct }: { pct: number | null }) {
  if (pct == null) return <Badge variant="outline">—</Badge>;
  const rounded = Math.round(pct);
  const variant = rounded === 0 ? "outline" : rounded > 0 ? "destructive" : "default";
  const sign = rounded > 0 ? "+" : "";
  return <Badge variant={variant}>{`${sign}${rounded}%`}</Badge>;
}
