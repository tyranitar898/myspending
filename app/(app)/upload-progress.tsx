"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { uploadStatement } from "@/app/actions/upload-statement";

// The provider lives at the (app) layout level so the in-flight promise
// survives client-side navigation — the user can leave /import for /trends
// while a 90-txn statement is still being classified, and the upload keeps
// going. The banner below renders on every (app) page while pending.

type Status =
  | { state: "idle" }
  | { state: "uploading"; filename: string }
  | { state: "done"; filename: string }
  | { state: "error"; filename: string; message: string };

type UploadCtx = {
  status: Status;
  startUpload: (file: File) => void;
};

const Ctx = createContext<UploadCtx | null>(null);

export function useUploadProgress() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useUploadProgress must be used within UploadProgressProvider");
  return v;
}

export function UploadProgressProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  // Guard against double-fire (StrictMode / quick re-clicks).
  const inFlight = useRef(false);
  const router = useRouter();

  const startUpload = useCallback((file: File) => {
    if (inFlight.current) {
      toast.error("Another upload is in progress — wait for it to finish.");
      return;
    }
    inFlight.current = true;
    setStatus({ state: "uploading", filename: file.name });

    const formData = new FormData();
    formData.append("file", file);

    // Fire-and-await; the promise is held by this provider, which is
    // mounted at the (app) layout level and does NOT unmount when the
    // user navigates between /import, /records, /trends.
    (async () => {
      try {
        const result = await uploadStatement(formData);
        if (!result.ok) {
          setStatus({ state: "error", filename: file.name, message: result.message });
          toast.error(`Upload failed: ${file.name}`, { description: result.message });
        } else {
          setStatus({ state: "done", filename: file.name });
          toast.success(
            `Imported ${result.txnCount} transactions (${result.period.from} → ${result.period.to})`,
            {
              description:
                result.status === "partial"
                  ? "Some sections were sparse — review before trusting totals."
                  : undefined,
            },
          );
          // Pull fresh data into whatever page the user is currently on.
          router.refresh();
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : "Unknown error";
        setStatus({ state: "error", filename: file.name, message });
        toast.error(`Upload failed: ${file.name}`, { description: message });
      } finally {
        inFlight.current = false;
      }
    })();
  }, [router]);

  return (
    <Ctx.Provider value={{ status, startUpload }}>
      {children}
      <UploadBanner status={status} />
    </Ctx.Provider>
  );
}

function UploadBanner({ status }: { status: Status }) {
  if (status.state !== "uploading") return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-6 py-3">
        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span>
              Uploading <span className="font-medium">{status.filename}</span>… parsing + classifying transactions, this can take 30–60s.
            </span>
            <span className="text-xs text-muted-foreground">
              Safe to navigate to other tabs.
            </span>
          </div>
          <div className="relative h-1 w-full overflow-hidden rounded bg-muted">
            <div className="absolute inset-y-0 w-1/3 animate-[upload-bar_1.4s_ease-in-out_infinite] rounded bg-primary" />
          </div>
        </div>
      </div>
      <style>{`
        @keyframes upload-bar {
          0%   { left: -33%; }
          100% { left: 100%; }
        }
      `}</style>
    </div>
  );
}
