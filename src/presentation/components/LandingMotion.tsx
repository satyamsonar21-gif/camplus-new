"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import { getRoleTheme } from "../theme/role-theme";
import { FolderCheckIcon, LockIcon, ShieldCheckIcon } from "./Icons";

interface PreviewStage {
  readonly status: string;
  readonly tone: string;
  readonly roleOwner: string;
  readonly slaLabel: string;
  readonly note: string;
  readonly handlersOnly?: boolean;
}

const PREVIEW_STAGES: readonly PreviewStage[] = [
  {
    status: "Submitted",
    tone: "bg-sky-500/20 text-sky-100 border-sky-400/30",
    roleOwner: "Student Complainant",
    slaLabel: "Clock Initialized",
    note: "Idempotent tracking reference generated and evidence magic-bytes verified.",
  },
  {
    status: "Assigned",
    tone: "bg-indigo-500/25 text-indigo-100 border-indigo-400/30",
    roleOwner: "Department HOD",
    slaLabel: "Department Routed",
    note: "Routed by Department HOD to an active Departmental Faculty handler.",
  },
  {
    status: "In progress",
    tone: "bg-amber-500/20 text-amber-100 border-amber-400/30",
    roleOwner: "Assigned Faculty",
    slaLabel: "Investigation Active",
    note: "Handler investigates findings; confidential internal notes remain server-redacted.",
    handlersOnly: true,
  },
  {
    status: "Resolved",
    tone: "bg-emerald-500/20 text-emerald-100 border-emerald-400/30",
    roleOwner: "Student Verification",
    slaLabel: "Dispute Window Open",
    note: "Public resolution summary published for complainant review before permanent lock.",
  },
  {
    status: "Closed",
    tone: "bg-slate-500/30 text-slate-100 border-slate-400/30",
    roleOwner: "HOD / Director",
    slaLabel: "Permanently Locked",
    note: "Immutable final archive written to audit history with linked recurrence support.",
  },
];

export function HeroLifecyclePreview() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PREVIEW_STAGES.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, paused]);

  const activeStage = PREVIEW_STAGES[activeIndex] ?? PREVIEW_STAGES[0]!;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 28, delay: 0.08 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="cp-dark-mesh relative overflow-hidden rounded-3xl border border-indigo-950/80 bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-900 p-6 text-white shadow-2xl sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-200">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-300"
            />
            Interactive Lifecycle Preview
          </span>
          <p className="mt-2 font-mono text-xs text-indigo-200">
            CMP-YEAR-SAMPLE &middot; Lab &amp; Infrastructure
          </p>
        </div>
        <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-right backdrop-blur-xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-200">
            {activeStage.roleOwner}
          </p>
          <p className="text-xs font-bold text-white">{activeStage.slaLabel}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-white">
          9-State Governed Case Lifecycle
        </h2>
        <span className="text-[11px] text-indigo-200">Click stage to inspect</span>
      </div>

      <ol className="mt-3.5 space-y-2">
        {PREVIEW_STAGES.map((stage, idx) => {
          const selected = idx === activeIndex;
          return (
            <li key={stage.status}>
              <button
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setPaused(true);
                }}
                aria-pressed={selected}
                className={`relative flex w-full items-start gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                  selected
                    ? "border-white/30 bg-white/12 shadow-sm"
                    : "border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/8"
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold transition-colors ${
                    selected
                      ? "bg-teal-400 text-slate-950"
                      : "bg-white/15 text-white"
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stage.tone}`}
                    >
                      {stage.status}
                    </span>
                    {stage.handlersOnly ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-200">
                        <LockIcon className="h-3 w-3" />
                        Handlers only
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-indigo-200/80">
                        {stage.roleOwner}
                      </span>
                    )}
                  </div>
                  <AnimatePresence initial={false} mode="wait">
                    {selected ? (
                      <motion.p
                        key={`${stage.status}-note`}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 2 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="mt-1.5 text-xs leading-relaxed text-indigo-100/95"
                      >
                        {stage.note}
                      </motion.p>
                    ) : null}
                  </AnimatePresence>
                </div>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3.5 text-[11px] text-indigo-200">
        <span className="inline-flex items-center gap-1.5">
          <FolderCheckIcon className="h-3.5 w-3.5 text-teal-300" />
          Private verified evidence
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheckIcon className="h-3.5 w-3.5 text-indigo-300" />
          Illustrative workflow sample
        </span>
      </div>
    </motion.div>
  );
}

export function LandingFeatureCard({
  step,
  title,
  description,
  icon,
  index,
}: {
  readonly step: string;
  readonly title: string;
  readonly description: string;
  readonly icon: ReactNode;
  readonly index: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
      transition={{
        type: "spring",
        stiffness: 340,
        damping: 28,
        delay: Math.min(index, 4) * 0.05,
      }}
      className="cp-card-elevated relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 transition-colors hover:border-indigo-200 hover:shadow-lg"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-800 ring-1 ring-indigo-100">
            {icon}
          </span>
          <span className="font-mono text-xs font-bold text-slate-400">
            STEP {step}
          </span>
        </div>
        <h3 className="font-display mt-4 text-base font-bold text-slate-900">
          {title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {description}
        </p>
      </div>
    </motion.article>
  );
}

export function LandingWorkspaceCard({
  role,
  badge,
  description,
  primaryAction,
  spanClass,
  icon,
  index,
}: {
  readonly role: CampusRole;
  readonly badge: string;
  readonly description: string;
  readonly primaryAction: string;
  readonly spanClass: string;
  readonly icon: ReactNode;
  readonly index: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const theme = getRoleTheme(role);

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
      transition={{
        type: "spring",
        stiffness: 340,
        damping: 28,
        delay: Math.min(index, 5) * 0.05,
      }}
      className={`cp-card-elevated flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/75 p-6 transition-colors hover:bg-white hover:shadow-lg ${theme.workspaceCardBorder} ${spanClass}`}
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <span
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs ${theme.workspaceIconBg}`}
          >
            {icon}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${theme.workspaceBadge}`}
          >
            {badge}
          </span>
        </div>
        <h3 className="font-display mt-4 text-lg font-bold text-slate-900">
          {role}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {description}
        </p>
      </div>
      <p className="mt-5 border-t border-slate-200/80 pt-3 text-xs font-semibold text-slate-800">
        Primary Action: {primaryAction}
      </p>
    </motion.article>
  );
}

export function LandingSecurityCard({
  title,
  detail,
  icon,
  index,
}: {
  readonly title: string;
  readonly detail: string;
  readonly icon: ReactNode;
  readonly index: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
      transition={{
        type: "spring",
        stiffness: 340,
        damping: 28,
        delay: Math.min(index, 4) * 0.05,
      }}
      className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-xs transition-colors hover:border-white/25 hover:bg-white/8"
    >
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-teal-300">
        {icon}
      </span>
      <h3 className="font-display mt-3.5 text-sm font-bold text-white">
        {title}
      </h3>
      <p className="mt-1.5 text-xs leading-relaxed text-indigo-100/80">
        {detail}
      </p>
    </motion.article>
  );
}
