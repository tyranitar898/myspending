"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/server";

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

const CreateInput = z.object({
  id: z.string().regex(SLUG_RE, "lowercase letters, digits, dashes only"),
  label: z.string().min(1),
  color: z.string().optional().nullable(),
  sortOrder: z.number().int().optional(),
});

const UpdateInput = z.object({
  id: z.string().min(1),
  label: z.string().min(1).optional(),
  color: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

export async function createCategory(formData: FormData) {
  const parsed = CreateInput.safeParse({
    id: String(formData.get("id") ?? "").trim(),
    label: String(formData.get("label") ?? "").trim(),
    color: (formData.get("color") as string) || null,
    sortOrder: Number(formData.get("sortOrder") ?? 100),
  });
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const sb = createServiceClient();
  const { error } = await sb.from("categories").insert({
    id: parsed.data.id,
    label: parsed.data.label,
    color: parsed.data.color,
    sort_order: parsed.data.sortOrder ?? 100,
  });
  if (error) return { ok: false as const, message: error.message };

  revalidatePath("/settings/categories");
  revalidatePath("/records");
  return { ok: true as const };
}

export async function updateCategory(formData: FormData) {
  const parsed = UpdateInput.safeParse({
    id: String(formData.get("id") ?? ""),
    label: String(formData.get("label") ?? "").trim() || undefined,
    color: (formData.get("color") as string) || null,
    sortOrder: Number(formData.get("sortOrder") ?? 0) || undefined,
  });
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const sb = createServiceClient();
  const patch: Record<string, unknown> = {};
  if (parsed.data.label !== undefined) patch.label = parsed.data.label;
  if (parsed.data.color !== undefined) patch.color = parsed.data.color;
  if (parsed.data.sortOrder !== undefined) patch.sort_order = parsed.data.sortOrder;

  const { error } = await sb.from("categories").update(patch).eq("id", parsed.data.id);
  if (error) return { ok: false as const, message: error.message };

  revalidatePath("/settings/categories");
  revalidatePath("/records");
  return { ok: true as const };
}

export async function archiveCategory(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return { ok: false as const, message: "Missing id" };

  const sb = createServiceClient();
  const { error } = await sb
    .from("categories")
    .update({ is_archived: true })
    .eq("id", id);
  if (error) return { ok: false as const, message: error.message };

  revalidatePath("/settings/categories");
  revalidatePath("/records");
  return { ok: true as const };
}

export async function unarchiveCategory(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return { ok: false as const, message: "Missing id" };

  const sb = createServiceClient();
  const { error } = await sb
    .from("categories")
    .update({ is_archived: false })
    .eq("id", id);
  if (error) return { ok: false as const, message: error.message };

  revalidatePath("/settings/categories");
  revalidatePath("/records");
  return { ok: true as const };
}

// Void-returning wrappers for use as direct <form action={...}> handlers
// in RSC contexts where we don't need to surface the result client-side.

export async function updateCategoryForm(formData: FormData): Promise<void> {
  await updateCategory(formData);
}

export async function archiveCategoryForm(formData: FormData): Promise<void> {
  await archiveCategory(formData);
}

export async function unarchiveCategoryForm(formData: FormData): Promise<void> {
  await unarchiveCategory(formData);
}
