import { Suspense } from "react";
import Link from "next/link";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  ActivityIcon,
  AnimatedProgressBar,
  BarChartIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  ClockIcon,
  DashboardReveal,
  DashboardRevealItem,
  DonutChartCard,
  InboxStackIcon,
  KpiCard,
  ShieldCheckIcon,
  TrendLineChartCard,
  UsersIcon,
} from "@/presentation";
import {
  DashboardKpiRowSkeleton,
  DashboardPanelSkeleton,
} from "../_lib/dashboard-skeletons";
import {
  type RequestContainerType,
  getCachedDashboardInsights,
  getCachedReferenceDataList,
  getCachedRoleGovernanceDirectory,
  requireRoleAccess,
} from "../_lib/role-guard";
import { ExportCsvQuickTile } from "./_components/ExportCsvQuickTile";

export const dynamic = "force-dynamic";

async function ManagementHeaderBadges({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const [directory, insights] = await Promise.all([
    getCachedRoleGovernanceDirectory(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);

  const pendingRoleCount = directory.provisioningRequests.filter(
    (req) => req.status === "pending"
  ).length;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-teal-900">
        <ShieldCheckIcon className="h-3.5 w-3.5 text-teal-700" />
        <span>k-Anonymity Policy: k = {insights.kAnonymityThresholdApplied}</span>
      </span>
      {pendingRoleCount > 0 ? (
        <Link
          href="/management/roles"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-900 hover:bg-amber-100"
        >
          <span>{pendingRoleCount} Pending Role Request(s)</span>
        </Link>
      ) : null}
    </div>
  );
}

async function ManagementKpiRow({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const [snapshot, insights] = await Promise.all([
    getCachedReferenceDataList(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);

  const supLabel = `Suppressed (< ${insights.kAnonymityThresholdApplied})`;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <KpiCard
        staggerIndex={0}
        label="Total Complaints"
        value={insights.cohorts.total ?? supLabel}
        badge={
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
            {snapshot.departments.length} Depts
          </span>
        }
        icon={<InboxStackIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={1}
        label="Active"
        value={insights.cohorts.active ?? supLabel}
        tone="accent"
        roleAccent="Institutional Management"
        icon={<ActivityIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={2}
        label="Resolved"
        value={insights.cohorts.resolved ?? supLabel}
        icon={<CheckCircleIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={3}
        label="Avg. Resolution Time"
        value={
          insights.avgResolutionDays.suppressed
            ? supLabel
            : insights.avgResolutionDays.value !== null
              ? `${insights.avgResolutionDays.value} Days`
              : "—"
        }
        subtitle={`${insights.avgResolutionDays.sampleSize} resolved sampled`}
        icon={<ClockIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={4}
        label="SLA Compliance"
        value={
          insights.slaCompliance.suppressed
            ? supLabel
            : insights.slaCompliance.pct !== null
              ? `${insights.slaCompliance.pct}%`
              : "—"
        }
        subtitle={`k = ${insights.kAnonymityThresholdApplied} cohort guard`}
        icon={<ShieldCheckIcon className="h-4 w-4" />}
      />
    </div>
  );
}

async function ManagementChartsRow({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <DonutChartCard
        title="Complaints by Category"
        subtitle="Institution category distribution with k-anonymity awareness"
        centerLabel="Total"
        totalCount={insights.cohorts.total}
        kThreshold={insights.kAnonymityThresholdApplied}
        items={insights.categoryBreakdown}
      />

      <TrendLineChartCard
        title="Complaints Trend (Last 6 Months)"
        subtitle="Monthly Submitted vs. Resolved trajectory"
        kThreshold={insights.kAnonymityThresholdApplied}
        points={insights.monthlyTrend}
      />
    </div>
  );
}

async function ManagementDeptComparisonSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);
  const supLabel = `Suppressed (< ${insights.kAnonymityThresholdApplied})`;

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs lg:col-span-7">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <BuildingIcon className="h-4 w-4 text-teal-700" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Department-wise Comparison
          </h2>
        </div>
        <Link
          href="/management/departments"
          className="text-xs font-semibold text-teal-700 hover:underline"
        >
          Manage Departments &rarr;
        </Link>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Active</th>
              <th className="px-4 py-3">Resolved</th>
              <th className="px-4 py-3">SLA Compliance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {insights.departmentComparison.map((dept, idx) => (
              <tr key={dept.departmentId} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {dept.name}
                </td>
                <td className="px-4 py-3 font-medium text-slate-800">
                  {dept.totalCount === null ? (
                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      {supLabel}
                    </span>
                  ) : (
                    dept.totalCount
                  )}
                </td>
                <td className="px-4 py-3 text-slate-700">
                  {dept.activeCount === null ? supLabel : dept.activeCount}
                </td>
                <td className="px-4 py-3 text-emerald-700">
                  {dept.resolvedCount === null ? supLabel : dept.resolvedCount}
                </td>
                <td className="px-4 py-3">
                  {dept.slaCompliancePct === null ? (
                    <span className="text-[11px] text-slate-500">
                      {supLabel}
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                        <AnimatedProgressBar
                          pct={dept.slaCompliancePct}
                          index={idx}
                          className="h-full rounded-full bg-teal-600"
                        />
                      </div>
                      <span className="font-semibold text-slate-800">
                        {dept.slaCompliancePct}%
                      </span>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function ManagementDashboardPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );

  return (
    <DashboardReveal>
      <DashboardRevealItem>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Institutional Governance Overview
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Institution-wide anonymized complaint metrics, SLA compliance,
              departmental comparisons, and administrative controls.
            </p>
          </div>

          <Suspense
            fallback={
              <div className="cp-shimmer h-6 w-48 rounded-full" />
            }
          >
            <ManagementHeaderBadges actor={actor} container={container} />
          </Suspense>
        </div>
      </DashboardRevealItem>

      {/* 5 KPI Cards */}
      <DashboardRevealItem>
        <Suspense fallback={<DashboardKpiRowSkeleton columns={5} />}>
          <ManagementKpiRow actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>

      {/* Middle 2-Column Charts Row */}
      <DashboardRevealItem>
        <Suspense
          fallback={
            <div className="grid gap-6 lg:grid-cols-2">
              <DashboardPanelSkeleton rows={4} heightClass="min-h-[300px]" />
              <DashboardPanelSkeleton rows={4} heightClass="min-h-[300px]" />
            </div>
          }
        >
          <ManagementChartsRow actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>

      {/* Bottom 2-Column Row: Department Comparison + Quick Actions */}
      <DashboardRevealItem>
        <div className="grid gap-6 lg:grid-cols-12">
          <Suspense
            fallback={
              <div className="lg:col-span-7">
                <DashboardPanelSkeleton rows={5} heightClass="min-h-[290px]" />
              </div>
            }
          >
            <ManagementDeptComparisonSection actor={actor} container={container} />
          </Suspense>

          {/* Quick Actions 2x2 Grid */}
          <section
            aria-label="Management quick actions"
            className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-5"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Quick Actions
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Executive reporting, exports, governance audits &amp; user provisioning
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link
                href="/management/reports"
                className="flex flex-col justify-between rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-teal-950 transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-sm"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 text-teal-700 shadow-2xs">
                  <BarChartIcon className="h-4 w-4" />
                </span>
                <div className="mt-3">
                  <p className="font-display text-sm font-bold">Generate Report</p>
                  <p className="mt-0.5 text-[11px] opacity-80">
                    Open aggregate dashboard
                  </p>
                </div>
              </Link>

              <ExportCsvQuickTile />

              <Link
                href="/management/audit-logs"
                className="flex flex-col justify-between rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-indigo-950 transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 text-indigo-700 shadow-2xs">
                  <ClipboardCheckIcon className="h-4 w-4" />
                </span>
                <div className="mt-3">
                  <p className="font-display text-sm font-bold">View Audit Logs</p>
                  <p className="mt-0.5 text-[11px] opacity-80">
                    Immutable admin trail
                  </p>
                </div>
              </Link>

              <Link
                href="/management/roles"
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-900 transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 shadow-2xs">
                  <UsersIcon className="h-4 w-4" />
                </span>
                <div className="mt-3">
                  <p className="font-display text-sm font-bold">Manage Users</p>
                  <p className="mt-0.5 text-[11px] opacity-80">
                    Approve staff &amp; status
                  </p>
                </div>
              </Link>
            </div>
          </section>
        </div>
      </DashboardRevealItem>
    </DashboardReveal>
  );
}
