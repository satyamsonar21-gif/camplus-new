import Link from "next/link";
import {
  ArrowRightIcon,
  PriorityBadge,
  StatusBadge,
  UserPlusIcon,
  formatShortDate,
} from "@/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodAssignPage() {
  const { actor, container } = await requireRoleAccess("HOD");

  const [handlers, submittedQueue, reviewQueue, taxonomy] = await Promise.all([
    container.listAssignableHandlersUseCase.execute(
      actor,
      actor.departmentId ?? null
    ),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Submitted" },
      { page: 1, pageSize: 25 }
    ),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Under review" },
      { page: 1, pageSize: 25 }
    ),
    container.listActiveReferenceTaxonomyUseCase.execute(actor),
  ]);

  const insights = await container.getDashboardInsightsUseCase.execute(
    actor,
    handlers
  );

  const catMap = new Map(taxonomy.categories.map((c) => [c.id, c.name]));
  const combinedUnassigned = [...submittedQueue.items, ...reviewQueue.items];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-900">
            <UserPlusIcon className="h-3.5 w-3.5 text-violet-700" />
            <span>Faculty Assignment Desk</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            Assign Complaints to Faculty
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review untriaged department complaints and route them to available
            faculty handlers based on live caseloads.
          </p>
        </div>

        <Link
          href="/hod/workload"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Inspect Full Faculty Workload &rarr;
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-8">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              Pending Triage &amp; Assignment ({combinedUnassigned.length})
            </h2>
            <Link
              href="/hod/complaints"
              className="text-xs font-semibold text-violet-700 hover:underline"
            >
              All Cases &rarr;
            </Link>
          </div>

          {combinedUnassigned.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">
                All incoming complaints are currently assigned
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Check &ldquo;All Department Complaints&rdquo; if you need to
                reassign an in-progress case.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {combinedUnassigned.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-violet-800">
                        {c.trackingRef}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
                        {catMap.get(c.categoryId) ?? "General"}
                      </span>
                      <PriorityBadge priority={c.priority} />
                      <StatusBadge status={c.status} friendly />
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {c.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Submitted {formatShortDate(c.createdAt)}
                    </p>
                  </div>

                  <Link
                    href={`/hod/complaints/${c.id}#assign-handler-select`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-700"
                  >
                    <span>Assign Handler</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-4">
          <h2 className="font-display border-b border-slate-100 pb-3 text-base font-bold text-slate-900">
            Available Department Faculty ({insights.facultyWorkload.length})
          </h2>

          {insights.facultyWorkload.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No active faculty accounts mapped to your department.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 pt-2 text-xs">
              {insights.facultyWorkload.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-2 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {member.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {member.resolvedAssignedCount} resolved lifetime
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      member.activeAssignedCount === 0
                        ? "bg-emerald-50 text-emerald-800"
                        : member.activeAssignedCount > 3
                          ? "bg-amber-50 text-amber-900"
                          : "bg-violet-50 text-violet-800"
                    }`}
                  >
                    {member.activeAssignedCount} active
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
