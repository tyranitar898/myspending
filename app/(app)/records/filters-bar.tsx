"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";

function firstNumber(v: number | readonly number[]): number {
  return Array.isArray(v) ? v[0] : (v as number);
}

type Props = {
  categories: { id: string; label: string }[];
  statements: { id: string; filename: string; period_from: string | null }[];
};

const ALL = "__all__";

export function FiltersBar({ categories, statements }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value == null || value === "" || value === ALL) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    startTransition(() => router.replace(`/records?${next.toString()}`));
  };

  const minConfidencePct = Number(params.get("minConfidence") ?? "0") * 100;

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Category">
        <Select
          value={params.get("category") ?? ALL}
          onValueChange={(v) => update({ category: v ?? null })}
        >
          <SelectTrigger size="sm" className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label="Statement">
        <Select
          value={params.get("statement") ?? ALL}
          onValueChange={(v) => update({ statement: v ?? null })}
        >
          <SelectTrigger size="sm" className="w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All</SelectItem>
            {statements.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.filename}
                {s.period_from ? ` (${s.period_from.slice(0, 7)})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label="From">
        <input
          type="date"
          defaultValue={params.get("from") ?? ""}
          onChange={(e) => update({ from: e.target.value || null })}
          className="h-9 rounded-md border bg-transparent px-2 text-sm"
        />
      </Field>

      <Field label="To">
        <input
          type="date"
          defaultValue={params.get("to") ?? ""}
          onChange={(e) => update({ to: e.target.value || null })}
          className="h-9 rounded-md border bg-transparent px-2 text-sm"
        />
      </Field>

      <Field label={`Min confidence: ${Math.round(minConfidencePct)}%`}>
        <Slider
          className="w-[160px]"
          value={[minConfidencePct]}
          min={0}
          max={100}
          step={5}
          onValueChange={(v) => {
            const n = firstNumber(v);
            update({ minConfidence: n === 0 ? null : (n / 100).toString() });
          }}
        />
      </Field>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => router.replace("/records")}
      >
        Reset
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
