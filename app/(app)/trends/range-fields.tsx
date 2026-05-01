"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { Granularity } from "./granularity-toggle";

type Props = {
  from: string;
  to: string;
  granularity: Granularity;
};

export function RangeFields({ from, to, granularity }: Props) {
  const router = useRouter();
  const params = useSearchParams();

  const update = (name: "from" | "to", value: string) => {
    const sp = new URLSearchParams(params.toString());
    if (value) {
      // For monthly the input emits "YYYY-MM"; we store first-of-month.
      // For weekly the input emits "YYYY-MM-DD"; the page snaps to Monday.
      sp.set(name, granularity === "week" ? value : `${value}-01`);
    } else {
      sp.delete(name);
    }
    router.replace(`/trends?${sp.toString()}`);
  };

  const inputType = granularity === "week" ? "date" : "month";
  const fromValue = granularity === "week" ? from : from.slice(0, 7);
  const toValue = granularity === "week" ? to : to.slice(0, 7);

  return (
    <>
      <Field
        label="From"
        name="from"
        type={inputType}
        defaultValue={fromValue}
        onChange={(v) => update("from", v)}
      />
      <Field
        label="To"
        name="to"
        type={inputType}
        defaultValue={toValue}
        onChange={(v) => update("to", v)}
      />
    </>
  );
}

function Field({
  label,
  name,
  type,
  defaultValue,
  onChange,
}: {
  label: string;
  name: string;
  type: string;
  defaultValue: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input
        // Re-mount the input when granularity flips so defaultValue takes effect.
        key={`${name}-${type}-${defaultValue}`}
        name={name}
        type={type}
        defaultValue={defaultValue}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-md border bg-transparent px-2 text-sm"
      />
    </label>
  );
}
