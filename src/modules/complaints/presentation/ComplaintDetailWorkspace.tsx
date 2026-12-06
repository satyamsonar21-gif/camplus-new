"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertBanner,
  AttachmentUploader,
  CheckIcon,
  ConfirmDialog,
  CopyIcon,
  LifecycleStepper,
  LockIcon,
  PriorityBadge,
  StatusBadge,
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
    successMsg: string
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
        setErrorMessage(extractSafeApiError(payload, "Action failed."));
        return false;
      }
      setSuccessMessage(successMsg);
      pushToast({
        variant: "success",
        title: successMsg,
        description: `${detail.trackingRef}`,
      });
      await refreshDetail();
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
      const ok = await runMutation(
        `/api/complaints/${detail.id}/resolve`,
        "POST",
        {
          expectedVersion: detail.version,
          resolutionSummary: resolutionSummary.trim(),
          internalNote: internalNote.trim() || null,
        },
        "Complaint marked as Resolved."
      );
      if (ok) {
        setResolutionSummary("");
        setInternalNote("");
      }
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

    const ok = await runMutation(
      `/api/complaints/${detail.id}`,
      "PATCH",
      {
        expectedVersion: detail.version,
        toStatus: policy.toStatus,
        reason: transitionReason.trim() || null,
      },
      `Status updated to ${policy.toStatus}.`
    );
    if (ok) {
      setTransitionReason("");
    }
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

    const ok = await runMutation(
      `/api/complaints/${detail.id}/clarifications`,
      "POST",
      {
        messageType,
        visibility: isStudent ? "complainant_and_handlers" : noteVisibility,
        body: clarificationBody.trim(),
        expectedVersion: detail.version,
      },
      isStudent ? "Response submitted." : "Note posted."
    );
    if (ok) {
      setClarificationBody("");
    }
  }

  const resolvePolicy = directTransitions.find((t) => t.toStatus === "Resolved");
  const closePolicy = directTransitions.find((t) => t.toStatus === "Closed");
  const standardTransitions = directTransitions.filter(
    (t) => t.toStatus !== "Resolved" && t.toStatus !== "Closed"
  );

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
              <p className="font-mono text-xs font-semibold text-indigo-800">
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
            <StatusBadge status={detail.status} />
            <PriorityBadge priority={detail.priority} />
          </div>
        </div>

        <div className="mt-5">
          <LifecycleStepper
            status={detail.status}
            escalationLevel={detail.escalationLevel}
            timelineStatuses={detail.timeline.map((evt) => evt.toStatus)}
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
                <dd className="mt-1 text-sm text-slate-800">
                  {formatUtcToLocal(detail.slaDueAt)}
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

        <div className="mt-5 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-semibold text-slate-900">Description</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
            {detail.description}
          </p>
        </div>

        {detail.resolutionSummary ? (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-emerald-950">
                Resolution Summary
              </h2>
              {detail.resolvedAt ? (
                <span className="text-xs text-emerald-800">
                  Resolved {formatUtcToLocal(detail.resolvedAt)}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 whitespace-pre-wrap text-sm text-emerald-950">
              {detail.resolutionSummary}
            </p>
          </div>
        ) : null}
      </section>

      {/* Attachments */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          Verified Evidence &amp; Attachments
        </h2>

        {!detail.attachments || detail.attachments.length === 0 ? (
          <p className="text-sm text-slate-600">
            No verified attachments on this complaint.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {detail.attachments.map((att) => (
              <li
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {att.originalFilename}
                  </p>
                  <p className="text-xs text-slate-500">
                    {att.mimeType} &middot; {formatBytes(att.byteSize)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadAttachment(att.id)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Download
                </button>
              </li>
            ))}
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

      {/* Role Workflow Controls (strictly disabled/hidden on Closed) */}
      {!isClosed && (directTransitions.length > 0 || isSupervisor || canAssign || canForward || canEscalate) ? (
        <section className="space-y-6 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Workflow Actions
          </h2>

          {standardTransitions.length > 0 ? (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 transition-colors hover:border-indigo-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {isStudent ? "Pre-Closure Dispute" : "Status Transitions"}
              </h3>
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
                Resolve Complaint
              </h3>
              <div>
                <label
                  htmlFor="resolution-summary-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Public Resolution Summary (visible to complainant)
                </label>
                <textarea
                  id="resolution-summary-input"
                  rows={3}
                  value={resolutionSummary}
                  onChange={(e) => setResolutionSummary(e.target.value)}
                  disabled={busy}
                  placeholder="Summarize findings and actions taken..."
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
                Mark as Resolved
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
            <div className="grid gap-4 lg:grid-cols-2">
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

              {/* Assign Handler */}
              {canAssign ? (
                <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Assign Handler
                  </h3>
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
                          Assignment Reason
                        </label>
                        <input
                          id="assign-reason-input"
                          type="text"
                          value={assignReason}
                          onChange={(e) => setAssignReason(e.target.value)}
                          placeholder="Why is this handler being assigned?"
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy || !assigneeId || assignReason.trim().length < 3}
                        onClick={() =>
                          void runMutation(
                            `/api/complaints/${detail.id}/assignments`,
                            "POST",
                            {
                              targetAssigneeId: assigneeId,
                              reason: assignReason.trim(),
                              expectedVersion: detail.version,
                            },
                            "Handler assigned."
                          ).then((ok) => {
                            if (ok) setAssignReason("");
                          })
                        }
                        className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        Assign Handler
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
                Manual Escalation
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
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
                      setEscalateTargetRole(e.target.value as "HOD" | "Director")
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {role === "Faculty" ? (
                      <option value="HOD">HOD</option>
                    ) : null}
                    <option value="Director">Director</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="escalate-reason-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Escalation Reason
                  </label>
                  <input
                    id="escalate-reason-input"
                    type="text"
                    value={escalateReason}
                    onChange={(e) => setEscalateReason(e.target.value)}
                    placeholder="Reason for manual escalation..."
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
                Escalate Complaint
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Clarifications & Handler Notes */}
      <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          {isStudent ? "Clarifications" : "Clarifications & Internal Notes"}
        </h2>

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

        {!isClosed && (isStudent || isHandler) ? (
          <form
            onSubmit={(e) => void handleClarificationSubmit(e)}
            className="space-y-3 border-t border-slate-100 pt-4"
          >
            {isHandler ? (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <input
                    type="radio"
                    name="visibility"
                    value="complainant_and_handlers"
                    checked={noteVisibility === "complainant_and_handlers"}
                    onChange={() =>
                      setNoteVisibility("complainant_and_handlers")
                    }
                  />
                  Request clarification from Student
                </label>
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <input
                    type="radio"
                    name="visibility"
                    value="handlers_only"
                    checked={noteVisibility === "handlers_only"}
                    onChange={() => setNoteVisibility("handlers_only")}
                  />
                  Internal handler note (hidden from Student)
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
        ) : null}
      </section>

      {/* Audit / Activity Timeline */}
      <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          Status &amp; Activity Timeline
        </h2>

        {detail.timeline.length === 0 ? (
          <p className="text-sm text-slate-600">No timeline events yet.</p>
        ) : (
          <ol className="relative space-y-4 border-l-2 border-indigo-200/80 pl-6">
            {detail.timeline.map((event, idx) => {
              const showInternalStyle = !isStudent && event.isInternal;
              return (
                <motion.li
                  key={event.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 340,
                    damping: 30,
                    delay: Math.min(idx, 8) * 0.035,
                  }}
                  className={`relative rounded-xl border px-4 py-3 text-sm transition-colors ${
                    showInternalStyle
                      ? "border-amber-300 border-l-4 border-l-amber-600 bg-amber-50/75"
                      : "border-slate-200 bg-white hover:border-indigo-200"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[31px] top-4 h-3 w-3 rounded-full border-2 border-white ring-2 ${
                      showInternalStyle
                        ? "bg-amber-600 ring-amber-200"
                        : "bg-indigo-700 ring-indigo-100"
                    }`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          showInternalStyle
                            ? "bg-amber-200 text-amber-950"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {event.actorRole.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {event.actionType}
                      </span>
                      <span className="text-slate-600">by {event.actorRole}</span>
                      {showInternalStyle ? (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-950">
                          <LockIcon className="h-3 w-3" />
                          Confidential Internal Note
                        </span>
                      ) : null}
                    </div>
                    <span className="text-slate-500">
                      {formatUtcToLocal(event.createdAt)}
                    </span>
                  </div>

                  {event.fromStatus || event.toStatus ? (
                    <p className="mt-1.5 text-xs text-slate-600">
                      Transition:{" "}
                      <strong>{event.fromStatus ?? "New"}</strong> &rarr;{" "}
                      <strong>{event.toStatus ?? "Same"}</strong>
                    </p>
                  ) : null}

                  {event.summary ? (
                    <p className="mt-1.5 text-slate-700">{event.summary}</p>
                  ) : null}
                </motion.li>
              );
            })}
          </ol>
        )}
      </section>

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
            "Complaint forwarded to target department."
          ).then((ok) => {
            if (ok) setForwardReason("");
          });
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
            `Complaint escalated to ${escalateTargetRole}.`
          ).then((ok) => {
            if (ok) setEscalateReason("");
          });
        }}
      />
    </div>
  );
}
