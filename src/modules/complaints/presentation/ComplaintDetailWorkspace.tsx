"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertBanner,
  AttachmentUploader,
  CheckIcon,
  ComplaintTimeline,
  ComplaintWorkflowBriefing,
  ConfirmDialog,
  ConflictModal,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  LifecycleStepper,
  LockIcon,
  PriorityBadge,
  StatusBadge,
  XIcon,
  extractSafeApiError,
  formatBytes,
  formatUtcToLocal,
  getRoleHomePath,
  useToast,
} from "@/presentation";
import type { CampusRole } from "@/shared/domain";
import type { RedactedComplaintDetailDto } from "../domain";
import type {
  AllowedTransitionView,
  AssignableHandlerView,
  ComplaintTaxonomyView,
} from "./types";

export interface ComplaintDetailWorkspaceProps {
  readonly role: CampusRole;
  readonly backHref: string;
  readonly initialDetail: RedactedComplaintDetailDto;
  readonly taxonomy: ComplaintTaxonomyView;
  readonly allowedTransitions: readonly AllowedTransitionView[];
  readonly assignableHandlers?: readonly AssignableHandlerView[];
}

export function ComplaintDetailWorkspace({
  role,
  backHref,
  initialDetail,
  taxonomy,
  allowedTransitions,
  assignableHandlers = [],
}: ComplaintDetailWorkspaceProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { pushToast } = useToast();
  const [detail, setDetail] = useState<RedactedComplaintDetailDto>(initialDetail);
  const [copiedTrackingRef, setCopiedTrackingRef] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Action states
  const [transitionReason, setTransitionReason] = useState("");
  const [resolutionSummary, setResolutionSummary] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // Optimistic Concurrency (409) & Inline Evidence Preview
  const [conflictOpen, setConflictOpen] = useState(false);
  const [conflictDetail, setConflictDetail] = useState<string | null>(null);
  const [reloadingConflict, setReloadingConflict] = useState(false);
  const [clientNowMs, setClientNowMs] = useState<number | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<{
    readonly url: string;
    readonly filename: string;
    readonly mimeType: string;
  } | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setClientNowMs(Date.now());
    });
    const interval = window.setInterval(() => {
      setClientNowMs(Date.now());
    }, 60_000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(interval);
    };
  }, [detail.updatedAt]);

  useEffect(() => {
    if (!previewAttachment) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewAttachment(null);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [previewAttachment]);

  // Triage override (HOD / Director)
  const [overridePriority, setOverridePriority] = useState(detail.priority);
  const [overrideCategoryId, setOverrideCategoryId] = useState(detail.categoryId);

  // Assign handler (HOD / Director)
  const [assigneeId, setAssigneeId] = useState(
    detail.currentAssigneeId ?? assignableHandlers[0]?.userId ?? ""
  );
  const [assignReason, setAssignReason] = useState("");

  // Forward department (HOD / Director)
  const forwardableDepartments = useMemo(
    () => taxonomy.departments.filter((d) => d.id !== detail.departmentId),
    [taxonomy.departments, detail.departmentId]
  );
  const [forwardDeptId, setForwardDeptId] = useState(
    forwardableDepartments[0]?.id ?? ""
  );
  const [forwardReason, setForwardReason] = useState("");
  const [showForwardConfirm, setShowForwardConfirm] = useState(false);

  // Escalate (Faculty / HOD)
  const [escalateTargetRole, setEscalateTargetRole] = useState<
    "HOD" | "Director"
  >(role === "HOD" ? "Director" : "HOD");
  const [escalateReason, setEscalateReason] = useState("");
  const [showEscalateConfirm, setShowEscalateConfirm] = useState(false);

  // Clarifications / Notes
  const clarificationInputId = useId();
  const [clarificationBody, setClarificationBody] = useState("");
  const [noteVisibility, setNoteVisibility] = useState<
    "complainant_and_handlers" | "handlers_only"
  >("complainant_and_handlers");

  const isClosed = detail.status === "Closed";
  const isStudent = role === "Student";
  const isHandler = role === "Faculty" || role === "HOD" || role === "Director";
  const isSupervisor = role === "HOD" || role === "Director";

  const deptMap = useMemo(
    () => new Map(taxonomy.departments.map((d) => [d.id, d.name])),
    [taxonomy.departments]
  );
  const catMap = useMemo(
    () => new Map(taxonomy.categories.map((c) => [c.id, c.name])),
    [taxonomy.categories]
  );
  const handlerNameMap = useMemo(
    () =>
      new Map(
        assignableHandlers.map((h) => [h.userId, `${h.fullName} (${h.role})`])
      ),
    [assignableHandlers]
  );

  const matchingFromStatus = useMemo(
    () =>
      allowedTransitions.filter(
        (t) => t.isActive && t.fromStatus === detail.status
      ),
    [allowedTransitions, detail.status]
  );

  const directTransitions = useMemo(
    () =>
      matchingFromStatus.filter(
        (t) =>
          t.toStatus !== "Assigned" &&
          t.toStatus !== "Forwarded" &&
          t.toStatus !== "Escalated"
      ),
    [matchingFromStatus]
  );

  const canAssign =
    !isClosed &&
    isSupervisor &&
    matchingFromStatus.some((t) => t.toStatus === "Assigned");
  const canForward =
    !isClosed &&
    isSupervisor &&
    forwardableDepartments.length > 0 &&
    matchingFromStatus.some((t) => t.toStatus === "Forwarded");
  const canEscalate =
    !isClosed &&
    (role === "Faculty" || role === "HOD") &&
    matchingFromStatus.some((t) => t.toStatus === "Escalated");

  async function refreshDetail() {
    const res = await fetch(`/api/complaints/${detail.id}`);
    if (res.ok) {
      const updated = (await res.json()) as RedactedComplaintDetailDto;
      setDetail(updated);
      setOverridePriority(updated.priority);
      setOverrideCategoryId(updated.categoryId);
    }
    router.refresh();
  }

  async function runMutation(
    url: string,
    method: "POST" | "PATCH",
    body: Record<string, unknown>,
    successMsg: string,
    onSuccess?: () => void
  ) {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 409) {
          setConflictDetail(
            extractSafeApiError(
              payload,
              "This complaint was updated by another authorized actor."
            )
          );
          setConflictOpen(true);
          return false;
        }
        setErrorMessage(extractSafeApiError(payload, "Action failed."));
        return false;
      }
      await refreshDetail();
      onSuccess?.();
      setBusy(false);
      setSuccessMessage(successMsg);
      pushToast({
        variant: "success",
        title: successMsg,
        description: `${detail.trackingRef}`,
      });
      return true;
    } catch {
      setErrorMessage("Network error while updating complaint.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleDirectTransition(policy: AllowedTransitionView) {
    if (policy.toStatus === "Resolved") {
      if (resolutionSummary.trim().length < 5) {
        setErrorMessage(
          "Please provide a resolution summary (at least 5 characters)."
        );
        return;
      }
      await runMutation(
        `/api/complaints/${detail.id}/resolve`,
        "POST",
        {
          expectedVersion: detail.version,
          resolutionSummary: resolutionSummary.trim(),
          internalNote: internalNote.trim() || null,
        },
        "Complaint marked as Resolved.",
        () => {
          setResolutionSummary("");
          setInternalNote("");
        }
      );
      return;
    }

    if (policy.toStatus === "Closed") {
      setShowCloseConfirm(true);
      return;
    }

    if (policy.requiresReason && transitionReason.trim().length < 3) {
      setErrorMessage(
        `A reason is required before transitioning to ${policy.toStatus}.`
      );
      return;
    }

    await runMutation(
      `/api/complaints/${detail.id}`,
      "PATCH",
      {
        expectedVersion: detail.version,
        toStatus: policy.toStatus,
        reason: transitionReason.trim() || null,
      },
      `Status updated to ${policy.toStatus}.`,
      () => {
        setTransitionReason("");
      }
    );
  }

  async function handleDownloadAttachment(attachmentId: string) {
    setErrorMessage(null);
    const res = await fetch(`/api/attachments/${attachmentId}/signed-url`);
    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload) {
      setErrorMessage(
        extractSafeApiError(payload, "Unable to authorize attachment download.")
      );
      return;
    }
    const { signedUrl } = payload as { signedUrl: string };
    window.open(signedUrl, "_blank", "noopener,noreferrer");
  }

  async function handlePreviewAttachment(att: {
    readonly id: string;
    readonly originalFilename: string;
    readonly mimeType: string;
  }) {
    setErrorMessage(null);
    setPreviewLoadingId(att.id);
    try {
      const res = await fetch(`/api/attachments/${att.id}/signed-url`);
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload) {
        setErrorMessage(
          extractSafeApiError(payload, "Unable to authorize attachment preview.")
        );
        return;
      }
      const { signedUrl } = payload as { signedUrl: string };
      setPreviewAttachment({
        url: signedUrl,
        filename: att.originalFilename,
        mimeType: att.mimeType,
      });
    } finally {
      setPreviewLoadingId(null);
    }
  }

  async function handleClarificationSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clarificationBody.trim()) {
      setErrorMessage("Please enter a message before posting.");
      return;
    }
    const messageType = isStudent
      ? "response"
      : noteVisibility === "handlers_only"
        ? "handler_note"
        : "request";

    await runMutation(
      `/api/complaints/${detail.id}/clarifications`,
      "POST",
      {
        messageType,
        visibility: isStudent ? "complainant_and_handlers" : noteVisibility,
        body: clarificationBody.trim(),
        expectedVersion: detail.version,
      },
      isStudent ? "Response submitted." : "Note posted.",
      () => {
        setClarificationBody("");
      }
    );
  }

  const resolvePolicy = directTransitions.find((t) => t.toStatus === "Resolved");
  const closePolicy = directTransitions.find((t) => t.toStatus === "Closed");
  const standardTransitions = directTransitions.filter(
    (t) => t.toStatus !== "Resolved" && t.toStatus !== "Closed"
  );
  const hasWorkflowActions =
    !isClosed &&
    (directTransitions.length > 0 ||
      isSupervisor ||
      canAssign ||
      canForward ||
      canEscalate);

  const slaBadge = useMemo(() => {
    if (
      isStudent ||
      !detail.slaDueAt ||
      detail.status === "Resolved" ||
      detail.status === "Closed" ||
      clientNowMs === null
    ) {
      return null;
    }
    const dueMs = Date.parse(detail.slaDueAt);
    if (Number.isNaN(dueMs)) return null;
    const diffMs = dueMs - clientNowMs;
    if (diffMs < 0) {
      return {
        label: "Overdue" as const,
        toneClass: "border-rose-300 bg-rose-50 text-rose-900",
      };
    }
    if (diffMs <= 6 * 3_600_000) {
      return {
        label: "Due Soon" as const,
        toneClass: "border-amber-300 bg-amber-50 text-amber-950",
      };
    }
    return {
      label: "On Track" as const,
      toneClass: "border-emerald-200 bg-emerald-50 text-emerald-900",
    };
  }, [isStudent, detail.slaDueAt, detail.status, clientNowMs]);

  const wasReopened = useMemo(
    () =>
      detail.timeline.some(
        (evt) =>
          evt.actionType === "RESOLUTION_DISPUTED" ||
          (evt.fromStatus === "Resolved" &&
            (evt.toStatus === "In progress" || evt.toStatus === "Under review"))
      ),
    [detail.timeline]
  );

  const wasReassigned = useMemo(
    () =>
      detail.timeline.some((evt) => evt.actionType === "COMPLAINT_REASSIGNED") ||
      detail.timeline.filter((evt) => evt.actionType === "COMPLAINT_ASSIGNED").length > 1,
    [detail.timeline]
  );

  const lastTimelineEvent =
    detail.timeline.length > 0 ? detail.timeline[detail.timeline.length - 1] ?? null : null;

  const latestEscalationEvent = useMemo(() => {
    if (isStudent) return null;
    for (let i = detail.timeline.length - 1; i >= 0; i -= 1) {
      const evt = detail.timeline[i];
      if (evt && (evt.actionType === "COMPLAINT_ESCALATED" || evt.toStatus === "Escalated")) {
        return evt;
      }
    }
    return null;
  }, [detail.timeline, isStudent]);

  const activeDisputePolicy = directTransitions.find(
    (t) => t.disputeWindowHours !== null
  );
  const disputeWindowHours = activeDisputePolicy?.disputeWindowHours ?? null;

  const disputeWindowState = useMemo(() => {
    if (
      detail.status !== "Resolved" ||
      !detail.resolvedAt ||
      disputeWindowHours === null ||
      clientNowMs === null
    ) {
      return null;
    }
    const resolvedMs = Date.parse(detail.resolvedAt);
    if (Number.isNaN(resolvedMs)) return null;
    const deadlineMs = resolvedMs + disputeWindowHours * 3_600_000;
    const remainingMs = deadlineMs - clientNowMs;
    if (remainingMs <= 0) {
      return { expired: true, label: "Pre-closure dispute window has expired." };
    }
    const hours = Math.floor(remainingMs / 3_600_000);
    const minutes = Math.max(1, Math.floor((remainingMs % 3_600_000) / 60_000));
    return {
      expired: false,
      label: `Verification & pre-closure dispute window active (~${hours}h ${minutes}m remaining)`,
    };
  }, [detail.status, detail.resolvedAt, disputeWindowHours, clientNowMs]);

  const currentAssigneeLabel = detail.currentAssigneeId
    ? (handlerNameMap.get(detail.currentAssigneeId) ?? "Assigned Handler")
    : null;

  const previewableMimeTypes = new Set([
    "image/jpeg",
    "image/png",
    "application/pdf",
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 shadow-2xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/50"
        >
          &larr; Back to list
        </Link>
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-xs text-slate-600 shadow-2xs">
          Record version v{detail.version}
        </span>
      </div>

      {isClosed ? (
        <AlertBanner
          variant="warning"
          title="Closed complaint — read-only record"
          message="This complaint is Closed and immutable. Status changes, assignments, clarifications, notes, and attachment uploads are permanently disabled."
          action={
            isStudent ? (
              <Link
                href={`/student/submit?recurrenceOf=${encodeURIComponent(
                  detail.id
                )}&ref=${encodeURIComponent(detail.trackingRef)}`}
                className="inline-flex rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Report Recurrence
              </Link>
            ) : undefined
          }
        />
      ) : null}

      {errorMessage ? (
        <AlertBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}

      {successMessage ? (
        <AlertBanner
          variant="success"
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />
      ) : null}

      {/* Core Metadata */}
      <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p
                style={{ "--cp-vt-name": `complaint-ref-${detail.id}` } as CSSProperties}
                className="cp-vt-always inline-block font-mono text-xs font-semibold text-indigo-800"
              >
                {detail.trackingRef}
              </p>
              <button
                type="button"
                aria-label="Copy tracking reference"
                onClick={async () => {
                  if (typeof navigator !== "undefined" && navigator.clipboard) {
                    await navigator.clipboard.writeText(detail.trackingRef).catch(() => undefined);
                  }
                  setCopiedTrackingRef(true);
                  pushToast({
                    variant: "info",
                    title: "Tracking reference copied",
                    description: detail.trackingRef,
                    durationMs: 2600,
                  });
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900"
              >
                {copiedTrackingRef ? (
                  <>
                    <CheckIcon className="h-3 w-3 text-emerald-700" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-3 w-3 text-slate-500" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {detail.title}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={detail.status}
              className="cp-vt-always"
              style={{ "--cp-vt-name": `complaint-status-${detail.id}` } as CSSProperties}
            />
            <PriorityBadge priority={detail.priority} />
          </div>
        </div>

        <div className="mt-5">
          <LifecycleStepper
            status={detail.status}
            escalationLevel={detail.escalationLevel}
            timelineStatuses={detail.timeline.map((evt) => evt.toStatus)}
            wasReopened={wasReopened}
            isOverdue={slaBadge?.label === "Overdue"}
          />
        </div>

        {(detail.status === "Resolved" ||
          detail.status === "Closed" ||
          detail.resolutionSummary) ? (
          <div
            data-testid="action-taken-card"
            className="mt-5 rounded-2xl border-2 border-emerald-300 bg-emerald-50/85 p-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <CheckIcon className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-base font-bold text-emerald-950">
                  {isStudent
                    ? "Action Taken on Your Complaint"
                    : "Action Taken / Resolution Summary"}
                </h2>
                {detail.resolvedByRole ? (
                  <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                    Resolved By: {detail.resolvedByRole}
                  </span>
                ) : null}
              </div>
              {detail.resolvedAt ? (
                <span className="text-xs font-medium text-emerald-900">
                  Resolved {formatUtcToLocal(detail.resolvedAt)}
                </span>
              ) : null}
            </div>
            <p className="mt-2.5 whitespace-pre-wrap text-sm font-medium leading-relaxed text-emerald-950">
              {detail.resolutionSummary ??
                "Resolution has been recorded on this complaint."}
            </p>
            {isStudent && detail.status === "Resolved" && disputeWindowState ? (
              <div
                className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  disputeWindowState.expired
                    ? "border-slate-300 bg-white text-slate-700"
                    : "border-emerald-300 bg-white text-emerald-950"
                }`}
              >
                <span>{disputeWindowState.label}</span>
                {!disputeWindowState.expired && standardTransitions.length > 0 ? (
                  <a
                    href="#workflow-actions-panel"
                    className="font-semibold text-indigo-800 hover:underline"
                  >
                    Accept or Dispute &rarr;
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5">
          <ComplaintWorkflowBriefing
            role={role}
            status={detail.status}
            currentAssigneeLabel={currentAssigneeLabel}
            hasAssignee={Boolean(detail.currentAssigneeId)}
            slaDueAtLabel={
              !isStudent && detail.slaDueAt
                ? formatUtcToLocal(detail.slaDueAt)
                : null
            }
            slaUrgencyLabel={slaBadge?.label ?? null}
            escalationLevel={detail.escalationLevel}
            resolvedAtIso={detail.resolvedAt}
            disputeWindowHours={disputeWindowHours}
            wasReopened={wasReopened}
            wasReassigned={wasReassigned}
            lastEvent={lastTimelineEvent}
            latestEscalationEvent={latestEscalationEvent}
          />
        </div>

        <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="font-semibold text-slate-500">Department</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">
              {deptMap.get(detail.departmentId) ?? detail.departmentId}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-500">Category</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">
              {catMap.get(detail.categoryId) ?? detail.categoryId}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-500">Submitted</dt>
            <dd className="mt-1 text-sm text-slate-800">
              {formatUtcToLocal(detail.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-500">Last Updated</dt>
            <dd className="mt-1 text-sm text-slate-800">
              {formatUtcToLocal(detail.updatedAt)}
            </dd>
          </div>

          {/* Non-Student operational telemetry (strictly absent for Students - TC-08) */}
          {!isStudent ? (
            <>
              <div>
                <dt className="font-semibold text-slate-500">SLA Target</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-800">
                  <span>{formatUtcToLocal(detail.slaDueAt)}</span>
                  {slaBadge ? (
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${slaBadge.toneClass}`}
                    >
                      {slaBadge.label}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">
                  Escalation Level
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900">
                  Level {detail.escalationLevel ?? 0}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">
                  Assigned Handler
                </dt>
                <dd className="mt-1 text-sm text-slate-800">
                  {detail.currentAssigneeId
                    ? (handlerNameMap.get(detail.currentAssigneeId) ??
                      "Assigned Handler")
                    : "Unassigned"}
                </dd>
              </div>
            </>
          ) : null}

          {detail.recurrenceOfComplaintId ? (
            <div>
              <dt className="font-semibold text-slate-500">Linked Prior Case</dt>
              <dd className="mt-1 text-sm font-mono text-sky-700">
                <Link
                  href={`${getRoleHomePath(role)}/complaints/${detail.recurrenceOfComplaintId}`}
                  className="hover:underline"
                >
                  {detail.recurrenceOfComplaintId.slice(0, 8)}...
                </Link>
              </dd>
            </div>
          ) : null}
        </dl>

        {!isStudent && role !== "Institutional Management" && detail.reporter ? (
          <div
            data-testid="reporter-details-card"
            className="mt-5 rounded-xl border border-blue-200 bg-blue-50/55 p-4"
          >
            <h2 className="text-xs font-bold uppercase tracking-wider text-blue-950">
              Submitted By (Student Reporter)
            </h2>
            <dl className="mt-2.5 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="font-semibold text-slate-500">Student Name</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                  {detail.reporter.fullName}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">Institutional ID</dt>
                <dd className="mt-0.5 font-mono text-sm text-slate-900">
                  {detail.reporter.institutionalCode ?? "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">Email</dt>
                <dd className="mt-0.5 break-all text-sm text-slate-800">
                  {detail.reporter.email}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">Student Department</dt>
                <dd className="mt-0.5 text-sm text-slate-800">
                  {detail.reporter.departmentId
                    ? (deptMap.get(detail.reporter.departmentId) ??
                      deptMap.get(detail.departmentId) ??
                      "Department")
                    : (deptMap.get(detail.departmentId) ?? "Department")}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}

        <div className="mt-5 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-semibold text-slate-900">Description</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
            {detail.description}
          </p>
        </div>

        {!isStudent && detail.escalations && detail.escalations.length > 0 ? (
          <div
            data-testid="escalation-reasons-card"
            className="mt-5 rounded-xl border border-rose-200 bg-rose-50/60 p-4"
          >
            <h2 className="text-sm font-bold text-rose-950">
              Escalation History &amp; Reasons ({detail.escalations.length})
            </h2>
            <ul className="mt-2.5 space-y-2.5">
              {detail.escalations.map((esc) => (
                <li
                  key={esc.id}
                  className="rounded-lg border border-rose-200 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-900">
                        Level {esc.escalationLevel} &rarr; {esc.targetRoleCode}
                      </span>
                      <span className="font-semibold text-slate-800">
                        Escalated by{" "}
                        {esc.triggeredByName ??
                          esc.triggeredByRole ??
                          "Handler"}
                        {esc.triggeredByRole
                          ? ` (${esc.triggeredByRole})`
                          : ""}
                      </span>
                    </div>
                    <span className="text-slate-500">
                      {formatUtcToLocal(esc.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm font-medium text-slate-900">
                    {esc.reason}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <div
        className={
          hasWorkflowActions
            ? "grid gap-6 lg:grid-cols-12 lg:items-start"
            : "space-y-6"
        }
      >
        <div
          className={
            hasWorkflowActions ? "min-w-0 space-y-6 lg:col-span-7" : "space-y-6"
          }
        >
          {/* Attachments */}
          <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Verified Evidence &amp; Attachments
            </h2>

            {!detail.attachments || detail.attachments.length === 0 ? (
              <p className="text-sm text-slate-600">
                No verified attachments on this complaint.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {detail.attachments.map((att) => {
                  const canPreview = previewableMimeTypes.has(att.mimeType);
                  return (
                    <li
                      key={att.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-900">
                          {att.originalFilename}
                        </p>
                        <p className="text-xs text-slate-500">
                          {att.mimeType} &middot; {formatBytes(att.byteSize)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {canPreview ? (
                          <button
                            type="button"
                            disabled={previewLoadingId === att.id}
                            onClick={() => void handlePreviewAttachment(att)}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-900 transition-colors hover:bg-indigo-100/70 disabled:opacity-50"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                            <span>
                              {previewLoadingId === att.id
                                ? "Loading..."
                                : "Preview"}
                            </span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void handleDownloadAttachment(att.id)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          Download
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {!isClosed ? (
              <AttachmentUploader
                complaintId={detail.id}
                existingCount={detail.attachments?.length ?? 0}
                onUploaded={() => void refreshDetail()}
              />
            ) : null}
          </section>

          {/* Clarifications & Handler Notes */}
      <section
        id="clarifications-section"
        className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            {isStudent ? "Clarifications & Communication" : "Clarifications & Internal Notes"}
          </h2>
          {isStudent && detail.status === "Awaiting information" ? (
            <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
              Reply Requested
            </span>
          ) : null}
        </div>

        {detail.clarifications.length === 0 ? (
          <p className="text-sm text-slate-600">
            No clarifications or comments recorded yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {detail.clarifications
              .filter(
                (msg) =>
                  !isStudent || msg.visibility === "complainant_and_handlers"
              )
              .map((msg) => {
                const isConfidentialNote =
                  !isStudent && msg.visibility === "handlers_only";
                return (
                  <li
                    key={msg.id}
                    className={`rounded-xl border p-4 text-sm transition-colors ${
                      isConfidentialNote
                        ? "border-amber-300 border-l-4 border-l-amber-600 bg-amber-50/80 shadow-2xs"
                        : "border-slate-200 bg-slate-50/80"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            isConfidentialNote
                              ? "bg-amber-200 text-amber-950"
                              : "bg-indigo-100 text-indigo-900"
                          }`}
                        >
                          {msg.authorRole.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {msg.authorRole}
                        </span>
                        {isConfidentialNote ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                            <LockIcon className="h-3 w-3" />
                            Confidential Internal Note &middot; Handlers only
                          </span>
                        ) : null}
                      </div>
                      <span className="text-slate-500">
                        {formatUtcToLocal(msg.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-slate-800">
                      {msg.body}
                    </p>
                  </li>
                );
              })}
          </ul>
        )}

        {!isClosed && ((isStudent && detail.status === "Awaiting information") || isHandler) ? (
          <form
            onSubmit={(e) => void handleClarificationSubmit(e)}
            className={`space-y-3 border-t border-slate-100 pt-4 ${
              isStudent && detail.status === "Awaiting information"
                ? "rounded-xl border border-amber-200 bg-amber-50/40 p-4"
                : ""
            }`}
          >
            {isStudent && detail.status === "Awaiting information" ? (
              <p className="text-xs font-medium text-amber-950">
                Submitting your clarification reply automatically returns this
                complaint to active investigation.
              </p>
            ) : null}
            {isHandler ? (
              <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 font-medium text-slate-800 hover:border-indigo-300">
                  <input
                    type="radio"
                    name="visibility"
                    value="complainant_and_handlers"
                    checked={noteVisibility === "complainant_and_handlers"}
                    onChange={() =>
                      setNoteVisibility("complainant_and_handlers")
                    }
                    className="mt-0.5"
                  />
                  <span>
                    Request clarification from Student
                    <span className="mt-0.5 block font-normal text-slate-500">
                      Visible to student &middot; moves status to Awaiting information
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 font-medium text-amber-950 hover:border-amber-300">
                  <input
                    type="radio"
                    name="visibility"
                    value="handlers_only"
                    checked={noteVisibility === "handlers_only"}
                    onChange={() => setNoteVisibility("handlers_only")}
                    className="mt-0.5"
                  />
                  <span>
                    Internal handler note (hidden from Student)
                    <span className="mt-0.5 block font-normal text-amber-900">
                      Confidential staff remark &middot; excluded from Student views
                    </span>
                  </span>
                </label>
              </div>
            ) : null}

            <div>
              <label
                htmlFor={clarificationInputId}
                className="block text-xs font-semibold text-slate-700"
              >
                {isStudent ? "Clarification Response" : "Message"}
              </label>
              <textarea
                id={clarificationInputId}
                rows={3}
                value={clarificationBody}
                onChange={(e) => setClarificationBody(e.target.value)}
                disabled={busy}
                placeholder={
                  isStudent
                    ? "Reply to reviewer clarification requests..."
                    : "Enter clarification request or internal handler note..."
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-indigo-800 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-900 disabled:opacity-50"
            >
              {busy ? "Posting..." : isStudent ? "Send Response" : "Post Entry"}
            </button>
          </form>
        ) : !isClosed && isStudent ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-600">
            Clarification replies open automatically whenever an assigned reviewer
            requests additional information (status: <strong>Awaiting information</strong>).
          </div>
        ) : null}
      </section>

          <ComplaintTimeline
            events={detail.timeline}
            isStudent={isStudent}
            attachmentCount={detail.attachments?.length ?? 0}
          />
        </div>

        {/* Sticky Desktop Workflow Actions Column */}
        {hasWorkflowActions ? (
          <aside
            id="workflow-actions-panel"
            className="min-w-0 lg:sticky lg:top-20 lg:col-span-5"
          >
            <section className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Workflow Actions
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {role === "Director"
                    ? "Executive oversight & authorized institutional resolution controls."
                    : role === "HOD"
                      ? "Department triage, handler assignment, forwarding & supervisory actions."
                      : role === "Faculty"
                        ? "Assigned handler investigation, resolution & escalation actions."
                        : "Authorized complainant resolution verification & dispute controls."}
                </p>
              </div>

              {standardTransitions.length > 0 ? (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 transition-colors hover:border-indigo-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {isStudent ? "Verification & Pre-Closure Dispute" : "Status Transitions"}
                  </h3>
                  {isStudent && detail.status === "Resolved" ? (
                    <p className="text-xs leading-relaxed text-slate-600">
                      Satisfied with this resolution? No further action is required before
                      permanent closure. If the issue persists, provide a dispute reason
                      below to reopen review before closure.
                    </p>
                  ) : null}
                  <div>
                    <label
                      htmlFor="transition-reason-input"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Reason / Context
                    </label>
                    <textarea
                      id="transition-reason-input"
                      rows={2}
                      value={transitionReason}
                      onChange={(e) => setTransitionReason(e.target.value)}
                      disabled={busy}
                      placeholder="Provide a reason if required for auditability..."
                      className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm transition-colors focus:border-indigo-700 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {standardTransitions.map((policy) => (
                      <button
                        key={`${policy.fromStatus}-${policy.toStatus}`}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDirectTransition(policy)}
                        className="rounded-xl bg-indigo-800 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-900 disabled:opacity-50"
                      >
                        {isStudent && detail.status === "Resolved"
                          ? `Dispute Resolution (${policy.toStatus})`
                          : `Move to ${policy.toStatus}`}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {isHandler && resolvePolicy ? (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 transition-colors hover:border-emerald-300">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Resolve Complaint &amp; Post Action Taken
                  </h3>
                  <div>
                    <label
                      htmlFor="resolution-summary-input"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Action Taken / Resolution Details (visible to complainant)
                    </label>
                    <textarea
                      id="resolution-summary-input"
                      rows={3}
                      value={resolutionSummary}
                      onChange={(e) => setResolutionSummary(e.target.value)}
                      disabled={busy}
                      placeholder="Describe actions taken and verification outcome..."
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="resolution-internal-note"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Optional Internal Handler Note (never visible to student)
                    </label>
                    <input
                      id="resolution-internal-note"
                      type="text"
                      value={internalNote}
                      onChange={(e) => setInternalNote(e.target.value)}
                      disabled={busy}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDirectTransition(resolvePolicy)}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    Post Action &amp; Mark as Resolved
                  </button>
                </div>
              ) : null}

              {isHandler && closePolicy ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50/40 p-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Close Complaint Permanently
                    </h3>
                    <p className="text-xs text-slate-600">
                      Closing locks all edits permanently (BR-018).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDirectTransition(closePolicy)}
                    className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    Close Complaint
                  </button>
                </div>
              ) : null}

              {isSupervisor ? (
                <div className="space-y-4">
                  {/* Triage Priority / Category Override */}
                  <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Update Priority &amp; Category
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="override-priority"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Priority
                        </label>
                        <select
                          id="override-priority"
                          value={overridePriority}
                          onChange={(e) => setOverridePriority(e.target.value)}
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          {taxonomy.priorities.map((p) => (
                            <option key={p.priorityCode} value={p.priorityCode}>
                              {p.displayLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="override-category"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Category
                        </label>
                        <select
                          id="override-category"
                          value={overrideCategoryId}
                          onChange={(e) => setOverrideCategoryId(e.target.value)}
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          {taxonomy.categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runMutation(
                          `/api/complaints/${detail.id}`,
                          "PATCH",
                          {
                            expectedVersion: detail.version,
                            priority: overridePriority,
                            categoryId: overrideCategoryId,
                          },
                          "Complaint priority/category updated."
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Save Attributes
                    </button>
                  </div>

                  {/* Assign / Reassign Handler */}
                  {canAssign ? (
                    <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {detail.currentAssigneeId ? "Reassign Handler" : "Assign Handler"}
                        </h3>
                        {currentAssigneeLabel ? (
                          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-900">
                            Current: {currentAssigneeLabel}
                          </span>
                        ) : (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            Unassigned
                          </span>
                        )}
                      </div>
                      {assignableHandlers.length === 0 ? (
                        <p className="text-xs text-slate-600">
                          No active handlers found in scope.
                        </p>
                      ) : (
                        <>
                          <div>
                            <label
                              htmlFor="assign-handler-select"
                              className="block text-xs font-medium text-slate-700"
                            >
                              Target Handler
                            </label>
                            <select
                              id="assign-handler-select"
                              value={assigneeId}
                              onChange={(e) => setAssigneeId(e.target.value)}
                              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                            >
                              {assignableHandlers.map((h) => (
                                <option key={h.userId} value={h.userId}>
                                  {h.fullName} ({h.role})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor="assign-reason-input"
                              className="block text-xs font-medium text-slate-700"
                            >
                              {detail.currentAssigneeId ? "Reassignment Reason" : "Assignment Reason"}
                            </label>
                            <input
                              id="assign-reason-input"
                              type="text"
                              value={assignReason}
                              onChange={(e) => setAssignReason(e.target.value)}
                              placeholder={
                                detail.currentAssigneeId
                                  ? "Why is ownership being reassigned?"
                                  : "Why is this handler being assigned?"
                              }
                              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={
                              busy || !assigneeId || assignReason.trim().length < 3
                            }
                            onClick={() =>
                              void runMutation(
                                `/api/complaints/${detail.id}/assignments`,
                                "POST",
                                {
                                  targetAssigneeId: assigneeId,
                                  reason: assignReason.trim(),
                                  expectedVersion: detail.version,
                                },
                                detail.currentAssigneeId
                                  ? "Handler reassigned."
                                  : "Handler assigned.",
                                () => setAssignReason("")
                              )
                            }
                            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            {detail.currentAssigneeId ? "Reassign Handler" : "Assign Handler"}
                          </button>
                        </>
                      )}
                    </div>
                  ) : null}

                  {/* Forward to Department */}
                  {canForward ? (
                    <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Forward to Department
                      </h3>
                      <div>
                        <label
                          htmlFor="forward-dept-select"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Target Department
                        </label>
                        <select
                          id="forward-dept-select"
                          value={forwardDeptId}
                          onChange={(e) => setForwardDeptId(e.target.value)}
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          {forwardableDepartments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name} ({d.code})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="forward-reason-input"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Forwarding Justification
                        </label>
                        <input
                          id="forward-reason-input"
                          type="text"
                          value={forwardReason}
                          onChange={(e) => setForwardReason(e.target.value)}
                          placeholder="Explain why another department owns this case..."
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={
                          busy || !forwardDeptId || forwardReason.trim().length < 3
                        }
                        onClick={() => setShowForwardConfirm(true)}
                        className="rounded-lg border border-violet-300 bg-violet-50 px-3.5 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-100 disabled:opacity-50"
                      >
                        Forward Complaint
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Manual Escalation */}
              {canEscalate ? (
                <div className="space-y-3 rounded-lg border border-rose-200 bg-rose-50/40 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {role === "Faculty"
                      ? "Escalate to HOD"
                      : "Escalate to Director"}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {role === "Faculty"
                      ? "Elevate this case to the Department Head (HOD) when supervisory approval or resources are required."
                      : "Elevate this case to the Director for executive institutional approval and final resolution."}
                  </p>
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="escalate-target-role"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Target Authority
                      </label>
                      <select
                        id="escalate-target-role"
                        value={escalateTargetRole}
                        onChange={(e) =>
                          setEscalateTargetRole(
                            e.target.value as "HOD" | "Director"
                          )
                        }
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        {role === "Faculty" ? (
                          <option value="HOD">HOD</option>
                        ) : (
                          <option value="Director">Director</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="escalate-reason-input"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Escalation Reason (Required)
                      </label>
                      <input
                        id="escalate-reason-input"
                        type="text"
                        value={escalateReason}
                        onChange={(e) => setEscalateReason(e.target.value)}
                        placeholder={
                          role === "Faculty"
                            ? "Why does this need HOD intervention?"
                            : "Why does this need Director approval?"
                        }
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || escalateReason.trim().length < 3}
                    onClick={() => setShowEscalateConfirm(true)}
                    className="rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    {role === "Faculty"
                      ? "Escalate to HOD"
                      : "Escalate to Director"}
                  </button>
                </div>
              ) : null}
            </section>
          </aside>
        ) : null}
      </div>

      {/* Inline Evidence Preview Modal */}
      <AnimatePresence>
        {previewAttachment ? (
          <motion.div
            key="attachment-preview-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="presentation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setPreviewAttachment(null);
              }
            }}
          >
            <motion.div
              key="attachment-preview-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={`Preview ${previewAttachment.filename}`}
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-bold text-slate-900">
                    {previewAttachment.filename}
                  </p>
                  <p className="text-xs text-slate-500">
                    {previewAttachment.mimeType} &middot; 60s signed private URL
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={previewAttachment.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <span>Open in tab</span>
                    <ExternalLinkIcon className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    aria-label="Close preview"
                    onClick={() => setPreviewAttachment(null)}
                    className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {previewAttachment.mimeType === "application/pdf" ? (
                <iframe
                  title={previewAttachment.filename}
                  src={previewAttachment.url}
                  className="h-[68vh] w-full rounded-xl border border-slate-200 bg-slate-50"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewAttachment.url}
                  alt={previewAttachment.filename}
                  className="mx-auto max-h-[70vh] w-auto max-w-full rounded-xl border border-slate-200 object-contain"
                />
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ConflictModal
        open={conflictOpen}
        expectedVersion={detail.version}
        busy={reloadingConflict}
        errorDetail={conflictDetail}
        onCancel={() => setConflictOpen(false)}
        onReload={() => {
          void (async () => {
            setReloadingConflict(true);
            try {
              await refreshDetail();
              setConflictOpen(false);
              setErrorMessage(null);
              pushToast({
                variant: "info",
                title: "Complaint snapshot reloaded",
                description: `Refreshed ${detail.trackingRef}`,
              });
            } finally {
              setReloadingConflict(false);
            }
          })();
        }}
      />

      <ConfirmDialog
        open={showCloseConfirm}
        title="Close complaint permanently?"
        description="Once Closed, this complaint becomes permanently immutable. Any future reoccurrence must be filed as a new linked complaint."
        confirmLabel="Confirm Close"
        tone="danger"
        busy={busy}
        onCancel={() => setShowCloseConfirm(false)}
        onConfirm={() => {
          setShowCloseConfirm(false);
          void runMutation(
            `/api/complaints/${detail.id}/close`,
            "POST",
            {
              expectedVersion: detail.version,
              reason: transitionReason.trim() || null,
            },
            "Complaint permanently closed."
          );
        }}
      />

      <ConfirmDialog
        open={showForwardConfirm}
        title="Forward complaint to another department?"
        description="Ownership will transfer to the selected department and an audit event will be recorded."
        confirmLabel="Confirm Forward"
        busy={busy}
        onCancel={() => setShowForwardConfirm(false)}
        onConfirm={() => {
          setShowForwardConfirm(false);
          void runMutation(
            `/api/complaints/${detail.id}/forwards`,
            "POST",
            {
              toDepartmentId: forwardDeptId,
              reason: forwardReason.trim(),
              expectedVersion: detail.version,
            },
            "Complaint forwarded to target department.",
            () => setForwardReason("")
          );
        }}
      />

      <ConfirmDialog
        open={showEscalateConfirm}
        title={`Escalate complaint to ${escalateTargetRole}?`}
        description="Escalation elevates supervisory review and records an escalation event."
        confirmLabel="Confirm Escalation"
        tone="danger"
        busy={busy}
        onCancel={() => setShowEscalateConfirm(false)}
        onConfirm={() => {
          setShowEscalateConfirm(false);
          void runMutation(
            `/api/complaints/${detail.id}/escalations`,
            "POST",
            {
              targetRoleCode: escalateTargetRole,
              targetDepartmentId:
                escalateTargetRole === "HOD" ? detail.departmentId : null,
              reason: escalateReason.trim(),
              expectedVersion: detail.version,
            },
            `Complaint escalated to ${escalateTargetRole}.`,
            () => setEscalateReason("")
          );
        }}
      />
    </div>
  );
}
