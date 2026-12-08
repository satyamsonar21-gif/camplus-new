"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { ComplaintStatus } from "@/shared/domain";
import { DURATIONS, EDITORIAL_EASE } from "../motion/tokens";
import { AlertTriangleIcon, ArrowRightIcon, CheckIcon, ClockIcon, LockIcon } from "./Icons";

const CANONICAL_STAGES: readonly {
  readonly status: ComplaintStatus;
  readonly label: string;
  readonly hint: string;
}[] = [
  { status: "Submitted", label: "Submitted", hint: "Ref & SLA created" },
  { status: "Under review", label: "Under review", hint: "Dept triage" },
  { status: "Assigned", label: "Assigned", hint: "Handler owned" },
  { status: "In progress", label: "In progress", hint: "Investigation" },
  { status: "Resolved", label: "Resolved", hint: "Dispute review" },
  { status: "Closed", label: "Closed", hint: "Immutable archive" },
];

const BRANCH_STATUSES: readonly {
  readonly status: ComplaintStatus;
  readonly label: string;
  readonly activeTone: string;
  readonly visitedTone: string;
}[] = [
  {
    status: "Awaiting information",
    label: "Awaiting info (SLA paused)",
    activeTone: "border-amber-300 bg-amber-50 text-amber-950 ring-2 ring-amber-200",
    visitedTone: "border-amber-200 bg-amber-50/60 text-amber-900",
  },
  {
    status: "Forwarded",
    label: "Cross-dept forwarded",
    activeTone: "border-violet-300 bg-violet-50 text-violet-950 ring-2 ring-violet-200",
    visitedTone: "border-violet-200 bg-violet-50/60 text-violet-900",
  },
  {
    status: "Escalated",
    label: "Escalated",
    activeTone: "border-rose-300 bg-rose-50 text-rose-950 ring-2 ring-rose-200",
    visitedTone: "border-rose-200 bg-rose-50/60 text-rose-900",
  },
];

export interface LifecycleStepperProps {
  readonly status: ComplaintStatus;
  readonly escalationLevel?: number | null;
  readonly timelineStatuses?: readonly (ComplaintStatus | null)[];
  readonly wasReopened?: boolean;
  readonly isOverdue?: boolean;
}

function getMainStageIndex(
  status: ComplaintStatus,
  timelineStatuses: readonly (ComplaintStatus | null)[]
): number {
  const direct = CANONICAL_STAGES.findIndex((s) => s.status === status);
  if (direct >= 0) return direct;

  let highest = 1; // Branch states occur after submission & initial triage
  for (const st of timelineStatuses) {
    if (!st) continue;
    const idx = CANONICAL_STAGES.findIndex((s) => s.status === st);
    if (idx > highest && idx < CANONICAL_STAGES.length - 1) {
      highest = idx;
    }
  }
  return status === "Awaiting information" || status === "Escalated"
    ? Math.max(highest, 3)
    : highest;
}

