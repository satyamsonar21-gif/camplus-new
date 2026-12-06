import { z } from "zod";
import { ApplicationError } from "@/shared/application";
import type { AccountStatus, CampusRole, ComplaintStatus } from "@/shared/domain";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  assertComplaintMutable,
  assertFacultyAssignedHandler,
  assertHodDepartmentWriteOwnership,
  type ComplaintReadScopePort,
} from "@/modules/complaints";
import type { ReferencePolicyLookupPort } from "@/modules/administration";
import {
  assertCanAssignComplaint,
  assertCanForwardComplaint,
} from "../domain";

export interface AssignComplaintCommand {
  readonly complaintId: string;
  readonly targetAssigneeId: string;
  readonly reason: string;
  readonly expectedVersion: number;
}

export interface ForwardComplaintCommand {
  readonly complaintId: string;
  readonly toDepartmentId: string;
  readonly reason: string;
  readonly expectedVersion: number;
}

export interface AssignmentRepositoryPort {
  findTargetHandlerProfile(userId: string): Promise<{
    readonly userId: string;
    readonly accountStatus: AccountStatus;
    readonly role: CampusRole;
    readonly departmentId: string | null;
  } | null>;
  assignComplaintAtomic(input: AssignComplaintCommand): Promise<{
    readonly id: string;
    readonly status: ComplaintStatus;
    readonly currentAssigneeId: string;
    readonly version: number;
    readonly updatedAt: string;
  }>;
  forwardComplaintAtomic(input: ForwardComplaintCommand): Promise<{
    readonly id: string;
    readonly status: ComplaintStatus;
    readonly departmentId: string;
    readonly version: number;
    readonly updatedAt: string;
  }>;
}

export const assignComplaintSchema = z.object({
  complaintId: z.string().uuid(),
  targetAssigneeId: z.string().uuid(),
  reason: z.string().trim().min(3).max(1000),
  expectedVersion: z.number().int().positive(),
});

export const forwardComplaintSchema = z.object({
  complaintId: z.string().uuid(),
  toDepartmentId: z.string().uuid(),
  reason: z.string().trim().min(3).max(1000),
  expectedVersion: z.number().int().positive(),
});

export class AssignComplaintUseCase {
  constructor(
    private readonly assignmentRepo: AssignmentRepositoryPort,
    private readonly complaintScope: ComplaintReadScopePort
  ) {}

  async execute(actor: VerifiedIdentityContext, rawInput: unknown) {
    const input = assignComplaintSchema.parse(rawInput);

    const [complaint, handler] = await Promise.all([
      this.complaintScope.getComplaintScopeSubject(input.complaintId),
      this.assignmentRepo.findTargetHandlerProfile(input.targetAssigneeId),
    ]);

    if (!complaint) {
      throw new ApplicationError("NOT_FOUND", "Complaint not found.", 404);
    }

    assertHodDepartmentWriteOwnership(
      actor.role,
      actor.departmentId,
      complaint.departmentId
    );
    assertFacultyAssignedHandler(
      actor.role,
      actor.userId,
      complaint.currentAssigneeId
    );
    assertComplaintMutable(complaint.status);
    if (!handler) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Target assignee profile was not found.",
        422
      );
    }

    assertCanAssignComplaint({
      actorRole: actor.role,
      actorDepartmentId: actor.departmentId,
      complaintStatus: complaint.status,
      complaintDepartmentId: complaint.departmentId,
      targetHandler: handler,
      reason: input.reason,
    });

    return this.assignmentRepo.assignComplaintAtomic(input);
  }
}

export class ForwardComplaintUseCase {
  constructor(
    private readonly assignmentRepo: AssignmentRepositoryPort,
    private readonly complaintScope: ComplaintReadScopePort,
    private readonly policyLookup: ReferencePolicyLookupPort
  ) {}

  async execute(actor: VerifiedIdentityContext, rawInput: unknown) {
    const input = forwardComplaintSchema.parse(rawInput);

    const [complaint, toDeptActive, transitions] = await Promise.all([
      this.complaintScope.getComplaintScopeSubject(input.complaintId),
      this.policyLookup.isDepartmentActive(input.toDepartmentId),
      this.policyLookup.getAllowedWorkflowTransitions(actor.role),
    ]);

    if (!complaint) {
      throw new ApplicationError("NOT_FOUND", "Complaint not found.", 404);
    }

    assertHodDepartmentWriteOwnership(
      actor.role,
      actor.departmentId,
      complaint.departmentId
    );
    assertFacultyAssignedHandler(
      actor.role,
      actor.userId,
      complaint.currentAssigneeId
    );
    assertComplaintMutable(complaint.status);

    const allowFacultyForwarding =
      actor.role === "Faculty" &&
      transitions.some(
        (t) =>
          t.isActive &&
          t.fromStatus === complaint.status &&
          t.toStatus === "Forwarded"
      );

    assertCanForwardComplaint({
      actorRole: actor.role,
      actorDepartmentId: actor.departmentId,
      complaintStatus: complaint.status,
      fromDepartmentId: complaint.departmentId,
      toDepartmentId: input.toDepartmentId,
      toDepartmentIsActive: toDeptActive,
      allowFacultyForwarding,
      reason: input.reason,
    });

    return this.assignmentRepo.forwardComplaintAtomic(input);
  }
}
