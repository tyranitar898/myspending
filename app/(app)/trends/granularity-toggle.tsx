"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

const options = [
  { value: "month", label: "Monthly" },
  { value: "week", label: "Weekly" },
] as const;

export type Granularity = (typeof options)[number]["value"];

export function GranularityToggle({ granularity }: { granularity: Granularity }) {
  const router = useRouter();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const onChange = (next: Granularity) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("granularity", next);
    // Clear range when switching — month-level "from" / "to" don't translate
    // to weeks cleanly, and the page picks a sensible default per granularity.
    sp.delete("from");
    sp.delete("to");
    startTransition(() => router.replace(`/trends?${sp.toString()}`));
  };

  return (
    <div className="flex gap-1 rounded-lg border p-0.5">
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          variant={granularity === o.value ? "secondary" : "ghost"}
          size="sm"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}
