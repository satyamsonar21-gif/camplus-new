import type { CampusRole, ComplaintStatus } from "@/shared/domain";
import { formatUtcToLocal } from "../formatting";
import type { ComplaintTimelineItem } from "./ComplaintTimeline";
import { AlertTriangleIcon, CheckCircleIcon, ClockIcon, LockIcon } from "./Icons";
import { StatusBadge } from "./StatusBadge";

export interface ComplaintWorkflowBriefingProps {
  readonly role: CampusRole;
  readonly status: ComplaintStatus;
  readonly currentAssigneeLabel?: string | null;
  readonly hasAssignee: boolean;
  readonly slaDueAtLabel?: string | null;
  readonly slaUrgencyLabel?: "On Track" | "Due Soon" | "Overdue" | null;
  readonly escalationLevel?: number;
  readonly resolvedAtIso?: string | null;
  readonly disputeWindowHours?: number | null;
  readonly wasReopened: boolean;
  readonly wasReassigned: boolean;
  readonly lastEvent: ComplaintTimelineItem | null;
  readonly latestEscalationEvent?: ComplaintTimelineItem | null;
}

interface StateExplanation {
  readonly meaning: string;
  readonly responsible: string;
  readonly nextStep: string;
  readonly actionRequired: boolean;
  readonly actionHref?: string;
  readonly actionLabel?: string;
  readonly toneClass: string;
}

