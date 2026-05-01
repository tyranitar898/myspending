"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

const modes = [
  { value: "lines", label: "Lines" },
  { value: "stacked", label: "Stacked" },
  { value: "small", label: "Small multiples" },
] as const;

type Mode = (typeof modes)[number]["value"];

export function ChartToggle({ mode }: { mode: Mode }) {
  const router = useRouter();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const onChange = (next: Mode) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("mode", next);
    startTransition(() => router.replace(`/trends?${sp.toString()}`));
  };

  return (
    <div className="flex gap-1 rounded-lg border p-0.5">
      {modes.map((m) => (
        <Button
          key={m.value}
          type="button"
          variant={mode === m.value ? "secondary" : "ghost"}
          size="sm"
          onClick={() => onChange(m.value)}
        >
          {m.label}
        </Button>
      ))}
    </div>
  );
}
