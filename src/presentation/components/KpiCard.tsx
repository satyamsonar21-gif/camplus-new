import type { ReactNode } from "react";

export type KpiTone = "default" | "accent" | "warning" | "danger";

const TONE_CLASSES: Record<
  KpiTone,
  {
    readonly card: string;
    readonly bar: string;
    readonly dot: string;
    readonly iconWrap: string;
  }
> = {
  default: {
    card: "border-slate-200/90 bg-white",
    bar: "bg-slate-300",
    dot: "bg-slate-500",
    iconWrap: "border-slate-200 bg-slate-50 text-slate-600",
  },
  accent: {
    card: "border-indigo-200/90 bg-gradient-to-br from-white to-indigo-50/50",
    bar: "bg-indigo-600",
    dot: "bg-indigo-600",
    iconWrap: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  warning: {
    card: "border-amber-200/90 bg-gradient-to-br from-white to-amber-50/50",
    bar: "bg-amber-500",
    dot: "bg-amber-600",
    iconWrap: "border-amber-200 bg-amber-50 text-amber-700",
  },
  danger: {
    card: "border-rose-200/90 bg-gradient-to-br from-white to-rose-50/50",
    bar: "bg-rose-600",
    dot: "bg-rose-600",
    iconWrap: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

export interface KpiCardProps {
  readonly label: string;
  readonly value: string | number;
  readonly subtitle?: string;
  readonly tone?: KpiTone;
  readonly badge?: ReactNode;
  readonly icon?: ReactNode;
  readonly staggerIndex?: number;
}

export function KpiCard({
  label,
  value,
  subtitle,
  tone = "default",
  badge,
  icon,
  staggerIndex,
}: KpiCardProps) {
  const styles = TONE_CLASSES[tone];
  const delayMs =
    typeof staggerIndex === "number" ? Math.min(staggerIndex, 6) * 45 : 0;

  return (
    <section
      aria-label={label}
      style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
      className={`cp-stagger-item relative overflow-hidden rounded-xl border p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${styles.card}`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-1 ${styles.bar}`}
      />
      <div className="flex items-start justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${styles.dot}`}
          />
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            {label}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {badge}
          {icon ? (
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${styles.iconWrap}`}
            >
              {icon}
            </span>
          ) : null}
        </div>
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      {subtitle ? (
        <p className="mt-1 text-xs text-slate-600">{subtitle}</p>
      ) : null}
    </section>
  );
}
