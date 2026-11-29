import type { ComplaintStatus } from "@/shared/domain";
import { getStatusLabel } from "../formatting";

const STATUS_STYLE_MAP: Record<ComplaintStatus, string> = {
  Submitted: "border-slate-300 bg-slate-100 text-slate-800",
  "Under review": "border-sky-200 bg-sky-50 text-sky-900",
  Assigned: "border-indigo-200 bg-indigo-50 text-indigo-900",
  "In progress": "border-blue-200 bg-blue-50 text-blue-900",
  "Awaiting information": "border-amber-300 bg-amber-50 text-amber-950",
  Forwarded: "border-violet-200 bg-violet-50 text-violet-900",
  Escalated: "border-rose-300 bg-rose-50 text-rose-900",
  Resolved: "border-emerald-200 bg-emerald-50 text-emerald-900",
  Closed: "border-zinc-300 bg-zinc-100 text-zinc-700",
};

const PRIORITY_STYLE_MAP: Record<string, string> = {
  Low: "border-slate-200 bg-slate-50 text-slate-700",
  Medium: "border-sky-200 bg-sky-50 text-sky-800",
  High: "border-amber-200 bg-amber-50 text-amber-900",
  Critical: "border-rose-300 bg-rose-100 text-rose-900",
};

export function StatusBadge({
  status,
  className = "",
}: {
  readonly status: ComplaintStatus;
  readonly className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLE_MAP[status]} ${className}`}
    >
      {getStatusLabel(status)}
    </span>
  );
}

export function PriorityBadge({
  priority,
  className = "",
}: {
  readonly priority: string;
  readonly className?: string;
}) {
  const style =
    PRIORITY_STYLE_MAP[priority] ??
    "border-slate-200 bg-slate-50 text-slate-800";
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style} ${className}`}
    >
      {priority}
    </span>
  );
}
