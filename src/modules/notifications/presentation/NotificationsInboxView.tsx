"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import {
  AlertBanner,
  DataTable,
  extractSafeApiError,
  formatUtcToLocal,
  useToast,
  type DataTableColumn,
} from "@/presentation";
import type { PaginatedResult } from "@/shared/application";
import type { NotificationItemDto } from "../application";

export interface NotificationsInboxViewProps {
  readonly complaintDetailBasePath: string | null;
  readonly initialData: PaginatedResult<NotificationItemDto>;
}

export function NotificationsInboxView({
  complaintDetailBasePath,
  initialData,
}: NotificationsInboxViewProps) {
  const { pushToast } = useToast();
  const [data, setData] = useState<PaginatedResult<NotificationItemDto>>(
    initialData
  );
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPage = useCallback(async (page: number) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/notifications?page=${page}&pageSize=${data.pageSize}`
      );
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload) {
        throw new Error(
          extractSafeApiError(payload, "Failed to load notifications.")
        );
      }
      setData(payload as PaginatedResult<NotificationItemDto>);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to load notifications."
      );
    } finally {
      setLoading(false);
    }
  }, [data.pageSize]);

  async function handleMarkRead(notificationId: number) {
    setBusyId(notificationId);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          extractSafeApiError(payload, "Failed to mark notification as read.")
        );
      }
      setData((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === notificationId
            ? { ...item, readAt: new Date().toISOString() }
            : item
        ),
      }));
      pushToast({
        variant: "info",
        title: "Notification marked as read",
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to mark notification read."
      );
    } finally {
      setBusyId(null);
    }
  }

  const columns: readonly DataTableColumn<NotificationItemDto>[] = [
    {
      key: "eventType",
      header: "Event",
      render: (item) => (
        <div className="flex items-start gap-2">
          {!item.readAt ? (
            <span
              aria-hidden="true"
              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-700"
            />
          ) : null}
          <div>
            <p
              className={`font-semibold ${
                item.readAt ? "text-slate-700" : "text-slate-900"
              }`}
            >
              {item.eventType}
              {item.payload.trackingRef ? ` · ${item.payload.trackingRef}` : ""}
            </p>
            {item.payload.summary ? (
              <p className="mt-0.5 text-xs text-slate-600">
                {item.payload.summary}
              </p>
            ) : null}
            {item.complaintId && complaintDetailBasePath ? (
              <Link
                href={`${complaintDetailBasePath}/${item.complaintId}`}
                className="mt-1 inline-block text-xs font-medium text-indigo-800 hover:underline"
              >
                Open complaint &rarr;
              </Link>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "channel",
      header: "Channel",
      render: (item) => (
        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
          {item.channel}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Sent",
      render: (item) => (
        <span className="text-xs text-slate-600">
          {formatUtcToLocal(item.createdAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "right",
      render: (item) =>
        item.readAt ? (
          <span className="text-xs text-slate-500">Read</span>
        ) : (
          <button
            type="button"
            disabled={busyId === item.id}
            onClick={() => void handleMarkRead(item.id)}
            className="rounded-lg bg-indigo-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-900 disabled:opacity-50"
          >
            {busyId === item.id ? "Updating..." : "Mark read"}
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Status updates, clarification requests, and case activity delivered to
          your account.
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
        caption="Notifications list"
        columns={columns}
        rows={data.items}
        getRowKey={(item) => String(item.id)}
        renderMobileCard={(item) => (
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {!item.readAt ? (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-indigo-700"
                  />
                ) : null}
                <p
                  className={`truncate text-sm font-semibold ${
                    item.readAt ? "text-slate-700" : "text-slate-900"
                  }`}
                >
                  {item.eventType}
                </p>
              </div>
              <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {item.channel}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {formatUtcToLocal(item.createdAt)}
            </p>
            {item.payload.summary ? (
              <p className="text-xs text-slate-700">{item.payload.summary}</p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              {item.complaintId ? (
                <Link
                  href={`${complaintDetailBasePath}/${item.complaintId}`}
                  className="text-xs font-semibold text-indigo-800 hover:underline"
                >
                  Open complaint &rarr;
                </Link>
              ) : (
                <span />
              )}
              {item.readAt ? (
                <span className="text-xs text-slate-500">Read</span>
              ) : (
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void handleMarkRead(item.id)}
                  className="rounded-lg bg-indigo-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-900 disabled:opacity-50"
                >
                  {busyId === item.id ? "Updating..." : "Mark read"}
                </button>
              )}
            </div>
          </div>
        )}
        loading={loading}
        emptyTitle="No notifications yet"
        emptyDescription="Updates on your complaints and clarifications will appear here."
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
