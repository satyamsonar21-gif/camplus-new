import type { ComplaintStatus } from "@/shared/domain";
import { COMPLAINT_STATUSES } from "@/shared/domain";
import { ComplaintQueueView } from "@/modules/complaints/presentation";
import { getCachedActiveTaxonomy, requireRoleAccess } from "../../_lib/role-guard";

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
  const scope: "assigned" | "inbox" | "all" =
    sp.scope === "all"
      ? "all"
      : sp.scope === "assigned"
        ? "assigned"
        : "inbox";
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
    getCachedActiveTaxonomy(container, actor),
  ]);

  return (
    <ComplaintQueueView
      heading={
        scope === "all"
          ? "All Department Complaints"
          : scope === "assigned"
            ? "My Assigned Complaints"
            : "Department Intake & Assigned Queue"
      }
      description={
        scope === "all"
          ? "All standard complaints visible within your department under Row-Level Security."
          : scope === "assigned"
            ? "Manage complaints directly assigned to you."
            : "View unassigned department submissions ready for immediate pickup, resolution, or escalation alongside cases assigned to you."
      }
      detailBasePath="/faculty/complaints"
      initialData={initialData}
      taxonomy={taxonomy}
      showDepartmentFilter={false}
      defaultScope={scope}
      quickPresets={[
        { label: "Intake & Assigned", status: "", scope: "inbox" },
        { label: "New Submissions", status: "Submitted", scope: "inbox" },
        { label: "Assigned to Me", status: "", scope: "assigned" },
        { label: "Under Investigation", status: "In progress", scope: "inbox" },
        {
          label: "Awaiting Response",
          status: "Awaiting information",
          scope: "assigned",
        },
        { label: "Resolved", status: "Resolved", scope: "inbox" },
        { label: "All Department", status: "", scope: "all" },
      ]}
      emptyTitle="No complaints found in this view"
      emptyDescription="Try switching presets or clearing active search filters."
    />
  );
}
