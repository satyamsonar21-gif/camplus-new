"use client";

import { useState } from "react";
import {
  AlertBanner,
  DataTable,
  KpiCard,
  extractSafeApiError,
  type DataTableColumn,
} from "@/presentation";
import type { RoleDashboardSummaryDto } from "../application";
import type { SuppressedAnalyticsBucket } from "../domain";

export interface AnalyticsDashboardPanelProps {
  readonly summary: RoleDashboardSummaryDto;
  readonly heading: string;
  readonly subtitle: string;
  readonly canExport?: boolean;
}

export function AnalyticsDashboardPanel({
  summary,
  heading,
  subtitle,
  canExport = false,
}: AnalyticsDashboardPanelProps) {
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"csv" | "json" | null>(
    null
  );

  const kLabel = `Suppressed (< ${summary.kAnonymityThresholdApplied})`;

  function formatMetric(value: number | null): string {
    return value === null ? kLabel : String(value);
  }

  async function handleExport(format: "csv" | "json") {
    setExportError(null);
    setExportingFormat(format);
    try {
      const res = await fetch(`/api/analytics/export?format=${format}`);
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(
          extractSafeApiError(payload, "Failed to export analytics report.")
        );
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `campus-plus-analytics.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Unable to export report."
      );
    } finally {
      setExportingFormat(null);
    }
  }

  const columns: readonly DataTableColumn<SuppressedAnalyticsBucket>[] = [
    {
      key: "bucket",
      header: "Category Group",
      render: (row) => <span className="font-medium">{row.label}</span>,
    },
    {
      key: "count",
      header: "Visible Count",
      align: "right",
      render: (row) =>
        row.suppressed || row.count === null ? (
          <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
            {kLabel}
          </span>
        ) : (
          <span className="font-semibold text-slate-900">{row.count}</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {heading}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        </div>

        {canExport ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport("csv")}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {exportingFormat === "csv" ? "Exporting CSV..." : "Export CSV"}
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport("json")}
              className="rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              {exportingFormat === "json" ? "Exporting JSON..." : "Export JSON"}
            </button>
          </div>
        ) : null}
      </div>

      {exportError ? (
        <AlertBanner
          variant="error"
          message={exportError}
          onDismiss={() => setExportError(null)}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Total Scoped"
          value={formatMetric(summary.totalVisibleCount)}
          subtitle={`Threshold k = ${summary.kAnonymityThresholdApplied}`}
        />
        <KpiCard
          label="Active / Open"
          value={formatMetric(summary.openCount)}
          tone="accent"
        />
        <KpiCard
          label="Escalated"
          value={formatMetric(summary.escalatedCount)}
          tone="danger"
        />
        <KpiCard
          label="Resolved"
          value={formatMetric(summary.resolvedCount)}
        />
        <KpiCard
          label="Closed"
          value={formatMetric(summary.closedCount)}
        />
      </div>

      <AlertBanner
        variant="info"
        message={`Aggregate privacy policy (k-anonymity): cohorts smaller than ${summary.kAnonymityThresholdApplied} case(s) are suppressed per institutional database configuration.`}
      />

      <DataTable
        caption="Aggregated complaint counts by category"
        columns={columns}
        rows={summary.categoryBreakdown}
        getRowKey={(row) => row.key}
        emptyTitle="No category breakdown available"
        emptyDescription="Category cohorts appear here once complaints match your institutional scope."
      />
    </div>
  );
}
