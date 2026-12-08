import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import { DonutChartCard, TrendLineChartCard } from "@/presentation";
import {
  getCachedDashboardInsights,
  getCachedScopedAnalyticsSummary,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodAnalyticsPage() {
  const { actor, container } = await requireRoleAccess("HOD");
  const [summary, insights] = await Promise.all([
    getCachedScopedAnalyticsSummary(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);

  return (
    <div className="space-y-6">
      <AnalyticsDashboardPanel
        summary={summary}
        heading="Department Reports & Analytics"
        subtitle="Aggregated departmental complaint performance with database-governed k-anonymity protection."
        canExport={true}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <DonutChartCard
          title="Department Status Cohorts"
          subtitle="Protected under k-anonymity threshold"
          centerLabel="Dept"
          totalCount={insights.cohorts.total}
          kThreshold={insights.kAnonymityThresholdApplied}
          items={insights.statusBreakdown.map((s) => ({
            key: s.key,
            label: s.label,
            count: s.count,
            suppressed: s.suppressed,
            color: s.color,
          }))}
        />
        <TrendLineChartCard
          title="Department Monthly Trend (Last 6 Months)"
          subtitle="Submitted vs. Resolved cases within your department"
          kThreshold={insights.kAnonymityThresholdApplied}
          points={insights.monthlyTrend}
        />
      </div>
    </div>
  );
}
