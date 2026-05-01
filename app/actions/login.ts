"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerEnv } from "@/lib/env";
import { SESSION_COOKIE, makeSessionToken } from "@/lib/session";

export async function login(formData: FormData): Promise<void> {
  const env = getServerEnv();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/import") || "/import";

  if (password !== env.APP_PASSWORD) {
    redirect(`/login?error=invalid&next=${encodeURIComponent(next)}`);
  }

  const token = await makeSessionToken(env.APP_SESSION_SECRET);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });

  redirect(next);
}

export async function logout(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  redirect("/login");
}
