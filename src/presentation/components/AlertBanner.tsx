"use client";

import type { ReactNode } from "react";

export type AlertVariant = "info" | "success" | "warning" | "error";

const VARIANT_CLASSES: Record<AlertVariant, string> = {
  info: "border-sky-200 bg-sky-50 text-sky-900",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-200 bg-amber-50 text-amber-950",
  error: "border-rose-200 bg-rose-50 text-rose-900",
};

export interface AlertBannerProps {
  readonly variant?: AlertVariant;
  readonly title?: string;
  readonly message: string;
  readonly onDismiss?: () => void;
  readonly action?: ReactNode;
  readonly className?: string;
}

export function AlertBanner({
  variant = "info",
  title,
  message,
  onDismiss,
  action,
  className = "",
}: AlertBannerProps) {
  const isError = variant === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`rounded-lg border px-4 py-3 text-sm ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          {title ? <p className="font-semibold">{title}</p> : null}
          <p className="break-words">{message}</p>
          {action ? <div className="pt-1">{action}</div> : null}
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="shrink-0 rounded px-2 py-1 text-xs font-medium opacity-80 hover:bg-black/5 hover:opacity-100"
          >
            Close
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function extractSafeApiError(
  payload: unknown,
  fallback = "Unable to complete your request. Please try again."
): string {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    payload.error &&
    typeof payload.error === "object" &&
    "message" in payload.error &&
    typeof (payload.error as { message: unknown }).message === "string"
  ) {
    const msg = (payload.error as { message: string }).message;
    const lower = msg.toLowerCase();
    if (
      lower.includes("postgres") ||
      lower.includes("select ") ||
      lower.includes("stack") ||
      lower.includes("relation ")
    ) {
      return fallback;
    }
    return msg;
  }
  return fallback;
}
