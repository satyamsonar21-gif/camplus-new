"use client";

import type { ReactNode } from "react";
import NumberFlow from "@number-flow/react";
import { motion, useReducedMotion } from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import { DURATIONS, EDITORIAL_EASE } from "../motion/tokens";
import { getRoleTheme } from "../theme/role-theme";
import { usePostLoginActive } from "./PostLoginReveal";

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
    card: "border-slate-200/90 bg-white/95 hover:border-slate-300",
    bar: "bg-slate-300",
    dot: "bg-slate-500",
    iconWrap: "border-slate-200 bg-slate-50 text-slate-600",
  },
  accent: {
    card: "border-indigo-200/90 bg-gradient-to-br from-white to-indigo-50/55 hover:border-indigo-300",
    bar: "bg-indigo-600",
    dot: "bg-indigo-600",
    iconWrap: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  warning: {
    card: "border-amber-200/90 bg-gradient-to-br from-white to-amber-50/55 hover:border-amber-300",
    bar: "bg-amber-500",
    dot: "bg-amber-600",
    iconWrap: "border-amber-200 bg-amber-50 text-amber-700",
  },
  danger: {
    card: "border-rose-200/90 bg-gradient-to-br from-white to-rose-50/55 hover:border-rose-300",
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
  readonly roleAccent?: CampusRole;
  readonly badge?: ReactNode;
  readonly icon?: ReactNode;
  readonly staggerIndex?: number;
}

export function KpiCard({
  label,
  value,
  subtitle,
  tone = "default",
  roleAccent,
  badge,
  icon,
  staggerIndex,
}: KpiCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const postLoginDelay = usePostLoginActive() ? 0.18 : 0;
  const isNumeric = typeof value === "number" && Number.isFinite(value);

  const delaySec =
    typeof staggerIndex === "number" ? Math.min(staggerIndex, 6) * 0.04 : 0;

  const roleTheme = roleAccent ? getRoleTheme(roleAccent) : null;
  const baseStyles = TONE_CLASSES[tone];
  const cardClass =
    tone === "accent" && roleTheme ? roleTheme.kpiAccentCard : baseStyles.card;
  const barClass =
    tone === "accent" && roleTheme ? roleTheme.kpiAccentBar : baseStyles.bar;
  const dotClass =
    tone === "accent" && roleTheme ? roleTheme.kpiAccentDot : baseStyles.dot;
  const iconClass =
    tone === "accent" && roleTheme ? roleTheme.kpiAccentIcon : baseStyles.iconWrap;

  return (
    <motion.section
      aria-label={label}
      initial={prefersReducedMotion ? false : { opacity: 0.9, scale: 0.992 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={prefersReducedMotion ? undefined : { y: -1 }}
      transition={{
        duration: DURATIONS.ui,
        ease: EDITORIAL_EASE,
        delay: postLoginDelay + delaySec,
      }}
      className={`cp-card-elevated relative overflow-hidden rounded-2xl border p-4 transition-colors duration-200 hover:shadow-lg ${cardClass}`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-1 ${barClass}`}
      />
      <div className="flex items-start justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${dotClass}`}
          />
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            {label}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {badge}
          {icon ? (
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${iconClass}`}
            >
              {icon}
            </span>
          ) : null}
        </div>
      </div>
      <p className="font-display mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
        {isNumeric ? (
          <NumberFlow
            value={value}
            respectMotionPreference
            className="tabular-nums"
          />
        ) : (
          value
        )}
      </p>
      {subtitle ? (
        <p className="mt-1 text-xs text-slate-600">{subtitle}</p>
      ) : null}
    </motion.section>
  );
}
