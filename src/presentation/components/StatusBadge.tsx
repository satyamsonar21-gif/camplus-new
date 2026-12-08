import type { CSSProperties } from "react";
import type { ComplaintStatus } from "@/shared/domain";
import { getFriendlyStatusLabel, getStatusLabel } from "../formatting";

const STATUS_STYLE_MAP: Record<
  ComplaintStatus,
  { readonly pill: string; readonly dot: string }
> = {
  Submitted: {
    pill: "border-slate-300 bg-slate-100 text-slate-800",
    dot: "bg-slate-500",
  },
  "Under review": {
    pill: "border-indigo-200 bg-indigo-50 text-indigo-900",
    dot: "bg-indigo-600",
  },
  Assigned: {
    pill: "border-blue-200 bg-blue-50 text-blue-900",
    dot: "bg-blue-600",
  },
  "In progress": {
    pill: "border-sky-200 bg-sky-50 text-sky-900",
    dot: "bg-sky-600",
  },
  "Awaiting information": {
    pill: "border-amber-300 bg-amber-50 text-amber-950",
    dot: "bg-amber-600",
  },
  Forwarded: {
    pill: "border-violet-200 bg-violet-50 text-violet-950",
    dot: "bg-violet-600",
  },
  Escalated: {
    pill: "border-rose-300 bg-rose-50 text-rose-900",
    dot: "bg-rose-600",
  },
  Resolved: {
    pill: "border-emerald-200 bg-emerald-50 text-emerald-900",
    dot: "bg-emerald-600",
  },
  Closed: {
    pill: "border-zinc-300 bg-zinc-100 text-zinc-800",
    dot: "bg-zinc-600",
  },
};

const PRIORITY_STYLE_MAP: Record<string, string> = {
  Low: "border-slate-200 bg-slate-50 text-slate-700",
  Medium: "border-indigo-200 bg-indigo-50 text-indigo-900",
  High: "border-amber-300 bg-amber-50 text-amber-950",
  Urgent: "border-rose-300 bg-rose-100 text-rose-950",
  Critical: "border-rose-300 bg-rose-100 text-rose-950",
};

export function StatusBadge({
  status,
  friendly = false,
  className = "",
  style,
}: {
  readonly status: ComplaintStatus;
  readonly friendly?: boolean;
  readonly className?: string;
  readonly style?: CSSProperties;
}) {
  const toneStyle = STATUS_STYLE_MAP[status];
  return (
    <span
      style={style}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors ${toneStyle.pill} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${toneStyle.dot}`}
      />
      <span>{friendly ? getFriendlyStatusLabel(status) : getStatusLabel(status)}</span>
    </span>
  );
}

export function PriorityBadge({
  priority,
  className = "",
  style,
}: {
  readonly priority: string;
  readonly className?: string;
  readonly style?: CSSProperties;
}) {
  const toneStyle =
    PRIORITY_STYLE_MAP[priority] ??
    "border-slate-200 bg-slate-50 text-slate-800";
  return (
    <span
      style={style}
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold transition-colors ${toneStyle} ${className}`}
    >
      {priority}
    </span>
  );
}
