import Link from "next/link";
import {
  BuildingIcon,
  DonutChartCard,
  InboxStackIcon,
  KpiCard,
  ShieldCheckIcon,
  TrendLineChartCard,
  UsersIcon,
} from "@/presentation";
import {
  getCachedDashboardInsights,
  getCachedReferenceDataList,
  getCachedRoleGovernanceDirectory,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementOverviewPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );

  const [snapshot, directory, insights] = await Promise.all([
    getCachedReferenceDataList(container, actor),
    getCachedRoleGovernanceDirectory(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);

  const pendingRequests = directory.provisioningRequests.filter(
    (r) => r.status === "pending"
  ).length;
  const supLabel = `Suppressed (< ${insights.kAnonymityThresholdApplied})`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Institution Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Governance snapshot combining active reference taxonomies, staff
            provisioning queue, and k-anonymized case trajectories.
          </p>
        </div>
        <Link
          href="/management/reference-data"
          className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          Configure Policies &amp; Reference Data &rarr;
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="Active Departments"
          value={snapshot.departments.length}
          icon={<BuildingIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Complaint Categories"
          value={snapshot.categories.length}
          icon={<InboxStackIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Pending Role Requests"
          value={pendingRequests}
          tone={pendingRequests > 0 ? "warning" : "default"}
          icon={<UsersIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Privacy Guard Threshold"
          value={`k = ${insights.kAnonymityThresholdApplied}`}
          subtitle={`Total cohort: ${insights.cohorts.total ?? supLabel}`}
          tone="accent"
          roleAccent="Institutional Management"
          icon={<ShieldCheckIcon className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DonutChartCard
          title="Status Distribution"
          subtitle="Institution-wide cohort shares"
          centerLabel="Total"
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
          title="6-Month Institutional Volume"
          subtitle="Submitted vs. Resolved cases"
          kThreshold={insights.kAnonymityThresholdApplied}
          points={insights.monthlyTrend}
        />
      </div>
    </div>
  );
}
