/**
 * Campus Plus — Analytics Boundary
 * TRD Section 2.2:
 * - Owns: Permission-scoped aggregations and metric definitions.
 * - Must NOT own: Unfiltered access to raw complaint data.
 */

export const ANALYTICS_MODULE_INFO = {
  name: "analytics",
  phase: "09D/09E",
  status: "deferred",
  description: "Permission-scoped aggregations and metric definitions",
} as const;

export {
  applyKAnonymitySuppression,
  evaluateKAnonymityBucket,
  suppressSmallBuckets,
} from "./domain";
export type {
  SuppressionResult,
  AnalyticsBucket,
  SuppressedAnalyticsBucket,
} from "./domain";
export {
  GetScopedAnalyticsSummaryUseCase,
  ExportScopedAnalyticsUseCase,
  GetDashboardInsightsUseCase,
} from "./application";
export type {
  RoleDashboardSummaryDto,
  AnalyticsRepositoryPort,
  RawAnalyticsComplaintRow,
  RawDashboardInsightsSource,
  DashboardInsightsPort,
  MonthlyTrendPointDto,
  DepartmentComparisonRowDto,
  FacultyWorkloadItemDto,
  StatusCohortSliceDto,
  DashboardInsightsDto,
} from "./application";
