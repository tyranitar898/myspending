"use client";

import { useTransition, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createCategory } from "@/app/actions/categories";

export function NewCategoryForm() {
  const [pending, startTransition] = useTransition();
  const [id, setId] = useState("");
  const [label, setLabel] = useState("");
  const [color, setColor] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const onSubmit = (formData: FormData) => {
    startTransition(async () => {
      const result = await createCategory(formData);
      if (!result.ok) {
        toast.error("Couldn't create category", { description: result.message });
        return;
      }
      toast.success(`Added "${label}"`);
      setId("");
      setLabel("");
      setColor("");
      setSortOrder("");
    });
  };

  return (
    <form action={onSubmit} className="flex flex-wrap items-end gap-3">
      <Field label="Slug">
        <input
          name="id"
          required
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="e.g. coffee"
          className="h-9 w-[140px] rounded-md border bg-transparent px-2 text-sm"
        />
      </Field>
      <Field label="Label">
        <input
          name="label"
          required
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. Coffee"
          className="h-9 w-[180px] rounded-md border bg-transparent px-2 text-sm"
        />
      </Field>
      <Field label="Color">
        <input
          name="color"
          type="color"
          value={color || "#888888"}
          onChange={(e) => setColor(e.target.value)}
          className="h-9 w-[56px] rounded-md border bg-transparent px-1"
        />
      </Field>
      <Field label="Sort">
        <input
          name="sortOrder"
          type="number"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          placeholder="100"
          className="h-9 w-[80px] rounded-md border bg-transparent px-2 text-sm"
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add category"}
      </Button>
    </form>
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
