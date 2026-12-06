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

      {/* Institutional SLA, Escalation & Aggregate Overview (Governance Only) */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Active SLA &amp; Escalation Policy Targets
            </h2>
            <Link
              href="/management/reference-data"
              className="text-xs font-semibold text-indigo-800 hover:underline"
            >
              Configure &rarr;
            </Link>
          </div>
          <ul className="divide-y divide-slate-100 pt-2 text-xs">
            {snapshot.slaPolicies.slice(0, 6).map((pol, idx) => (
              <li
                key={`sla-${String(pol.id ?? idx)}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <span className="font-semibold text-slate-900">
                  Priority: {String(pol.priority_code ?? "Default")}
                </span>
                <span className="text-slate-600">
                  Response: <strong>{String(pol.first_response_minutes ?? "—")}m</strong>{" "}
                  &middot; Resolution:{" "}
                  <strong>{String(pol.resolution_target_minutes ?? "—")}m</strong>
                </span>
              </li>
            ))}
          </ul>
          {snapshot.escalationPolicies.length > 0 ? (
            <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Escalation Tiers</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {snapshot.escalationPolicies.slice(0, 4).map((esc, idx) => (
                  <span
                    key={`esc-${String(esc.id ?? idx)}`}
                    className="rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-[11px] font-semibold text-rose-900"
                  >
                    Level {String(esc.escalation_level ?? idx + 1)} &middot;{" "}
                    {String(esc.trigger_after_minutes ?? "—")}m
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Institutional Case Cohort Snapshot
            </h2>
            <Link
              href="/management/reports"
              className="text-xs font-semibold text-indigo-800 hover:underline"
            >
              Full Reports &rarr;
            </Link>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <dt className="font-semibold text-slate-500">Active / Open</dt>
              <dd className="mt-1 font-display text-lg font-bold text-slate-900">
                {analytics.openCount ?? supLabel}
              </dd>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
              <dt className="font-semibold text-rose-800">Escalated</dt>
              <dd className="mt-1 font-display text-lg font-bold text-rose-950">
                {analytics.escalatedCount ?? supLabel}
              </dd>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <dt className="font-semibold text-emerald-800">Resolved</dt>
              <dd className="mt-1 font-display text-lg font-bold text-emerald-950">
                {analytics.resolvedCount ?? supLabel}
              </dd>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3">
              <dt className="font-semibold text-zinc-700">Closed</dt>
              <dd className="mt-1 font-display text-lg font-bold text-zinc-900">
                {analytics.closedCount ?? supLabel}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Per institutional separation-of-duties policy, Management views
            anonymized cohort statistics and governs policies/roles without direct
            complaint case mutation.
          </p>
        </div>
      </section>
    </div>
  );
}
