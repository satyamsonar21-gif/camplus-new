import { cache } from "react";
import { redirect } from "next/navigation";
import type { VerifiedIdentityContext } from "@/modules/identity";
import { getRoleHomePath } from "@/presentation";
import { ApplicationError } from "@/shared/application";
import {
  DomainError,
  type CampusRole,
  type ComplaintStatus,
} from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";

export type RequestContainerType = Awaited<
  ReturnType<typeof createRequestContainer>
>;

export type RoleGuardResolution =
  | {
      readonly authorized: true;
      readonly actor: VerifiedIdentityContext;
      readonly container: RequestContainerType;
    }
  | {
      readonly authorized: false;
      readonly redirectTo: string;
    };

const getCachedDefaultContainer = cache(() => createRequestContainer());

const resolveRoleGuardCached = cache(
  async (expectedRole: CampusRole): Promise<RoleGuardResolution> =>
    evaluateRoleGuard(expectedRole, getCachedDefaultContainer)
);

async function evaluateRoleGuard(
  expectedRole: CampusRole,
  containerFactory: () => Promise<RequestContainerType>
): Promise<RoleGuardResolution> {
  try {
    const container = await containerFactory();
    const actor = await container.resolveCallerIdentity();

    if (actor.role !== expectedRole) {
      return {
        authorized: false,
        redirectTo: getRoleHomePath(actor.role),
      };
    }

    return {
      authorized: true,
      actor,
      container,
    };
  } catch (error) {
    if (error instanceof DomainError && error.code === "FORBIDDEN") {
      return {
        authorized: false,
        redirectTo: "/pending-approval",
      };
    }

    if (error instanceof ApplicationError) {
      if (error.code === "UNAUTHENTICATED") {
        return {
          authorized: false,
          redirectTo: "/login",
        };
      }
      if (error.code === "FORBIDDEN") {
        return {
          authorized: false,
          redirectTo: "/pending-approval",
        };
      }
    }

    throw error;
  }
}

export async function resolveRoleGuard(
  expectedRole: CampusRole,
  containerFactory: () => Promise<RequestContainerType> = createRequestContainer
): Promise<RoleGuardResolution> {
  if (containerFactory === createRequestContainer) {
    return resolveRoleGuardCached(expectedRole);
  }
  return evaluateRoleGuard(expectedRole, containerFactory);
}

export async function requireRoleAccess(
  expectedRole: CampusRole,
  containerFactory: () => Promise<RequestContainerType> = createRequestContainer
): Promise<{
  readonly actor: VerifiedIdentityContext;
  readonly container: RequestContainerType;
}> {
  const resolution = await resolveRoleGuard(expectedRole, containerFactory);
  if (!resolution.authorized) {
    redirect(resolution.redirectTo);
  }
  return {
    actor: resolution.actor,
    container: resolution.container,
  };
}

export const getCachedMyNotifications = cache(
  (
    container: RequestContainerType,
    actor: VerifiedIdentityContext,
    pageSize: number
  ) => container.listMyNotificationsUseCase.execute(actor, { page: 1, pageSize })
);

export const getCachedActiveTaxonomy = cache(
  (container: RequestContainerType, actor: VerifiedIdentityContext) =>
    container.listActiveReferenceTaxonomyUseCase.execute(actor)
);

export const getCachedPersonalDashboardMetrics = cache(
  (container: RequestContainerType, actor: VerifiedIdentityContext) =>
    container.getPersonalDashboardMetricsUseCase.execute(actor)
);

export const getCachedDashboardInsights = cache(
  (container: RequestContainerType, actor: VerifiedIdentityContext) =>
    container.getDashboardInsightsUseCase.execute(actor)
);

export const getCachedAssignableHandlers = cache(
  (
    container: RequestContainerType,
    actor: VerifiedIdentityContext,
    departmentId: string | null
  ) => container.listAssignableHandlersUseCase.execute(actor, departmentId)
);

export const getCachedComplaintList = cache(
  (
    container: RequestContainerType,
    actor: VerifiedIdentityContext,
    statusFilter: ComplaintStatus | null,
    pageSize: number
  ) =>
    container.listComplaintsUseCase.execute(
      actor,
      statusFilter ? { status: statusFilter } : {},
      { page: 1, pageSize }
    )
);

export const getCachedReferenceDataList = cache(
  (container: RequestContainerType, actor: VerifiedIdentityContext) =>
    container.manageReferenceDataUseCase.list(actor)
);

export const getCachedRoleGovernanceDirectory = cache(
  (container: RequestContainerType, actor: VerifiedIdentityContext) =>
    container.manageRoleGovernanceUseCase.listDirectory(actor)
);

export const getCachedScopedAnalyticsSummary = cache(
  (container: RequestContainerType, actor: VerifiedIdentityContext) =>
    container.getScopedAnalyticsSummaryUseCase.execute(actor)
);

export const getCachedWorkflowTransitions = cache(
  (container: RequestContainerType, actor: VerifiedIdentityContext) =>
    container.listActorWorkflowTransitionsUseCase.execute(actor)
);
