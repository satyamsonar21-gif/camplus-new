/**
 * Campus Plus — Administration Domain Policies
 * Grounded in PRD FR-005, FR-029, BR-003, BR-024, OD-PRD-06, OD-TRD-02.
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 */

import { DomainError, type CampusRole } from "@/shared/domain";

export interface RoleProvisioningInput {
  readonly actorUserId: string;
  readonly actorRole: CampusRole;
  readonly targetUserId: string;
  readonly requestedRole: CampusRole;
  readonly departmentId: string | null;
}

export function assertNotSelfElevation(
  actorUserId: string,
  targetUserId: string,
  requestedRole: CampusRole
): void {
  if (actorUserId === targetUserId) {
    throw new DomainError(
      "FORBIDDEN",
      `Actors cannot grant or modify their own ${requestedRole} role assignment.`
    );
  }
}

export function assertCanProvisionRole(input: RoleProvisioningInput): void {
  if (input.actorRole !== "Institutional Management") {
    throw new DomainError(
      "FORBIDDEN",
      "Only Institutional Management may provision or approve privileged role assignments."
    );
  }

  assertNotSelfElevation(
    input.actorUserId,
    input.targetUserId,
    input.requestedRole
  );

  if (
    (input.requestedRole === "Faculty" || input.requestedRole === "HOD") &&
    !input.departmentId?.trim()
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `${input.requestedRole} role provisioning requires an active department assignment.`
    );
  }
}
