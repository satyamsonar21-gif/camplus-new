import { Suspense } from "react";
import Link from "next/link";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  DashboardReveal,
  DashboardRevealItem,
  KpiCard,
  PriorityBadge,
  SparklesIcon,
  StatusBadge,
  TrendLineChartCard,
  formatShortDate,
} from "@/presentation";
import {
  DashboardKpiRowSkeleton,
  DashboardPanelSkeleton,
} from "../_lib/dashboard-skeletons";
import {
  type RequestContainerType,
  getCachedActiveTaxonomy,
  getCachedComplaintList,
  getCachedDashboardInsights,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

async function DirectorPriorityWatchListSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const [escalatedQueue, recentQueue, taxonomy] = await Promise.all([
    getCachedComplaintList(container, actor, "Escalated", 6),
    getCachedComplaintList(container, actor, null, 6),
    getCachedActiveTaxonomy(container, actor),
  ]);

  const deptNameMap = new Map(taxonomy.departments.map((d) => [d.id, d.name]));
  const catNameMap = new Map(taxonomy.categories.map((c) => [c.id, c.name]));

  // Surface escalated complaints first, plus recent institution cases if < 6 escalated
  const seenIds = new Set(escalatedQueue.items.map((c) => c.id));
  const directorWatchList = [
    ...escalatedQueue.items,
    ...recentQueue.items.filter((c) => !seenIds.has(c.id)),
  ].slice(0, 6);

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-7">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Escalated &amp; Executive Priority Queue
          </h2>
          <p className="text-xs text-slate-500">
            Cases escalated across departments or awaiting final Director closure
          </p>
        </div>
        <Link
          href="/director/complaints?status=Escalated"
          className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 hover:underline"
        >
          <span>View All</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {directorWatchList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No escalated or active complaints in queue
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cases escalated by HODs or SLA automation appear here cleanly.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {directorWatchList.map((item) => {
            const deptName = deptNameMap.get(item.departmentId) ?? "Department";
            const catName = catNameMap.get(item.categoryId) ?? "Category";
            return (
              <li key={item.id}>
                <Link
                  href={`/director/complaints/${item.id}`}
                  className="group flex flex-wrap items-center justify-between gap-3 rounded-xl px-2.5 py-3 text-sm transition-colors hover:bg-orange-50/50"
                >
                  <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-orange-800">
                        {item.trackingRef}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {catName}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {deptName}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-semibold text-slate-900 group-hover:text-orange-800">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Updated {formatShortDate(item.updatedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <PriorityBadge priority={item.priority} />
                    <StatusBadge status={item.status} friendly />
                    <ArrowRightIcon className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-700" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

async function DirectorEscalatedHeaderButton({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);

  return (
    <Link
      href="/director/complaints?status=Escalated"
      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-orange-700"
    >
      <AlertTriangleIcon className="h-3.5 w-3.5" />
      <span>Escalated ({insights.operational.escalated})</span>
    </Link>
  );
}

async function DirectorKpiSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);

  const escalatedRatio =
    insights.operational.total > 0
      ? Math.round(
          (insights.operational.escalated / insights.operational.total) * 100
        )
      : 0;
  const resolvedRatio =
    insights.operational.total > 0
      ? Math.round(
          (insights.operational.resolved / insights.operational.total) * 100
        )
      : 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        staggerIndex={0}
        label="Total Complaints"
        value={insights.operational.total}
        badge={
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
            All Depts
          </span>
        }
        icon={<BuildingIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={1}
        label="Active Complaints"
        value={insights.operational.active}
        tone="accent"
        roleAccent="Director"
        badge={
          insights.operational.overdue > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
              {insights.operational.overdue} overdue
            </span>
          ) : undefined
        }
        icon={<ClockIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={2}
        label="Resolved"
        value={insights.operational.resolved}
        badge={
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
            {resolvedRatio}% rate
          </span>
        }
        icon={<CheckCircleIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={3}
        label="Escalated"
        value={insights.operational.escalated}
        tone={insights.operational.escalated > 0 ? "danger" : "default"}
        badge={
          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
            {escalatedRatio}% share
          </span>
        }
        icon={<AlertTriangleIcon className="h-4 w-4" />}
      />
    </div>
  );
}

async function DirectorAnalyticsRightColumn({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);

  return (
    <div className="min-w-0 space-y-6 lg:col-span-5">
      <TrendLineChartCard
        title="Complaints Trend (Last 6 Months)"
        subtitle="Submitted vs. Resolved institutional trajectory"
        kThreshold={insights.kAnonymityThresholdApplied}
        points={insights.monthlyTrend}
      />

      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
          <SparklesIcon className="h-4 w-4 text-orange-600" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Quick Insights
          </h2>
        </div>
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <dt className="font-semibold text-slate-500">Top Category</dt>
            <dd className="mt-1 truncate font-display text-sm font-bold text-slate-900">
              {insights.quickInsights.topCategoryLabel ?? "No data yet"}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <dt className="font-semibold text-slate-500">Avg. Resolution</dt>
            <dd className="mt-1 truncate font-display text-sm font-bold text-slate-900">
              {insights.quickInsights.avgResolutionLabel}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <dt className="font-semibold text-slate-500">SLA Compliance</dt>
            <dd className="mt-1 truncate font-display text-sm font-bold text-slate-900">
              {insights.quickInsights.slaComplianceLabel}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <dt className="font-semibold text-slate-500">
              Urgent / Overdue Watch
            </dt>
            <dd className="mt-1 font-display text-sm font-bold text-slate-900">
              {insights.operational.criticalOrUrgent} urgent &middot;{" "}
              {insights.operational.overdue} overdue
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

export default async function DirectorDashboardPage() {
  const { actor, container } = await requireRoleAccess("Director");

  return (
    <DashboardReveal>
      <DashboardRevealItem>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Director Executive Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Monitor escalated grievances, cross-departmental SLA health, and
              institutional resolution trends.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Suspense
              fallback={
                <span className="inline-flex h-8 w-32 rounded-xl bg-orange-600/20 cp-shimmer" />
              }
            >
              <DirectorEscalatedHeaderButton actor={actor} container={container} />
            </Suspense>
            <Link
              href="/director/reports"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>Executive Reports</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </DashboardRevealItem>

      {/* 4 KPI Cards with Trend Pills */}
      <DashboardRevealItem>
        <Suspense fallback={<DashboardKpiRowSkeleton columns={4} />}>
          <DirectorKpiSection actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>

      {/* 2-Column Body */}
      <DashboardRevealItem>
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Escalated Complaints */}
          <Suspense
            fallback={
              <div className="lg:col-span-7">
                <DashboardPanelSkeleton rows={6} heightClass="min-h-[380px]" />
              </div>
            }
          >
            <DirectorPriorityWatchListSection actor={actor} container={container} />
          </Suspense>

          {/* Right: 6-Month Trend + Quick Insights */}
          <Suspense
            fallback={
              <div className="space-y-6 lg:col-span-5">
                <DashboardPanelSkeleton rows={4} heightClass="min-h-[260px]" />
                <DashboardPanelSkeleton rows={3} heightClass="min-h-[190px]" />
              </div>
            }
          >
            <DirectorAnalyticsRightColumn actor={actor} container={container} />
          </Suspense>
        </div>
      </DashboardRevealItem>
    </DashboardReveal>
  );
}
