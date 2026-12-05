"use client";

import { useId, useState, type DragEvent } from "react";
import { formatBytes } from "../formatting";
import { AlertBanner, extractSafeApiError } from "./AlertBanner";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_FILES_PER_COMPLAINT = 3;

export interface UploadedAttachmentItem {
  readonly attachmentId: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly byteSize: number;
}

export interface AttachmentUploaderProps {
  readonly complaintId: string;
  readonly existingCount?: number;
  readonly disabled?: boolean;
  readonly onUploaded?: (item: UploadedAttachmentItem) => void;
}

interface UploadItemState {
  readonly localId: string;
  readonly filename: string;
  readonly byteSize: number;
  readonly status: "uploading" | "verifying" | "verified" | "error";
  readonly error?: string;
}

export function AttachmentUploader({
  complaintId,
  existingCount = 0,
  disabled = false,
  onUploaded,
}: AttachmentUploaderProps) {
  const inputId = useId();
  const [items, setItems] = useState<readonly UploadItemState[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const verifiedCount =
    existingCount + items.filter((item) => item.status === "verified").length;
  const remainingSlots = Math.max(0, MAX_FILES_PER_COMPLAINT - verifiedCount);
  const isInteractive = !disabled && !busy && remainingSlots > 0;

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setValidationError(null);

    const chosen = Array.from(fileList);
    if (chosen.length > remainingSlots) {
      setValidationError(
        `Maximum ${MAX_FILES_PER_COMPLAINT} attachments are allowed per complaint (${remainingSlots} slot(s) remaining).`
      );
      return;
    }

    for (const file of chosen) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setValidationError(
          `File "${file.name}" is not supported. Allowed types: JPEG, PNG, PDF.`
        );
        return;
      }
      if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
        setValidationError(
          `File "${file.name}" exceeds the 5 MiB limit or is empty.`
        );
        return;
      }
    }

    setBusy(true);
    try {
      for (const file of chosen) {
        const localId = `${file.name}-${Date.now()}-${Math.random()}`;
        setItems((prev) => [
          ...prev,
          {
            localId,
            filename: file.name,
            byteSize: file.size,
            status: "uploading",
          },
        ]);

        try {
          const intentRes = await fetch(
            `/api/complaints/${complaintId}/attachments/intent`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                originalFilename: file.name,
                declaredMimeType: file.type,
                byteSize: file.size,
              }),
            }
          );

          const intentPayload = await intentRes.json().catch(() => null);
          if (!intentRes.ok || !intentPayload) {
            throw new Error(
              extractSafeApiError(intentPayload, "Failed to initiate upload.")
            );
          }

          const { attachmentId, signedUploadUrl } = intentPayload as {
            attachmentId: string;
            signedUploadUrl: string;
          };

          const uploadRes = await fetch(signedUploadUrl, {
            method: "PUT",
            headers: { "Content-Type": file.type },
            body: file,
          });
          if (!uploadRes.ok) {
            throw new Error("Storage upload failed. Please retry.");
          }

          setItems((prev) =>
            prev.map((it) =>
              it.localId === localId ? { ...it, status: "verifying" } : it
            )
          );

          const verifyRes = await fetch(
            `/api/complaints/${complaintId}/attachments/${attachmentId}/verify`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({}),
            }
          );

          const verifyPayload = await verifyRes.json().catch(() => null);
          if (!verifyRes.ok) {
            throw new Error(
              extractSafeApiError(verifyPayload, "File verification failed.")
            );
          }

          setItems((prev) =>
            prev.map((it) =>
              it.localId === localId ? { ...it, status: "verified" } : it
            )
          );
          onUploaded?.({
            attachmentId,
            filename: file.name,
            mimeType: file.type,
            byteSize: file.size,
          });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Unable to upload file.";
          setItems((prev) =>
            prev.map((it) =>
              it.localId === localId ? { ...it, status: "error", error: msg } : it
            )
          );
        }
      }
    } finally {
      setBusy(false);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (isInteractive && !dragActive) {
      setDragActive(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (dragActive) {
      setDragActive(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    if (isInteractive) {
      void handleFilesSelected(event.dataTransfer.files);
    }
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`space-y-3 rounded-xl border-2 border-dashed p-4 transition-all duration-200 ${
        dragActive
          ? "scale-[1.01] border-indigo-600 bg-indigo-50/60 shadow-sm"
          : "border-slate-300 bg-slate-50/70 hover:border-indigo-300"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-sm font-semibold text-slate-900"
        >
          Supporting Evidence (JPEG, PNG, PDF &mdash; max 5 MiB,{" "}
          {remainingSlots} remaining)
        </label>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-slate-700">
            JPEG / PNG / PDF
          </span>
          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-slate-700">
            Max 5 MiB each
          </span>
          <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-indigo-900">
            {remainingSlots} / {MAX_FILES_PER_COMPLAINT} slots open
          </span>
        </div>
      </div>

      <p className="text-xs text-slate-600">
        Drag and drop files into this zone or choose from your device. Files are
        validated server-side via binary signature inspection.
      </p>

      <input
        id={inputId}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
        disabled={!isInteractive}
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.currentTarget.value = "";
        }}
        className="block w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition-colors file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-900 hover:file:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
      />

      {validationError ? (
        <AlertBanner
          variant="error"
          message={validationError}
          onDismiss={() => setValidationError(null)}
        />
      ) : null}

      {items.length > 0 ? (
        <ul className="space-y-2 text-xs" aria-live="polite">
          {items.map((item) => {
            const progressWidth =
              item.status === "uploading"
                ? "w-1/2 bg-indigo-600"
                : item.status === "verifying"
                  ? "w-4/5 bg-amber-500"
                  : item.status === "verified"
                    ? "w-full bg-emerald-600"
                    : "w-full bg-rose-600";
            return (
              <li
                key={item.localId}
                className="cp-fade-in overflow-hidden rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">
                    {item.filename} ({formatBytes(item.byteSize)})
                  </span>
                  <span
                    className={
                      item.status === "verified"
                        ? "font-semibold text-emerald-700"
                        : item.status === "error"
                          ? "font-semibold text-rose-700"
                          : "font-semibold text-indigo-800"
                    }
                  >
                    {item.status === "uploading"
                      ? "Uploading..."
                      : item.status === "verifying"
                        ? "Verifying signature..."
                        : item.status === "verified"
                          ? "Verified"
                          : (item.error ?? "Failed")}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${progressWidth}`}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
