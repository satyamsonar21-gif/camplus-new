import Link from "next/link";
import {
  AlertTriangleIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  DonutChartCard,
  KpiCard,
  TrendLineChartCard,
} from "@/presentation";
import { getCachedDashboardInsights, requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorOverviewPage() {
  const { actor, container } = await requireRoleAccess("Director");
  const insights = await getCachedDashboardInsights(container, actor);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Institution Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Holistic grievance volume, status breakdown, category mix, and
            6-month institutional trend.
          </p>
        </div>
        <Link
          href="/director/reports"
          className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
        >
          Export Reports &rarr;
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="Total Complaints"
          value={insights.operational.total}
          icon={<BuildingIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Active Backlog"
          value={insights.operational.active}
          tone="accent"
          roleAccent="Director"
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Resolved & Closed"
          value={insights.operational.resolved}
          icon={<CheckCircleIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Escalated"
          value={insights.operational.escalated}
          tone={insights.operational.escalated > 0 ? "danger" : "default"}
          icon={<AlertTriangleIcon className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DonutChartCard
          title="Complaints by Category"
          subtitle="Institution category distribution (k-anonymized)"
          centerLabel="Cases"
          totalCount={insights.cohorts.total}
          kThreshold={insights.kAnonymityThresholdApplied}
          items={insights.categoryBreakdown}
        />

        <TrendLineChartCard
          title="6-Month Submission & Resolution Trend"
          subtitle="Institutional monthly trajectory"
          kThreshold={insights.kAnonymityThresholdApplied}
          points={insights.monthlyTrend}
        />
      </div>
    </div>
  );
}
