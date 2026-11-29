/**
 * Campus Plus — Assignments Boundary
 * TRD Section 2.2:
 * - Owns: Ownership and routing operations.
 * - Must NOT own: Unvalidated assignment to arbitrary users.
 */

export const ASSIGNMENTS_MODULE_INFO = {
  name: "assignments",
  phase: "09D",
  status: "deferred",
  description: "Ownership and routing operations",
} as const;

export {
  assertValidForwardDepartments,
  assertCanAssignComplaint,
  assertCanForwardComplaint,
} from "./domain";
export type {
  AssignmentTargetValidationInput,
  ForwardingValidationInput,
} from "./domain";
export {
  AssignComplaintUseCase,
  ForwardComplaintUseCase,
  assignComplaintSchema,
  forwardComplaintSchema,
} from "./application";
export type {
  AssignComplaintCommand,
  ForwardComplaintCommand,
  AssignmentRepositoryPort,
} from "./application";
