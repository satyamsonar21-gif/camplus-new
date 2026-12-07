import { ApplicationError } from "@/shared/application";
import type { ComplaintStatus } from "@/shared/domain";
import type { VerifiedIdentityContext } from "@/modules/identity";
import type {
  AssignableHandlerDto,
  ReferencePolicyLookupPort,
} from "@/modules/administration";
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

export interface RawAnalyticsComplaintRow {
  readonly id: string;
  readonly status: ComplaintStatus;
  readonly priority: string;
  readonly departmentId: string;
  readonly categoryId: string;
  readonly currentAssigneeId: string | null;
  readonly slaDueAt: string | null;
  readonly createdAt: string;
  readonly resolvedAt: string | null;
}

export interface RawDashboardInsightsSource {
  readonly complaints: readonly RawAnalyticsComplaintRow[];
  readonly departments: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  }[];
  readonly categories: readonly {
    readonly id: string;
    readonly name: string;
  }[];
}

export interface DashboardInsightsPort {
  fetchRawDashboardInsightsSource(): Promise<RawDashboardInsightsSource>;
}

export interface MonthlyTrendPointDto {
  readonly monthKey: string;
  readonly monthLabel: string;
  readonly submittedCount: number | null;
  readonly resolvedCount: number | null;
  readonly rawSubmittedCount: number;
  readonly rawResolvedCount: number;
  readonly submittedSuppressed: boolean;
  readonly resolvedSuppressed: boolean;
}

export interface DepartmentComparisonRowDto {
  readonly departmentId: string;
  readonly code: string;
  readonly name: string;
  readonly totalCount: number | null;
  readonly activeCount: number | null;
  readonly resolvedCount: number | null;
  readonly escalatedCount: number | null;
  readonly slaCompliancePct: number | null;
  readonly suppressed: boolean;
}

export interface FacultyWorkloadItemDto {
  readonly userId: string;
  readonly fullName: string;
  readonly role: string;
  readonly departmentId: string | null;
  readonly activeAssignedCount: number;
  readonly resolvedAssignedCount: number;
  readonly totalAssignedCount: number;
}

export interface StatusCohortSliceDto {
  readonly key: string;
  readonly label: string;
  readonly count: number | null;
  readonly rawCount: number;
  readonly suppressed: boolean;
  readonly color: string;
}

export interface DashboardInsightsDto {
  readonly kAnonymityThresholdApplied: number;
  readonly cohorts: {
    readonly total: number | null;
    readonly incoming: number | null;
    readonly unassigned: number | null;
    readonly active: number | null;
    readonly inProgress: number | null;
    readonly awaitingInfo: number | null;
    readonly escalated: number | null;
    readonly resolved: number | null;
    readonly closed: number | null;
    readonly overdue: number | null;
    readonly criticalOrUrgent: number | null;
  };
  readonly operational: {
    readonly total: number;
    readonly incoming: number;
    readonly unassigned: number;
    readonly active: number;
    readonly inProgress: number;
    readonly awaitingInfo: number;
    readonly escalated: number;
    readonly resolved: number;
    readonly closed: number;
    readonly overdue: number;
    readonly criticalOrUrgent: number;
  };
  readonly avgResolutionDays: {
    readonly value: number | null;
    readonly sampleSize: number;
    readonly suppressed: boolean;
  };
  readonly slaCompliance: {
    readonly pct: number | null;
    readonly sampleSize: number;
    readonly suppressed: boolean;
  };
  readonly statusBreakdown: readonly StatusCohortSliceDto[];
  readonly categoryBreakdown: readonly (SuppressedAnalyticsBucket & {
    readonly color: string;
  })[];
  readonly monthlyTrend: readonly MonthlyTrendPointDto[];
  readonly departmentComparison: readonly DepartmentComparisonRowDto[];
  readonly facultyWorkload: readonly FacultyWorkloadItemDto[];
  readonly quickInsights: {
    readonly topCategoryLabel: string | null;
    readonly topDepartmentLabel: string | null;
    readonly escalationRatePct: number | null;
    readonly avgResolutionLabel: string;
    readonly slaComplianceLabel: string;
  };
}

const CHART_PALETTE = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#7c3aed",
  "#ea580c",
  "#0d9488",
  "#e11d48",
] as const;

const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});

function buildRecentSixMonths(referenceDate: Date): readonly {
  readonly key: string;
  readonly label: string;
}[] {
  const months: Array<{ key: string; label: string }> = [];
  const baseYear = referenceDate.getUTCFullYear();
  const baseMonth = referenceDate.getUTCMonth();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(baseYear, baseMonth - offset, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    months.push({
      key: `${y}-${m}`,
      label: MONTH_FORMATTER.format(d),
    });
  }
  return months;
}

