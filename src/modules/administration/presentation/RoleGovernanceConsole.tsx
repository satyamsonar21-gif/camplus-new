"use client";

import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertBanner,
  ConfirmDialog,
  DataTable,
  extractSafeApiError,
  formatUtcToLocal,
  useToast,
  type DataTableColumn,
} from "@/presentation";
import {
  ACCOUNT_STATUSES,
  CAMPUS_ROLES,
  type AccountStatus,
  type CampusRole,
} from "@/shared/domain";
import type { RoleGovernanceDirectoryDto } from "../application";

export interface RoleGovernanceConsoleProps {
  readonly initialDirectory: RoleGovernanceDirectoryDto;
  readonly departments: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  }[];
}

interface NormalizedActiveRole {
  readonly assignmentId: string;
  readonly roleCode: string;
  readonly departmentId: string | null;
  readonly departmentCode: string | null;
  readonly departmentName: string | null;
}

interface NormalizedPendingRequest {
  readonly requestId: string;
  readonly targetUserId: string | null;
  readonly targetEmail: string;
  readonly requestedRoleCode: string;
  readonly departmentId: string | null;
  readonly departmentCode: string | null;
  readonly departmentName: string | null;
  readonly createdAt: string;
}

function getStatusBadgeClasses(status: string): string {
  switch (status) {
    case "active":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "pending_approval":
      return "border-amber-200 bg-amber-50 text-amber-900";
    case "suspended":
    case "deactivated":
      return "border-rose-200 bg-rose-50 text-rose-800";
    default:
      return "border-slate-200 bg-slate-50 text-slate-700";
  }
}

