import { Suspense } from "react";
import Link from "next/link";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  ActivityIcon,
  AlertTriangleIcon,
  AnimatedProgressBar,
  ArrowRightIcon,
  BarChartIcon,
  CheckCircleIcon,
  ClockIcon,
  DashboardReveal,
  DashboardRevealItem,
  DonutChartCard,
  InboxStackIcon,
  KpiCard,
  PriorityBadge,
  StatusBadge,
  UserPlusIcon,
  UsersIcon,
  formatShortDate,
} from "@/presentation";
import {
  DashboardKpiRowSkeleton,
  DashboardPanelSkeleton,
} from "../_lib/dashboard-skeletons";
import {
  type RequestContainerType,
  getCachedActiveTaxonomy,
  getCachedAssignableHandlers,
  getCachedComplaintList,
  getCachedDashboardInsights,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

async function HodIncomingQueueSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const [taxonomy, incomingList, recentList] = await Promise.all([
    getCachedActiveTaxonomy(container, actor),
    getCachedComplaintList(container, actor, "Submitted", 5),
    getCachedComplaintList(container, actor, null, 6),
  ]);

  const catNameMap = new Map(taxonomy.categories.map((c) => [c.id, c.name]));

  // Surface Submitted items first, then other recent department cases
  const incomingSeenIds = new Set(incomingList.items.map((c) => c.id));
  const combinedQueue = [
    ...incomingList.items,
    ...recentList.items.filter((c) => !incomingSeenIds.has(c.id)),
  ].slice(0, 6);

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-7">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Incoming &amp; Active Department Complaints
          </h2>
          <p className="text-xs text-slate-500">
            Prioritized incoming submissions awaiting triage or assignment
          </p>
        </div>
        <Link
          href="/hod/complaints"
          className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
        >
          <span>View All</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {combinedQueue.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No complaints in your department scope
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Newly submitted grievances and forwarded cases will appear here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {combinedQueue.map((item) => {
            const catName = catNameMap.get(item.categoryId) ?? "General";
            return (
              <li key={item.id}>
                <Link
                  href={`/hod/complaints/${item.id}`}
                  className="group flex flex-wrap items-center justify-between gap-3 rounded-xl px-2.5 py-3 text-sm transition-colors hover:bg-violet-50/50"
                >
                  <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-violet-800">
                        {item.trackingRef}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {catName}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-semibold text-slate-900 group-hover:text-violet-800">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Submitted {formatShortDate(item.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <PriorityBadge priority={item.priority} />
                    <StatusBadge status={item.status} friendly />
                    <ArrowRightIcon className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-700" />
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

async function HodFacultyWorkloadSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const handlers = await getCachedAssignableHandlers(
    container,
    actor,
    actor.departmentId ?? null
  );
  const insights = await container.getDashboardInsightsUseCase.execute(
    actor,
    handlers
  );
  const maxWorkload = Math.max(
    1,
    ...insights.facultyWorkload.map((w) => w.activeAssignedCount)
  );

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <ActivityIcon className="h-4 w-4 text-violet-700" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Faculty Workload
          </h2>
        </div>
        <Link
          href="/hod/workload"
          className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
        >
          <span>View All</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {insights.facultyWorkload.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-500">
          No active Faculty accounts registered in this department yet.
        </p>
      ) : (
        <ul className="space-y-3 text-xs">
          {insights.facultyWorkload.slice(0, 5).map((member, idx) => {
            const pct = Math.round(
              (member.activeAssignedCount / maxWorkload) * 100
            );
            return (
              <li key={member.userId} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-slate-800">
                    {member.fullName}
                  </span>
                  <span className="shrink-0 font-medium text-slate-600">
                    {member.activeAssignedCount} active
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <AnimatedProgressBar
                    pct={Math.max(4, pct)}
                    index={idx}
                    className="h-full rounded-full bg-violet-600"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

async function HodAssignCtaButton({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);

  return (
    <Link
      href="/hod/assign"
      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-violet-700"
    >
      <UserPlusIcon className="h-4 w-4" />
      <span>Assign Unassigned ({insights.operational.unassigned})</span>
    </Link>
  );
}

async function HodKpiSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <KpiCard
        staggerIndex={0}
        label="Incoming"
        value={insights.operational.incoming}
        tone="accent"
        roleAccent="HOD"
        icon={<InboxStackIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={1}
        label="Unassigned"
        value={insights.operational.unassigned}
        tone={insights.operational.unassigned > 0 ? "warning" : "default"}
        icon={<UserPlusIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={2}
        label="In Progress"
        value={insights.operational.inProgress}
        icon={<ClockIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={3}
        label="Resolved"
        value={insights.operational.resolved}
        icon={<CheckCircleIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={4}
        label="Escalated"
        value={insights.operational.escalated}
        tone={insights.operational.escalated > 0 ? "danger" : "default"}
        icon={<AlertTriangleIcon className="h-4 w-4" />}
      />
    </div>
  );
}

async function HodOverviewDonutSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const insights = await getCachedDashboardInsights(container, actor);

  return (
    <DonutChartCard
      title="Department Overview"
      subtitle="Status cohorts under k-anonymity guard"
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
  );
}

export default async function HodDashboardPage() {
  const { actor, container } = await requireRoleAccess("HOD");

  const quickActions = [
    {
      label: "Assign Complaint",
      description: "Route unassigned cases to department faculty",
      href: "/hod/assign",
      icon: UserPlusIcon,
      tone: "border-violet-200 bg-violet-50/70 text-violet-950 hover:border-violet-300",
    },
    {
      label: "Reassign Complaint",
      description: "Balance faculty workload across active cases",
      href: "/hod/workload",
      icon: UsersIcon,
      tone: "border-indigo-200 bg-indigo-50/70 text-indigo-950 hover:border-indigo-300",
    },
    {
      label: "Escalate Complaint",
      description: "Review overdue & escalated department cases",
      href: "/hod/complaints?status=Escalated",
      icon: AlertTriangleIcon,
      tone: "border-rose-200 bg-rose-50/70 text-rose-950 hover:border-rose-300",
    },
    {
      label: "Generate Report",
      description: "Inspect k-anonymized metrics & export CSV/JSON",
      href: "/hod/analytics",
      icon: BarChartIcon,
      tone: "border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:border-emerald-300",
    },
  ] as const;

  return (
    <DashboardReveal>
      <DashboardRevealItem>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Department Oversight Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Triage incoming department complaints, balance faculty workloads,
              and supervise SLA adherence.
            </p>
          </div>
          <Suspense
            fallback={
              <span className="inline-flex h-10 w-44 rounded-xl bg-violet-600/20 cp-shimmer" />
            }
          >
            <HodAssignCtaButton actor={actor} container={container} />
          </Suspense>
        </div>
      </DashboardRevealItem>

      {/* 5 KPI Cards */}
      <DashboardRevealItem>
        <Suspense fallback={<DashboardKpiRowSkeleton columns={5} />}>
          <HodKpiSection actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>

      {/* 2-Column Body */}
      <DashboardRevealItem>
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Incoming Complaints */}
          <Suspense
            fallback={
              <div className="lg:col-span-7">
                <DashboardPanelSkeleton rows={6} heightClass="min-h-[380px]" />
              </div>
            }
          >
            <HodIncomingQueueSection actor={actor} container={container} />
          </Suspense>

          {/* Right: Donut + Faculty Workload */}
          <div className="min-w-0 space-y-6 lg:col-span-5">
            <Suspense
              fallback={
                <DashboardPanelSkeleton rows={4} heightClass="min-h-[260px]" />
              }
            >
              <HodOverviewDonutSection actor={actor} container={container} />
            </Suspense>

            <Suspense
              fallback={
                <DashboardPanelSkeleton rows={4} heightClass="min-h-[240px]" />
              }
            >
              <HodFacultyWorkloadSection actor={actor} container={container} />
            </Suspense>
          </div>
        </div>
      </DashboardRevealItem>

      {/* Quick Actions Bar */}
      <DashboardRevealItem>
        <section
          aria-label="HOD quick actions"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {quickActions.map((qa) => {
            const IconComp = qa.icon;
            return (
              <Link
                key={qa.label}
                href={qa.href}
                className={`rounded-2xl border p-4 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-sm ${qa.tone}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 shadow-2xs">
                    <IconComp className="h-4 w-4" />
                  </span>
                  <ArrowRightIcon className="h-4 w-4 opacity-70" />
                </div>
                <p className="mt-3 font-display text-sm font-bold">{qa.label}</p>
                <p className="mt-0.5 text-xs opacity-80">{qa.description}</p>
              </Link>
            );
          })}
        </section>
      </DashboardRevealItem>
    </DashboardReveal>
  );
}
