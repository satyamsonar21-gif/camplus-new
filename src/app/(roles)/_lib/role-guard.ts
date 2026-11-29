import { redirect } from "next/navigation";
import type { VerifiedIdentityContext } from "@/modules/identity";
import { getRoleHomePath } from "@/presentation";
import { ApplicationError } from "@/shared/application";
import { DomainError, type CampusRole } from "@/shared/domain";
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

export async function resolveRoleGuard(
  expectedRole: CampusRole,
  containerFactory: () => Promise<RequestContainerType> = createRequestContainer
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
