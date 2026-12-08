import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import { DonutChartCard, TrendLineChartCard } from "@/presentation";
import {
  getCachedDashboardInsights,
  getCachedScopedAnalyticsSummary,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementReportsPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );
  const [summary, insights] = await Promise.all([
    getCachedScopedAnalyticsSummary(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);

  return (
    <div className="space-y-6">
      <AnalyticsDashboardPanel
        summary={summary}
        heading="Institutional Aggregate Reports"
        subtitle="Anonymized institution-level reporting with k-anonymity suppression and export controls."
        canExport={true}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <DonutChartCard
          title="Complaints by Category"
          subtitle="Category breakdown under k-anonymity threshold"
          centerLabel="Total"
          totalCount={insights.cohorts.total}
          kThreshold={insights.kAnonymityThresholdApplied}
          items={insights.categoryBreakdown}
        />
        <TrendLineChartCard
          title="Complaints Trend (Last 6 Months)"
          subtitle="Monthly Submitted vs. Resolved cohort counts"
          kThreshold={insights.kAnonymityThresholdApplied}
          points={insights.monthlyTrend}
        />
      </div>
    </div>
  );
}
