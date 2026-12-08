import { DonutChartCard, LayersIcon } from "@/presentation";
import { ReferenceDataConsole } from "@/modules/administration/presentation";
import {
  getCachedDashboardInsights,
  getCachedReferenceDataList,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementCategoriesPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );

  const [snapshot, insights] = await Promise.all([
    getCachedReferenceDataList(container, actor),
    getCachedDashboardInsights(container, actor),
  ]);

  const supLabel = `Suppressed (< ${insights.kAnonymityThresholdApplied})`;

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
          <LayersIcon className="h-3.5 w-3.5 text-teal-700" />
          <span>Category Analytics &amp; Taxonomy</span>
        </span>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
          Category Analysis &amp; Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review anonymized category volume shares and manage default department
          routing and sensitivity flags.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <DonutChartCard
            title="Complaints by Category"
            subtitle={`k-Anonymity guard k = ${insights.kAnonymityThresholdApplied}`}
            centerLabel="Total"
            totalCount={insights.cohorts.total}
            kThreshold={insights.kAnonymityThresholdApplied}
            items={insights.categoryBreakdown}
          />
        </div>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs lg:col-span-7">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Category Distribution Cohort Table
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Visible Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {insights.categoryBreakdown.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-5 py-6 text-center text-xs text-slate-500"
                    >
                      No categorized complaints recorded yet.
                    </td>
                  </tr>
                ) : (
                  insights.categoryBreakdown.map((cat) => (
                    <tr key={cat.key} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-semibold text-slate-900">
                        {cat.label}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">
                        {cat.suppressed ? "Privacy guarded" : "Visible"}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold">
                        {cat.suppressed || cat.count === null ? (
                          <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
                            {supLabel}
                          </span>
                        ) : (
                          cat.count
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <ReferenceDataConsole
        initialSnapshot={snapshot}
        initialTab="categories"
      />
    </div>
  );
}
