import Link from "next/link";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  KpiCard,
  ShieldCheckIcon,
} from "@/presentation";
import { ReferenceDataConsole } from "@/modules/administration/presentation";
import {
  getCachedDashboardInsights,
  getCachedReferenceDataList,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementSlaPage() {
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
            <ClockIcon className="h-3.5 w-3.5 text-teal-700" />
            <span>SLA Compliance &amp; Policies</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            SLA Compliance &amp; Policy Governance
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor institutional response compliance, manage business-hour SLA
            durations, and configure automated escalation triggers.
          </p>
        </div>

        <Link
          href="/management/reference-data"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Full Reference Data &rarr;
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="SLA Compliance"
          value={
            insights.slaCompliance.suppressed
              ? supLabel
              : insights.slaCompliance.pct !== null
                ? `${insights.slaCompliance.pct}%`
                : "—"
          }
          subtitle={`Tracked cases: ${insights.slaCompliance.sampleSize}`}
          tone="accent"
          roleAccent="Institutional Management"
          icon={<ShieldCheckIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Avg. Resolution Time"
          value={
            insights.avgResolutionDays.suppressed
              ? supLabel
              : insights.avgResolutionDays.value !== null
                ? `${insights.avgResolutionDays.value} Days`
                : "—"
          }
          icon={<CheckCircleIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Active SLA Rules"
          value={snapshot.slaPolicies.length}
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Overdue Cases"
          value={insights.cohorts.overdue ?? supLabel}
          tone={(insights.cohorts.overdue ?? 0) > 0 ? "danger" : "default"}
          icon={<AlertTriangleIcon className="h-4 w-4" />}
        />
      </div>

      <ReferenceDataConsole
        initialSnapshot={snapshot}
        initialTab="policies"
      />
    </div>
  );
}
