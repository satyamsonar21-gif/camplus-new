"use client";

import { useState } from "react";
import {
  AlertBanner,
  DataTable,
  extractSafeApiError,
  formatUtcToLocal,
  type DataTableColumn,
} from "@/presentation";
import type { PaginatedResult } from "@/shared/application";
import type { AdminAuditRecordDto } from "../application";

export interface AdminAuditLogViewerProps {
  readonly initialData: PaginatedResult<AdminAuditRecordDto>;
}

export function AdminAuditLogViewer({ initialData }: AdminAuditLogViewerProps) {
  const [data, setData] =
    useState<PaginatedResult<AdminAuditRecordDto>>(initialData);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function loadPage(page: number) {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/admin/audit-logs?page=${page}&pageSize=${data.pageSize}`
      );
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload) {
        throw new Error(
          extractSafeApiError(payload, "Failed to load audit logs.")
        );
      }
      setData(payload as PaginatedResult<AdminAuditRecordDto>);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to load audit logs."
      );
    } finally {
      setLoading(false);
    }
  }

  const columns: readonly DataTableColumn<AdminAuditRecordDto>[] = [
    {
      key: "id",
      header: "Event #",
      render: (r) => <span className="font-mono text-xs">{r.id}</span>,
    },
    {
      key: "actorRole",
      header: "Actor Role",
      render: (r) => (
        <span className="font-medium text-slate-900">
          {r.actorRoleSnapshot}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (r) => (
        <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs">
          {r.actionType}
        </span>
      ),
    },
    {
      key: "entity",
      header: "Entity",
      render: (r) => (
        <span className="text-xs text-slate-700">
          {r.entityName} ({r.entityId})
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Timestamp",
      render: (r) => (
        <span className="text-xs text-slate-600">
          {formatUtcToLocal(r.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Administrative Audit Trail
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Immutable log of role provisioning, status changes, policy updates,
          and audit inspections (FR-036).
        </p>
      </div>

      {errorMessage ? (
        <AlertBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}

      <DataTable
        caption="Administrative Audit Logs"
        columns={columns}
        rows={data.items}
        getRowKey={(r) => String(r.id)}
        loading={loading}
        emptyTitle="No administrative audit records recorded"
        pagination={{
          page: data.page,
          pageSize: data.pageSize,
          totalCount: data.totalCount,
          onPageChange: (nextPage) => void loadPage(nextPage),
        }}
      />
    </div>
  );
}
