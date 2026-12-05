"use client";

import type { ReactNode } from "react";

export type AlertVariant = "info" | "success" | "warning" | "error";

const VARIANT_CLASSES: Record<
  AlertVariant,
  { readonly container: string; readonly badge: string }
> = {
  info: {
    container: "border-indigo-200 bg-indigo-50/90 text-indigo-950",
    badge: "bg-indigo-700 text-white",
  },
  success: {
    container: "border-emerald-200 bg-emerald-50/90 text-emerald-950",
    badge: "bg-emerald-700 text-white",
  },
  warning: {
    container: "border-amber-300 bg-amber-50/90 text-amber-950",
    badge: "bg-amber-700 text-white",
  },
  error: {
    container: "border-rose-200 bg-rose-50/95 text-rose-950",
    badge: "bg-rose-700 text-white",
  },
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
  const styles = VARIANT_CLASSES[variant];
  const glyph =
    variant === "success"
      ? "✓"
      : variant === "error"
        ? "!"
        : variant === "warning"
          ? "!"
          : "i";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`cp-fade-in rounded-xl border px-4 py-3 text-sm shadow-2xs ${styles.container} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span
            aria-hidden="true"
            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${styles.badge}`}
          >
            {glyph}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            {title ? <p className="font-semibold">{title}</p> : null}
            <p className="break-words">{message}</p>
            {action ? <div className="pt-1.5">{action}</div> : null}
          </div>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium opacity-80 transition-colors hover:bg-black/5 hover:opacity-100"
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
