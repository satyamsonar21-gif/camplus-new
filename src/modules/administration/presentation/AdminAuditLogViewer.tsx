"use client";

import { useId, useMemo, useState } from "react";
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
  const filterId = useId();
  const [data, setData] =
    useState<PaginatedResult<AdminAuditRecordDto>>(initialData);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");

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

  const filteredRows = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return data.items;
    return data.items.filter(
      (r) =>
        r.actionType.toLowerCase().includes(trimmed) ||
        r.entityName.toLowerCase().includes(trimmed) ||
        r.entityId.toLowerCase().includes(trimmed) ||
        r.actorRoleSnapshot.toLowerCase().includes(trimmed)
    );
  }, [data.items, query]);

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
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Administrative Audit Trail
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Immutable log of role provisioning, status changes, policy updates,
            and audit inspections (FR-036).
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label
            htmlFor={filterId}
            className="block text-xs font-semibold text-slate-700"
          >
            Filter current page
          </label>
          <input
            id={filterId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Action, role, or entity..."
            className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          />
        </div>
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
        rows={filteredRows}
        getRowKey={(r) => String(r.id)}
        renderMobileCard={(r) => (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-slate-500">#{r.id}</span>
              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                {r.actionType}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900">
              {r.actorRoleSnapshot}
            </p>
            <p className="truncate text-xs text-slate-600">
              {r.entityName} ({r.entityId})
            </p>
            <p className="text-[11px] text-slate-500">
              {formatUtcToLocal(r.createdAt)}
            </p>
          </div>
        )}
        loading={loading}
        emptyTitle="No matching administrative audit records"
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
