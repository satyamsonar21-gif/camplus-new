"use client";

import { useId, useState, type FormEvent } from "react";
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

export function RoleGovernanceConsole({
  initialDirectory,
  departments,
}: RoleGovernanceConsoleProps) {
  const { pushToast } = useToast();
  const userIdField = useId();
  const roleField = useId();
  const deptField = useId();
  const refField = useId();

  const [directory, setDirectory] =
    useState<RoleGovernanceDirectoryDto>(initialDirectory);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [targetUserId, setTargetUserId] = useState("");
  const [roleCode, setRoleCode] = useState<CampusRole>("Faculty");
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const [approvalReference, setApprovalReference] = useState("");
  const [requestId, setRequestId] = useState("");

  const [statusTarget, setStatusTarget] = useState<{
    readonly userId: string;
    readonly fullName: string;
    readonly nextStatus: AccountStatus;
    readonly assignmentId: string | null;
  } | null>(null);

  async function refreshDirectory() {
    const res = await fetch("/api/admin/role-assignments");
    if (res.ok) {
      const updated = (await res.json()) as RoleGovernanceDirectoryDto;
      setDirectory(updated);
    }
  }

  async function handleProvisionSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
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
            departmentId:
              roleCode === "Director" || roleCode === "Institutional Management"
                ? null
                : departmentId || null,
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
      setSuccessMessage("Role assignment provisioned and activated.");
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
      setSuccessMessage(
        `Updated account status for ${statusTarget.fullName} to ${statusTarget.nextStatus}.`
      );
      pushToast({
        variant: "success",
        title: "Account status updated",
        description: `${statusTarget.fullName} is now ${statusTarget.nextStatus}.`,
      });
      setStatusTarget(null);
      await refreshDirectory();
    } catch {
      setErrorMessage("Network error while updating account status.");
    } finally {
      setBusy(false);
    }
  }

  const profileColumns: readonly DataTableColumn<Record<string, unknown>>[] = [
    {
      key: "name",
      header: "User",
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{String(r.full_name)}</p>
          <p className="text-xs text-slate-600">{String(r.email)}</p>
          <p className="font-mono text-[11px] text-slate-400">
            {String(r.id)}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Account Status",
      render: (r) => (
        <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold">
          {String(r.account_status)}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      render: (r) => (
        <span className="text-xs text-slate-600">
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
        const currentStatus = String(r.account_status) as AccountStatus;
        const activeAssign = directory.activeAssignments.find(
          (a) => String(a.user_id) === uid
        );
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {ACCOUNT_STATUSES.filter((s) => s !== currentStatus).map(
              (nextStatus) => (
                <button
                  key={nextStatus}
                  type="button"
                  onClick={() =>
                    setStatusTarget({
                      userId: uid,
                      fullName: String(r.full_name),
                      nextStatus,
                      assignmentId:
                        (nextStatus === "suspended" ||
                          nextStatus === "deactivated") &&
                        activeAssign
                          ? String(activeAssign.id)
                          : null,
                    })
                  }
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
          Authorize approved role assignments, enforce separation of duties (no
          self-elevation), and manage account activation/revocation.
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

      {/* Provision role form */}
      <form
        onSubmit={(e) => void handleProvisionSubmit(e)}
        className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Provision Role Assignment
        </h2>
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
              placeholder="UUID from User Directory below"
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
              onChange={(e) => setRoleCode(e.target.value as CampusRole)}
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
              Department (Faculty / HOD / Student)
            </label>
            <select
              id={deptField}
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="">None / Institution-wide</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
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
      />

      {directory.provisioningRequests.some(
        (req) => String(req.status) === "pending"
      ) ? (
        <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pending Role Provisioning Requests
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Review pending registration role requests and click Prepare
              Approval to prefill the assignment form above.
            </p>
          </div>
          <ul className="space-y-2">
            {directory.provisioningRequests
              .filter((req) => String(req.status) === "pending")
              .map((req) => {
                const reqDeptId = req.department_id
                  ? String(req.department_id)
                  : "";
                const deptMatch = departments.find((d) => d.id === reqDeptId);
                return (
                  <li
                    key={String(req.id)}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-white px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-slate-900">
                        {String(req.target_email)}
                      </p>
                      <p className="text-slate-600">
                        {deptMatch
                          ? `${deptMatch.name} (${deptMatch.code})`
                          : "Institution-wide"}{" "}
                        &middot; Requested{" "}
                        {formatUtcToLocal(String(req.created_at))}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!req.target_user_id}
                      onClick={() => {
                        if (req.target_user_id) {
                          setTargetUserId(String(req.target_user_id));
                        }
                        if (reqDeptId) {
                          setDepartmentId(reqDeptId);
                        }
                        setRequestId(String(req.id));
                        setApprovalReference(`REQ-${String(req.id).slice(0, 8).toUpperCase()}`);
                      }}
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      Prepare Approval
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ) : null}

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={`Update account status to ${statusTarget?.nextStatus ?? ""}?`}
        description="Changing an account to suspended or deactivated immediately revokes active role assignments and invalidates active authentication sessions."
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
