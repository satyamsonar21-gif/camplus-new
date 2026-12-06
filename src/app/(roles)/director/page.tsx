import Link from "next/link";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BuildingIcon,
  ClockIcon,
  KpiCard,
  LockIcon,
  PriorityBadge,
  formatUtcToLocal,
} from "@/presentation";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorDashboardPage() {
  const { actor, container } = await requireRoleAccess("Director");
  const [summary, initialData, taxonomy, escalatedRes, resolvedRes] =
    await Promise.all([
      container.getScopedAnalyticsSummaryUseCase.execute(actor),
      container.listComplaintsUseCase.execute(
        actor,
        {},
        { page: 1, pageSize: 20 }
      ),
      container.listActiveReferenceTaxonomyUseCase.execute(actor),
      container.listComplaintsUseCase.execute(
        actor,
        { status: "Escalated" },
        { page: 1, pageSize: 3 }
      ),
      container.listComplaintsUseCase.execute(
        actor,
        { status: "Resolved" },
        { page: 1, pageSize: 1 }
      ),
    ]);

  const supLabel = `Suppressed (< ${summary.kAnonymityThresholdApplied})`;
  const deptNameMap = new Map(taxonomy.departments.map((d) => [d.id, d.name]));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="Institution Total"
          value={summary.totalVisibleCount ?? supLabel}
          icon={<BuildingIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Open Cases"
          value={summary.openCount ?? supLabel}
          tone="accent"
          roleAccent="Director"
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Escalated Cases"
          value={summary.escalatedCount ?? supLabel}
          tone="danger"
          icon={<AlertTriangleIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Closed Cases"
          value={summary.closedCount ?? supLabel}
          icon={<LockIcon className="h-4 w-4" />}
        />
      </div>

      {/* Executive Escalation & Final Closure Watch */}
      <section
        aria-label="Executive escalation watch"
        className="rounded-2xl border border-rose-200/90 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-800"
            >
              <AlertTriangleIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                Executive Escalation &amp; Final Decision Watch
              </h2>
              <p className="text-xs text-slate-600">
                {escalatedRes.totalCount} escalated case
                {escalatedRes.totalCount === 1 ? "" : "s"} &middot;{" "}
                {resolvedRes.totalCount} resolved case
                {resolvedRes.totalCount === 1 ? "" : "s"} eligible for final closure
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <Link
              href="/director?status=Escalated"
              className="rounded-xl bg-rose-700 px-3 py-1.5 text-white hover:bg-rose-800"
            >
              Filter Escalated ({escalatedRes.totalCount})
            </Link>
            <Link
              href="/director?status=Resolved"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-slate-800 hover:bg-slate-50"
            >
              Review Closures ({resolvedRes.totalCount})
            </Link>
          </div>
        </div>

        {escalatedRes.items.length === 0 ? (
          <p className="pt-3 text-xs text-slate-600">
            No escalated complaints currently queued for Director decision.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 pt-2">
            {escalatedRes.items.map((esc) => (
              <li
                key={esc.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/director/complaints/${esc.id}`}
                    className="font-semibold text-slate-900 hover:text-indigo-800 hover:underline"
                  >
                    {esc.trackingRef} &mdash; {esc.title}
                  </Link>
                  <p className="mt-0.5 text-slate-500">
                    {deptNameMap.get(esc.departmentId) ?? "Department"} &middot; Updated{" "}
                    {formatUtcToLocal(esc.updatedAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <PriorityBadge priority={esc.priority} />
                  <Link
                    href={`/director/complaints/${esc.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-900 hover:bg-indigo-100"
                  >
                    <span>Decide</span>
                    <ArrowRightIcon className="h-3 w-3" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ComplaintQueueView
        heading="Director Oversight & Escalated Queue"
        description="Institution-wide supervisory review, escalation resolution, cross-department assignment, and case closure."
        detailBasePath="/director/complaints"
        initialData={initialData}
        taxonomy={taxonomy}
        showDepartmentFilter={true}
        quickPresets={[
          { label: "All Institution", status: "" },
          { label: "Escalated", status: "Escalated" },
          { label: "Forwarded", status: "Forwarded" },
          { label: "In progress", status: "In progress" },
          { label: "Resolved", status: "Resolved" },
          { label: "Closed", status: "Closed" },
          { label: "Urgent Priority", status: "", priority: "Urgent" },
        ]}
        emptyTitle="No complaints in institution view"
        emptyDescription="Institution-wide cases and escalations will appear here."
      />
    </div>
  );
}
