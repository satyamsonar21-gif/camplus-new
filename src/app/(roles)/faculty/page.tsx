import { Suspense } from "react";
import Link from "next/link";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  ActivityIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  DashboardReveal,
  DashboardRevealItem,
  FileTextIcon,
  KpiCard,
  MessageSquareIcon,
  StatusBadge,
  UserPlusIcon,
  formatShortDate,
} from "@/presentation";
import {
  DashboardKpiRowSkeleton,
  DashboardPanelSkeleton,
} from "../_lib/dashboard-skeletons";
import {
  type RequestContainerType,
  getCachedActiveTaxonomy,
  getCachedPersonalDashboardMetrics,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

async function FacultyKpiSection({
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
        label="Intake & Assigned"
        value={metrics.newAssignmentsCount + (metrics.directIntakeCount ?? 0)}
        subtitle={`${metrics.directIntakeCount ?? 0} direct in department`}
        tone="accent"
        roleAccent="Faculty"
        icon={<UserPlusIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={1}
        label="Under Investigation"
        value={metrics.underInvestigationCount}
        icon={<ActivityIcon className="h-4 w-4" />}
      />
      <KpiCard
        staggerIndex={2}
        label="Awaiting Response"
        value={metrics.awaitingInfoCount}
        tone={metrics.awaitingInfoCount > 0 ? "warning" : "default"}
        icon={<ClockIcon className="h-4 w-4" />}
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

async function FacultyQueueAndActionsSection({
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

  const catNameMap = new Map(taxonomy.categories.map((c) => [c.id, c.name]));
  const topActiveId = metrics.firstActiveComplaintId;

  const quickActions = [
    {
      label: "Add Internal Note",
      description: "Record technical investigation notes (handlers-only)",
      href: topActiveId ? `/faculty/complaints/${topActiveId}` : "/faculty/notes",
      icon: FileTextIcon,
      tone: "border-blue-200 bg-blue-50/70 text-blue-950 hover:border-blue-300",
    },
    {
      label: "Request Clarification",
      description: "Ask the complainant for missing details",
      href: topActiveId
        ? `/faculty/complaints/${topActiveId}`
        : "/faculty/complaints?status=Awaiting+information",
      icon: MessageSquareIcon,
      tone: "border-amber-200 bg-amber-50/70 text-amber-950 hover:border-amber-300",
    },
    {
      label: "Update Progress",
      description: "Advance status under investigation workflow",
      href: "/faculty/complaints?status=In+progress",
      icon: ActivityIcon,
      tone: "border-indigo-200 bg-indigo-50/70 text-indigo-950 hover:border-indigo-300",
    },
    {
      label: "Submit Resolution",
      description: "Document final resolution summary on active cases",
      href: topActiveId
        ? `/faculty/complaints/${topActiveId}`
        : "/faculty/complaints?status=Resolved",
      icon: CheckCircleIcon,
      tone: "border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:border-emerald-300",
    },
  ] as const;

  return (
    <>
      {/* My Assigned Complaints Card */}
      <DashboardRevealItem>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Department Intake &amp; Assigned Complaints
              </h2>
              <p className="text-xs text-slate-500">
                Direct departmental submissions and cases assigned to you
              </p>
            </div>
            <Link
              href="/faculty/complaints"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
            >
              <span>View All</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>

          {metrics.recentComplaints.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800">
                No active complaints in your intake or assigned queue
              </p>
              <p className="mt-1 text-xs text-slate-500">
                New student grievances in your department and HOD assignments appear here.
              </p>
              <Link
                href="/faculty/complaints?scope=all"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <span>Browse Department Queue</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {metrics.recentComplaints.map((item) => {
                const catName = catNameMap.get(item.categoryId) ?? "General";
                return (
                  <li key={item.id}>
                    <Link
                      href={`/faculty/complaints/${item.id}`}
                      className="group flex flex-wrap items-center justify-between gap-3 rounded-xl px-2.5 py-3 text-sm transition-colors hover:bg-blue-50/50"
                    >
                      <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-blue-800">
                            {item.trackingRef}
                          </span>
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {catName}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-semibold text-slate-900 group-hover:text-blue-800">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Assigned / Updated {formatShortDate(item.updatedAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={item.status} friendly />
                        <ArrowRightIcon className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </DashboardRevealItem>

      {/* Quick Actions 4-Tile Bar */}
      <DashboardRevealItem>
        <section
          aria-label="Faculty quick actions"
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
    </>
  );
}

export default async function FacultyDashboardPage() {
  const { actor, container } = await requireRoleAccess("Faculty");

  return (
    <DashboardReveal>
      <DashboardRevealItem>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Faculty Investigation Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review direct departmental submissions and assigned complaints,
              post Action Taken resolutions, or escalate to HOD.
            </p>
          </div>
          <Link
            href="/faculty/complaints"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <span>Open Full Queue</span>
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </DashboardRevealItem>

      {/* 4 KPI Cards */}
      <DashboardRevealItem>
        <Suspense fallback={<DashboardKpiRowSkeleton columns={4} />}>
          <FacultyKpiSection actor={actor} container={container} />
        </Suspense>
      </DashboardRevealItem>

      <Suspense fallback={<DashboardPanelSkeleton rows={5} heightClass="min-h-[340px]" />}>
        <FacultyQueueAndActionsSection actor={actor} container={container} />
      </Suspense>
    </DashboardReveal>
  );
}
