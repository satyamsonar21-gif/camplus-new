import Link from "next/link";
import { BuildingIcon } from "@/presentation";
import { ReferenceDataConsole } from "@/modules/administration/presentation";
import {
  getCachedDashboardInsights,
  getCachedReferenceDataList,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementDepartmentsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ search?: string }>;
}) {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );
  const [sp, snapshot, insights] = await Promise.all([
    searchParams,
    getCachedReferenceDataList(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);
  const searchTerm = sp.search?.trim().toLowerCase() ?? "";

  const supLabel = `Suppressed (< ${insights.kAnonymityThresholdApplied})`;
  const filteredComparison = searchTerm
    ? insights.departmentComparison.filter(
        (d) =>
          d.name.toLowerCase().includes(searchTerm) ||
          d.code.toLowerCase().includes(searchTerm)
      )
    : insights.departmentComparison;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
            <BuildingIcon className="h-3.5 w-3.5 text-teal-700" />
            <span>Department Governance</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            Departments &amp; Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect k-anonymized departmental throughput and create or update
            official campus departments.
          </p>
        </div>

        <Link
          href="/management/reference-data"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Full Reference Console &rarr;
        </Link>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Department Cohort Metrics (k = {insights.kAnonymityThresholdApplied})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Active</th>
                <th className="px-5 py-3">Resolved</th>
                <th className="px-5 py-3">SLA Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredComparison.map((d) => (
                <tr key={d.departmentId} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    {d.name}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-600">
                    {d.code}
                  </td>
                  <td className="px-5 py-3">
                    {d.totalCount === null ? supLabel : d.totalCount}
                  </td>
                  <td className="px-5 py-3">
                    {d.activeCount === null ? supLabel : d.activeCount}
                  </td>
                  <td className="px-5 py-3 text-emerald-700">
                    {d.resolvedCount === null ? supLabel : d.resolvedCount}
                  </td>
                  <td className="px-5 py-3">
                    {d.slaCompliancePct === null
                      ? supLabel
                      : `${d.slaCompliancePct}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ReferenceDataConsole
        initialSnapshot={snapshot}
        initialTab="departments"
      />
    </div>
  );
}
