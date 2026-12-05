import { ApplicationError } from "@/shared/application";
import type { VerifiedIdentityContext } from "@/modules/identity";
import type { ReferencePolicyLookupPort } from "@/modules/administration";
import {
  applyKAnonymitySuppression,
  suppressSmallBuckets,
  type AnalyticsBucket,
  type SuppressedAnalyticsBucket,
} from "../domain";

export interface RoleDashboardSummaryDto {
  readonly totalVisibleCount: number | null;
  readonly openCount: number | null;
  readonly escalatedCount: number | null;
  readonly resolvedCount: number | null;
  readonly closedCount: number | null;
  readonly categoryBreakdown: readonly SuppressedAnalyticsBucket[];
  readonly kAnonymityThresholdApplied: number;
}

export interface AnalyticsRepositoryPort {
  fetchScopedRawSummary(): Promise<{
    readonly totalCount: number;
    readonly openCount: number;
    readonly escalatedCount: number;
    readonly resolvedCount: number;
    readonly closedCount: number;
    readonly byCategory: readonly AnalyticsBucket[];
  }>;
}

function neutralizeCsvCell(raw: string): string {
  const value = raw.replace(/"/g, '""');
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe}"`;
}

function assertAnalyticsAuthorized(
  actor: VerifiedIdentityContext,
  actionLabel: string
): void {
  if (
    actor.role !== "HOD" &&
    actor.role !== "Director" &&
    actor.role !== "Institutional Management"
  ) {
    throw new ApplicationError(
      "FORBIDDEN",
      `${actionLabel} is restricted to HOD, Director, and Institutional Management.`,
      403
    );
  }
}

export class GetScopedAnalyticsSummaryUseCase {
  constructor(
    private readonly analyticsRepo: AnalyticsRepositoryPort,
    private readonly policyLookup: ReferencePolicyLookupPort
  ) {}

  async execute(
    actor: VerifiedIdentityContext
  ): Promise<RoleDashboardSummaryDto> {
    assertAnalyticsAuthorized(actor, "Analytics summary");

    const [raw, threshold] = await Promise.all([
      this.analyticsRepo.fetchScopedRawSummary(),
      this.policyLookup.getMinAnalyticsGroupThreshold(),
    ]);

    if (threshold < 1) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Analytics k-anonymity configuration is invalid.",
        500
      );
    }

    return {
      totalVisibleCount: applyKAnonymitySuppression(raw.totalCount, threshold),
      openCount: applyKAnonymitySuppression(raw.openCount, threshold),
      escalatedCount: applyKAnonymitySuppression(raw.escalatedCount, threshold),
      resolvedCount: applyKAnonymitySuppression(raw.resolvedCount, threshold),
      closedCount: applyKAnonymitySuppression(raw.closedCount, threshold),
      categoryBreakdown: suppressSmallBuckets(raw.byCategory, threshold),
      kAnonymityThresholdApplied: threshold,
    };
  }
}

export class ExportScopedAnalyticsUseCase {
  constructor(
    private readonly summaryUseCase: GetScopedAnalyticsSummaryUseCase
  ) {}

  async execute(
    actor: VerifiedIdentityContext,
    format: "csv" | "json" = "csv"
  ): Promise<{
    readonly contentType: string;
    readonly filename: string;
    readonly body: string;
  }> {
    assertAnalyticsAuthorized(actor, "Analytics export");

    const summary = await this.summaryUseCase.execute(actor);

    if (format === "json") {
      return {
        contentType: "application/json; charset=utf-8",
        filename: "campus-plus-analytics.json",
        body: JSON.stringify(summary),
      };
    }

    const lines: string[] = [
      ["metric_or_category", "count", "suppressed", "k_threshold"].join(","),
      [
        neutralizeCsvCell("total_visible"),
        String(summary.totalVisibleCount ?? "SUPPRESSED"),
        String(summary.totalVisibleCount === null),
        String(summary.kAnonymityThresholdApplied),
      ].join(","),
      [
        neutralizeCsvCell("open"),
        String(summary.openCount ?? "SUPPRESSED"),
        String(summary.openCount === null),
        String(summary.kAnonymityThresholdApplied),
      ].join(","),
      [
        neutralizeCsvCell("escalated"),
        String(summary.escalatedCount ?? "SUPPRESSED"),
        String(summary.escalatedCount === null),
        String(summary.kAnonymityThresholdApplied),
      ].join(","),
      [
        neutralizeCsvCell("resolved"),
        String(summary.resolvedCount ?? "SUPPRESSED"),
        String(summary.resolvedCount === null),
        String(summary.kAnonymityThresholdApplied),
      ].join(","),
      [
        neutralizeCsvCell("closed"),
        String(summary.closedCount ?? "SUPPRESSED"),
        String(summary.closedCount === null),
        String(summary.kAnonymityThresholdApplied),
      ].join(","),
      ...summary.categoryBreakdown.map((b) =>
        [
          neutralizeCsvCell(b.label),
          String(b.count ?? "SUPPRESSED"),
          String(b.suppressed),
          String(summary.kAnonymityThresholdApplied),
        ].join(",")
      ),
    ];

    return {
      contentType: "text/csv; charset=utf-8",
      filename: "campus-plus-analytics.csv",
      body: lines.join("\n"),
    };
  }
}
