"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertBanner,
  AttachmentUploader,
  CheckIcon,
  CopyIcon,
  XIcon,
  extractSafeApiError,
  useToast,
} from "@/presentation";
import type { SubmitComplaintResultDto } from "../application";
import type { ComplaintTaxonomyView } from "./types";

export interface ComplaintSubmissionFormProps {
  readonly taxonomy: ComplaintTaxonomyView;
  readonly defaultDepartmentId?: string | null;
  readonly recurrenceOfComplaintId?: string | null;
  readonly recurrenceTrackingRef?: string | null;
}

export function ComplaintSubmissionForm({
  taxonomy,
  defaultDepartmentId,
  recurrenceOfComplaintId,
  recurrenceTrackingRef,
}: ComplaintSubmissionFormProps) {
  const router = useRouter();
  const titleId = useId();
  const titleErrorId = useId();
  const categoryIdField = useId();
  const departmentIdField = useId();
  const priorityIdField = useId();
  const descriptionId = useId();
  const descriptionErrorId = useId();
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const descriptionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { pushToast } = useToast();
  const [copiedTrackingRef, setCopiedTrackingRef] = useState(false);

  const selectablePriorities = useMemo(
    () => taxonomy.priorities.filter((p) => p.studentSelectable),
    [taxonomy.priorities]
  );
  const defaultPriority =
    selectablePriorities.find((p) => p.isDefault)?.priorityCode ??
    selectablePriorities[0]?.priorityCode ??
    "";

  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState(
    taxonomy.categories[0]?.id ?? ""
  );
  const [departmentId, setDepartmentId] = useState(
    defaultDepartmentId ?? taxonomy.departments[0]?.id ?? ""
  );
  const [suggestedPriority, setSuggestedPriority] = useState(defaultPriority);
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorTitle, setErrorTitle] = useState("Submission validation error");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [createdComplaint, setCreatedComplaint] =
    useState<SubmitComplaintResultDto | null>(null);

  const selectedCategory = taxonomy.categories.find((c) => c.id === categoryId);
  const selectedDepartment = taxonomy.departments.find((d) => d.id === departmentId);

  useEffect(() => {
    if (!showReviewModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        setShowReviewModal(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [showReviewModal, submitting]);

  function handleCategoryChange(nextCategoryId: string) {
    setCategoryId(nextCategoryId);
    const found = taxonomy.categories.find((c) => c.id === nextCategoryId);
    if (found?.defaultDepartmentId) {
      setDepartmentId(found.defaultDepartmentId);
    }
  }

  function validateForm(): boolean {
    setErrorTitle("Submission validation error");
    setErrorMessage(null);
    setTitleError(null);
    setDescriptionError(null);

    if (title.trim().length < 5) {
      const msg = "Title must be at least 5 characters long.";
      setTitleError(msg);
      setErrorMessage(msg);
      titleInputRef.current?.focus();
      return false;
    }
    if (description.trim().length < 20) {
      const msg =
        "Description must be at least 20 characters to give reviewers enough context.";
      setDescriptionError(msg);
      setErrorMessage(msg);
      descriptionInputRef.current?.focus();
      return false;
    }
    if (!categoryId || !departmentId) {
      setErrorMessage("Please select both a complaint category and department.");
      return false;
    }
    return true;
  }

  async function performSubmission() {
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          categoryId,
          departmentId,
          suggestedPriority: suggestedPriority || null,
          recurrenceOfComplaintId: recurrenceOfComplaintId ?? null,
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) {
        setShowReviewModal(false);
        const safeMsg = extractSafeApiError(
          payload,
          "Unable to submit complaint. Please review your details and retry."
        );
        if (response.status === 401 || response.status === 403) {
          setErrorTitle("Session or role authorization error");
          setErrorMessage(
            `${safeMsg} If you switched accounts or roles in another browser tab (such as signing in as Institutional Management or staff), reload or sign back in as an active Student.`
          );
          router.refresh();
        } else {
          setErrorTitle("Submission validation error");
          setErrorMessage(safeMsg);
        }
        return;
      }

      const created = payload as SubmitComplaintResultDto;
      setShowReviewModal(false);
      setCreatedComplaint(created);
      pushToast({
        variant: "success",
        title: "Complaint submitted",
        description: `Tracking reference ${created.trackingRef} generated.`,
        action: {
          label: "Copy Ref",
          copiedLabel: "Copied",
          copyText: created.trackingRef,
        },
      });
      } catch {
      setShowReviewModal(false);
      setErrorTitle("Submission validation error");
      setErrorMessage(
        "Network error while submitting complaint. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await performSubmission();
  }

  async function handleCopyCreatedRef(trackingRef: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(trackingRef).catch(() => undefined);
    }
    setCopiedTrackingRef(true);
    pushToast({
      variant: "info",
      title: "Tracking reference copied",
      description: trackingRef,
      durationMs: 2800,
    });
  }

  if (createdComplaint) {
    return (
      <div className="cp-fade-in space-y-6 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-900">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1">
              Step 2 of 2: Supporting Evidence
            </span>
            <span className="font-mono text-slate-700">
              {createdComplaint.trackingRef}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCreatedRef(createdComplaint.trackingRef)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50"
          >
            {copiedTrackingRef ? (
              <>
                <CheckIcon className="h-3.5 w-3.5 text-emerald-700" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <CopyIcon className="h-3.5 w-3.5 text-slate-600" />
                <span>Copy tracking ref</span>
              </>
            )}
          </button>
        </div>

        <AlertBanner
          variant="success"
          title="Complaint submitted successfully"
          message={`Your tracking reference is ${createdComplaint.trackingRef}. You may attach supporting documents below or open the complaint tracking page.`}
        />

        <AttachmentUploader complaintId={createdComplaint.id} existingCount={0} />

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            href={`/student/complaints/${createdComplaint.id}`}
            className="rounded-xl bg-indigo-800 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-900"
          >
            View Complaint ({createdComplaint.trackingRef})
          </Link>
          <Link
            href="/student/complaints"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Go to My Complaints
          </Link>
        </div>
      </div>
    );
  }

  const missingTaxonomy =
    taxonomy.categories.length === 0 || taxonomy.departments.length === 0;
  const descriptionLength = description.trim().length;
  const minDescriptionMet = descriptionLength >= 20;
  const titleReady = title.trim().length >= 5;
  const routingReady = Boolean(categoryId && departmentId);
  const completedParts = [titleReady, routingReady, minDescriptionMet].filter(Boolean).length;
  const readinessRatio = completedParts / 3;
  const ringRatio = Math.min(1, descriptionLength / 20);
  const ringCircumference = 2 * Math.PI * 8;
  const ringDashoffset = ringCircumference * (1 - ringRatio);

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="cp-card-elevated space-y-6 rounded-2xl border border-slate-200/90 bg-white p-6"
      noValidate
    >
      <div className="space-y-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="rounded-full bg-indigo-900 px-2.5 py-0.5 text-white">
            1. Details &amp; Routing
          </span>
          <span aria-hidden="true" className="text-slate-300">
            &rarr;
          </span>
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-indigo-900">
            2. Review &amp; Receive ID
          </span>
          <span aria-hidden="true" className="text-slate-300">
            &rarr;
          </span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-600">
            3. Upload Evidence &amp; Track
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-900 px-2.5 py-0.5 text-xs font-semibold text-white">
              Step 1 of 2
            </span>
            <span className="font-display text-sm font-semibold text-slate-900">
              Grievance Details &amp; Routing
            </span>
          </div>
          <span className="text-xs font-medium text-slate-600">
            Readiness:{" "}
            <strong className={completedParts === 3 ? "text-emerald-700" : "text-indigo-900"}>
              {Math.round(readinessRatio * 100)}%
            </strong>{" "}
            &middot; Next: Optional attachments
          </span>
        </div>
        <div
          aria-hidden="true"
          className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <motion.div
            initial={{ scaleX: readinessRatio }}
            animate={{ scaleX: readinessRatio }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 300, damping: 28 }
            }
            style={{ originX: 0 }}
            className={`h-full rounded-full transition-colors ${
              completedParts === 3
                ? "bg-gradient-to-r from-indigo-700 via-blue-600 to-emerald-600"
                : "bg-indigo-700"
            }`}
          />
        </div>
      </div>
      {recurrenceOfComplaintId ? (
        <AlertBanner
          variant="info"
          title="Reporting recurrence of a closed complaint"
          message={
            recurrenceTrackingRef
              ? `This submission will be linked as a recurrence of closed complaint ${recurrenceTrackingRef}.`
              : "This submission will be linked to your prior closed complaint."
          }
        />
      ) : null}

      {missingTaxonomy ? (
        <AlertBanner
          variant="warning"
          message="Institutional departments or complaint categories have not been configured yet. Contact Institutional Management."
        />
      ) : null}

      {errorMessage ? (
        <AlertBanner
          variant="error"
          title={errorTitle}
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}

      <div>
        <label
          htmlFor={titleId}
          className="block text-sm font-semibold text-slate-800"
        >
          Complaint Subject / Title
        </label>
        <input
          ref={titleInputRef}
          id={titleId}
          type="text"
          required
          minLength={5}
          maxLength={200}
          value={title}
          aria-invalid={Boolean(titleError)}
          aria-describedby={titleError ? titleErrorId : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            if (titleError) setTitleError(null);
          }}
          disabled={submitting || missingTaxonomy}
          placeholder="Concise summary of the campus issue"
          className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none disabled:bg-slate-100 ${
            titleError
              ? "border-rose-400 focus:border-rose-600"
              : "border-slate-300 focus:border-indigo-700"
          }`}
        />
        {titleError ? (
          <p id={titleErrorId} className="mt-1 text-xs font-medium text-rose-700">
            {titleError}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor={categoryIdField}
            className="block text-sm font-semibold text-slate-800"
          >
            Category
          </label>
          <select
            id={categoryIdField}
            value={categoryId}
            onChange={(e) => handleCategoryChange(e.target.value)}
            disabled={submitting || missingTaxonomy}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {taxonomy.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={departmentIdField}
            className="block text-sm font-semibold text-slate-800"
          >
            Target Department
          </label>
          <select
            id={departmentIdField}
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            disabled={submitting || missingTaxonomy}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {taxonomy.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={priorityIdField}
            className="block text-sm font-semibold text-slate-800"
          >
            Suggested Priority
          </label>
          <select
            id={priorityIdField}
            value={suggestedPriority}
            onChange={(e) => setSuggestedPriority(e.target.value)}
            disabled={submitting || selectablePriorities.length === 0}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {selectablePriorities.length === 0 ? (
              <option value="">Assigned by institutional policy</option>
            ) : (
              selectablePriorities.map((p) => (
                <option key={p.priorityCode} value={p.priorityCode}>
                  {p.displayLabel}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {selectedCategory?.isSensitiveDefault ? (
        <AlertBanner
          variant="info"
          message="This category defaults to sensitive handling with restricted case visibility."
        />
      ) : null}

      <div>
        <label
          htmlFor={descriptionId}
          className="block text-sm font-semibold text-slate-800"
        >
          Detailed Description
        </label>
        <textarea
          ref={descriptionInputRef}
          id={descriptionId}
          rows={6}
          required
          minLength={20}
          maxLength={5000}
          value={description}
          aria-invalid={Boolean(descriptionError)}
          aria-describedby={descriptionError ? descriptionErrorId : undefined}
          onChange={(e) => {
            setDescription(e.target.value);
            if (descriptionError) setDescriptionError(null);
          }}
          disabled={submitting || missingTaxonomy}
          placeholder="Describe what happened, location, dates, and individuals or facilities affected (minimum 20 characters)."
          className={`mt-1.5 block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:outline-none disabled:bg-slate-100 ${
            descriptionError
              ? "border-rose-400 focus:border-rose-600"
              : "border-slate-300 focus:border-indigo-700"
          }`}
        />
        {descriptionError ? (
          <p
            id={descriptionErrorId}
            className="mt-1 text-xs font-medium text-rose-700"
          >
            {descriptionError}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2">
            <svg
              aria-hidden="true"
              viewBox="0 0 22 22"
              className="h-5 w-5 shrink-0 -rotate-90"
            >
              <circle
                cx="11"
                cy="11"
                r="8"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="2.5"
              />
              <circle
                cx="11"
                cy="11"
                r="8"
                fill="none"
                stroke={minDescriptionMet ? "#059669" : "#3730a3"}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashoffset}
                className="transition-all duration-200"
              />
            </svg>
            <span
              className={
                minDescriptionMet
                  ? "font-semibold text-emerald-700"
                  : "text-slate-600"
              }
            >
              {minDescriptionMet
                ? "Minimum detail length met"
                : `${20 - descriptionLength} more characters required`}
            </span>
          </span>
          <span className="font-mono text-slate-500">
            {descriptionLength} / 5000 characters
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <p className="text-xs text-slate-600">
          Routing:{" "}
          <strong className="text-slate-900">
            {selectedDepartment ? `${selectedDepartment.name} (${selectedDepartment.code})` : "Select department"}
          </strong>
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/student/complaints"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="button"
            disabled={submitting || missingTaxonomy}
            onClick={() => {
              if (validateForm()) {
                setShowReviewModal(true);
              }
            }}
            className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2 text-sm font-semibold text-indigo-900 transition-colors hover:bg-indigo-100/70 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Review Summary
          </button>
          <button
            type="submit"
            disabled={submitting || missingTaxonomy}
            className="rounded-xl bg-indigo-800 px-5 py-2 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-indigo-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Submitting complaint..." : "Submit Complaint"}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showReviewModal ? (
          <motion.div
            key="review-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="presentation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget && !submitting) {
                setShowReviewModal(false);
              }
            }}
          >
            <motion.div
              key="review-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Review complaint submission summary"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 6 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Review Submission Details
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Confirm routing and summary before generating your tracking reference.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  aria-label="Close review summary"
                  onClick={() => setShowReviewModal(false)}
                  className="rounded-lg p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Subject
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {title.trim()}
                  </dd>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Category
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {selectedCategory?.name ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Department
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {selectedDepartment ? `${selectedDepartment.name} (${selectedDepartment.code})` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Priority
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {suggestedPriority || "Default Policy"}
                    </dd>
                  </div>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Description Preview
                  </dt>
                  <dd className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                    {description.trim()}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowReviewModal(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void performSubmission()}
                  className="rounded-xl bg-indigo-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-950 disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Confirm & Submit"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </form>
  );
}
