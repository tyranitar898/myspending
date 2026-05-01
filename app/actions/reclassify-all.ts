"use server";

import { revalidatePath } from "next/cache";
import { reclassifyAll as runReclassify } from "@/classify";

export async function reclassifyAllAction(): Promise<{ ok: true; updated: number }> {
  const result = await runReclassify();
  revalidatePath("/records");
  revalidatePath("/trends");
  return { ok: true, updated: result.updated };
}
