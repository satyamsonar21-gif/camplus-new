import type { ComplaintStatus } from "@/shared/domain";
import { COMPLAINT_STATUSES } from "@/shared/domain";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { getCachedActiveTaxonomy, requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorComplaintsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    status?: string;
    priority?: string;
    search?: string;
    departmentId?: string;
  }>;
}) {
  const { actor, container } = await requireRoleAccess("Director");
  const sp = await searchParams;
  const validStatus = (COMPLAINT_STATUSES as readonly string[]).includes(
    sp.status ?? ""
  )
    ? (sp.status as ComplaintStatus)
    : undefined;

  const [initialData, taxonomy] = await Promise.all([
    container.listComplaintsUseCase.execute(
      actor,
      {
        status: validStatus,
        priority: sp.priority || undefined,
        search: sp.search || undefined,
        departmentId: sp.departmentId || undefined,
      },
      { page: 1, pageSize: 20 }
    ),
    getCachedActiveTaxonomy(container, actor),
  ]);

  return (
    <ComplaintQueueView
      heading="Institution Complaint Oversight"
      description="Review cross-department grievances, escalated cases, critical urgent issues, and resolve or close finalized complaints."
      detailBasePath="/director/complaints"
      initialData={initialData}
      taxonomy={taxonomy}
      showDepartmentFilter={true}
      quickPresets={[
        { label: "All Institution", status: "" },
        { label: "Escalated", status: "Escalated" },
        { label: "Critical Issues", status: "", priority: "Critical" },
        { label: "Forwarded", status: "Forwarded" },
        { label: "In Progress", status: "In progress" },
        { label: "Resolved", status: "Resolved" },
        { label: "Closed", status: "Closed" },
      ]}
      emptyTitle="No institution complaints match your filters"
      emptyDescription="Try resetting status or priority filters."
    />
  );
}