function buildStateExplanation(
  props: ComplaintWorkflowBriefingProps
): StateExplanation {
  const isStudent = props.role === "Student";
  const isSupervisor = props.role === "HOD" || props.role === "Director";

  if (props.status === "Closed") {
    return {
      meaning:
        "This grievance is permanently closed and immutable in the institutional audit record.",
      responsible: "Institutional Audit Archive (Read-Only)",
      nextStep: isStudent
        ? "No updates are permitted. If the problem recurs, use Report Recurrence to file a linked case."
        : "No further workflow transitions or remarks are permitted on closed complaints.",
      actionRequired: false,
      toneClass: "border-zinc-300 bg-zinc-50/90",
    };
  }

  if (props.status === "Awaiting information") {
    return {
      meaning:
        "Investigation is paused while awaiting clarification or additional context from the complainant.",
      responsible: isStudent
        ? "Student (Your Clarification Reply Required)"
        : "Student Complainant (Awaiting Reply)",
      nextStep: isStudent
        ? "Submit your clarification reply below so the assigned handler can resume investigation."
        : "Wait for the student response, or escalate/reassign if follow-up is blocked.",
      actionRequired: isStudent,
      actionHref: isStudent ? "#clarifications-section" : undefined,
      actionLabel: isStudent ? "Reply to Clarification" : undefined,
      toneClass: "border-amber-300 bg-amber-50/85",
    };
  }

  if (props.status === "Resolved") {
    const windowLabel =
      props.disputeWindowHours !== null && props.disputeWindowHours !== undefined
        ? `${props.disputeWindowHours}-hour pre-closure verification window`
        : "pre-closure verification window";
    return {
      meaning:
        `A resolution summary has been submitted. Open for complainant verification within the ${windowLabel}.`,
      responsible: isStudent
        ? "Student Verification · Pending Authority Closure"
        : isSupervisor
          ? "Authority Review (Ready for Permanent Closure after Verification)"
          : "Departmental / Executive Oversight",
      nextStep: isStudent
        ? "Inspect the resolution summary. If the issue persists, submit a pre-closure dispute within the active window."
        : isSupervisor
          ? "Confirm verification status and click Close Complaint when ready to permanently finalize."
          : "Complainant may verify or dispute before permanent closure by HOD or Director.",
      actionRequired: isStudent || isSupervisor,
      actionHref: "#workflow-actions-panel",
      actionLabel: isStudent
        ? "Verify or Dispute Resolution"
        : isSupervisor
          ? "Review Closure Action"
          : undefined,
      toneClass: "border-emerald-300 bg-emerald-50/80",
    };
  }

  if (props.status === "Escalated") {
    return {
      meaning: isStudent
        ? "This grievance has been escalated to higher campus authority for supervisory attention."
        : `Escalated for elevated supervisory intervention${
            props.escalationLevel ? ` (Level ${props.escalationLevel})` : ""
          }.`,
      responsible: isStudent
        ? "Elevated Campus Authority"
        : props.role === "Director"
          ? "Director (Executive Escalation Review)"
          : "HOD / Director Supervisory Authority",
      nextStep: isStudent
        ? "Elevated authorities are reviewing case progress; you will receive updates on next milestones."
        : props.role === "Director"
          ? "Inspect prior investigation notes & escalation rationale, then resolve, forward, or assign."
          : "Review escalation details, resolve directly, reassign, or escalate further to Director.",
      actionRequired: !isStudent,
      actionHref: !isStudent ? "#workflow-actions-panel" : undefined,
      actionLabel: !isStudent ? "Review & Take Decision" : undefined,
      toneClass: "border-rose-300 bg-rose-50/75",
    };
  }

  if (props.status === "Forwarded") {
    return {
      meaning:
        "Ownership transferred to another institutional department better equipped to resolve this grievance.",
      responsible: isStudent
        ? "Receiving Department Authority"
        : "Receiving Department HOD (Pending Assignment)",
      nextStep: isStudent
        ? "Receiving department review is underway; you will be notified once a handler starts work."
        : isSupervisor
          ? "Assign an active Faculty handler inside the receiving department or begin review."
          : "Receiving HOD will assign this forwarded case to a departmental handler.",
      actionRequired: isSupervisor,
      actionHref: isSupervisor ? "#workflow-actions-panel" : undefined,
      actionLabel: isSupervisor ? "Triage Forwarded Case" : undefined,
      toneClass: "border-violet-300 bg-violet-50/75",
    };
  }

  if (props.status === "Submitted") {
    return {
      meaning:
        "Complaint filed with a verified tracking reference and queued for departmental action.",
      responsible: isStudent
        ? "Department Faculty / HOD Review"
        : props.role === "Faculty"
          ? "Department Faculty Intake (Ready for Pickup)"
          : "Department Faculty / HOD",
      nextStep: isStudent
        ? "Department Faculty or HOD will review your complaint and post Action Taken or investigate further."
        : props.role === "Faculty"
          ? "Review student details and evidence, post Action Taken to resolve directly, start investigation, or escalate to HOD."
          : isSupervisor
            ? "Assign to a Faculty handler, resolve directly with Action Taken, or forward if cross-departmental."
            : "Ready for departmental pickup.",
      actionRequired: !isStudent,
      actionHref: !isStudent ? "#workflow-actions-panel" : undefined,
      actionLabel:
        props.role === "Faculty"
          ? "Start Review or Resolve"
          : isSupervisor
            ? "Review & Assign Handler"
            : undefined,
      toneClass: "border-indigo-200 bg-indigo-50/60",
    };
  }

  if (props.status === "Under review") {
    return {
      meaning: props.wasReopened
        ? "Reopened after pre-closure dispute and returned for supervisory / handler re-examination."
        : "Actively under preliminary departmental review.",
      responsible: isStudent
        ? "Departmental Authority / Assigned Handler"
        : props.hasAssignee && props.currentAssigneeLabel
          ? props.currentAssigneeLabel
          : "Department HOD / Triage Review",
      nextStep: isStudent
        ? "Reviewers are verifying case scope before assigning or advancing investigation."
        : !props.hasAssignee && isSupervisor
          ? "Assign a Faculty handler or move the complaint into active investigation."
          : "Start investigation or request additional student information if details are missing.",
      actionRequired: !isStudent,
      actionHref: !isStudent ? "#workflow-actions-panel" : undefined,
      actionLabel: !isStudent ? "Open Workflow Actions" : undefined,
      toneClass: "border-indigo-200 bg-indigo-50/60",
    };
  }

  if (props.status === "Assigned") {
    return {
      meaning: props.wasReassigned
        ? "Handler ownership was reassigned to continue resolution progress."
        : "Assigned to a departmental handler for investigation.",
      responsible: isStudent
        ? "Assigned Campus Handler"
        : props.currentAssigneeLabel ?? "Assigned Handler",
      nextStep: isStudent
        ? "Assigned handler will begin investigation shortly."
        : props.role === "Faculty"
          ? "Move status to In progress to start investigation and record initial findings."
          : "Monitor investigation progress or reassign if workload/SLA requires.",
      actionRequired: props.role === "Faculty",
      actionHref: props.role === "Faculty" ? "#workflow-actions-panel" : undefined,
      actionLabel: props.role === "Faculty" ? "Start Investigation" : undefined,
      toneClass: "border-blue-200 bg-blue-50/65",
    };
  }

  // "In progress"
  return {
    meaning: props.wasReopened
      ? "Investigation resumed after complainant pre-closure dispute."
      : "Active investigation and resolution work is currently underway.",
    responsible: isStudent
      ? "Assigned Campus Handler"
      : props.currentAssigneeLabel ?? "Assigned Handler",
    nextStep: isStudent
      ? "Handler is investigating your issue; respond promptly if clarification is requested."
      : "Record investigation notes, request clarification if needed, or submit resolution once fixed.",
    actionRequired: !isStudent,
    actionHref: !isStudent ? "#workflow-actions-panel" : undefined,
    actionLabel: !isStudent ? "Update or Resolve" : undefined,
    toneClass: "border-sky-200 bg-sky-50/65",
  };
}

