"use client";

import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import {
  AlertBanner,
  AttachmentUploader,
  extractSafeApiError,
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
  const titleId = useId();
  const categoryIdField = useId();
  const departmentIdField = useId();
  const priorityIdField = useId();
  const descriptionId = useId();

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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdComplaint, setCreatedComplaint] =
    useState<SubmitComplaintResultDto | null>(null);

  const selectedCategory = taxonomy.categories.find((c) => c.id === categoryId);

  function handleCategoryChange(nextCategoryId: string) {
    setCategoryId(nextCategoryId);
    const found = taxonomy.categories.find((c) => c.id === nextCategoryId);
    if (found?.defaultDepartmentId) {
      setDepartmentId(found.defaultDepartmentId);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (title.trim().length < 5) {
      setErrorMessage("Title must be at least 5 characters long.");
      return;
    }
    if (description.trim().length < 20) {
      setErrorMessage(
        "Description must be at least 20 characters to give reviewers enough context."
      );
      return;
    }
    if (!categoryId || !departmentId) {
      setErrorMessage("Please select both a complaint category and department.");
      return;
    }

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
        setErrorMessage(
          extractSafeApiError(
            payload,
            "Unable to submit complaint. Please review your details and retry."
          )
        );
        return;
      }

      setCreatedComplaint(payload as SubmitComplaintResultDto);
    } catch {
      setErrorMessage(
        "Network error while submitting complaint. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdComplaint) {
    return (
      <div className="space-y-6 rounded-xl border border-emerald-200 bg-white p-6 shadow-xs">
        <AlertBanner
          variant="success"
          title="Complaint submitted successfully"
          message={`Your tracking reference is ${createdComplaint.trackingRef}. You may attach supporting documents below or open the complaint tracking page.`}
        />

        <AttachmentUploader complaintId={createdComplaint.id} existingCount={0} />

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            href={`/student/complaints/${createdComplaint.id}`}
            className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
          >
            View Complaint ({createdComplaint.trackingRef})
          </Link>
          <Link
            href="/student/complaints"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Go to My Complaints
          </Link>
        </div>
      </div>
    );
  }

  const missingTaxonomy =
    taxonomy.categories.length === 0 || taxonomy.departments.length === 0;

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      noValidate
    >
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
          title="Submission validation error"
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
          id={titleId}
          type="text"
          required
          minLength={5}
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={submitting || missingTaxonomy}
          placeholder="Concise summary of the campus issue"
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none disabled:bg-slate-100"
        />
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
          id={descriptionId}
          rows={6}
          required
          minLength={20}
          maxLength={5000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={submitting || missingTaxonomy}
          placeholder="Describe what happened, location, dates, and individuals or facilities affected (minimum 20 characters)."
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none disabled:bg-slate-100"
        />
        <p className="mt-1 text-xs text-slate-500">
          {description.trim().length} / 5000 characters
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <Link
          href="/student/complaints"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={submitting || missingTaxonomy}
          className="rounded-lg bg-sky-700 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Submitting complaint..." : "Submit Complaint"}
        </button>
      </div>
    </form>
  );
}
