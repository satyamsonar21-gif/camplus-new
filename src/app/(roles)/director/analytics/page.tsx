import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import { DonutChartCard, TrendLineChartCard } from "@/presentation";
import {
  getCachedDashboardInsights,
  getCachedScopedAnalyticsSummary,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorAnalyticsPage() {
  const { actor, container } = await requireRoleAccess("Director");
  const [summary, insights] = await Promise.all([
    getCachedScopedAnalyticsSummary(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);

  return (
    <div className="space-y-6">
      <AnalyticsDashboardPanel
        summary={summary}
        heading="Institution Performance Analytics"
        subtitle="Cross-departmental trend monitoring, escalation tracking, and CSV/JSON executive exports."
        canExport={true}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <DonutChartCard
          title="Complaints by Category"
          subtitle="Category breakdown with k-anonymity suppression"
          centerLabel="Total"
          totalCount={insights.cohorts.total}
          kThreshold={insights.kAnonymityThresholdApplied}
          items={insights.categoryBreakdown}
        />
        <TrendLineChartCard
          title="Complaints Trend (Last 6 Months)"
          subtitle="Institution-wide Submitted vs. Resolved"
          kThreshold={insights.kAnonymityThresholdApplied}
          points={insights.monthlyTrend}
        />
      </div>
    </div>
  );
}
