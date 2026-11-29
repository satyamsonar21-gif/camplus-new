/**
 * Campus Plus — Assignments & Forwarding Pure Domain Policies
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 */

import {
  DomainError,
  isTerminalComplaintStatus,
  type AccountStatus,
  type CampusRole,
  type ComplaintStatus,
} from "@/shared/domain";

export interface AssignmentTargetValidationInput {
  readonly actorRole: CampusRole;
  readonly actorDepartmentId: string | null;
  readonly complaintStatus: ComplaintStatus;
  readonly complaintDepartmentId: string;
  readonly targetHandler: {
    readonly userId: string;
    readonly accountStatus: AccountStatus;
    readonly role: CampusRole;
    readonly departmentId: string | null;
  };
  readonly reason: string;
}

export interface ForwardingValidationInput {
  readonly actorRole: CampusRole;
  readonly actorDepartmentId: string | null;
  readonly complaintStatus: ComplaintStatus;
  readonly fromDepartmentId: string;
  readonly toDepartmentId: string;
  readonly toDepartmentIsActive: boolean;
  readonly allowFacultyForwarding: boolean;
  readonly reason: string;
}

const ASSIGNABLE_ROLES: ReadonlySet<CampusRole> = new Set([
  "Faculty",
  "HOD",
  "Director",
]);

export function assertValidForwardDepartments(
  fromDepartmentId: string,
  toDepartmentId: string
): void {
  if (fromDepartmentId === toDepartmentId) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Target department for forwarding must differ from the current department."
    );
  }
}

export function assertCanAssignComplaint(
  input: AssignmentTargetValidationInput
): void {
  if (isTerminalComplaintStatus(input.complaintStatus)) {
    throw new DomainError(
      "IMMUTABLE_CLOSED_COMPLAINT",
      "Cannot assign or reassign a closed complaint."
    );
  }

  if (input.actorRole !== "Director" && input.actorRole !== "HOD") {
    throw new DomainError(
      "FORBIDDEN",
      "Only HOD or Director may assign or reassign complaints."
    );
  }

  if (
    input.actorRole === "HOD" &&
    input.actorDepartmentId !== input.complaintDepartmentId
  ) {
    throw new DomainError(
      "FORBIDDEN",
      "HOD assignment is restricted to complaints within their own department."
    );
  }

  if (!input.reason.trim()) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Assignment requires a non-empty reason."
    );
  }

  if (input.targetHandler.accountStatus !== "active") {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Target assignee account is not active."
    );
  }

  if (!ASSIGNABLE_ROLES.has(input.targetHandler.role)) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Target assignee does not hold an authorized handler role."
    );
  }

  if (
    input.actorRole === "HOD" &&
    input.targetHandler.departmentId !== input.complaintDepartmentId
  ) {
    throw new DomainError(
      "FORBIDDEN",
      "HOD can only assign complaints to handlers within the complaint's department."
    );
  }
}

export function assertCanForwardComplaint(
  input: ForwardingValidationInput
): void {
  if (isTerminalComplaintStatus(input.complaintStatus)) {
    throw new DomainError(
      "IMMUTABLE_CLOSED_COMPLAINT",
      "Cannot forward a closed complaint."
    );
  }

  assertValidForwardDepartments(input.fromDepartmentId, input.toDepartmentId);

  if (!input.toDepartmentIsActive) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Destination department is inactive or does not exist."
    );
  }

  if (!input.reason.trim()) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Forwarding requires a non-empty reason."
    );
  }

  if (input.actorRole === "Director") {
    return;
  }

  if (input.actorRole === "HOD") {
    if (input.actorDepartmentId !== input.fromDepartmentId) {
      throw new DomainError(
        "FORBIDDEN",
        "HOD may only forward complaints out of their own department."
      );
    }
    return;
  }

  if (input.actorRole === "Faculty") {
    if (!input.allowFacultyForwarding) {
      throw new DomainError(
        "FORBIDDEN",
        "Faculty forwarding is disabled under active institutional workflow policy."
      );
    }
    if (input.actorDepartmentId !== input.fromDepartmentId) {
      throw new DomainError(
        "FORBIDDEN",
        "Faculty may only forward complaints within their assigned department."
      );
    }
    return;
  }

  throw new DomainError(
    "FORBIDDEN",
    `Role "${input.actorRole}" is not authorized to forward complaints.`
  );
}
