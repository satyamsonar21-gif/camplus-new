import { z } from "zod";
import { ApplicationError } from "@/shared/application";
import type { ComplaintStatus } from "@/shared/domain";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  assertComplaintMutable,
  assertFacultyAssignedHandler,
  assertHodDepartmentWriteOwnership,
  type ComplaintReadScopePort,
} from "@/modules/complaints";
import type { ReferencePolicyLookupPort } from "@/modules/administration";
import {
  assertCanManualEscalate,
  computeElapsedBusinessMinutes,
  evaluateEscalationCandidates,
  type BusinessHoursRule,
  type EscalationThresholdRule,
  type HolidayRule,
} from "../domain";

export interface EscalationEvaluationPort {
  listActiveRules(): Promise<readonly EscalationThresholdRule[]>;
  listBusinessHours(): Promise<readonly BusinessHoursRule[]>;
  listActiveHolidays(): Promise<readonly HolidayRule[]>;
}

export interface EscalationRepositoryPort extends EscalationEvaluationPort {
  escalateComplaintAtomic(input: {
    complaintId: string;
    targetRoleCode: "HOD" | "Director";
    targetDepartmentId: string | null;
    reason: string;
    expectedVersion: number;
  }): Promise<{
    id: string;
    status: ComplaintStatus;
    escalationLevel: number;
    version: number;
    updatedAt: string;
  }>;
}

export const manualEscalateSchema = z.object({
  complaintId: z.string().uuid(),
  targetRoleCode: z.enum(["HOD", "Director"]),
  targetDepartmentId: z.string().uuid().nullable().default(null),
  reason: z.string().trim().min(3).max(1000),
  expectedVersion: z.number().int().positive(),
});

export class ManualEscalateComplaintUseCase {
  constructor(
    private readonly escalationRepo: EscalationRepositoryPort,
    private readonly complaintScope: ComplaintReadScopePort,
    private readonly policyLookup: ReferencePolicyLookupPort
  ) {}

  async execute(actor: VerifiedIdentityContext, rawInput: unknown) {
    const input = manualEscalateSchema.parse(rawInput);

    const [complaint, transitions] = await Promise.all([
      this.complaintScope.getComplaintScopeSubject(input.complaintId),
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
      complaint.currentAssigneeId,
      {
        actorDepartmentId: actor.departmentId,
        complaintDepartmentId: complaint.departmentId,
        sensitivityLevel: complaint.sensitivityLevel,
      }
    );
    assertComplaintMutable(complaint.status);

    const allowFacultyEscalation =
      actor.role === "Faculty" &&
      transitions.some(
        (t) =>
          t.isActive &&
          t.fromStatus === complaint.status &&
          t.toStatus === "Escalated"
      );

    assertCanManualEscalate({
      actorRole: actor.role,
      complaintStatus: complaint.status,
      reason: input.reason,
      allowFacultyEscalation,
    });

    if (actor.role === "Faculty" && input.targetRoleCode !== "HOD") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Faculty escalations must target the department HOD.",
        403
      );
    }

    if (actor.role === "HOD" && input.targetRoleCode !== "Director") {
      throw new ApplicationError(
        "FORBIDDEN",
        "HOD escalations must target the Director.",
        403
      );
    }

    const normalizedTargetDepartmentId =
      input.targetRoleCode === "HOD"
        ? (input.targetDepartmentId ?? complaint.departmentId)
        : null;

    return this.escalationRepo.escalateComplaintAtomic({
      ...input,
      targetDepartmentId: normalizedTargetDepartmentId,
    });
  }
}

export class EvaluateSlaAndEscalationsUseCase {
  constructor(private readonly escalationRepo: EscalationEvaluationPort) {}

  async evaluateComplaint(input: {
    readonly createdAtIso: string;
    readonly nowIso: string;
    readonly status: ComplaintStatus;
    readonly currentEscalationLevel: number;
    readonly categoryId: string;
    readonly priorityCode: string;
    readonly slaPausedAtIso: string | null;
    readonly preAccumulatedPausedSeconds: number;
  }) {
    const [rules, businessHours, holidays] = await Promise.all([
      this.escalationRepo.listActiveRules(),
      this.escalationRepo.listBusinessHours(),
      this.escalationRepo.listActiveHolidays(),
    ]);

    const elapsedBusinessMinutes = computeElapsedBusinessMinutes({
      startIso: input.createdAtIso,
      endIso: input.nowIso,
      businessHours,
      holidays,
      pauseIntervals: input.slaPausedAtIso
        ? [{ pausedAtIso: input.slaPausedAtIso, resumedAtIso: null }]
        : [],
      preAccumulatedPausedSeconds: input.preAccumulatedPausedSeconds,
    });

    return {
      elapsedBusinessMinutes,
      triggeredRule: evaluateEscalationCandidates({
        currentStatus: input.status,
        currentLevel: input.currentEscalationLevel,
        categoryId: input.categoryId,
        priorityCode: input.priorityCode,
        elapsedBusinessMinutes,
        rules,
      }),
    };
  }
}
