"use client";

import { useId, useMemo, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { ComplaintStatus } from "@/shared/domain";
import { formatUtcToLocal } from "../formatting";
import { CRISP_SPRING, DURATIONS, EDITORIAL_EASE } from "../motion/tokens";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  FolderCheckIcon,
  LockIcon,
} from "./Icons";
import { StatusBadge } from "./StatusBadge";

export interface ComplaintTimelineItem {
  readonly id: number;
  readonly actionType: string;
  readonly fromStatus: ComplaintStatus | null;
  readonly toStatus: ComplaintStatus | null;
  readonly summary: string | null;
  readonly actorRole: string;
  readonly createdAt: string;
  readonly isInternal?: boolean;
  readonly metadata?: Record<string, unknown>;
}

export interface ComplaintTimelineProps {
  readonly events: readonly ComplaintTimelineItem[];
  readonly isStudent: boolean;
  readonly attachmentCount?: number;
}

type TimelineFilterMode = "all" | "transitions" | "communications" | "internal";

const EVENT_TITLE_MAP: Readonly<Record<string, string>> = {
  COMPLAINT_SUBMITTED: "Complaint Submitted",
  STATUS_CHANGED: "Workflow Status Updated",
  RESOLUTION_DISPUTED: "Resolution Disputed (Reopened for Review)",
  COMPLAINT_RESOLVED: "Resolution Submitted",
  COMPLAINT_CLOSED: "Complaint Permanently Closed",
  COMPLAINT_ASSIGNED: "Handler Assigned",
  COMPLAINT_REASSIGNED: "Handler Reassigned",
  COMPLAINT_FORWARDED: "Forwarded to Another Department",
  COMPLAINT_ESCALATED: "Complaint Escalated",
  CLARIFICATION_REQUESTED: "Additional Information Requested",
  CLARIFICATION_RESPONDED: "Student Responded to Clarification",
  INTERNAL_NOTE_ADDED: "Internal Remark Recorded",
};

