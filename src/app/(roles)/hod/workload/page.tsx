import Link from "next/link";
import { ActivityIcon, ArrowRightIcon } from "@/presentation";
import {
  getCachedAssignableHandlers,
  getCachedDashboardInsights,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodWorkloadPage() {
  const { actor, container } = await requireRoleAccess("HOD");
  const [handlers] = await Promise.all([
    getCachedAssignableHandlers(container, actor, actor.departmentId ?? null),
    getCachedDashboardInsights(container, actor),
  ]);
  const insights = await container.getDashboardInsightsUseCase.execute(
    actor,
    handlers
  );

  const maxLoad = Math.max(
    1,
    ...insights.facultyWorkload.map((w) => w.activeAssignedCount)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-900">
            <ActivityIcon className="h-3.5 w-3.5 text-violet-700" />
            <span>Department Capacity</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            Faculty Workload Distribution
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live caseload distribution across active faculty members assigned to
            your department.
          </p>
        </div>

        <Link
          href="/hod/assign"
          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
        >
          <span>Assign Unassigned Cases</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {insights.facultyWorkload.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No active faculty accounts found in department
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Faculty members provisioned by Institutional Management for your
              department appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">Faculty Handler</th>
                  <th className="px-5 py-3.5">Active Cases</th>
                  <th className="px-5 py-3.5">Resolved Cases</th>
                  <th className="px-5 py-3.5">Total Handled</th>
                  <th className="px-5 py-3.5">Workload Indicator</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {insights.facultyWorkload.map((member) => {
                  const pct = Math.round(
                    (member.activeAssignedCount / maxLoad) * 100
                  );
                  return (
                    <tr key={member.userId} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {member.fullName}
                        </p>
                        <p className="text-xs text-slate-500">{member.role}</p>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-violet-800">
                        {member.activeAssignedCount}
                      </td>
                      <td className="px-5 py-3.5 text-emerald-700">
                        {member.resolvedAssignedCount}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {member.totalAssignedCount}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-violet-600"
                              style={{ width: `${Math.max(6, pct)}%` }}
                            />
                          </div>
                          <span className="text-xs text-slate-500">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href="/hod/complaints"
                          className="text-xs font-semibold text-violet-700 hover:underline"
                        >
                          Manage Cases &rarr;
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