/**
 * Role-aware case guidance banner answering:
 * What happened? / Current status & meaning / Who is responsible? / What happens next?
 */
export function ComplaintWorkflowBriefing(
  props: ComplaintWorkflowBriefingProps
) {
  const isStudent = props.role === "Student";
  const info = buildStateExplanation(props);

  return (
    <section
      aria-label="Complaint workflow briefing"
      className={`rounded-2xl border p-4 shadow-2xs sm:p-5 ${info.toneClass}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-900/10 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={props.status} />
          {props.wasReopened ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-indigo-950">
              <ClockIcon className="h-3 w-3" />
              Reopened after Dispute
            </span>
          ) : null}
          {!isStudent && props.wasReassigned ? (
            <span className="inline-flex items-center rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-blue-900">
              Handler Reassigned
            </span>
          ) : null}
          {!isStudent && props.slaUrgencyLabel === "Overdue" ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              <AlertTriangleIcon className="h-3 w-3" />
              SLA Overdue
            </span>
          ) : null}
          {props.status === "Closed" ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-800">
              <LockIcon className="h-3 w-3" />
              Immutable Record
            </span>
          ) : null}
        </div>

        {info.actionRequired && info.actionHref && info.actionLabel ? (
          <a
            href={info.actionHref}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800"
          >
            <span>{info.actionLabel}</span>
          </a>
        ) : null}
      </div>

      <div className="mt-3.5 grid gap-3.5 text-xs sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/80 bg-white/85 p-3">
          <p className="font-semibold uppercase tracking-wide text-slate-500">
            What Status Means
          </p>
          <p className="mt-1 leading-relaxed text-slate-800">{info.meaning}</p>
        </div>

        <div className="rounded-xl border border-white/80 bg-white/85 p-3">
          <p className="font-semibold uppercase tracking-wide text-slate-500">
            Currently Responsible
          </p>
          <p className="mt-1 font-semibold text-slate-900">{info.responsible}</p>
          {!isStudent && props.slaDueAtLabel ? (
            <p className="mt-1 text-[11px] text-slate-600">
              SLA Due: {props.slaDueAtLabel}
              {props.slaUrgencyLabel ? ` (${props.slaUrgencyLabel})` : ""}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-white/80 bg-white/85 p-3">
          <p className="font-semibold uppercase tracking-wide text-slate-500">
            Last Recorded Action
          </p>
          {props.lastEvent ? (
            <div className="mt-1 space-y-0.5">
              <p className="font-semibold text-slate-900">
                {props.lastEvent.summary ?? props.lastEvent.actionType}
              </p>
              <p className="text-[11px] text-slate-600">
                By {props.lastEvent.actorRole} &middot;{" "}
                {formatUtcToLocal(props.lastEvent.createdAt)}
              </p>
            </div>
          ) : (
            <p className="mt-1 text-slate-600">Initial record created</p>
          )}
        </div>

        <div className="rounded-xl border border-white/80 bg-white/85 p-3">
          <p className="flex items-center gap-1 font-semibold uppercase tracking-wide text-slate-500">
            {info.actionRequired ? (
              <AlertTriangleIcon className="h-3.5 w-3.5 text-amber-700" />
            ) : (
              <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-700" />
            )}
            <span>
              {info.actionRequired ? "Action Expected Next" : "What Happens Next"}
            </span>
          </p>
          <p className="mt-1 leading-relaxed text-slate-800">{info.nextStep}</p>
        </div>
      </div>

      {!isStudent && props.latestEscalationEvent ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-white/90 px-3.5 py-2.5 text-xs text-rose-950">
          <AlertTriangleIcon className="h-4 w-4 shrink-0 text-rose-700" />
          <span>
            <strong>Escalation Record:</strong>{" "}
            {props.latestEscalationEvent.summary ?? "Escalated for supervisory review"}{" "}
            <span className="text-rose-800">
              ({props.latestEscalationEvent.actorRole} &middot;{" "}
              {formatUtcToLocal(props.latestEscalationEvent.createdAt)})
            </span>
          </span>
        </div>
      ) : null}
    </section>
  );
}