function getReadableEventTitle(actionType: string): string {
  return (
    EVENT_TITLE_MAP[actionType] ??
    actionType
      .toLowerCase()
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

function isCommunicationEvent(event: ComplaintTimelineItem): boolean {
  return (
    event.actionType === "CLARIFICATION_REQUESTED" ||
    event.actionType === "CLARIFICATION_RESPONDED" ||
    event.actionType === "INTERNAL_NOTE_ADDED"
  );
}

export function ComplaintTimeline({
  events,
  isStudent,
  attachmentCount = 0,
}: ComplaintTimelineProps) {
  const filterGroupId = useId();
  const prefersReducedMotion = useReducedMotion();
  const [filterMode, setFilterMode] = useState<TimelineFilterMode>("all");

  const filteredEvents = useMemo(() => {
    if (filterMode === "transitions") {
      return events.filter((e) => Boolean(e.fromStatus || e.toStatus));
    }
    if (filterMode === "communications") {
      return events.filter(
        (e) =>
          isCommunicationEvent(e) ||
          e.toStatus === "Awaiting information" ||
          e.actionType === "RESOLUTION_DISPUTED"
      );
    }
    if (!isStudent && filterMode === "internal") {
      return events.filter((e) => Boolean(e.isInternal));
    }
    return events;
  }, [events, filterMode, isStudent]);

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Status &amp; Activity Timeline
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Chronological audit history ordered from initial filing to latest update.
          </p>
        </div>

        {events.length > 0 ? (
          <LayoutGroup id={`timeline-filter-tabs-${filterGroupId}`}>
            <div
              role="group"
              aria-label="Timeline filters"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { id: "all", label: `All (${events.length})`, tone: "indigo" },
                  { id: "transitions", label: "Transitions", tone: "indigo" },
                  {
                    id: "communications",
                    label: "Clarifications & Disputes",
                    tone: "indigo",
                  },
                  ...(!isStudent
                    ? [
                        {
                          id: "internal" as const,
                          label: "Confidential Notes",
                          tone: "amber",
                        },
                      ]
                    : []),
                ] as const
              ).map((tab) => {
                const active = filterMode === tab.id;
                const activeBg =
                  tab.tone === "amber" ? "bg-amber-700" : "bg-indigo-900";
                const borderColor =
                  tab.tone === "amber"
                    ? active
                      ? "border-amber-700 text-white"
                      : "border-amber-200 bg-amber-50/80 text-amber-950 hover:bg-amber-100/70"
                    : active
                      ? "border-indigo-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50";

                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilterMode(tab.id)}
                    className={`relative overflow-hidden rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.98] ${borderColor}`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="timeline-filter-pill"
                        transition={prefersReducedMotion ? { duration: 0 } : CRISP_SPRING}
                        aria-hidden="true"
                        className={`absolute inset-0 rounded-full ${activeBg}`}
                      />
                    ) : null}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        ) : null}
      </div>

      {filteredEvents.length === 0 ? (
        <p className="text-sm text-slate-600">
          {events.length === 0
            ? "No timeline events recorded yet."
            : "No timeline events match this filter."}
        </p>
      ) : (
        <ol className="relative space-y-4 border-l-2 border-indigo-200/80 pl-6">
          {filteredEvents.map((event, idx) => {
            const showInternalStyle = !isStudent && Boolean(event.isInternal);
            const isEscalated =
              event.actionType === "COMPLAINT_ESCALATED" ||
              event.toStatus === "Escalated";
            const isReopened =
              event.actionType === "RESOLUTION_DISPUTED" ||
              (event.fromStatus === "Resolved" &&
                (event.toStatus === "In progress" ||
                  event.toStatus === "Under review"));
            const isForwarded =
              event.actionType === "COMPLAINT_FORWARDED" ||
              event.toStatus === "Forwarded";
            const isClosed =
              event.actionType === "COMPLAINT_CLOSED" ||
              event.toStatus === "Closed";
            const isResolved =
              event.actionType === "COMPLAINT_RESOLVED" ||
              event.toStatus === "Resolved";

            const cardBorder = showInternalStyle
              ? "border-amber-300 border-l-4 border-l-amber-600 bg-amber-50/75"
              : isEscalated
                ? "border-rose-200 border-l-4 border-l-rose-600 bg-rose-50/40"
                : isReopened
                  ? "border-indigo-300 border-l-4 border-l-indigo-700 bg-indigo-50/40"
                  : isForwarded
                    ? "border-violet-200 border-l-4 border-l-violet-600 bg-violet-50/35"
                    : isClosed
                      ? "border-zinc-300 bg-zinc-50/70"
                      : isResolved
                        ? "border-emerald-200 bg-emerald-50/35"
                        : "border-slate-200 bg-white hover:border-indigo-200";

            const dotClass = showInternalStyle
              ? "bg-amber-600 ring-amber-200"
              : isEscalated
                ? "bg-rose-600 ring-rose-200"
                : isClosed
                  ? "bg-zinc-700 ring-zinc-200"
                  : isResolved
                    ? "bg-emerald-600 ring-emerald-200"
                    : "bg-indigo-700 ring-indigo-100";

            const eventTitle = getReadableEventTitle(event.actionType);
            const showEvidenceHint =
              event.actionType === "COMPLAINT_SUBMITTED" && attachmentCount > 0;

            return (
              <motion.li
                key={event.id}
                initial={prefersReducedMotion ? false : { opacity: 0.88, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: DURATIONS.ui,
                  ease: EDITORIAL_EASE,
                  delay: Math.min(idx, 8) * 0.03,
                }}
                className={`relative rounded-xl border px-4 py-3.5 text-sm transition-colors ${cardBorder}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute -left-[31px] top-4 h-3 w-3 rounded-full border-2 border-white ring-2 ${dotClass}`}
                />

                <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        showInternalStyle
                          ? "bg-amber-200 text-amber-950"
                          : isEscalated
                            ? "bg-rose-100 text-rose-900"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {isEscalated ? (
                        <AlertTriangleIcon className="h-3 w-3" />
                      ) : isClosed ? (
                        <LockIcon className="h-3 w-3" />
                      ) : isResolved ? (
                        <CheckCircleIcon className="h-3 w-3" />
                      ) : (
                        event.actorRole.slice(0, 1).toUpperCase()
                      )}
                    </span>

                    <span className="font-semibold text-slate-900">
                      {eventTitle}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      ({event.actionType})
                    </span>
                    <span className="text-slate-600">
                      by <strong className="text-slate-800">{event.actorRole}</strong>
                    </span>

                    {showInternalStyle ? (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-950">
                        <LockIcon className="h-3 w-3" />
                        Confidential Internal Note
                      </span>
                    ) : null}
                  </div>

                  <time
                    dateTime={event.createdAt}
                    className="shrink-0 text-xs text-slate-500"
                  >
                    {formatUtcToLocal(event.createdAt)}
                  </time>
                </div>

                {event.fromStatus || event.toStatus ? (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                    {event.fromStatus ? (
                      <StatusBadge status={event.fromStatus} />
                    ) : (
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        New
                      </span>
                    )}
                    <ArrowRightIcon
                      aria-hidden="true"
                      className="h-3 w-3 text-slate-400"
                    />
                    {event.toStatus ? (
                      <StatusBadge status={event.toStatus} />
                    ) : null}
                    {isReopened ? (
                      <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-900">
                        Reopened Stage
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {event.summary ? (
                  <p className="mt-2 whitespace-pre-wrap leading-relaxed text-slate-700">
                    {event.summary}
                  </p>
                ) : null}

                {showEvidenceHint ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                    <FolderCheckIcon className="h-3.5 w-3.5 text-indigo-700" />
                    <span>
                      {attachmentCount} verified evidence file
                      {attachmentCount === 1 ? "" : "s"} attached to record
                    </span>
                  </p>
                ) : null}

                {!isStudent &&
                event.metadata &&
                (typeof event.metadata.escalation_level === "number" ||
                  typeof event.metadata.trigger_type === "string") ? (
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                    {typeof event.metadata.escalation_level === "number" ? (
                      <span className="rounded border border-rose-200 bg-white px-2 py-0.5 font-medium text-rose-900">
                        Escalation Level {event.metadata.escalation_level}
                      </span>
                    ) : null}
                    {typeof event.metadata.trigger_type === "string" ? (
                      <span className="rounded border border-slate-200 bg-white px-2 py-0.5 capitalize">
                        Trigger: {event.metadata.trigger_type}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </motion.li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
