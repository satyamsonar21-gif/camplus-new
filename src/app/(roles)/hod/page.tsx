import Link from "next/link";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  InboxStackIcon,
  KpiCard,
} from "@/presentation";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodDashboardPage() {
  const { actor, container } = await requireRoleAccess("HOD");
  const [
    summary,
    initialData,
    taxonomy,
    submittedRes,
    awaitingRes,
    escalatedRes,
    resolvedRes,
  ] = await Promise.all([
    container.getScopedAnalyticsSummaryUseCase.execute(actor),
    container.listComplaintsUseCase.execute(
      actor,
      {},
      { page: 1, pageSize: 20 }
    ),
    container.listActiveReferenceTaxonomyUseCase.execute(actor),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Submitted" },
      { page: 1, pageSize: 1 }
    ),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Awaiting information" },
      { page: 1, pageSize: 1 }
    ),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Escalated" },
      { page: 1, pageSize: 1 }
    ),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Resolved" },
      { page: 1, pageSize: 1 }
    ),
  ]);

  const supLabel = `Suppressed (< ${summary.kAnonymityThresholdApplied})`;

  const triageShortcuts = [
    {
      label: "Needs Triage (Submitted)",
      count: submittedRes.totalCount,
      href: "/hod?status=Submitted",
      hint: "Review & assign faculty handler",
      tone: "border-indigo-200 bg-indigo-50/70 text-indigo-950 hover:border-indigo-300",
    },
    {
      label: "Awaiting Student Info",
      count: awaitingRes.totalCount,
      href: "/hod?status=Awaiting+information",
      hint: "SLA paused awaiting reply",
      tone: "border-amber-200 bg-amber-50/70 text-amber-950 hover:border-amber-300",
    },
    {
      label: "Escalated Cases",
      count: escalatedRes.totalCount,
      href: "/hod?status=Escalated",
      hint: "Requires supervisory attention",
      tone: "border-rose-200 bg-rose-50/70 text-rose-950 hover:border-rose-300",
    },
    {
      label: "Resolved · Ready to Close",
      count: resolvedRes.totalCount,
      href: "/hod?status=Resolved",
      hint: "Verify & lock permanently",
      tone: "border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:border-emerald-300",
    },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="Department Cases"
          value={summary.totalVisibleCount ?? supLabel}
          icon={<InboxStackIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Open / In Review"
          value={summary.openCount ?? supLabel}
          tone="accent"
          roleAccent="HOD"
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Escalated"
          value={summary.escalatedCount ?? supLabel}
          tone="danger"
          icon={<AlertTriangleIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Resolved"
          value={summary.resolvedCount ?? supLabel}
          icon={<CheckCircleIcon className="h-4 w-4" />}
        />
      </div>

      <section
        aria-label="Departmental triage shortcuts"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {triageShortcuts.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className={`rounded-2xl border p-4 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-sm ${card.tone}`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold">{card.label}</span>
              <span className="font-display text-xl font-bold">
                {card.count}
              </span>
            </div>
            <p className="mt-1 text-[11px] opacity-85">{card.hint} &rarr;</p>
          </Link>
        ))}
      </section>

      <ComplaintQueueView
        heading="Department Complaint Queue"
        description="Triage department complaints, assign faculty handlers, override priorities, forward across departments, or escalate to Director."
        detailBasePath="/hod/complaints"
        initialData={initialData}
        taxonomy={taxonomy}
        showDepartmentFilter={true}
        quickPresets={[
          { label: "All Department", status: "" },
          { label: "Needs Triage (Submitted)", status: "Submitted" },
          { label: "Assigned", status: "Assigned" },
          { label: "Awaiting Info", status: "Awaiting information" },
          { label: "Escalated", status: "Escalated" },
          { label: "Resolved", status: "Resolved" },
        ]}
        emptyTitle="No complaints in your department scope"
        emptyDescription="Department complaints and forwarded cases will appear here."
      />
    </div>
  );
}
