"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { formatCents } from "@/lib/money";

type Total = {
  id: string;
  label: string;
  color: string;
  cents: number;
  momPct: number | null;
};

type Props = {
  totals: Total[];
  hidden: Set<string>;
};

export function CategoryTotalsPanel({ totals, hidden }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const sp = new URLSearchParams(params.toString());
    if (next.size === 0) sp.delete("hidden");
    else sp.set("hidden", [...next].join(","));
    startTransition(() => router.replace(`/trends?${sp.toString()}`));
  };

  return (
    <div className="flex flex-col gap-2">
      {totals.map((t) => {
        const isHidden = hidden.has(t.id);
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => toggle(t.id)}
            aria-pressed={!isHidden}
            title={isHidden ? "Show on chart" : "Hide from chart"}
            className={
              "flex items-center justify-between gap-2 rounded-md border p-2 text-left transition-opacity hover:bg-muted/50 " +
              (isHidden ? "opacity-40" : "")
            }
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-3 w-3 rounded-sm shrink-0"
                style={{
                  backgroundColor: isHidden ? "transparent" : t.color,
                  border: isHidden ? `1px solid ${t.color}` : "none",
                }}
              />
              <span className="truncate text-sm">{t.label}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-nums text-sm font-medium">
                {formatCents(t.cents)}
              </span>
              <MomBadge pct={t.momPct} />
            </div>
          </button>
        );
      })}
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
