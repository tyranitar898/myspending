"use client";

import { useRouter, useSearchParams } from "next/navigation";

export function RangeFields({ from, to }: { from: string; to: string }) {
  const router = useRouter();
  const params = useSearchParams();

  const update = (name: "from" | "to", value: string) => {
    const sp = new URLSearchParams(params.toString());
    if (value) {
      sp.set(name, `${value}-01`);
    } else {
      sp.delete(name);
    }
    router.replace(`/trends?${sp.toString()}`);
  };

  return (
    <>
      <Field
        label="From"
        name="from"
        defaultValue={from.slice(0, 7)}
        onChange={(v) => update("from", v)}
      />
      <Field
        label="To"
        name="to"
        defaultValue={to.slice(0, 7)}
        onChange={(v) => update("to", v)}
      />
    </>
  );
}

function Field({
  label,
  name,
  defaultValue,
  onChange,
}: {
  label: string;
  name: string;
  defaultValue: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input
        name={name}
        type="month"
        defaultValue={defaultValue}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-md border bg-transparent px-2 text-sm"
      />
    </label>
  );
}
