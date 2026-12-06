import Link from "next/link";
import {
  ArrowRightIcon,
  BarChartIcon,
  BuildingIcon,
  ClipboardCheckIcon,
  InboxStackIcon,
  KpiCard,
  SlidersIcon,
  UsersIcon,
} from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementDashboardPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );

  const [snapshot, directory, analytics] = await Promise.all([
    container.manageReferenceDataUseCase.list(actor),
    container.manageRoleGovernanceUseCase.listDirectory(actor),
    container.getScopedAnalyticsSummaryUseCase.execute(actor),
  ]);

  const pendingCount = directory.provisioningRequests.filter(
    (req) => req.status === "pending"
  ).length;
  const supLabel = `Suppressed (< ${analytics.kAnonymityThresholdApplied})`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Institutional Governance Overview
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure database-driven institutional policies, provision approved
          staff roles, inspect admin audit logs, and review anonymized reports.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="Active Departments"
          value={snapshot.departments.length}
          icon={<BuildingIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Complaint Categories"
          value={snapshot.categories.length}
          icon={<InboxStackIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Pending Role Requests"
          value={pendingCount}
          tone={pendingCount > 0 ? "warning" : "default"}
          icon={<UsersIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Aggregated Cases"
          value={analytics.totalVisibleCount ?? supLabel}
          subtitle={`Privacy k = ${analytics.kAnonymityThresholdApplied}`}
          tone="accent"
          roleAccent="Institutional Management"
          icon={<BarChartIcon className="h-4 w-4" />}
        />
      </div>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/management/reference-data"
          className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-800">
                <SlidersIcon className="h-4 w-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900 group-hover:text-indigo-900">
                Reference Data &amp; Policies
              </h2>
            </span>
            <ArrowRightIcon className="h-4 w-4 text-indigo-700 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-2.5 text-sm text-slate-600">
            Manage departments, categories, SLA durations, business hours,
            holidays, escalation thresholds, and k-anonymity thresholds.
          </p>
        </Link>

        <Link
          href="/management/roles"
          className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-800">
                <UsersIcon className="h-4 w-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900 group-hover:text-indigo-900">
                Role Provisioning &amp; Governance
              </h2>
            </span>
            <ArrowRightIcon className="h-4 w-4 text-indigo-700 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-2.5 text-sm text-slate-600">
            Approve Faculty, HOD, and Director role assignments and suspend or
            revoke compromised accounts.
          </p>
        </Link>

        <Link
          href="/management/reports"
          className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-800">
                <BarChartIcon className="h-4 w-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900 group-hover:text-indigo-900">
                Aggregate Analytics Reports
              </h2>
            </span>
            <ArrowRightIcon className="h-4 w-4 text-indigo-700 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-2.5 text-sm text-slate-600">
            Inspect institution-wide k-anonymized complaint cohorts and export
            CSV/JSON reports.
          </p>
        </Link>

        <Link
          href="/management/audit-logs"
          className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-800">
                <ClipboardCheckIcon className="h-4 w-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900 group-hover:text-indigo-900">
                Administrative Audit Trail
              </h2>
            </span>
            <ArrowRightIcon className="h-4 w-4 text-indigo-700 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-2.5 text-sm text-slate-600">
            Review immutable administrative change records and audit log access
            events (FR-036).
          </p>
        </Link>
      </section>
    </div>
  );
}
