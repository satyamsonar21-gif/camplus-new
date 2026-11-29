import Link from "next/link";
import { KpiCard, StatusBadge, formatUtcToLocal } from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const { actor, container } = await requireRoleAccess("Student");

  const [summary, recent] = await Promise.all([
    container.getScopedAnalyticsSummaryUseCase.execute(actor),
    container.listComplaintsUseCase.execute(actor, {}, { page: 1, pageSize: 5 }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Welcome, {actor.fullName}. File verified complaints, monitor status
            updates, and respond to clarification requests.
          </p>
        </div>
        <Link
          href="/student/submit"
          className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-sky-800"
        >
          Submit New Complaint
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="My Total Complaints"
          value={summary.totalVisibleCount ?? 0}
        />
        <KpiCard
          label="Open / In Progress"
          value={summary.openCount ?? 0}
          tone="accent"
        />
        <KpiCard label="Resolved" value={summary.resolvedCount ?? 0} />
        <KpiCard label="Closed" value={summary.closedCount ?? 0} />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Recent Complaints
          </h2>
          <Link
            href="/student/complaints"
            className="text-xs font-semibold text-sky-700 hover:underline"
          >
            View all complaints &rarr;
          </Link>
        </div>

        {recent.items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              You have not filed any complaints yet
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Submit an institutional grievance to receive a tracking reference.
            </p>
            <Link
              href="/student/submit"
              className="mt-4 inline-flex rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              Submit Complaint
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <Link
                    href={`/student/complaints/${item.id}`}
                    className="font-semibold text-slate-900 hover:text-sky-700 hover:underline"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {item.trackingRef} &middot; Updated{" "}
                    {formatUtcToLocal(item.updatedAt)}
                  </p>
                </div>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
