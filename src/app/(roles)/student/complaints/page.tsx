import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { getCachedActiveTaxonomy, requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function StudentComplaintsPage() {
  const { actor, container } = await requireRoleAccess("Student");
  const [initialData, taxonomy] = await Promise.all([
    container.listComplaintsUseCase.execute(
      actor,
      {},
      { page: 1, pageSize: 20 }
    ),
    getCachedActiveTaxonomy(container, actor),
  ]);

  return (
    <ComplaintQueueView
      heading="My Complaints"
      description="Track all grievances you have submitted and review status updates."
      detailBasePath="/student/complaints"
      initialData={initialData}
      taxonomy={taxonomy}
      showDepartmentFilter={false}
      quickPresets={[
        { label: "All Cases", status: "" },
        { label: "Submitted", status: "Submitted" },
        { label: "In progress", status: "In progress" },
        { label: "Awaiting Info", status: "Awaiting information" },
        { label: "Resolved", status: "Resolved" },
        { label: "Closed", status: "Closed" },
      ]}
      primaryAction={{
        href: "/student/submit",
        label: "Submit Complaint",
      }}
      emptyTitle="No complaints found"
      emptyDescription="Submit a complaint or clear filters to see your case history."
    />
  );
}
