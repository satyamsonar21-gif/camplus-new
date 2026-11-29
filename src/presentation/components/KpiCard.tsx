import type { ReactNode } from "react";

export type KpiTone = "default" | "accent" | "warning" | "danger";

const TONE_BORDER: Record<KpiTone, string> = {
  default: "border-slate-200 bg-white",
  accent: "border-sky-200 bg-sky-50/40",
  warning: "border-amber-200 bg-amber-50/40",
  danger: "border-rose-200 bg-rose-50/40",
};

export interface KpiCardProps {
  readonly label: string;
  readonly value: string | number;
  readonly subtitle?: string;
  readonly tone?: KpiTone;
  readonly badge?: ReactNode;
}

export function KpiCard({
  label,
  value,
  subtitle,
  tone = "default",
  badge,
}: KpiCardProps) {
  return (
    <section
      aria-label={label}
      className={`rounded-xl border p-4 shadow-xs ${TONE_BORDER[tone]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          {label}
        </p>
        {badge}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      {subtitle ? (
        <p className="mt-1 text-xs text-slate-600">{subtitle}</p>
      ) : null}
    </section>
  );
}