export function RoleGovernanceConsole({
  initialDirectory,
  departments,
}: RoleGovernanceConsoleProps) {
  const { pushToast } = useToast();
  const userIdField = useId();
  const roleField = useId();
  const deptField = useId();
  const refField = useId();
  const formRef = useRef<HTMLFormElement | null>(null);

  const [directory, setDirectory] =
    useState<RoleGovernanceDirectoryDto>(initialDirectory);
  const [busy, setBusy] = useState(false);
  const [approvingRequestId, setApprovingRequestId] = useState<string | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [targetUserId, setTargetUserId] = useState("");
  const [roleCode, setRoleCode] = useState<CampusRole>("Faculty");
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const [approvalReference, setApprovalReference] = useState("");
  const [requestId, setRequestId] = useState("");

  const isInstitutionWideRole =
    roleCode === "Director" || roleCode === "Institutional Management";
  const requiresDepartmentInForm =
    roleCode === "Faculty" || roleCode === "HOD";

  const [statusTarget, setStatusTarget] = useState<{
    readonly userId: string;
    readonly fullName: string;
    readonly nextStatus: AccountStatus;
    readonly assignmentId: string | null;
    readonly hasActiveRoles: boolean;
    readonly primaryDepartmentId: string | null;
  } | null>(null);

  const roleById = useMemo(() => {
    const map = new Map<string, CampusRole>();
    for (const r of directory.roles ?? []) {
      map.set(r.id, r.code);
    }
    return map;
  }, [directory.roles]);

  const deptById = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>();
    for (const d of departments) {
      map.set(d.id, { code: d.code, name: d.name });
    }
    for (const d of directory.departments ?? []) {
      if (!map.has(d.id)) {
        map.set(d.id, { code: d.code, name: d.name });
      }
    }
    return map;
  }, [departments, directory.departments]);

  function getUserActiveRoles(
    profileRow: Record<string, unknown>
  ): readonly NormalizedActiveRole[] {
    const uid = String(profileRow.id);
    const matches = directory.activeAssignments.filter(
      (a) => String(a.user_id) === uid
    );
    return matches.map((a) => {
      const depId = a.department_id ? String(a.department_id) : null;
      const depInfo = depId ? deptById.get(depId) : undefined;
      const resolvedCode =
        (typeof a.role_code === "string" && a.role_code) ||
        roleById.get(String(a.role_id)) ||
        "Role";
      return {
        assignmentId: String(a.id),
        roleCode: resolvedCode,
        departmentId: depId,
        departmentCode:
          (typeof a.department_code === "string" && a.department_code) ||
          depInfo?.code ||
          null,
        departmentName:
          (typeof a.department_name === "string" && a.department_name) ||
          depInfo?.name ||
          null,
      };
    });
  }

  function buildPendingRequestItem(
    req: Record<string, unknown>,
    roleLookup: ReadonlyMap<string, CampusRole>,
    deptLookup: ReadonlyMap<string, { code: string; name: string }>,
    fallbackUserId?: string
  ): NormalizedPendingRequest {
    const depId = req.department_id ? String(req.department_id) : null;
    const depInfo = depId ? deptLookup.get(depId) : undefined;
    const reqRoleCode =
      (typeof req.requested_role_code === "string" &&
        req.requested_role_code) ||
      roleLookup.get(String(req.requested_role_id)) ||
      "Role";

    return {
      requestId: String(req.id),
      targetUserId: req.target_user_id
        ? String(req.target_user_id)
        : fallbackUserId ?? null,
      targetEmail: String(req.target_email ?? ""),
      requestedRoleCode: reqRoleCode,
      departmentId: depId,
      departmentCode:
        (typeof req.department_code === "string" && req.department_code) ||
        depInfo?.code ||
        null,
      departmentName:
        (typeof req.department_name === "string" && req.department_name) ||
        depInfo?.name ||
        null,
      createdAt: String(req.created_at ?? ""),
    };
  }

  function getUserPendingRequests(
    profileRow: Record<string, unknown>
  ): readonly NormalizedPendingRequest[] {
    const uid = String(profileRow.id);
    const emailLower = String(profileRow.email ?? "")
      .trim()
      .toLowerCase();

    return directory.provisioningRequests
      .filter((req) => {
        if (String(req.status) !== "pending") return false;
        const targetId = req.target_user_id ? String(req.target_user_id) : null;
        const targetEmail = String(req.target_email ?? "")
          .trim()
          .toLowerCase();
        return (
          targetId === uid || (emailLower.length > 0 && targetEmail === emailLower)
        );
      })
      .map((req) => buildPendingRequestItem(req, roleById, deptById, uid));
  }

  async function refreshDirectory() {
    const res = await fetch("/api/admin/role-assignments");
    if (res.ok) {
      const updated = (await res.json()) as RoleGovernanceDirectoryDto;
      setDirectory(updated);
    }
  }

  function handleSelectRowForForm(
    profileRow: Record<string, unknown>,
    activeRoles: readonly NormalizedActiveRole[],
    pendingReqs: readonly NormalizedPendingRequest[]
  ) {
    const uid = String(profileRow.id);
    const primaryPending = pendingReqs[0];
    const primaryActive = activeRoles[0];
    const fallbackDept = profileRow.primary_department_id
      ? String(profileRow.primary_department_id)
      : "";

    setTargetUserId(uid);

    if (primaryPending) {
      if (
        CAMPUS_ROLES.includes(primaryPending.requestedRoleCode as CampusRole)
      ) {
        setRoleCode(primaryPending.requestedRoleCode as CampusRole);
      }
      setDepartmentId(primaryPending.departmentId ?? fallbackDept);
      setRequestId(primaryPending.requestId);
      setApprovalReference(
        `REQ-${primaryPending.requestId.slice(0, 8).toUpperCase()}`
      );
    } else {
      if (
        primaryActive &&
        CAMPUS_ROLES.includes(primaryActive.roleCode as CampusRole)
      ) {
        setRoleCode(primaryActive.roleCode as CampusRole);
      }
      setDepartmentId(primaryActive?.departmentId ?? fallbackDept);
      setRequestId("");
    }

    setErrorMessage(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function handleOneClickApprove(
    req: NormalizedPendingRequest,
    displayName?: string
  ) {
    setErrorMessage(null);
    setWarningMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    setApprovingRequestId(req.requestId);
    try {
      const res = await fetch("/api/admin/role-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve_request",
          data: {
            requestId: req.requestId,
            approvalReference: `REQ-${req.requestId.slice(0, 8).toUpperCase()}`,
          },
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(
          extractSafeApiError(
            payload,
            "Unable to approve this role provisioning request."
          )
        );
        return;
      }

      const subjectLabel = displayName || req.targetEmail || "Selected user";
      const deptText = req.departmentName
        ? ` (${req.departmentName})`
        : req.departmentCode
          ? ` (${req.departmentCode})`
          : "";

      setSuccessMessage(
        `Approved ${req.requestedRoleCode}${deptText} for ${subjectLabel} and activated account access.`
      );
      pushToast({
        variant: "success",
        title: `${req.requestedRoleCode} role approved`,
        description: `${subjectLabel} can now sign in to their ${req.requestedRoleCode} portal.`,
      });
      await refreshDirectory();
    } catch {
      setErrorMessage("Network error while approving role request.");
    } finally {
      setBusy(false);
      setApprovingRequestId(null);
    }
  }

  async function handleProvisionSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setWarningMessage(null);
    setSuccessMessage(null);

    if (requiresDepartmentInForm && !departmentId) {
      setErrorMessage(
        `${roleCode} role provisioning requires selecting a department.`
      );
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/role-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "provision",
          data: {
            targetUserId: targetUserId.trim(),
            roleCode,
            departmentId: isInstitutionWideRole ? null : departmentId || null,
            approvalReference: approvalReference.trim() || null,
            requestId: requestId.trim() || null,
          },
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(
          extractSafeApiError(payload, "Failed to provision user role.")
        );
        return;
      }
      setSuccessMessage(
        `Role assignment (${roleCode}) provisioned and account activated.`
      );
      pushToast({
        variant: "success",
        title: "Role assignment provisioned",
        description: `Assigned ${roleCode} permissions successfully.`,
      });
      setTargetUserId("");
      setApprovalReference("");
      setRequestId("");
      await refreshDirectory();
    } catch {
      setErrorMessage("Network error while provisioning role.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmStatusUpdate() {
    if (!statusTarget) return;
    setBusy(true);
    setErrorMessage(null);
    setWarningMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch("/api/admin/role-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_status",
          data: {
            targetUserId: statusTarget.userId,
            accountStatus: statusTarget.nextStatus,
            revokeActiveRoleAssignmentId: statusTarget.assignmentId,
            revocationReason: `Administrative status change to ${statusTarget.nextStatus}`,
          },
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(
          extractSafeApiError(payload, "Unable to update account status.")
        );
        return;
      }

      if (
        statusTarget.nextStatus === "active" &&
        !statusTarget.hasActiveRoles
      ) {
        setWarningMessage(
          `${statusTarget.fullName} was set to active, but still holds 0 active roles. Click "Approve" on their pending request or assign a role above so they can access their portal instead of /pending-approval.`
        );
        setTargetUserId(statusTarget.userId);
        if (statusTarget.primaryDepartmentId) {
          setDepartmentId(statusTarget.primaryDepartmentId);
        }
        pushToast({
          variant: "warning",
          title: "Role assignment still required",
          description: `${statusTarget.fullName} has 0 active roles and will remain on Pending Approval until granted a role.`,
        });
      } else {
        setSuccessMessage(
          `Updated account status for ${statusTarget.fullName} to ${statusTarget.nextStatus}.`
        );
        pushToast({
          variant: "success",
          title: "Account status updated",
          description: `${statusTarget.fullName} is now ${statusTarget.nextStatus}.`,
        });
      }

      setStatusTarget(null);
      await refreshDirectory();
    } catch {
      setErrorMessage("Network error while updating account status.");
    } finally {
      setBusy(false);
    }
  }

  const pendingRequestsList = useMemo(
    () =>
      directory.provisioningRequests
        .filter((req) => String(req.status) === "pending")
        .map((req) => buildPendingRequestItem(req, roleById, deptById)),
    [directory.provisioningRequests, roleById, deptById]
  );

  const profileColumns: readonly DataTableColumn<Record<string, unknown>>[] = [
    {
      key: "name",
      header: "User",
      render: (r) => (
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{String(r.full_name)}</p>
          <p className="truncate text-xs text-slate-600">{String(r.email)}</p>
          <p className="font-mono text-[11px] text-slate-400">
            {String(r.id)}
          </p>
        </div>
      ),
    },
    {
      key: "activeRoles",
      header: "Active Role(s)",
      render: (r) => {
        const activeRoles = getUserActiveRoles(r);
        if (activeRoles.length === 0) {
          return (
            <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
              No role assigned
            </span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1.5">
            {activeRoles.map((ar) => (
              <span
                key={ar.assignmentId}
                className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900"
              >
                {ar.roleCode}
                {ar.departmentName
                  ? ` · ${ar.departmentName}`
                  : ar.departmentCode
                    ? ` · ${ar.departmentCode}`
                    : ""}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      key: "pendingRequest",
      header: "Pending Request",
      render: (r) => {
        const pendingReqs = getUserPendingRequests(r);
        if (pendingReqs.length === 0) {
          return <span className="text-xs text-slate-400">—</span>;
        }
        return (
          <div className="flex flex-wrap gap-1.5">
            {pendingReqs.map((pr) => (
              <span
                key={pr.requestId}
                className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900"
              >
                Requested: {pr.requestedRoleCode}
                {pr.departmentCode
                  ? ` · ${pr.departmentCode}`
                  : pr.departmentName
                    ? ` · ${pr.departmentName}`
                    : ""}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Account Status",
      render: (r) => {
        const statusStr = String(r.account_status);
        const activeRoles = getUserActiveRoles(r);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(
                statusStr
              )}`}
            >
              {statusStr}
            </span>
            {statusStr === "active" && activeRoles.length === 0 ? (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                Needs role
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "createdAt",
      header: "Created",
      render: (r) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {formatUtcToLocal(String(r.created_at))}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Governance Actions",
      align: "right",
      render: (r) => {
        const uid = String(r.id);
        const fullName = String(r.full_name ?? r.email ?? "User");
        const currentStatus = String(r.account_status) as AccountStatus;
        const activeRoles = getUserActiveRoles(r);
        const pendingReqs = getUserPendingRequests(r);
        const primaryPending = pendingReqs[0];
        const primaryAssignId = activeRoles[0]?.assignmentId ?? null;

        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {primaryPending ? (
              <button
                type="button"
                disabled={busy}
                aria-label={`Approve ${primaryPending.requestedRoleCode} for ${fullName}`}
                onClick={() =>
                  void handleOneClickApprove(primaryPending, fullName)
                }
                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                {approvingRequestId === primaryPending.requestId
                  ? "Approving..."
                  : `Approve ${primaryPending.requestedRoleCode}`}
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy}
              aria-label={`Select ${fullName} for role form`}
              onClick={() =>
                handleSelectRowForForm(r, activeRoles, pendingReqs)
              }
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-50"
            >
              {activeRoles.length === 0 && !primaryPending
                ? "Assign Role"
                : "Select"}
            </button>
            {ACCOUNT_STATUSES.filter(
              (s) =>
                s !== currentStatus && (s !== "active" || activeRoles.length > 0)
            ).map((nextStatus) => (
                <button
                  key={nextStatus}
                  type="button"
                  disabled={busy}
                  aria-label={`Set ${nextStatus} for ${fullName}`}
                  onClick={() =>
                    setStatusTarget({
                      userId: uid,
                      fullName,
                      nextStatus,
                      assignmentId:
                        (nextStatus === "suspended" ||
                          nextStatus === "deactivated") &&
                        primaryAssignId
                          ? primaryAssignId
                          : null,
                      hasActiveRoles: activeRoles.length > 0,
                      primaryDepartmentId: r.primary_department_id
                        ? String(r.primary_department_id)
                        : null,
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Set {nextStatus}
                </button>
              )
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Role Provisioning &amp; Account Governance
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Authorize approved role assignments, approve pending staff requests in
          one click, enforce anti-self-elevation, and manage account status.
        </p>
      </div>

      {errorMessage ? (
        <AlertBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}
      {warningMessage ? (
        <AlertBanner
          variant="warning"
          title="Role assignment required"
          message={warningMessage}
          onDismiss={() => setWarningMessage(null)}
        />
      ) : null}
      {successMessage ? (
        <AlertBanner
          variant="success"
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />
      ) : null}

      {/* Provision role form */}
      <form
        id="provision-role-form"
        ref={formRef}
        onSubmit={(e) => void handleProvisionSubmit(e)}
        className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Provision Role Assignment
          </h2>
          {requestId ? (
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
              Linked to pending request {requestId.slice(0, 8)}
            </span>
          ) : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor={userIdField}
              className="block text-xs font-semibold text-slate-700"
            >
              Target User UUID
            </label>
            <input
              id={userIdField}
              required
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              placeholder="Click Select in User Directory below"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label
              htmlFor={roleField}
              className="block text-xs font-semibold text-slate-700"
            >
              Role to Grant
            </label>
            <select
              id={roleField}
              value={roleCode}
              onChange={(e) => {
                const nextRole = e.target.value as CampusRole;
                setRoleCode(nextRole);
                if (
                  nextRole !== "Director" &&
                  nextRole !== "Institutional Management" &&
                  !departmentId &&
                  departments[0]?.id
                ) {
                  setDepartmentId(departments[0].id);
                }
              }}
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
            <label
              htmlFor={deptField}
              className="block text-xs font-semibold text-slate-700"
            >
              Department{" "}
              {isInstitutionWideRole ? (
                <span className="font-normal text-slate-500">
                  (Institution-wide)
                </span>
              ) : (
                "(Faculty / HOD / Student)"
              )}
            </label>
            <select
              id={deptField}
              disabled={busy || isInstitutionWideRole}
              required={requiresDepartmentInForm}
              value={isInstitutionWideRole ? "" : departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-500"
            >
              {isInstitutionWideRole ? (
                <option value="">
                  Institution-wide (no single department)
                </option>
              ) : (
                <>
                  <option value="">
                    {requiresDepartmentInForm
                      ? "Select department (required)"
                      : "None / Institution-wide"}
                  </option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>
          <div>
            <label
              htmlFor={refField}
              className="block text-xs font-semibold text-slate-700"
            >
              Approval Reference
            </label>
            <input
              id={refField}
              value={approvalReference}
              onChange={(e) => setApprovalReference(e.target.value)}
              placeholder="HR-ORDER-2026-01"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={busy || !targetUserId.trim()}
          className="rounded-xl bg-indigo-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-900 disabled:opacity-50"
        >
          {busy ? "Provisioning..." : "Grant Approved Role"}
        </button>
      </form>

      <DataTable
        caption="Institutional User Directory"
        columns={profileColumns}
        rows={directory.profiles}
        getRowKey={(r) => String(r.id)}
        emptyTitle="No user profiles registered yet"
        renderMobileCard={(r) => {
          const uid = String(r.id);
          const fullName = String(r.full_name ?? r.email ?? "User");
          const currentStatus = String(r.account_status) as AccountStatus;
          const activeRoles = getUserActiveRoles(r);
          const pendingReqs = getUserPendingRequests(r);
          const primaryPending = pendingReqs[0];
          const primaryAssignId = activeRoles[0]?.assignmentId ?? null;

          return (
            <div className="space-y-3 p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{fullName}</p>
                  <p className="truncate text-slate-600">{String(r.email)}</p>
                  <p className="font-mono text-[10px] text-slate-400">{uid}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                    currentStatus
                  )}`}
                >
                  {currentStatus}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeRoles.length === 0 ? (
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                    No role assigned
                  </span>
                ) : (
                  activeRoles.map((ar) => (
                    <span
                      key={ar.assignmentId}
                      className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900"
                    >
                      {ar.roleCode}
                      {ar.departmentCode ? ` · ${ar.departmentCode}` : ""}
                    </span>
                  ))
                )}
                {pendingReqs.map((pr) => (
                  <span
                    key={pr.requestId}
                    className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900"
                  >
                    Requested: {pr.requestedRoleCode}
                    {pr.departmentCode ? ` · ${pr.departmentCode}` : ""}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {primaryPending ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleOneClickApprove(primaryPending, fullName)
                    }
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {approvingRequestId === primaryPending.requestId
                      ? "Approving..."
                      : `Approve ${primaryPending.requestedRoleCode}`}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handleSelectRowForForm(r, activeRoles, pendingReqs)
                  }
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {activeRoles.length === 0 && !primaryPending
                    ? "Assign Role"
                    : "Select"}
                </button>
                {ACCOUNT_STATUSES.filter(
                  (s) =>
                    s !== currentStatus &&
                    (s !== "active" || activeRoles.length > 0)
                ).map((nextStatus) => (
                    <button
                      key={nextStatus}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setStatusTarget({
                          userId: uid,
                          fullName,
                          nextStatus,
                          assignmentId:
                            (nextStatus === "suspended" ||
                              nextStatus === "deactivated") &&
                            primaryAssignId
                              ? primaryAssignId
                              : null,
                          hasActiveRoles: activeRoles.length > 0,
                          primaryDepartmentId: r.primary_department_id
                            ? String(r.primary_department_id)
                            : null,
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Set {nextStatus}
                    </button>
                  )
                )}
              </div>
            </div>
          );
        }}
      />

      {pendingRequestsList.length > 0 ? (
        <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pending Role Provisioning Requests ({pendingRequestsList.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Approve pending registration role requests in one click or load
              details into the manual assignment form above.
            </p>
          </div>
          <ul className="space-y-2">
            {pendingRequestsList.map((req) => (
              <li
                key={req.requestId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-white px-4 py-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">
                      {req.targetEmail}
                    </p>
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-900">
                      Requested: {req.requestedRoleCode}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    {req.departmentName
                      ? `${req.departmentName} (${req.departmentCode})`
                      : "Institution-wide"}{" "}
                    &middot; Requested {formatUtcToLocal(req.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !req.targetUserId}
                    onClick={() => void handleOneClickApprove(req)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {approvingRequestId === req.requestId
                      ? "Approving..."
                      : `Approve ${req.requestedRoleCode}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !req.targetUserId}
                    onClick={() => {
                      if (req.targetUserId) {
                        setTargetUserId(req.targetUserId);
                      }
                      if (
                        CAMPUS_ROLES.includes(req.requestedRoleCode as CampusRole)
                      ) {
                        setRoleCode(req.requestedRoleCode as CampusRole);
                      }
                      if (req.departmentId) {
                        setDepartmentId(req.departmentId);
                      }
                      setRequestId(req.requestId);
                      setApprovalReference(
                        `REQ-${req.requestId.slice(0, 8).toUpperCase()}`
                      );
                      formRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "nearest",
                      });
                    }}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    Prepare Approval
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={`Update account status to ${statusTarget?.nextStatus ?? ""}?`}
        description={
          statusTarget?.nextStatus === "active" && !statusTarget.hasActiveRoles
            ? "Warning: This user currently has 0 active role assignments. Setting account status to active alone will NOT grant portal access—they will still land on Pending Approval until you click Approve on their role request or provision a role."
            : "Changing an account to suspended or deactivated immediately revokes active role assignments and invalidates active authentication sessions."
        }
        confirmLabel="Apply Status Change"
        tone={
          statusTarget?.nextStatus === "suspended" ||
          statusTarget?.nextStatus === "deactivated"
            ? "danger"
            : "primary"
        }
        busy={busy}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusUpdate()}
      />
    </div>
  );
}
