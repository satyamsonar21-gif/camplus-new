"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import { CRISP_SPRING, DURATIONS, EDITORIAL_EASE } from "../motion/tokens";
import { getRoleTheme } from "../theme/role-theme";
import {
  ArrowRightIcon,
  BarChartIcon,
  BuildingIcon,
  CheckCircleIcon,
  CheckIcon,
  FileTextIcon,
  FolderCheckIcon,
  GraduationCapIcon,
  LockIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "./Icons";

export function EditorialHeroHeadline({
  lines,
}: {
  readonly lines: readonly string[];
}) {
  return (
    <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
      {lines.map((line, index) => (
        <span key={line} className="block overflow-hidden pb-[0.04em]">
          <motion.span
            initial={{ y: "105%" }}
            animate={{ y: "0%" }}
            transition={{
              duration: DURATIONS.route,
              delay: index * 0.06,
              ease: EDITORIAL_EASE,
            }}
            className={`block ${index === lines.length - 1 ? "text-sky-200" : ""}`}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </h1>
  );
}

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

export function HeroDashboardPreview() {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - 0.75);

  return (
    <motion.div
      initial={false}
      whileHover={{ y: -2 }}
      transition={CRISP_SPRING}
      className="cp-page-enter relative mx-auto w-full max-w-lg"
    >
      <div className="rounded-3xl border border-blue-100 bg-white p-5 shadow-2xl shadow-blue-950/10 sm:p-6">
        {/* Card Top Greeting */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
              Live Workspace Preview · Illustrative
            </p>
            <h2 className="font-display mt-0.5 text-lg font-bold text-slate-900">
              Good Morning, Ananya!
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
            />
            Student Portal
          </span>
        </div>

        {/* 4 KPI Mini-Cards */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-500">Total</p>
            <p className="font-display mt-0.5 text-xl font-extrabold text-slate-900">
              24
            </p>
          </div>
          <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-3">
            <p className="text-[11px] font-medium text-blue-700">In Progress</p>
            <p className="font-display mt-0.5 text-xl font-extrabold text-blue-900">
              8
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3">
            <p className="text-[11px] font-medium text-emerald-700">Resolved</p>
            <p className="font-display mt-0.5 text-xl font-extrabold text-emerald-900">
              14
            </p>
          </div>
          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/70 p-3">
            <p className="text-[11px] font-medium text-rose-700">Overdue</p>
            <p className="font-display mt-0.5 text-xl font-extrabold text-rose-900">
              2
            </p>
          </div>
        </div>

        {/* Recent Activity + 75% Circular Ring */}
        <div className="mt-4 grid gap-3 sm:grid-cols-12">
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:col-span-7">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Recent Activity
            </p>
            <ul className="mt-2.5 space-y-2 text-xs">
              <li className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800">
                    Lab 302 Projector Sync
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    CMP-2026-104
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  In Progress
                </span>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800">
                    Hostel Wi-Fi Access Point
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    CMP-2026-101
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                  Assigned
                </span>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800">
                    Main Corridor Water Filter
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    CMP-2026-098
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Resolved
                </span>
              </li>
            </ul>
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-blue-100 bg-gradient-to-br from-[#f4f7fe] to-white p-3.5 text-center sm:col-span-5">
            <div className="relative inline-flex items-center justify-center">
              <svg className="h-20 w-20 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  fill="none"
                  stroke="#dbeafe"
                  strokeWidth="6"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="font-display absolute text-sm font-extrabold text-slate-900">
                75%
              </span>
            </div>
            <p className="mt-2 text-xs font-bold text-slate-900">
              Resolution Progress
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Verified SLA milestone tracking
            </p>
          </div>
        </div>
      </div>

      {/* Floating Assignment Status Pill */}
      <div className="mt-3 flex justify-end sm:-mt-4 sm:mr-4">
        <div className="inline-flex items-center gap-2 rounded-2xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-lg shadow-blue-950/10">
          <span
            aria-hidden="true"
            className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-blue-600 text-white"
          >
            <FolderCheckIcon className="h-3.5 w-3.5" />
          </span>
          <span>Assigned to Maintenance Dept.</span>
        </div>
      </div>
    </motion.div>
  );
}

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
      initial={prefersReducedMotion ? false : { opacity: 0.9, scale: 0.992 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: DURATIONS.ui, delay: 0.06, ease: EDITORIAL_EASE }}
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
      initial={prefersReducedMotion ? false : { opacity: 0.9, scale: 0.992 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
      transition={{
        duration: DURATIONS.ui,
        ease: EDITORIAL_EASE,
        delay: Math.min(index, 4) * 0.04,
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
      initial={prefersReducedMotion ? false : { opacity: 0.9, scale: 0.992 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
      transition={{
        duration: DURATIONS.ui,
        ease: EDITORIAL_EASE,
        delay: Math.min(index, 5) * 0.04,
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
      initial={prefersReducedMotion ? false : { opacity: 0.9, scale: 0.992 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
      transition={{
        duration: DURATIONS.ui,
        ease: EDITORIAL_EASE,
        delay: Math.min(index, 4) * 0.04,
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

export function HeroResolutionSparkline() {
  const gradId = useId();
  const prefersReducedMotion = useReducedMotion();

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 34"
      className="h-9 w-20 shrink-0"
      fill="none"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <motion.path
        d="M4 26 L18 22 L31 24 L46 14 L58 17 L74 6 L74 32 L4 32 Z"
        fill={`url(#${gradId})`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: DURATIONS.draw, ease: EDITORIAL_EASE }
        }
      />
      <motion.path
        d="M4 26 L18 22 L31 24 L46 14 L58 17 L74 6"
        stroke="#0284c7"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: DURATIONS.draw, ease: EDITORIAL_EASE }
        }
      />
      <motion.circle
        cx="74"
        cy="6"
        r="3.5"
        fill="#165b59"
        initial={{ opacity: 0, scale: 0.75 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : {
                duration: DURATIONS.seal,
                delay: DURATIONS.draw * 0.7,
                ease: EDITORIAL_EASE,
              }
        }
      />
    </svg>
  );
}

export interface HowItWorksStepItem {
  readonly step: string;
  readonly title: string;
  readonly description: string;
  readonly icon: "submit" | "review" | "investigate" | "resolve";
}

function HowItWorksStepIcon({
  kind,
}: {
  readonly kind: HowItWorksStepItem["icon"];
}) {
  if (kind === "submit") return <FileTextIcon className="h-5 w-5" />;
  if (kind === "review") return <FolderCheckIcon className="h-5 w-5" />;
  if (kind === "investigate") return <SearchIcon className="h-5 w-5" />;
  return <CheckCircleIcon className="h-5 w-5" />;
}

const HOW_IT_WORKS_THRESHOLDS = [0.05, 0.32, 0.58, 0.82] as const;

export function LandingHowItWorksSection({
  steps,
}: {
  readonly steps: readonly HowItWorksStepItem[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [reachedCount, setReachedCount] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });
  const railScaleX = useTransform(scrollYProgress, [0.05, 0.85], [0, 1]);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (prefersReducedMotion) return;
    let next = 0;
    for (let i = 0; i < HOW_IT_WORKS_THRESHOLDS.length; i++) {
      if (latest >= HOW_IT_WORKS_THRESHOLDS[i]!) {
        next = i + 1;
      }
    }
    setReachedCount((prev) => (prev === next ? prev : next));
  });

  return (
    <div ref={containerRef} className="lg:h-[200vh]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center lg:px-8 lg:pb-10 lg:pt-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-[#0f2d5c] sm:text-4xl">
            How It Works
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Every grievance follows an accountable Student to Faculty, HOD, and
            Director escalation workflow.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((item, idx) => {
            const reached = !prefersReducedMotion && reachedCount >= idx + 1;
            const isFinalStep = idx === steps.length - 1;

            return (
              <motion.div
                key={item.step}
                initial={{ opacity: 0.9 }}
                whileInView={{ opacity: 1 }}
                animate={prefersReducedMotion ? { opacity: 1 } : undefined}
                viewport={{ once: true, amount: 0.15 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        duration: DURATIONS.ui,
                        ease: EDITORIAL_EASE,
                        delay: Math.min(idx, 3) * 0.04,
                      }
                }
                className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  reached
                    ? "border-slate-200/80 lg:border-amber-400 lg:ring-2 lg:ring-amber-200/60"
                    : "border-slate-200/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors duration-200 ${
                      reached
                        ? "border-amber-100 bg-amber-50 text-amber-600 lg:border-amber-300 lg:bg-amber-100 lg:text-amber-700"
                        : "border-amber-100 bg-amber-50 text-amber-600"
                    }`}
                  >
                    <HowItWorksStepIcon kind={item.icon} />
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isFinalStep ? (
                      <motion.span
                        aria-hidden="true"
                        initial={{ scale: 1.3 }}
                        whileInView={{ scale: 1 }}
                        animate={prefersReducedMotion ? { scale: 1 } : undefined}
                        viewport={{ once: true, amount: 0.4 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: DURATIONS.seal, ease: EDITORIAL_EASE }
                        }
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-emerald-500/75 bg-emerald-50 text-emerald-700"
                      >
                        <CheckIcon className="h-3.5 w-3.5" />
                      </motion.span>
                    ) : null}
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold tracking-wide text-amber-700">
                      {item.step}
                    </span>
                  </div>
                </div>
                <h3 className="mt-5 text-base font-bold text-[#0f2d5c]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Desktop horizontal scroll progress rail under the 4 cards */}
        <div aria-hidden="true" className="mt-7 hidden lg:block">
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <motion.div
              style={{
                scaleX: prefersReducedMotion ? 1 : railScaleX,
                transformOrigin: "left center",
              }}
              className="h-full w-full rounded-full bg-gradient-to-r from-amber-500 via-teal-600 to-[#0f2d5c]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export interface RoleFeatureCardItem {
  readonly title: string;
  readonly description: string;
  readonly badgeClass: string;
  readonly href: string;
  readonly cta: string;
  readonly icon: "portal" | "hod" | "leadership" | "security";
}

function RoleFeatureCardIcon({
  kind,
}: {
  readonly kind: RoleFeatureCardItem["icon"];
}) {
  if (kind === "portal") return <GraduationCapIcon className="h-5 w-5" />;
  if (kind === "hod") return <BuildingIcon className="h-5 w-5" />;
  if (kind === "leadership") return <BarChartIcon className="h-5 w-5" />;
  return <LockIcon className="h-5 w-5" />;
}

export function LandingRoleFeatureGrid({
  cards,
}: {
  readonly cards: readonly RoleFeatureCardItem[];
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card, index) => (
        <motion.div
          key={card.title}
          initial={{ opacity: 0.9, scale: 0.992 }}
          whileInView={{ opacity: 1, scale: 1 }}
          animate={prefersReducedMotion ? { opacity: 1, scale: 1 } : undefined}
          viewport={{ once: true, amount: 0.15 }}
          whileHover={prefersReducedMotion ? undefined : { y: -2 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : {
                  duration: DURATIONS.ui,
                  ease: EDITORIAL_EASE,
                  delay: Math.min(index, 3) * 0.04,
                }
          }
          className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
        >
          <div>
            <span
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${card.badgeClass}`}
            >
              <RoleFeatureCardIcon kind={card.icon} />
            </span>
            <h3 className="mt-5 text-base font-bold text-[#0f2d5c]">
              {card.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {card.description}
            </p>
          </div>
          <Link
            href={card.href}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#165b59] transition-colors hover:text-[#0f2d5c]"
          >
            <span>{card.cta}</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </motion.div>
      ))}
    </div>
  );
}
