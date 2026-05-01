"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateTransactionCategory } from "@/app/actions/update-transaction-category";

type Props = {
  transactionId: string;
  currentCategoryId: string | null;
  categories: { id: string; label: string }[];
};

export function CategoryCell({
  transactionId,
  currentCategoryId,
  categories,
}: Props) {
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState<string>(currentCategoryId ?? "");

  const onChange = (next: string | null) => {
    if (!next) return;
    setValue(next);
    startTransition(async () => {
      const result = await updateTransactionCategory({
        transactionId,
        categoryId: next,
      });
      if (!result.ok) {
        toast.error("Couldn't update category", { description: result.message });
        setValue(currentCategoryId ?? "");
        return;
      }
      toast.success(
        result.cascadedCount > 0
          ? `Updated and reclassified ${result.cascadedCount} other rows`
          : "Updated",
      );
    });
  };

  return (
    <Select value={value} onValueChange={onChange} disabled={pending}>
      <SelectTrigger size="sm" className="w-[180px]">
        <SelectValue placeholder="—" />
      </SelectTrigger>
      <SelectContent>
        {categories.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
