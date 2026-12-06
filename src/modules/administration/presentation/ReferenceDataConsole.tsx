"use client";

import { useId, useState, type FormEvent } from "react";
import {
  AlertBanner,
  DataTable,
  extractSafeApiError,
  formatUtcToLocal,
  useToast,
  type DataTableColumn,
} from "@/presentation";
import {
  CAMPUS_ROLES,
  COMPLAINT_STATUSES,
  type CampusRole,
  type ComplaintStatus,
} from "@/shared/domain";
import type { ReferenceDataSnapshotDto } from "../application";

export interface ReferenceDataConsoleProps {
  readonly initialSnapshot: ReferenceDataSnapshotDto;
  readonly initialTab?: AdminTab;
}

type AdminTab = "departments" | "categories" | "policies";
type PolicyKind =
  | "analytics_policy"
  | "holiday"
  | "sla_policy"
  | "priority_policy"
  | "business_hours"
  | "workflow_transition_policy"
  | "escalation_policy"
  | "retention_policy";

export function ReferenceDataConsole({
  initialSnapshot,
  initialTab = "departments",
}: ReferenceDataConsoleProps) {
  const { pushToast } = useToast();
  const [snapshot, setSnapshot] =
    useState<ReferenceDataSnapshotDto>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Department form
  const deptCodeId = useId();
  const deptNameId = useId();
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptActive, setDeptActive] = useState(true);

  // Category form
  const catCodeId = useId();
  const catNameId = useId();
  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catDefaultDept, setCatDefaultDept] = useState("");
  const [catSensitive, setCatSensitive] = useState(false);
  const [catActive, setCatActive] = useState(true);

  // Policy form
  const [policyKind, setPolicyKind] = useState<PolicyKind>("analytics_policy");
  // analytics_policy
  const [configKey, setConfigKey] = useState("default");
  const [minThreshold, setMinThreshold] = useState(5);
  const [autoCloseHours, setAutoCloseHours] = useState("72");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  // holiday
  const [holidayDate, setHolidayDate] = useState("2026-01-26");
  const [holidayName, setHolidayName] = useState("");
  // sla_policy
  const [slaCategoryId, setSlaCategoryId] = useState("");
  const [slaPriorityCode, setSlaPriorityCode] = useState("Medium");
  const [firstResponseMinutes, setFirstResponseMinutes] = useState(120);
  const [resolutionTargetMinutes, setResolutionTargetMinutes] = useState(2880);
  // priority_policy
  const [priorityCode, setPriorityCode] = useState("Medium");
  const [displayLabel, setDisplayLabel] = useState("Medium");
  const [sortOrder, setSortOrder] = useState(2);
  const [studentSelectable, setStudentSelectable] = useState(true);
  const [isDefaultPriority, setIsDefaultPriority] = useState(false);
  // business_hours
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [isWorkingDay, setIsWorkingDay] = useState(true);
  const [startTimeLocal, setStartTimeLocal] = useState("09:00");
  const [endTimeLocal, setEndTimeLocal] = useState("17:00");
  // workflow_transition_policy
  const [fromStatus, setFromStatus] = useState<ComplaintStatus>("Submitted");
  const [toStatus, setToStatus] = useState<ComplaintStatus>("Under review");
  const [allowedRole, setAllowedRole] = useState<CampusRole>("HOD");
  const [requiresReason, setRequiresReason] = useState(false);
  const [requiresAssignee, setRequiresAssignee] = useState(false);
  const [requiresTargetDept, setRequiresTargetDept] = useState(false);
  const [requiresResolutionSummary, setRequiresResolutionSummary] =
    useState(false);
  const [disputeWindowHours, setDisputeWindowHours] = useState("");
  // escalation_policy
  const [escalationLevel, setEscalationLevel] = useState(1);
  const [triggerAfterMinutes, setTriggerAfterMinutes] = useState(1440);
  const [escalationTargetRole, setEscalationTargetRole] = useState<
    "HOD" | "Director"
  >("HOD");
  // retention_policy
  const [policyName, setPolicyName] = useState("standard_complaints");
  const [retentionDays, setRetentionDays] = useState(1825);
  const [legalHoldEnabled, setLegalHoldEnabled] = useState(false);

  async function refreshSnapshot() {
    const res = await fetch("/api/admin/reference-data");
    if (res.ok) {
      const data = (await res.json()) as ReferenceDataSnapshotDto;
      setSnapshot(data);
    }
  }

  async function submitMutation(
    entity: "department" | "category" | "policy",
    data: Record<string, unknown>,
    successMsg: string
  ) {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch("/api/admin/reference-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity, data }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(
          extractSafeApiError(payload, "Failed to update reference data.")
        );
        return false;
      }
      setSuccessMessage(successMsg);
      pushToast({
        variant: "success",
        title: "Reference data updated",
        description: successMsg,
      });
      await refreshSnapshot();
      return true;
    } catch {
      setErrorMessage("Network error updating configuration.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleDepartmentSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = await submitMutation(
      "department",
      {
        code: deptCode.trim(),
        name: deptName.trim(),
        isActive: deptActive,
      },
      "Department configuration saved."
    );
    if (ok) {
      setDeptCode("");
      setDeptName("");
    }
  }

  async function handleCategorySubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = await submitMutation(
      "category",
      {
        code: catCode.trim(),
        name: catName.trim(),
        defaultDepartmentId: catDefaultDept || null,
        isSensitiveDefault: catSensitive,
        isActive: catActive,
      },
      "Category configuration saved."
    );
    if (ok) {
      setCatCode("");
      setCatName("");
    }
  }

  async function handlePolicySubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    let payload: Record<string, unknown>;
    switch (policyKind) {
      case "analytics_policy":
        payload = {
          kind: "analytics_policy",
          configKey: configKey.trim(),
          minAggregationThreshold: Number(minThreshold),
          autoCloseAfterHours: autoCloseHours.trim()
            ? Number(autoCloseHours)
            : null,
          timezone: timezone.trim(),
          isActive: true,
        };
        break;
      case "holiday":
        payload = {
          kind: "holiday",
          holidayDate,
          name: holidayName.trim(),
          isActive: true,
        };
        break;
      case "sla_policy":
        payload = {
          kind: "sla_policy",
          categoryId: slaCategoryId || null,
          priorityCode: slaPriorityCode.trim(),
          firstResponseMinutes: Number(firstResponseMinutes),
          resolutionTargetMinutes: Number(resolutionTargetMinutes),
          pauseOnStatuses: ["Awaiting information"],
          isActive: true,
        };
        break;
      case "priority_policy":
        payload = {
          kind: "priority_policy",
          priorityCode: priorityCode.trim(),
          displayLabel: displayLabel.trim(),
          sortOrder: Number(sortOrder),
          studentSelectable,
          isDefault: isDefaultPriority,
          overrideRoleCodes: ["HOD", "Director"],
          isActive: true,
        };
        break;
      case "business_hours":
        payload = {
          kind: "business_hours",
          dayOfWeek: Number(dayOfWeek),
          isWorkingDay,
          startTimeLocal,
          endTimeLocal,
          timezone: timezone.trim(),
          isActive: true,
        };
        break;
      case "workflow_transition_policy":
        payload = {
          kind: "workflow_transition_policy",
          fromStatus,
          toStatus,
          allowedRole,
          requiresReason,
          requiresAssignee,
          requiresTargetDepartment: requiresTargetDept,
          requiresResolutionSummary,
          disputeWindowHours: disputeWindowHours.trim()
            ? Number(disputeWindowHours)
            : null,
          isActive: true,
        };
        break;
      case "escalation_policy":
        payload = {
          kind: "escalation_policy",
          escalationLevel: Number(escalationLevel),
          categoryId: slaCategoryId || null,
          priorityCode: slaPriorityCode.trim() || null,
          triggerOnStatus: null,
          triggerAfterMinutes: Number(triggerAfterMinutes),
          targetRole: escalationTargetRole,
          targetDepartmentId: null,
          isActive: true,
        };
        break;
      case "retention_policy":
        payload = {
          kind: "retention_policy",
          policyName: policyName.trim(),
          retentionDays: Number(retentionDays),
          archiveAfterDays: null,
          legalHoldEnabled,
          isActive: true,
        };
        break;
    }

    await submitMutation("policy", payload, "Institutional policy saved.");
  }

  const deptColumns: readonly DataTableColumn<Record<string, unknown>>[] = [
    {
      key: "code",
      header: "Code",
      render: (r) => (
        <span className="font-mono text-xs font-semibold">{String(r.code)}</span>
      ),
    },
    {
      key: "name",
      header: "Name",
      render: (r) => <span>{String(r.name)}</span>,
    },
    {
      key: "active",
      header: "Status",
      render: (r) => (
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${
            r.is_active
              ? "bg-emerald-50 text-emerald-800"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {r.is_active ? "Active" : "Inactive"}
        </span>
      ),
    },
  ];

  const catColumns: readonly DataTableColumn<Record<string, unknown>>[] = [
    {
      key: "code",
      header: "Code",
      render: (r) => (
        <span className="font-mono text-xs font-semibold">{String(r.code)}</span>
      ),
    },
    {
      key: "name",
      header: "Name",
      render: (r) => <span>{String(r.name)}</span>,
    },
    {
      key: "sensitive",
      header: "Sensitive Default",
      render: (r) => <span>{r.is_sensitive_default ? "Yes" : "No"}</span>,
    },
    {
      key: "active",
      header: "Status",
      render: (r) => (
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${
            r.is_active
              ? "bg-emerald-50 text-emerald-800"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {r.is_active ? "Active" : "Inactive"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Reference Data &amp; Policy Governance
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage database-driven institutional departments, categories, SLA
          targets, business hours, escalation thresholds, and k-anonymity
          configs.
        </p>
      </div>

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

      <div
        role="tablist"
        aria-label="Reference data sections"
        className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
      >
        {(
          [
            ["departments", `Departments (${snapshot.departments.length})`],
            ["categories", `Categories (${snapshot.categories.length})`],
            ["policies", "Institutional Policies"],
          ] as const
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            role="tab"
            aria-selected={activeTab === tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-all duration-150 ${
              activeTab === tabKey
                ? "bg-indigo-800 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "departments" ? (
        <div className="cp-fade-in space-y-6">
          <form
            onSubmit={(e) => void handleDepartmentSubmit(e)}
            className="grid gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:grid-cols-3"
          >
            <div>
              <label
                htmlFor={deptCodeId}
                className="block text-xs font-semibold text-slate-700"
              >
                Department Code
              </label>
              <input
                id={deptCodeId}
                required
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                placeholder="CSE"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor={deptNameId}
                className="block text-xs font-semibold text-slate-700"
              >
                Department Name
              </label>
              <input
                id={deptNameId}
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Computer Science & Engineering"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex items-end gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={deptActive}
                  onChange={(e) => setDeptActive(e.target.checked)}
                />
                Active
              </label>
              <button
                type="submit"
                disabled={busy}
                className="ml-auto rounded-xl bg-indigo-800 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-900 disabled:opacity-50"
              >
                Save Department
              </button>
            </div>
          </form>

          <DataTable
            caption="Departments"
            columns={deptColumns}
            rows={snapshot.departments}
            getRowKey={(r) => String(r.id)}
            emptyTitle="No departments configured"
          />
        </div>
      ) : null}

      {activeTab === "categories" ? (
        <div className="cp-fade-in space-y-6">
          <form
            onSubmit={(e) => void handleCategorySubmit(e)}
            className="grid gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label
                htmlFor={catCodeId}
                className="block text-xs font-semibold text-slate-700"
              >
                Category Code
              </label>
              <input
                id={catCodeId}
                required
                value={catCode}
                onChange={(e) => setCatCode(e.target.value)}
                placeholder="LAB_EQUIP"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor={catNameId}
                className="block text-xs font-semibold text-slate-700"
              >
                Category Name
              </label>
              <input
                id={catNameId}
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Laboratory Facilities"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="cat-default-dept"
                className="block text-xs font-semibold text-slate-700"
              >
                Default Department (optional)
              </label>
              <select
                id="cat-default-dept"
                value={catDefaultDept}
                onChange={(e) => setCatDefaultDept(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="">None</option>
                {snapshot.departments.map((d) => (
                  <option key={String(d.id)} value={String(d.id)}>
                    {String(d.name)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={catSensitive}
                  onChange={(e) => setCatSensitive(e.target.checked)}
                />
                Sensitive default
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                />
                Active
              </label>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-indigo-800 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-900 disabled:opacity-50"
              >
                Save Category
              </button>
            </div>
          </form>

          <DataTable
            caption="Complaint Categories"
            columns={catColumns}
            rows={snapshot.categories}
            getRowKey={(r) => String(r.id)}
            emptyTitle="No complaint categories configured"
          />
        </div>
      ) : null}

      {activeTab === "policies" ? (
        <div className="cp-fade-in space-y-6">
          <form
            onSubmit={(e) => void handlePolicySubmit(e)}
            className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
          >
            <div>
              <label
                htmlFor="policy-kind-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Policy Table to Upsert
              </label>
              <select
                id="policy-kind-select"
                value={policyKind}
                onChange={(e) => setPolicyKind(e.target.value as PolicyKind)}
                className="mt-1 block w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="analytics_policy">
                  Analytics Privacy (k-anonymity) &amp; Auto-Close
                </option>
                <option value="sla_policy">SLA Policy</option>
                <option value="priority_policy">Priority Policy</option>
                <option value="business_hours">
                  Institutional Business Hours
                </option>
                <option value="holiday">Institutional Holiday</option>
                <option value="workflow_transition_policy">
                  Workflow Transition Policy
                </option>
                <option value="escalation_policy">Escalation Policy</option>
                <option value="retention_policy">Retention Policy</option>
              </select>
            </div>

            {policyKind === "analytics_policy" ? (
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Config Key
                  </label>
                  <input
                    value={configKey}
                    onChange={(e) => setConfigKey(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Min Aggregation (k)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={minThreshold}
                    onChange={(e) => setMinThreshold(Number(e.target.value))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Auto-close Hours (optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={autoCloseHours}
                    onChange={(e) => setAutoCloseHours(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Timezone
                  </label>
                  <input
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            ) : null}

            {policyKind === "holiday" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Date (YYYY-MM-DD)
                  </label>
                  <input
                    type="date"
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Holiday Name
                  </label>
                  <input
                    required
                    value={holidayName}
                    onChange={(e) => setHolidayName(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            ) : null}

            {policyKind === "sla_policy" ? (
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Category (optional)
                  </label>
                  <select
                    value={slaCategoryId}
                    onChange={(e) => setSlaCategoryId(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="">All Categories</option>
                    {snapshot.categories.map((c) => (
                      <option key={String(c.id)} value={String(c.id)}>
                        {String(c.name)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Priority Code
                  </label>
                  <input
                    value={slaPriorityCode}
                    onChange={(e) => setSlaPriorityCode(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    First Response (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={firstResponseMinutes}
                    onChange={(e) =>
                      setFirstResponseMinutes(Number(e.target.value))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Resolution Target (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={resolutionTargetMinutes}
                    onChange={(e) =>
                      setResolutionTargetMinutes(Number(e.target.value))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            ) : null}

            {policyKind === "priority_policy" ? (
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Code
                  </label>
                  <input
                    value={priorityCode}
                    onChange={(e) => setPriorityCode(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Display Label
                  </label>
                  <input
                    value={displayLabel}
                    onChange={(e) => setDisplayLabel(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={studentSelectable}
                      onChange={(e) => setStudentSelectable(e.target.checked)}
                    />
                    Student selectable
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={isDefaultPriority}
                      onChange={(e) => setIsDefaultPriority(e.target.checked)}
                    />
                    Default priority
                  </label>
                </div>
              </div>
            ) : null}

            {policyKind === "business_hours" ? (
              <div className="grid gap-3 sm:grid-cols-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Day (0=Sun..6=Sat)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={6}
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(Number(e.target.value))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Start (HH:MM)
                  </label>
                  <input
                    value={startTimeLocal}
                    onChange={(e) => setStartTimeLocal(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    End (HH:MM)
                  </label>
                  <input
                    value={endTimeLocal}
                    onChange={(e) => setEndTimeLocal(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Timezone
                  </label>
                  <input
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={isWorkingDay}
                      onChange={(e) => setIsWorkingDay(e.target.checked)}
                    />
                    Working day
                  </label>
                </div>
              </div>
            ) : null}

            {policyKind === "workflow_transition_policy" ? (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      From Status
                    </label>
                    <select
                      value={fromStatus}
                      onChange={(e) =>
                        setFromStatus(e.target.value as ComplaintStatus)
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      {COMPLAINT_STATUSES.filter((s) => s !== "Closed").map(
                        (s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      To Status
                    </label>
                    <select
                      value={toStatus}
                      onChange={(e) =>
                        setToStatus(e.target.value as ComplaintStatus)
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      {COMPLAINT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Allowed Role
                    </label>
                    <select
                      value={allowedRole}
                      onChange={(e) =>
                        setAllowedRole(e.target.value as CampusRole)
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      {CAMPUS_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Dispute Window (hrs)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={disputeWindowHours}
                      onChange={(e) => setDisputeWindowHours(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={requiresReason}
                      onChange={(e) => setRequiresReason(e.target.checked)}
                    />
                    Requires reason
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={requiresAssignee}
                      onChange={(e) => setRequiresAssignee(e.target.checked)}
                    />
                    Requires assignee
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={requiresTargetDept}
                      onChange={(e) => setRequiresTargetDept(e.target.checked)}
                    />
                    Requires target department
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={requiresResolutionSummary}
                      onChange={(e) =>
                        setRequiresResolutionSummary(e.target.checked)
                      }
                    />
                    Requires resolution summary
                  </label>
                </div>
              </div>
            ) : null}

            {policyKind === "escalation_policy" ? (
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Escalation Level
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={escalationLevel}
                    onChange={(e) => setEscalationLevel(Number(e.target.value))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Trigger After (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={triggerAfterMinutes}
                    onChange={(e) =>
                      setTriggerAfterMinutes(Number(e.target.value))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Target Role
                  </label>
                  <select
                    value={escalationTargetRole}
                    onChange={(e) =>
                      setEscalationTargetRole(
                        e.target.value as "HOD" | "Director"
                      )
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="HOD">HOD</option>
                    <option value="Director">Director</option>
                  </select>
                </div>
              </div>
            ) : null}

            {policyKind === "retention_policy" ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Policy Name
                  </label>
                  <input
                    value={policyName}
                    onChange={(e) => setPolicyName(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Retention Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(Number(e.target.value))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={legalHoldEnabled}
                      onChange={(e) => setLegalHoldEnabled(e.target.checked)}
                    />
                    Legal hold enabled
                  </label>
                </div>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-indigo-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-900 disabled:opacity-50"
            >
              {busy ? "Saving policy..." : "Upsert Policy Configuration"}
            </button>
          </form>

          {/* Summary overview of currently stored policy rows */}
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ["Priority Policies", snapshot.priorityPolicies],
                ["Workflow Transition Policies", snapshot.workflowPolicies],
                ["SLA Policies", snapshot.slaPolicies],
                ["Business Hours", snapshot.businessHours],
                ["Institutional Holidays", snapshot.holidays],
                ["Escalation Policies", snapshot.escalationPolicies],
                ["Analytics & Privacy Policies", snapshot.analyticsPolicies],
                ["Retention Policies", snapshot.retentionPolicies],
              ] as const
            ).map(([label, list]) => (
              <section
                key={label}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <h3 className="text-sm font-semibold text-slate-900">
                  {label} ({list.length})
                </h3>
                {list.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No database entries configured yet.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto text-xs text-slate-700">
                    {list.map((entry, idx) => (
                      <li
                        key={String(entry.id ?? idx)}
                        className="rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px]"
                      >
                        {Object.entries(entry)
                          .filter(([k]) => k !== "created_at" && k !== "updated_by")
                          .map(([k, v]) =>
                            k === "updated_at" && typeof v === "string"
                              ? `${k}: ${formatUtcToLocal(v)}`
                              : `${k}: ${String(v)}`
                          )
                          .slice(0, 6)
                          .join(" | ")}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
