"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// Keep the Trends filter state alive across nav. The Trends page reads
// `from`/`to`/`mode`/`granularity` from the URL; the nav link goes to a bare
// `/trends`, which loses them. We mirror those params to localStorage on
// every change, and restore them whenever the URL is bare and storage has
// data.
//
// This effect is keyed on `params` (NOT just on mount) because Next's App
// Router cache preserves the /trends segment when you nav away and back —
// the component does not re-mount, so a one-shot mount effect would never
// fire on the second visit. Reacting to `params` changes catches that
// case, since the router DOES update the search params.

const STORAGE_KEY = "myspending:trends-params";
const KEYS = ["from", "to", "mode", "granularity", "hidden"] as const;

export function PersistTrendsParams() {
  const router = useRouter();
  const params = useSearchParams();
  // After we trigger a restore, the very next params change is from us.
  // Skip writing it back to storage to avoid a redundant pass.
  const justRestored = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const present: Record<string, string> = {};
    for (const k of KEYS) {
      const v = params.get(k);
      if (v) present[k] = v;
    }
    const hasAny = Object.keys(present).length > 0;

    if (!hasAny) {
      // Bare URL — try to restore from storage.
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      let saved: Record<string, string>;
      try { saved = JSON.parse(raw); } catch { return; }
      const sp = new URLSearchParams();
      let any = false;
      for (const k of KEYS) {
        if (saved[k]) {
          sp.set(k, saved[k]);
          any = true;
        }
      }
      if (!any) return;
      justRestored.current = true;
      router.replace(`/trends?${sp.toString()}`);
      return;
    }

    if (justRestored.current) {
      justRestored.current = false;
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(present));
  }, [params, router]);

  return null;
}
