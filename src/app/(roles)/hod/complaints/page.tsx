import type { ComplaintStatus } from "@/shared/domain";
import { COMPLAINT_STATUSES } from "@/shared/domain";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { getCachedActiveTaxonomy, requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodComplaintsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    status?: string;
    priority?: string;
    search?: string;
    departmentId?: string;
  }>;
}) {
  const { actor, container } = await requireRoleAccess("HOD");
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
      heading="All Department Complaints"
      description="Triage department submissions, assign faculty handlers, forward cases across departments, or escalate urgent issues."
      detailBasePath="/hod/complaints"
      initialData={initialData}
      taxonomy={taxonomy}
      showDepartmentFilter={true}
      quickPresets={[
        { label: "All Department", status: "" },
        { label: "Incoming (Submitted)", status: "Submitted" },
        { label: "Under Review", status: "Under review" },
        { label: "Assigned", status: "Assigned" },
        { label: "In Progress", status: "In progress" },
        { label: "Awaiting Response", status: "Awaiting information" },
        { label: "Escalated", status: "Escalated" },
        { label: "Resolved", status: "Resolved" },
      ]}
      emptyTitle="No department complaints match these filters"
      emptyDescription="Try clearing active filters or inspect forwarded department complaints."
    />
  );
}
