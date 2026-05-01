"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type ChartCategory = {
  id: string;
  label: string;
  color: string;
};

export type ChartRow = {
  month: string; // "Jan 2025"
} & Record<string, number | string>;

type Props = {
  rows: ChartRow[];
  categories: ChartCategory[];
  mode: "lines" | "stacked" | "small";
};

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  if (Array.isArray(v) && typeof v[0] === "number") return v[0];
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function TrendChart({ rows, categories, mode }: Props) {
  if (rows.length === 0 || categories.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No data in the selected range.
      </p>
    );
  }

  if (mode === "small") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <div key={c.id} className="rounded-lg border p-3">
            <div className="mb-1 text-sm font-medium">{c.label}</div>
            <ResponsiveContainer width="100%" height={120}>
              <LineChart data={rows} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `$${v}`} width={40} />
                <Tooltip formatter={(v) => usd(toNumber(v))} />
                <Line
                  type="monotone"
                  dataKey={c.id}
                  stroke={c.color}
                  dot={false}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ))}
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={360}>
      {mode === "stacked" ? (
        <AreaChart data={rows} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" />
          <YAxis tickFormatter={(v) => `$${v}`} />
          <Tooltip formatter={(v) => usd(toNumber(v))} />
          <Legend />
          {categories.map((c) => (
            <Area
              key={c.id}
              type="monotone"
              dataKey={c.id}
              name={c.label}
              stackId="1"
              stroke={c.color}
              fill={c.color}
              fillOpacity={0.6}
            />
          ))}
        </AreaChart>
      ) : (
        <LineChart data={rows} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" />
          <YAxis tickFormatter={(v) => `$${v}`} />
          <Tooltip formatter={(v) => usd(toNumber(v))} />
          <Legend />
          {categories.map((c) => (
            <Line
              key={c.id}
              type="monotone"
              dataKey={c.id}
              name={c.label}
              stroke={c.color}
              dot={false}
              strokeWidth={2}
            />
          ))}
        </LineChart>
      )}
    </ResponsiveContainer>
  );
}
