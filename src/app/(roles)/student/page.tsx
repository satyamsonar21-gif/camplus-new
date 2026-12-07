import { Suspense } from "react";
import Link from "next/link";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  ActionRequiredBanner,
  ArrowRightIcon,
  BellIcon,
  CheckCircleIcon,
  ClockIcon,
  DashboardReveal,
  DashboardRevealItem,
  DonutChartCard,
  InboxStackIcon,
  KpiCard,
  PlusIcon,
  StatusBadge,
  formatShortDate,
  formatUtcToLocal,
} from "@/presentation";
import {
  DashboardKpiRowSkeleton,
  DashboardPanelSkeleton,
} from "../_lib/dashboard-skeletons";
import {
  type RequestContainerType,
  getCachedActiveTaxonomy,
  getCachedMyNotifications,
  getCachedPersonalDashboardMetrics,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

const SLICE_COLOR_MAP: Record<string, string> = {
  amber: "#f59e0b",
  blue: "#2563eb",
  violet: "#7c3aed",
  rose: "#e11d48",
  emerald: "#10b981",
  slate: "#64748b",
};

async function StudentKpiStrip({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const metrics = await getCachedPersonalDashboardMetrics(container, actor);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        staggerIndex={0}
        label="Total Complaints"
        value={metrics.totalCount}
        icon={<InboxStackIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={1}
        label="In Progress"
        value={metrics.inProgressCount}
        tone="accent"
        roleAccent="Student"
        icon={<ClockIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={2}
        label="Awaiting Response"
        value={metrics.awaitingInfoCount}
        tone={metrics.awaitingInfoCount > 0 ? "warning" : "default"}
        icon={<BellIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={3}
        label="Resolved"
        value={metrics.resolvedCount}
        icon={<CheckCircleIcon className="h-4 w-4" />}
      />
    </div>
  );
}

async function StudentActionBannerSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const metrics = await getCachedPersonalDashboardMetrics(container, actor);
  const resolvedBannerCount = metrics.recentComplaints.filter(
    (c) => c.status === "Resolved"
  ).length;
  const hasActionRequired =
    resolvedBannerCount + metrics.awaitingInfoCount > 0;

  if (!hasActionRequired) {
    return null;
  }

  return (
    <ActionRequiredBanner
      resolvedCount={resolvedBannerCount}
      firstResolvedId={metrics.firstResolvedComplaintId}
      awaitingInfoCount={metrics.awaitingInfoCount}
      firstAwaitingInfoId={metrics.firstAwaitingInfoComplaintId}
    />
  );
}

async function StudentComplaintsAndChartSection({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const [metrics, taxonomy] = await Promise.all([
    getCachedPersonalDashboardMetrics(container, actor),
    getCachedActiveTaxonomy(container, actor),
  ]);

  const catNameMap = new Map(
    taxonomy.categories.map((c) => [c.id, c.name])
  );

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: My Complaints */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-7">
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              My Complaints
            </h2>
            <p className="text-xs text-slate-500">
              Your latest submitted complaints and live resolution stages
            </p>
          </div>
          <Link
            href="/student/complaints"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            <span>View All</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {metrics.recentComplaints.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              You have not filed any complaints yet
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Submit an institutional grievance to receive a tracking
              reference.
            </p>
            <Link
              href="/student/submit"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Submit Complaint</span>
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {metrics.recentComplaints.map((item) => {
              const catName = catNameMap.get(item.categoryId) ?? "General";
              return (
                <li key={item.id}>
                  <Link
                    href={`/student/complaints/${item.id}`}
                    className="group flex flex-wrap items-center justify-between gap-3 rounded-xl px-2.5 py-3 text-sm transition-colors hover:bg-emerald-50/50"
                  >
                    <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-emerald-800">
                          {item.trackingRef}
                        </span>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {catName}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-semibold text-slate-900 group-hover:text-emerald-800">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Updated {formatShortDate(item.updatedAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge status={item.status} friendly />
                      <ArrowRightIcon className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Right: Donut + Recent Notifications */}
      <div className="min-w-0 space-y-6 lg:col-span-5">
        <DonutChartCard
          title="Complaint Status Overview"
          subtitle="Distribution across your active & completed complaints"
          centerLabel="Cases"
          totalCount={metrics.totalCount}
          items={metrics.statusBreakdown.map((s) => ({
            key: s.key,
            label: s.label,
            count: s.count,
            color: SLICE_COLOR_MAP[s.tone] ?? "#64748b",
          }))}
        />

        <Suspense fallback={<DashboardPanelSkeleton rows={4} heightClass="min-h-[220px]" />}>
          <StudentRecentNotificationsCard actor={actor} container={container} />
        </Suspense>
      </div>
    </div>
  );
}

async function StudentRecentNotificationsCard({
  actor,
  container,
}: {
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}) {
  const notifications = await getCachedMyNotifications(container, actor, 20);
  const recentNotifications = notifications.items.slice(0, 5);

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="font-display text-base font-bold text-slate-900">
          Recent Notifications
        </h2>
        <Link
          href="/student/notifications"
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
        >
          <span>View All</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {recentNotifications.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-500">
          No notifications received yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {recentNotifications.map((n) => (
            <li key={n.id} className="py-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    n.readAt ? "bg-slate-300" : "bg-emerald-500"
                  }`}
                />
                <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                  <p
                    className={`truncate font-semibold ${
                      n.readAt ? "text-slate-600" : "text-slate-900"
                    }`}
                  >
                    {n.eventType.replace(/_/g, " ")}
                    {n.payload.trackingRef ? ` · ${n.payload.trackingRef}` : ""}
                  </p>
                  {n.payload.summary ? (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                      {n.payload.summary}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatUtcToLocal(n.createdAt)}
                  </p>
                </div>
                {n.complaintId ? (
                  <Link
                    href={`/student/complaints/${n.complaintId}`}
                    className="shrink-0 font-semibold text-emerald-700 hover:underline"
                  >
                    View
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function StudentDashboardPage() {
  const { actor, container } = await requireRoleAccess("Student");

  return (
    <DashboardReveal>
      <DashboardRevealItem>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Student Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track submitted grievances, monitor status updates, and respond to
              clarification requests.
            </p>
          </div>
          <Link
            href="/student/submit"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-md"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Submit Complaint</span>
          </Link>
        </div>
      </DashboardRevealItem>

      {/* 4 KPI Cards */}
      <DashboardRevealItem>
        <Suspense fallback={<DashboardKpiRowSkeleton columns={4} />}>
          <StudentKpiStrip actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>

      <DashboardRevealItem>
        <Suspense fallback={null}>
          <StudentActionBannerSection actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>

      {/* 2-Column Body */}
      <DashboardRevealItem>
        <Suspense
          fallback={
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <DashboardPanelSkeleton rows={5} heightClass="min-h-[360px]" />
              </div>
              <div className="space-y-6 lg:col-span-5">
                <DashboardPanelSkeleton rows={4} heightClass="min-h-[280px]" />
                <DashboardPanelSkeleton rows={4} heightClass="min-h-[220px]" />
              </div>
            </div>
          }
        >
          <StudentComplaintsAndChartSection actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>
    </DashboardReveal>
  );
}