export function LifecycleStepper({
  status,
  escalationLevel,
  timelineStatuses = [],
  wasReopened = false,
  isOverdue = false,
}: LifecycleStepperProps) {
  const trackGradId = useId();
  const prefersReducedMotion = useReducedMotion();
  const activeIdx = getMainStageIndex(status, timelineStatuses);
  const progressRatio = activeIdx / (CANONICAL_STAGES.length - 1);
  const isBranchCurrent =
    status === "Awaiting information" ||
    status === "Forwarded" ||
    status === "Escalated";

  const activeBranches = BRANCH_STATUSES.filter(
    (b) => b.status === status || timelineStatuses.includes(b.status)
  );

  return (
    <nav
      aria-label="Complaint lifecycle progression"
      className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Workflow Progression
        </span>

        {activeBranches.length > 0 || wasReopened || isOverdue || status === "Closed" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {wasReopened ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-950">
                <ClockIcon className="h-3 w-3 shrink-0" />
                <span>Reopened via Pre-Closure Dispute</span>
              </span>
            ) : null}
            {isOverdue ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-950">
                <AlertTriangleIcon className="h-3 w-3 shrink-0" />
                <span>SLA Overdue</span>
              </span>
            ) : null}
            {activeBranches.map((branch) => {
              const isCurrent = branch.status === status;
              return (
                <span
                  key={branch.status}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    isCurrent ? branch.activeTone : branch.visitedTone
                  }`}
                >
                  {branch.status === "Escalated" ? (
                    <AlertTriangleIcon className="h-3 w-3 shrink-0" />
                  ) : branch.status === "Forwarded" ? (
                    <ArrowRightIcon className="h-3 w-3 shrink-0" />
                  ) : (
                    <ClockIcon className="h-3 w-3 shrink-0" />
                  )}
                  <span>
                    {branch.label}
                    {branch.status === "Escalated" && escalationLevel
                      ? ` · L${escalationLevel}`
                      : ""}
                  </span>
                </span>
              );
            })}
            {status === "Closed" ? (
              <motion.span
                initial={prefersReducedMotion ? false : { scale: 1.06, opacity: 0.85 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: DURATIONS.seal, ease: EDITORIAL_EASE }}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-900"
              >
                <LockIcon className="h-3 w-3 shrink-0" />
                <span>Closed · Immutable Archive</span>
              </motion.span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Desktop horizontal stepper */}
      <div className="relative hidden md:block">
        <div
          aria-hidden="true"
          className="absolute left-5 right-5 top-4 h-0.5 rounded-full bg-slate-200"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 100 4"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-5 right-5 top-[15px] h-1 w-[calc(100%-2.5rem)] overflow-visible"
        >
          <defs>
            <linearGradient id={trackGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#4338ca" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <motion.line
            x1="0"
            y1="2"
            x2="100"
            y2="2"
            stroke={`url(#${trackGradId})`}
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={prefersReducedMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: progressRatio }}
            transition={{ duration: DURATIONS.draw, ease: EDITORIAL_EASE }}
          />
        </svg>

        <ol className="relative grid grid-cols-6 gap-2">
          {CANONICAL_STAGES.map((stage, idx) => {
            const isCompleted =
              idx < activeIdx || (status === "Closed" && idx === CANONICAL_STAGES.length - 1);
            const isCurrent = !isBranchCurrent && idx === activeIdx && status !== "Closed";
            const isActiveHighlight = isCurrent || (isBranchCurrent && idx === activeIdx);

            return (
              <li
                key={stage.status}
                aria-current={idx === activeIdx ? "step" : undefined}
                className="flex flex-col items-center text-center"
              >
                <div className="relative flex h-8 w-8 items-center justify-center">
                  {isActiveHighlight && !prefersReducedMotion ? (
                    <motion.span
                      aria-hidden="true"
                      animate={{ scale: [1, 1.35, 1], opacity: [0.55, 0, 0.55] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-0 rounded-full bg-indigo-400/40"
                    />
                  ) : null}
                  <span
                    className={`relative z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                      isCompleted
                        ? "border-indigo-800 bg-indigo-800 text-white shadow-2xs"
                        : isActiveHighlight
                          ? "border-indigo-700 bg-white text-indigo-900 ring-4 ring-indigo-100 shadow-xs"
                          : "border-slate-300 bg-white text-slate-400"
                    }`}
                  >
                    {isCompleted ? (
                      stage.status === "Closed" ? (
                        <LockIcon className="h-3.5 w-3.5" />
                      ) : (
                        <CheckIcon className="h-3.5 w-3.5" />
                      )
                    ) : (
                      idx + 1
                    )}
                  </span>
                </div>
                <span
                  className={`mt-2 text-xs font-semibold ${
                    isCompleted || isActiveHighlight
                      ? "text-slate-900"
                      : "text-slate-500"
                  }`}
                >
                  {stage.label}
                </span>
                <span className="mt-0.5 text-[10px] text-slate-500">
                  {stage.status === "Closed" && status === "Closed"
                    ? "Final & Locked"
                    : isActiveHighlight
                      ? "Current Stage"
                      : isCompleted
                        ? "Completed"
                        : stage.hint}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Compact mobile vertical stepper */}
      <ol className="space-y-2 md:hidden">
        {CANONICAL_STAGES.map((stage, idx) => {
          const isCompleted =
            idx < activeIdx || (status === "Closed" && idx === CANONICAL_STAGES.length - 1);
          const isCurrent = idx === activeIdx && status !== "Closed";

          return (
            <li
              key={stage.status}
              aria-current={idx === activeIdx ? "step" : undefined}
              className="flex items-center gap-3"
            >
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                  isCompleted
                    ? "border-indigo-800 bg-indigo-800 text-white"
                    : isCurrent
                      ? "border-indigo-700 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-200"
                      : "border-slate-300 bg-white text-slate-400"
                }`}
              >
                {isCompleted ? <CheckIcon className="h-3 w-3" /> : idx + 1}
              </span>
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                <span
                  className={`truncate text-xs font-semibold ${
                    isCompleted || isCurrent ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  {stage.label}
                </span>
                <span className="text-[11px] text-slate-500">{stage.hint}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
