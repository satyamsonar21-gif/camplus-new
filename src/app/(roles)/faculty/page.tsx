import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  InboxStackIcon,
  KpiCard,
} from "@/presentation";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { getPersonalOverviewKpis } from "../_lib/overview-kpis";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function FacultyDashboardPage() {
  const { actor, container } = await requireRoleAccess("Faculty");
  const [summary, initialData, taxonomy] = await Promise.all([
    getPersonalOverviewKpis(container, actor),
    container.listComplaintsUseCase.execute(
      actor,
      {},
      { page: 1, pageSize: 20 }
    ),
    container.listActiveReferenceTaxonomyUseCase.execute(actor),
  ]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          staggerIndex={0}
          label="Assigned Cases"
          value={summary.totalCount}
          icon={<InboxStackIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={1}
          label="Active Workload"
          value={summary.openCount}
          tone="accent"
          roleAccent="Faculty"
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={2}
          label="Escalated"
          value={summary.escalatedCount}
          tone="danger"
          icon={<AlertTriangleIcon className="h-4 w-4" />}
        />
        <KpiCard
          staggerIndex={3}
          label="Resolved"
          value={summary.resolvedCount}
          icon={<CheckCircleIcon className="h-4 w-4" />}
        />
      </div>

      <ComplaintQueueView
        heading="Assigned Complaint Queue"
        description="Manage complaints currently assigned to you, request clarifications, record internal notes, or escalate to your HOD."
        detailBasePath="/faculty/complaints"
        initialData={initialData}
        taxonomy={taxonomy}
        showDepartmentFilter={false}
        quickPresets={[
          { label: "All Assigned", status: "" },
          { label: "Assigned", status: "Assigned" },
          { label: "In progress", status: "In progress" },
          { label: "Awaiting Info", status: "Awaiting information" },
          { label: "Escalated", status: "Escalated" },
          { label: "Resolved", status: "Resolved" },
        ]}
        emptyTitle="No complaints currently assigned"
        emptyDescription="Cases assigned to you by your HOD or Director will appear here."
      />
    </div>
  );
}
