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
  const [summary, initialData, taxonomy] = await Promise.all([
    container.getScopedAnalyticsSummaryUseCase.execute(actor),
    container.listComplaintsUseCase.execute(
      actor,
      {},
      { page: 1, pageSize: 20 }
    ),
    container.listActiveReferenceTaxonomyUseCase.execute(actor),
  ]);

  const supLabel = `Suppressed (< ${summary.kAnonymityThresholdApplied})`;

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

      <ComplaintQueueView
        heading="Department Complaint Queue"
        description="Triage department complaints, assign faculty handlers, override priorities, forward across departments, or escalate to Director."
        detailBasePath="/hod/complaints"
        initialData={initialData}
        taxonomy={taxonomy}
        showDepartmentFilter={true}
        emptyTitle="No complaints in your department scope"
        emptyDescription="Department complaints and forwarded cases will appear here."
      />
    </div>
  );
}
