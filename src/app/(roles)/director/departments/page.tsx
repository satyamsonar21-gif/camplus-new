import Link from "next/link";
import { BuildingIcon } from "@/presentation";
import { getCachedDashboardInsights, requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorDepartmentsPage() {
  const { actor, container } = await requireRoleAccess("Director");
  const insights = await getCachedDashboardInsights(container, actor);
  const kLabel = `Suppressed (< ${insights.kAnonymityThresholdApplied})`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-900">
            <BuildingIcon className="h-3.5 w-3.5 text-orange-700" />
            <span>Cross-Department Oversight</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            All Departments Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare complaint volume, active backlog, escalations, and SLA
            compliance across every active institutional department (k=
            {insights.kAnonymityThresholdApplied} cohort protection).
          </p>
        </div>

        <Link
          href="/director/complaints"
          className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
        >
          Browse Institution Queue &rarr;
        </Link>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Department</th>
                <th className="px-5 py-3.5">Total</th>
                <th className="px-5 py-3.5">Active</th>
                <th className="px-5 py-3.5">Resolved</th>
                <th className="px-5 py-3.5">Escalated</th>
                <th className="px-5 py-3.5">SLA Compliance</th>
                <th className="px-5 py-3.5 text-right">Queue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {insights.departmentComparison.map((dept) => (
                <tr key={dept.departmentId} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">{dept.name}</p>
                    <p className="font-mono text-xs text-slate-500">{dept.code}</p>
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {dept.totalCount === null ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        {kLabel}
                      </span>
                    ) : (
                      dept.totalCount
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-slate-700">
                    {dept.activeCount === null ? kLabel : dept.activeCount}
                  </td>
                  <td className="px-5 py-3.5 text-emerald-700">
                    {dept.resolvedCount === null ? kLabel : dept.resolvedCount}
                  </td>
                  <td className="px-5 py-3.5 text-rose-700">
                    {dept.escalatedCount === null ? kLabel : dept.escalatedCount}
                  </td>
                  <td className="px-5 py-3.5">
                    {dept.slaCompliancePct === null ? (
                      <span className="text-xs text-slate-500">{kLabel}</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${dept.slaCompliancePct}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-800">
                          {dept.slaCompliancePct}%
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      href={`/director/complaints?departmentId=${dept.departmentId}`}
                      className="text-xs font-semibold text-orange-700 hover:underline"
                    >
                      Inspect &rarr;
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
