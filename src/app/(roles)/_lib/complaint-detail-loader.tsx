import { notFound } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { DomainError, type CampusRole } from "@/shared/domain";
import {
  getCachedActiveTaxonomy,
  getCachedAssignableHandlers,
  getCachedWorkflowTransitions,
  requireRoleAccess,
} from "./role-guard";
import { AlertBanner } from "@/presentation";
import {
  ComplaintDetailWorkspace,
  type AssignableHandlerView,
} from "@/modules/complaints/presentation";

export async function renderScopedComplaintDetailPage(input: {
  readonly expectedRole: CampusRole;
  readonly complaintId: string;
  readonly backHref: string;
}) {
  const { actor, container } = await requireRoleAccess(input.expectedRole);

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(input.complaintId)) {
    notFound();
  }

  try {
    const isSupervisor = actor.role === "HOD" || actor.role === "Director";

    const [detail, taxonomy, allowedTransitions, assignableHandlers] =
      await Promise.all([
        container.getComplaintDetailUseCase.execute(actor, input.complaintId),
        getCachedActiveTaxonomy(container, actor),
        getCachedWorkflowTransitions(container, actor),
        isSupervisor
          ? getCachedAssignableHandlers(container, actor, null)
          : Promise.resolve<readonly AssignableHandlerView[]>([]),
      ]);

    return (
      <ComplaintDetailWorkspace
        role={actor.role}
        backHref={input.backHref}
        initialDetail={detail}
        taxonomy={taxonomy}
        allowedTransitions={allowedTransitions}
        assignableHandlers={assignableHandlers}
      />
    );
  } catch (error) {
    if (error instanceof ApplicationError) {
      if (error.code === "NOT_FOUND") {
        notFound();
      }
      if (error.code === "FORBIDDEN") {
        return (
          <AlertBanner
            variant="error"
            title="Access restricted"
            message="You do not have permission to view this complaint."
          />
        );
      }
    }
    if (error instanceof DomainError && error.code === "FORBIDDEN") {
      return (
        <AlertBanner
          variant="error"
          title="Access restricted"
          message="You do not have permission to view this complaint."
        />
      );
    }
    throw error;
  }
}
