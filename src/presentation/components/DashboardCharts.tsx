"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { usePostLoginActive } from "./PostLoginReveal";

export interface DonutSliceItem {
  readonly key: string;
  readonly label: string;
  readonly count: number | null;
  readonly suppressed?: boolean;
  readonly color: string;
}

export interface DonutChartCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly centerLabel?: string;
  readonly totalCount?: number | null;
  readonly kThreshold?: number;
  readonly items: readonly DonutSliceItem[];
}

const DEFAULT_DONUT_COLORS = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#7c3aed",
  "#ea580c",
  "#0d9488",
  "#e11d48",
];

export function DonutChartCard({
  title,
  subtitle,
  centerLabel = "Total",
  totalCount,
  kThreshold,
  items,
}: DonutChartCardProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const postLoginDelay = usePostLoginActive() ? 0.38 : 0;

  const visibleSlices = items.filter(
    (item) => !item.suppressed && typeof item.count === "number" && item.count > 0
  );
  const suppressedSlices = items.filter((item) => item.suppressed);
  const visibleSum = visibleSlices.reduce((sum, s) => sum + (s.count ?? 0), 0);

  const displayCenterValue =
    totalCount === null
      ? `k<${kThreshold ?? 5}`
      : typeof totalCount === "number"
        ? String(totalCount)
        : String(visibleSum);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const renderedArcs = visibleSlices.reduce<
    Array<{
      readonly key: string;
      readonly label: string;
      readonly value: number;
      readonly pct: number;
      readonly color: string;
      readonly strokeLength: number;
      readonly dasharray: string;
      readonly dashoffset: number;
      readonly endOffset: number;
    }>
  >((acc, slice, idx) => {
    const value = slice.count ?? 0;
    const ratio = visibleSum > 0 ? value / visibleSum : 0;
    const strokeLength = ratio * circumference;
    const prevOffset = acc[acc.length - 1]?.endOffset ?? 0;
    acc.push({
      key: slice.key,
      label: slice.label,
      value,
      pct: Math.round(ratio * 100),
      color:
        slice.color ||
        DEFAULT_DONUT_COLORS[idx % DEFAULT_DONUT_COLORS.length] ||
        "#2563eb",
      strokeLength,
      dasharray: `${strokeLength} ${circumference}`,
      dashoffset: -prevOffset,
      endOffset: prevOffset + strokeLength,
    });
    return acc;
  }, []);

  const activeSlice = renderedArcs.find((a) => a.key === hoveredKey);

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        {kThreshold && suppressedSlices.length > 0 ? (
          <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
            Privacy k={kThreshold}
          </span>
        ) : null}
      </div>

      {visibleSum === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-slate-200 bg-white">
            <span className="font-display text-sm font-bold text-slate-700">
              {displayCenterValue}
            </span>
          </div>
          <p className="mt-3 text-xs font-semibold text-slate-700">
            {suppressedSlices.length > 0
              ? `Small cohorts protected (< ${kThreshold ?? 5} records)`
              : "No complaints recorded in this view yet"}
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 140 140"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label={title}
            >
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="16"
              />
              {renderedArcs.map((arc, idx) => (
                <motion.circle
                  key={arc.key}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={hoveredKey === arc.key ? "19" : "16"}
                  strokeDasharray={arc.dasharray}
                  initial={
                    prefersReducedMotion
                      ? false
                      : {
                          strokeDashoffset: arc.dashoffset + arc.strokeLength,
                          opacity: 0.15,
                        }
                  }
                  animate={{ strokeDashoffset: arc.dashoffset, opacity: 1 }}
                  transition={{
                    duration: 0.7,
                    delay: postLoginDelay + idx * 0.04,
                    ease: "easeOut",
                  }}
                  className="cursor-pointer transition-[stroke-width] duration-150"
                  onMouseEnter={() => setHoveredKey(arc.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  <title>{`${arc.label}: ${arc.value} (${arc.pct}%)`}</title>
                </motion.circle>
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
              <span className="font-display text-xl font-bold text-slate-900">
                {activeSlice ? activeSlice.value : displayCenterValue}
              </span>
              <span className="max-w-[76px] truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {activeSlice ? `${activeSlice.pct}%` : centerLabel}
              </span>
            </div>
          </div>

          <ul className="w-full min-w-0 flex-1 space-y-2 text-xs">
            {items.map((item, idx) => {
              const color =
                item.color ||
                DEFAULT_DONUT_COLORS[idx % DEFAULT_DONUT_COLORS.length];
              const pct =
                !item.suppressed &&
                typeof item.count === "number" &&
                visibleSum > 0
                  ? Math.round((item.count / visibleSum) * 100)
                  : null;

              return (
                <li
                  key={item.key}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-slate-50"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: color }}
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                    />
                    <span className="truncate font-medium text-slate-700">
                      {item.label}
                    </span>
                  </span>
                  {item.suppressed || item.count === null ? (
                    <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      &lt; {kThreshold ?? 5}
                    </span>
                  ) : (
                    <span className="shrink-0 font-semibold text-slate-900">
                      {item.count}
                      {pct !== null ? (
                        <span className="ml-1 font-normal text-slate-400">
                          ({pct}%)
                        </span>
                      ) : null}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export interface TrendMonthPoint {
  readonly monthKey: string;
  readonly monthLabel: string;
  readonly submittedCount: number | null;
  readonly resolvedCount: number | null;
  readonly submittedSuppressed?: boolean;
  readonly resolvedSuppressed?: boolean;
}

export interface TrendLineChartCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly kThreshold?: number;
  readonly points: readonly TrendMonthPoint[];
}

export function TrendLineChartCard({
  title,
  subtitle = "Submitted vs. Resolved over last 6 months",
  kThreshold,
  points,
}: TrendLineChartCardProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const postLoginDelay = usePostLoginActive() ? 0.38 : 0;

  const numericValues = points.flatMap((p) => [
    p.submittedCount ?? 0,
    p.resolvedCount ?? 0,
  ]);
  const hasSuppressed = points.some(
    (p) => p.submittedSuppressed || p.resolvedSuppressed
  );
  const maxVal = Math.max(4, ...numericValues);

  const svgWidth = 480;
  const svgHeight = 200;
  const padLeft = 34;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const coords = points.map((p, i) => {
    const x =
      points.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (i / (points.length - 1)) * plotW;
    const subVal = p.submittedCount ?? 0;
    const resVal = p.resolvedCount ?? 0;
    const ySub = padTop + plotH - (subVal / maxVal) * plotH;
    const yRes = padTop + plotH - (resVal / maxVal) * plotH;
    return { ...p, x, ySub, yRes };
  });

  const subPath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x},${c.ySub}`)
    .join(" ");
  const resPath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x},${c.yRes}`)
    .join(" ");
  const hovered = hoveredIdx !== null ? coords[hoveredIdx] : null;

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Submitted
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Resolved
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-48 w-full"
          role="img"
          aria-label={title}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((step) => {
            const y = padTop + plotH - step * plotH;
            const labelVal = Math.round(step * maxVal);
            return (
              <g key={step}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={step === 0 ? undefined : "3 3"}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {coords.length > 1 ? (
            <>
              <motion.path
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                d={subPath}
                initial={prefersReducedMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: 0.75,
                  delay: postLoginDelay,
                  ease: "easeOut",
                }}
              />
              <motion.path
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                d={resPath}
                initial={prefersReducedMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: 0.75,
                  delay: postLoginDelay + 0.08,
                  ease: "easeOut",
                }}
              />
            </>
          ) : null}

          {coords.map((c, idx) => (
            <g
              key={c.monthKey}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={c.x - 18}
                y={padTop}
                width={36}
                height={plotH}
                fill="transparent"
              />
              <motion.circle
                cx={c.x}
                cy={c.ySub}
                r={hoveredIdx === idx ? 5 : 3.5}
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1.5"
                initial={
                  prefersReducedMotion ? false : { opacity: 0, scale: 0.5 }
                }
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                  duration: 0.24,
                  delay: postLoginDelay + 0.56 + idx * 0.04,
                  ease: "easeOut",
                }}
              >
                <title>
                  {`${c.monthLabel} Submitted: ${
                    c.submittedCount === null
                      ? `Suppressed (< ${kThreshold ?? 5})`
                      : c.submittedCount
                  }`}
                </title>
              </motion.circle>
              <motion.circle
                cx={c.x}
                cy={c.yRes}
                r={hoveredIdx === idx ? 5 : 3.5}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="1.5"
                initial={
                  prefersReducedMotion ? false : { opacity: 0, scale: 0.5 }
                }
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                  duration: 0.24,
                  delay: postLoginDelay + 0.62 + idx * 0.04,
                  ease: "easeOut",
                }}
              >
                <title>
                  {`${c.monthLabel} Resolved: ${
                    c.resolvedCount === null
                      ? `Suppressed (< ${kThreshold ?? 5})`
                      : c.resolvedCount
                  }`}
                </title>
              </motion.circle>
              <text
                x={c.x}
                y={svgHeight - 8}
                textAnchor="middle"
                className="fill-slate-500 text-[11px] font-medium"
              >
                {c.monthLabel}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
        {hovered ? (
          <span>
            <strong>{hovered.monthLabel}:</strong>{" "}
            Submitted{" "}
            <strong>
              {hovered.submittedCount === null
                ? `Suppressed (< ${kThreshold ?? 5})`
                : hovered.submittedCount}
            </strong>{" "}
            &middot; Resolved{" "}
            <strong>
              {hovered.resolvedCount === null
                ? `Suppressed (< ${kThreshold ?? 5})`
                : hovered.resolvedCount}
            </strong>
          </span>
        ) : (
          <span>Hover or tap any month marker for exact monthly totals.</span>
        )}
        {hasSuppressed && kThreshold ? (
          <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
            Months with 1&ndash;{kThreshold - 1} cases suppressed under privacy policy
          </span>
        ) : null}
      </div>
    </section>
  );
}
