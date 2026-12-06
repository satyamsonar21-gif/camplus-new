import type { ComplaintStatus } from "@/shared/domain";
import { COMPLAINT_STATUSES } from "@/shared/domain";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function FacultyComplaintsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    status?: string;
    priority?: string;
    search?: string;
    scope?: string;
  }>;
}) {
  const { actor, container } = await requireRoleAccess("Faculty");
  const sp = await searchParams;
  const scope: "assigned" | "all" = sp.scope === "all" ? "all" : "assigned";
  const validStatus = (COMPLAINT_STATUSES as readonly string[]).includes(
    sp.status ?? ""
  )
    ? (sp.status as ComplaintStatus)
    : undefined;

  const [initialData, taxonomy] = await Promise.all([
    container.listComplaintsUseCase.execute(
      actor,
      {
        scope,
        status: validStatus,
        priority: sp.priority || undefined,
        search: sp.search || undefined,
      },
      { page: 1, pageSize: 20 }
    ),
    container.listActiveReferenceTaxonomyUseCase.execute(actor),
  ]);

  return (
    <ComplaintQueueView
      heading={
        scope === "all"
          ? "All Department Complaints"
          : "My Assigned Complaints"
      }
      description={
        scope === "all"
          ? "Read-scoped standard complaints visible within your department under Row-Level Security."
          : "Manage complaints assigned directly to you, log investigation notes, request clarifications, or resolve cases."
      }
      detailBasePath="/faculty/complaints"
      initialData={initialData}
      taxonomy={taxonomy}
      showDepartmentFilter={false}
      defaultScope={scope}
      quickPresets={[
        { label: "Assigned to Me", status: "", scope: "assigned" },
        { label: "New Assignments", status: "Assigned", scope: "assigned" },
        { label: "Under Investigation", status: "In progress", scope: "assigned" },
        {
          label: "Awaiting Response",
          status: "Awaiting information",
          scope: "assigned",
        },
        { label: "Resolved", status: "Resolved", scope: "assigned" },
        { label: "All Department", status: "", scope: "all" },
      ]}
      emptyTitle="No complaints found in this view"
      emptyDescription="Try switching presets or clearing active search filters."
    />
  );
}
