"use client";

import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUploadProgress } from "../upload-progress";

export function UploadDropzone() {
  const { status, startUpload } = useUploadProgress();
  const pending = status.state === "uploading";

  const onDrop = useCallback(
    (accepted: File[]) => {
      const file = accepted[0];
      if (!file) return;
      startUpload(file);
    },
    [startUpload],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    multiple: false,
    disabled: pending,
  });

  const filename = pending ? status.filename : null;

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
