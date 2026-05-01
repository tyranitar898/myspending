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
import { Button } from "@/components/ui/button";

type Props = {
  categories: { id: string; label: string }[];
};

const ALL = "__all__";

export function FiltersBar({ categories }: Props) {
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
            <SelectValue>
              {(value: string) =>
                value === ALL
                  ? "All"
                  : categories.find((c) => c.id === value)?.label ?? value
              }
            </SelectValue>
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
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={minConfidencePct}
          onChange={(e) => {
            const n = Number(e.target.value);
            update({ minConfidence: n === 0 ? null : (n / 100).toString() });
          }}
          className="h-9 w-[160px] cursor-pointer"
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
