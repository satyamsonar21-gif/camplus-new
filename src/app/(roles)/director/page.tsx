import {
  AlertTriangleIcon,
  BuildingIcon,
  ClockIcon,
  KpiCard,
  LockIcon,
} from "@/presentation";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorDashboardPage() {
  const { actor, container } = await requireRoleAccess("Director");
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
          label="Institution Total"
          value={summary.totalVisibleCount ?? supLabel}
          icon={<BuildingIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Open Cases"
          value={summary.openCount ?? supLabel}
          tone="accent"
          roleAccent="Director"
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Escalated Cases"
          value={summary.escalatedCount ?? supLabel}
          tone="danger"
          icon={<AlertTriangleIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Closed Cases"
          value={summary.closedCount ?? supLabel}
          icon={<LockIcon className="h-4 w-4" />}
        />
      </div>

      <ComplaintQueueView
        heading="Director Oversight & Escalated Queue"
        description="Institution-wide supervisory review, escalation resolution, cross-department assignment, and case closure."
        detailBasePath="/director/complaints"
        initialData={initialData}
        taxonomy={taxonomy}
        showDepartmentFilter={true}
        emptyTitle="No complaints in institution view"
        emptyDescription="Institution-wide cases and escalations will appear here."
      />
    </div>
  );
}
