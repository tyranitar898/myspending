"use client";

import { useCallback, useState, useTransition } from "react";
import { useDropzone } from "react-dropzone";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { uploadStatement } from "@/app/actions/upload-statement";

export function UploadDropzone() {
  const [pending, startTransition] = useTransition();
  const [filename, setFilename] = useState<string | null>(null);

  const onDrop = useCallback((accepted: File[]) => {
    const file = accepted[0];
    if (!file) return;
    setFilename(file.name);

    const formData = new FormData();
    formData.append("file", file);

    startTransition(async () => {
      const result = await uploadStatement(formData);
      if (!result.ok) {
        toast.error(messageForError(result.error), { description: result.message });
        setFilename(null);
        return;
      }
      toast.success(
        `Imported ${result.txnCount} transactions (${result.period.from} → ${result.period.to})`,
        {
          description:
            result.status === "partial"
              ? "Some sections were sparse — review before trusting totals."
              : undefined,
        },
      );
      setFilename(null);
    });
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    multiple: false,
    disabled: pending,
  });

  return (
    <div
      {...getRootProps()}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-10 text-center transition-colors",
        isDragActive ? "border-primary bg-primary/5" : "border-muted-foreground/30",
        pending && "pointer-events-none opacity-60",
      )}
    >
      <input {...getInputProps()} />
      <p className="text-sm">
        {pending && filename
          ? `Parsing ${filename}…`
          : isDragActive
            ? "Drop the PDF here"
            : "Drag a Chase statement PDF here, or click to browse"}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-4"
        disabled={pending}
      >
        {pending ? "Working…" : "Choose file"}
      </Button>
    </div>
  );
}

function messageForError(error: "duplicate" | "parse_failed" | "invalid_input"): string {
  switch (error) {
    case "duplicate":
      return "Duplicate statement";
    case "parse_failed":
      return "Couldn't parse the statement";
    case "invalid_input":
      return "Invalid file";
  }
}