function isSlaMet(
  row: RawAnalyticsComplaintRow,
  nowMs: number
): boolean | null {
  if (!row.slaDueAt) return null;
  const dueMs = Date.parse(row.slaDueAt);
  if (Number.isNaN(dueMs)) return null;
  if (row.resolvedAt) {
    const resolvedMs = Date.parse(row.resolvedAt);
    return !Number.isNaN(resolvedMs) && resolvedMs <= dueMs;
  }
  return nowMs <= dueMs;
}

export class GetDashboardInsightsUseCase {
  constructor(
    private readonly insightsPort: DashboardInsightsPort,
    private readonly policyLookup: ReferencePolicyLookupPort
  ) {}

  async execute(
    actor: VerifiedIdentityContext,
    handlers: readonly AssignableHandlerDto[] = []
  ): Promise<DashboardInsightsDto> {
    assertAnalyticsAuthorized(actor, "Dashboard insights");

    const scopeKey = `${actor.userId}:${actor.role}:${actor.departmentId ?? ""}`;
    const [source, threshold] = await loadCachedInsightsSource(
      this,
      scopeKey,
      () =>
        Promise.all([
          this.insightsPort.fetchRawDashboardInsightsSource(),
          this.policyLookup.getMinAnalyticsGroupThreshold(),
        ] as const)
    );

    if (threshold < 1) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Analytics k-anonymity configuration is invalid.",
        500
      );
    }

    const now = new Date();
    const nowMs = now.getTime();
    const rows = source.complaints;

    let incoming = 0;
    let unassigned = 0;
    let inProgress = 0;
    let awaitingInfo = 0;
    let escalated = 0;
    let resolvedOnly = 0;
    let closed = 0;
    let overdue = 0;
    let criticalOrUrgent = 0;

    let resolutionDaysSum = 0;
    let resolutionSampleSize = 0;
    let slaTrackedCount = 0;
    let slaMetCount = 0;

    const categoryCounts = new Map<string, number>();

    for (const row of rows) {
      const isFinished = row.status === "Resolved" || row.status === "Closed";

      if (row.status === "Submitted" || row.status === "Under review") {
        incoming += 1;
      } else if (
        row.status === "Assigned" ||
        row.status === "In progress" ||
        row.status === "Forwarded"
      ) {
        inProgress += 1;
      } else if (row.status === "Awaiting information") {
        awaitingInfo += 1;
      } else if (row.status === "Escalated") {
        escalated += 1;
      } else if (row.status === "Resolved") {
        resolvedOnly += 1;
      } else if (row.status === "Closed") {
        closed += 1;
      }

      if (!isFinished && !row.currentAssigneeId) {
        unassigned += 1;
      }

      if (row.priority === "Urgent" || row.priority === "Critical") {
        criticalOrUrgent += 1;
      }

      if (!isFinished && row.slaDueAt) {
        const dueMs = Date.parse(row.slaDueAt);
        if (!Number.isNaN(dueMs) && nowMs > dueMs) {
          overdue += 1;
        }
      }

      if (row.resolvedAt) {
        const createdMs = Date.parse(row.createdAt);
        const resolvedMs = Date.parse(row.resolvedAt);
        if (
          !Number.isNaN(createdMs) &&
          !Number.isNaN(resolvedMs) &&
          resolvedMs >= createdMs
        ) {
          resolutionDaysSum += (resolvedMs - createdMs) / 86_400_000;
          resolutionSampleSize += 1;
        }
      }

      const slaOutcome = isSlaMet(row, nowMs);
      if (slaOutcome !== null) {
        slaTrackedCount += 1;
        if (slaOutcome) slaMetCount += 1;
      }

      categoryCounts.set(
        row.categoryId,
        (categoryCounts.get(row.categoryId) ?? 0) + 1
      );
    }

    const total = rows.length;
    const resolvedTotal = resolvedOnly + closed;
    const activeTotal = total - resolvedTotal;

    const avgResolutionSuppressed =
      resolutionSampleSize > 0 && resolutionSampleSize < threshold;
    const avgResolutionValue =
      resolutionSampleSize === 0 || avgResolutionSuppressed
        ? null
        : Number((resolutionDaysSum / resolutionSampleSize).toFixed(1));

    const slaComplianceSuppressed =
      slaTrackedCount > 0 && slaTrackedCount < threshold;
    const slaCompliancePct =
      slaTrackedCount === 0 || slaComplianceSuppressed
        ? null
        : Math.round((slaMetCount / slaTrackedCount) * 100);

    const catNameMap = new Map(source.categories.map((c) => [c.id, c.name]));
    const rawCategoryBuckets: AnalyticsBucket[] = Array.from(
      categoryCounts.entries()
    )
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({
        key: id,
        label: catNameMap.get(id) ?? "Category",
        count,
      }));

    const suppressedCatBuckets = suppressSmallBuckets(
      rawCategoryBuckets,
      threshold
    ).map((b, idx) => ({
      ...b,
      color: CHART_PALETTE[idx % CHART_PALETTE.length] ?? "#2563eb",
    }));

    const statusRawSlices: Array<{
      key: string;
      label: string;
      rawCount: number;
      color: string;
    }> = [
      {
        key: "incoming",
        label: "Submitted / Under Review",
        rawCount: incoming,
        color: "#64748b",
      },
      {
        key: "in_progress",
        label: "In Progress",
        rawCount: inProgress,
        color: "#2563eb",
      },
      {
        key: "awaiting",
        label: "Awaiting Response",
        rawCount: awaitingInfo,
        color: "#f59e0b",
      },
      {
        key: "escalated",
        label: "Escalated",
        rawCount: escalated,
        color: "#e11d48",
      },
      {
        key: "resolved",
        label: "Resolved & Closed",
        rawCount: resolvedTotal,
        color: "#10b981",
      },
    ];

    const statusBreakdown: StatusCohortSliceDto[] = statusRawSlices.map((s) => {
      const count = applyKAnonymitySuppression(s.rawCount, threshold);
      return {
        key: s.key,
        label: s.label,
        count,
        rawCount: s.rawCount,
        suppressed: count === null,
        color: s.color,
      };
    });

    const recentMonths = buildRecentSixMonths(now);
    const submittedByMonth = new Map<string, number>();
    const resolvedByMonth = new Map<string, number>();
    for (const row of rows) {
      const createdKey = row.createdAt.slice(0, 7);
      submittedByMonth.set(createdKey, (submittedByMonth.get(createdKey) ?? 0) + 1);
      if (row.resolvedAt) {
        const resKey = row.resolvedAt.slice(0, 7);
        resolvedByMonth.set(resKey, (resolvedByMonth.get(resKey) ?? 0) + 1);
      }
    }

    const monthlyTrend: MonthlyTrendPointDto[] = recentMonths.map((m) => {
      const rawSub = submittedByMonth.get(m.key) ?? 0;
      const rawRes = resolvedByMonth.get(m.key) ?? 0;
      const subK = applyKAnonymitySuppression(rawSub, threshold);
      const resK = applyKAnonymitySuppression(rawRes, threshold);
      return {
        monthKey: m.key,
        monthLabel: m.label,
        submittedCount: subK,
        resolvedCount: resK,
        rawSubmittedCount: rawSub,
        rawResolvedCount: rawRes,
        submittedSuppressed: subK === null,
        resolvedSuppressed: resK === null,
      };
    });

    const departmentComparison: DepartmentComparisonRowDto[] =
      source.departments.map((dept) => {
        const deptRows = rows.filter((r) => r.departmentId === dept.id);
        const deptTotal = deptRows.length;
        const deptResolved = deptRows.filter(
          (r) => r.status === "Resolved" || r.status === "Closed"
        ).length;
        const deptActive = deptTotal - deptResolved;
        const deptEscalated = deptRows.filter(
          (r) => r.status === "Escalated"
        ).length;

        let deptSlaTracked = 0;
        let deptSlaMet = 0;
        for (const dr of deptRows) {
          const outcome = isSlaMet(dr, nowMs);
          if (outcome !== null) {
            deptSlaTracked += 1;
            if (outcome) deptSlaMet += 1;
          }
        }

        const totalK = applyKAnonymitySuppression(deptTotal, threshold);
        const suppressed = totalK === null;
        const deptSlaK =
          deptSlaTracked === 0 || deptSlaTracked < threshold
            ? null
            : Math.round((deptSlaMet / deptSlaTracked) * 100);

        return {
          departmentId: dept.id,
          code: dept.code,
          name: dept.name,
          totalCount: totalK,
          activeCount: suppressed
            ? null
            : applyKAnonymitySuppression(deptActive, threshold),
          resolvedCount: suppressed
            ? null
            : applyKAnonymitySuppression(deptResolved, threshold),
          escalatedCount: suppressed
            ? null
            : applyKAnonymitySuppression(deptEscalated, threshold),
          slaCompliancePct: deptSlaK,
          suppressed,
        };
      });

    const assigneeStats = new Map<
      string,
      { active: number; resolved: number; total: number }
    >();
    for (const row of rows) {
      if (!row.currentAssigneeId) continue;
      const cur = assigneeStats.get(row.currentAssigneeId) ?? {
        active: 0,
        resolved: 0,
        total: 0,
      };
      cur.total += 1;
      if (row.status === "Resolved" || row.status === "Closed") {
        cur.resolved += 1;
      } else {
        cur.active += 1;
      }
      assigneeStats.set(row.currentAssigneeId, cur);
    }

    const facultyWorkload: FacultyWorkloadItemDto[] = handlers
      .filter((h) => h.role === "Faculty" || actor.role !== "HOD")
      .map((h) => {
        const s = assigneeStats.get(h.userId) ?? {
          active: 0,
          resolved: 0,
          total: 0,
        };
        return {
          userId: h.userId,
          fullName: h.fullName,
          role: h.role,
          departmentId: h.departmentId,
          activeAssignedCount: s.active,
          resolvedAssignedCount: s.resolved,
          totalAssignedCount: s.total,
        };
      })
      .sort((a, b) => b.activeAssignedCount - a.activeAssignedCount);

    const visibleCategories = suppressedCatBuckets.filter(
      (b) => !b.suppressed && (b.count ?? 0) > 0
    );
    const visibleDepartments = departmentComparison
      .filter((d) => !d.suppressed && (d.totalCount ?? 0) > 0)
      .sort((a, b) => (b.totalCount ?? 0) - (a.totalCount ?? 0));

    const totalK = applyKAnonymitySuppression(total, threshold);
    const escalatedK = applyKAnonymitySuppression(escalated, threshold);
    const escalationRatePct =
      totalK === null || totalK === 0 || escalatedK === null
        ? null
        : Math.round((escalatedK / totalK) * 100);

    return {
      kAnonymityThresholdApplied: threshold,
      cohorts: {
        total: totalK,
        incoming: applyKAnonymitySuppression(incoming, threshold),
        unassigned: applyKAnonymitySuppression(unassigned, threshold),
        active: applyKAnonymitySuppression(activeTotal, threshold),
        inProgress: applyKAnonymitySuppression(inProgress, threshold),
        awaitingInfo: applyKAnonymitySuppression(awaitingInfo, threshold),
        escalated: escalatedK,
        resolved: applyKAnonymitySuppression(resolvedTotal, threshold),
        closed: applyKAnonymitySuppression(closed, threshold),
        overdue: applyKAnonymitySuppression(overdue, threshold),
        criticalOrUrgent: applyKAnonymitySuppression(criticalOrUrgent, threshold),
      },
      operational: {
        total,
        incoming,
        unassigned,
        active: activeTotal,
        inProgress,
        awaitingInfo,
        escalated,
        resolved: resolvedTotal,
        closed,
        overdue,
        criticalOrUrgent,
      },
      avgResolutionDays: {
        value: avgResolutionValue,
        sampleSize: resolutionSampleSize,
        suppressed: avgResolutionSuppressed,
      },
      slaCompliance: {
        pct: slaCompliancePct,
        sampleSize: slaTrackedCount,
        suppressed: slaComplianceSuppressed,
      },
      statusBreakdown,
      categoryBreakdown: suppressedCatBuckets,
      monthlyTrend,
      departmentComparison,
      facultyWorkload,
      quickInsights: {
        topCategoryLabel:
          visibleCategories[0]?.label ??
          (rawCategoryBuckets[0] ? `Suppressed (< ${threshold})` : null),
        topDepartmentLabel:
          visibleDepartments[0]?.name ??
          (rows.length > 0 ? `Suppressed (< ${threshold})` : null),
        escalationRatePct,
        avgResolutionLabel: avgResolutionSuppressed
          ? `Suppressed (< ${threshold})`
          : avgResolutionValue !== null
            ? `${avgResolutionValue} Days`
            : "No resolved cases yet",
        slaComplianceLabel: slaComplianceSuppressed
          ? `Suppressed (< ${threshold})`
          : slaCompliancePct !== null
            ? `${slaCompliancePct}%`
            : "No active SLA records",
      },
    };
  }
}

const insightsSourceCache = new WeakMap<
  object,
  Map<string, Promise<unknown>>
>();

function loadCachedInsightsSource<T>(
  useCase: object,
  scopeKey: string,
  loader: () => Promise<T>
): Promise<T> {
  let byScope = insightsSourceCache.get(useCase);
  if (!byScope) {
    byScope = new Map();
    insightsSourceCache.set(useCase, byScope);
  }
  const existing = byScope.get(scopeKey);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = loader().catch((err) => {
    byScope.delete(scopeKey);
    throw err;
  });
  byScope.set(scopeKey, promise);
  return promise;
}
