import Link from "next/link";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  FilePlusIcon,
  InboxStackIcon,
  KpiCard,
  LockIcon,
  StatusBadge,
  formatUtcToLocal,
} from "@/presentation";
import { getPersonalOverviewKpis } from "../_lib/overview-kpis";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const { actor, container } = await requireRoleAccess("Student");

  const [summary, recent] = await Promise.all([
    getPersonalOverviewKpis(container, actor),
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
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-indigo-950 hover:shadow-md"
        >
          <FilePlusIcon className="h-4 w-4" />
          <span>Submit New Complaint</span>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="My Total Complaints"
          value={summary.totalCount}
          icon={<InboxStackIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Open / In Progress"
          value={summary.openCount}
          tone="accent"
          roleAccent="Student"
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Resolved"
          value={summary.resolvedCount}
          icon={<CheckCircleIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Closed"
          value={summary.closedCount}
          icon={<LockIcon className="h-4 w-4" />}
        />
      </div>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Recent Complaints
          </h2>
          <Link
            href="/student/complaints"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 hover:underline"
          >
            <span>View all complaints</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recent.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              You have not filed any complaints yet
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Submit an institutional grievance to receive a tracking reference.
            </p>
            <Link
              href="/student/submit"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-950"
            >
              <FilePlusIcon className="h-3.5 w-3.5" />
              <span>Submit Complaint</span>
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 text-sm transition-colors hover:bg-indigo-50/40"
              >
                <div>
                  <Link
                    href={`/student/complaints/${item.id}`}
                    className="font-semibold text-slate-900 hover:text-indigo-800 hover:underline"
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
