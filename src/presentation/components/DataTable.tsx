"use client";

import type { ReactNode } from "react";

export interface DataTableColumn<T> {
  readonly key: string;
  readonly header: string;
  readonly align?: "left" | "right";
  readonly render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  readonly caption: string;
  readonly columns: readonly DataTableColumn<T>[];
  readonly rows: readonly T[];
  readonly getRowKey: (row: T) => string;
  readonly renderMobileCard?: (row: T) => ReactNode;
  readonly loading?: boolean;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly pagination?: {
    readonly page: number;
    readonly pageSize: number;
    readonly totalCount: number;
    readonly onPageChange: (nextPage: number) => void;
  };
}

export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowKey,
  renderMobileCard,
  loading = false,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting filters or check back later.",
  pagination,
}: DataTableProps<T>) {
  const totalPages = pagination
    ? Math.max(1, Math.ceil(pagination.totalCount / pagination.pageSize))
    : 1;

  const emptyBlock = (
    <div className="mx-auto flex max-w-sm flex-col items-center px-4 py-12 text-center text-slate-600">
      <div
        aria-hidden="true"
        className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
          <path
            fillRule="evenodd"
            d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z"
            clipRule="evenodd"
          />
        </svg>
      </div>
      <p className="font-semibold text-slate-900">{emptyTitle}</p>
      <p className="mt-1 text-xs text-slate-600">{emptyDescription}</p>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs">
      {renderMobileCard ? (
        <div className="md:hidden">
          {loading ? (
            <div className="divide-y divide-slate-100" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={`m-skeleton-${idx}`} className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="cp-shimmer h-4 w-28 rounded" />
                    <div className="cp-shimmer h-5 w-20 rounded-full" />
                  </div>
                  <div className="cp-shimmer h-4 w-3/4 rounded" />
                  <div className="cp-shimmer h-3 w-1/2 rounded" />
                </div>
              ))}
            </div>
          ) : rows.length === 0 ? (
            emptyBlock
          ) : (
            <ul className="divide-y divide-slate-100" aria-label={caption}>
              {rows.map((row) => (
                <li key={getRowKey(row)} className="p-4">
                  {renderMobileCard(row)}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <div className={renderMobileCard ? "hidden overflow-x-auto md:block" : "overflow-x-auto"}>
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-slate-50/90 text-xs font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3.5 whitespace-nowrap ${
                    col.align === "right" ? "text-right" : "text-left"
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} aria-hidden="true">
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3.5">
                      <div className="cp-shimmer h-4 w-24 rounded" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>{emptyBlock}</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={getRowKey(row)}
                  className="transition-colors duration-150 hover:bg-indigo-50/40"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 text-slate-800 ${
                        col.align === "right" ? "text-right" : "text-left"
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalCount > 0 ? (
        <nav
          aria-label="Pagination"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs text-slate-700"
        >
          <span>
            Page <strong className="text-slate-900">{pagination.page}</strong> of{" "}
            <strong className="text-slate-900">{totalPages}</strong> (
            {pagination.totalCount} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || pagination.page <= 1}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={loading || pagination.page >= totalPages}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
