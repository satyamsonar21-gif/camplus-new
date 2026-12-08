"use client";

import { useState } from "react";
import NumberFlow from "@number-flow/react";
import {
  AlertBanner,
  DataTable,
  KpiCard,
  extractSafeApiError,
  useToast,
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
  const { pushToast } = useToast();
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"csv" | "json" | null>(
    null
  );

  const kLabel = `Suppressed (< ${summary.kAnonymityThresholdApplied})`;

  function formatMetric(value: number | null): string | number {
    return value === null ? kLabel : value;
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
      pushToast({
        variant: "success",
        title: `Analytics report exported (${format.toUpperCase()})`,
        description: `Saved campus-plus-analytics.${format}`,
      });
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Unable to export report."
      );
    } finally {
      setExportingFormat(null);
    }
  }

  const maxBucketCount = summary.categoryBreakdown.reduce((max, row) => {
    if (row.suppressed || row.count === null) return max;
    return Math.max(max, row.count);
  }, 0);

  const columns: readonly DataTableColumn<SuppressedAnalyticsBucket>[] = [
    {
      key: "bucket",
      header: "Category Group",
      render: (row) => <span className="font-medium text-slate-900">{row.label}</span>,
    },
    {
      key: "distribution",
      header: "Cohort Distribution",
      render: (row) => {
        if (row.suppressed || row.count === null) {
          return (
            <span className="text-xs italic text-slate-500">
              Bar hidden under k-anonymity guard
            </span>
          );
        }
        const pct =
          maxBucketCount > 0
            ? Math.max(6, Math.round((row.count / maxBucketCount) * 100))
            : 0;
        return (
          <div className="h-2.5 w-36 overflow-hidden rounded-full bg-slate-100">
            <div
              className="cp-bar-grow h-full rounded-full bg-indigo-700"
              style={{ width: `${pct}%` }}
            />
          </div>
        );
      },
    },
    {
      key: "count",
      header: "Visible Count",
      align: "right",
      render: (row) =>
        row.suppressed || row.count === null ? (
          <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
            {kLabel}
          </span>
        ) : (
          <span className="font-semibold tabular-nums text-slate-900">
            <NumberFlow value={row.count} respectMotionPreference className="tabular-nums" />
          </span>
        ),
    },
  ];

  const cohortSegments = [
    {
      key: "open",
      label: "Active / Open",
      count: summary.openCount,
      barClass: "bg-indigo-700",
    },
    {
      key: "escalated",
      label: "Escalated",
      count: summary.escalatedCount,
      barClass: "bg-rose-600",
    },
    {
      key: "resolved",
      label: "Resolved",
      count: summary.resolvedCount,
      barClass: "bg-emerald-600",
    },
    {
      key: "closed",
      label: "Closed",
      count: summary.closedCount,
      barClass: "bg-slate-600",
    },
  ] as const;

  const maxSegmentCount = cohortSegments.reduce(
    (max, seg) => (seg.count === null ? max : Math.max(max, seg.count)),
    0
  );

  const canComputeRates =
    summary.totalVisibleCount !== null && summary.totalVisibleCount > 0;
  const completedVisibleCount =
    summary.resolvedCount !== null && summary.closedCount !== null
      ? summary.resolvedCount + summary.closedCount
      : null;
  const resolutionRatePct =
    canComputeRates && completedVisibleCount !== null
      ? Math.round((completedVisibleCount / summary.totalVisibleCount!) * 100)
      : null;
  const escalationRatePct =
    canComputeRates && summary.escalatedCount !== null
      ? Math.round((summary.escalatedCount / summary.totalVisibleCount!) * 100)
      : null;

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
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              {exportingFormat === "csv" ? "Exporting CSV..." : "Export CSV"}
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport("json")}
              className="rounded-xl bg-indigo-800 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-900 disabled:opacity-50"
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
          staggerIndex={0}
          label="Total Scoped"
          value={formatMetric(summary.totalVisibleCount)}
          subtitle={`Threshold k = ${summary.kAnonymityThresholdApplied}`}
        />
        <KpiCard
          staggerIndex={1}
          label="Active / Open"
          value={formatMetric(summary.openCount)}
          tone="accent"
        />
        <KpiCard
          staggerIndex={2}
          label="Escalated"
          value={formatMetric(summary.escalatedCount)}
          tone="danger"
        />
        <KpiCard
          staggerIndex={3}
          label="Resolved"
          value={formatMetric(summary.resolvedCount)}
        />
        <KpiCard
          staggerIndex={4}
          label="Closed"
          value={formatMetric(summary.closedCount)}
        />
      </div>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Status Cohort Breakdown &amp; Trends
            </h2>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-900">
              Completion rate:{" "}
              {resolutionRatePct !== null ? (
                <NumberFlow
                  value={resolutionRatePct}
                  suffix="%"
                  respectMotionPreference
                  className="tabular-nums"
                />
              ) : (
                kLabel
              )}
            </span>
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-rose-900">
              Escalation ratio:{" "}
              {escalationRatePct !== null ? (
                <NumberFlow
                  value={escalationRatePct}
                  suffix="%"
                  respectMotionPreference
                  className="tabular-nums"
                />
              ) : (
                kLabel
              )}
            </span>
          </div>
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900">
            k-anonymity threshold: {summary.kAnonymityThresholdApplied}
          </span>
        </div>
        <div className="space-y-3">
          {cohortSegments.map((seg, idx) => {
            const suppressed = seg.count === null;
            const pct =
              !suppressed && maxSegmentCount > 0
                ? Math.max(4, Math.round((seg.count / maxSegmentCount) * 100))
                : 0;
            return (
              <div key={seg.key} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700">{seg.label}</span>
                  {suppressed ? (
                    <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                      {kLabel}
                    </span>
                  ) : (
                    <span className="font-semibold tabular-nums text-slate-900">
                      <NumberFlow
                        value={seg.count}
                        respectMotionPreference
                        className="tabular-nums"
                      />
                    </span>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  {!suppressed ? (
                    <div
                      className={`cp-bar-grow h-full rounded-full ${seg.barClass}`}
                      style={{
                        width: `${pct}%`,
                        animationDelay: `${idx * 60}ms`,
                      }}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AlertBanner
        variant="info"
        message={`Aggregate privacy policy (k-anonymity): cohorts smaller than ${summary.kAnonymityThresholdApplied} case(s) are suppressed per institutional database configuration.`}
      />

      <DataTable
        caption="Aggregated complaint counts by category"
        columns={columns}
        rows={summary.categoryBreakdown}
        getRowKey={(row) => row.key}
        renderMobileCard={(row) => (
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-medium text-slate-900">
              {row.label}
            </span>
            {row.suppressed || row.count === null ? (
              <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
                {kLabel}
              </span>
            ) : (
              <span className="shrink-0 font-display text-base font-bold tabular-nums text-slate-900">
                <NumberFlow
                  value={row.count}
                  respectMotionPreference
                  className="tabular-nums"
                />
              </span>
            )}
          </div>
        )}
        emptyTitle="No category breakdown available"
        emptyDescription="Category cohorts appear here once complaints match your institutional scope."
      />
    </div>
  );
}
