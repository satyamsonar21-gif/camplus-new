import { z } from "zod";
import {
  ApplicationError,
  type PaginatedResult,
  type PaginationParams,
} from "@/shared/application";
import {
  ACCOUNT_STATUSES,
  CAMPUS_ROLES,
  COMPLAINT_STATUSES,
  type AccountStatus,
  type CampusRole,
  type ComplaintStatus,
} from "@/shared/domain";
import type { VerifiedIdentityContext } from "@/modules/identity";
import { assertCanProvisionRole, assertNotSelfElevation } from "../domain";

export interface WorkflowTransitionPolicyDto {
  readonly fromStatus: ComplaintStatus;
  readonly toStatus: ComplaintStatus;
  readonly allowedRole: CampusRole;
  readonly requiresReason: boolean;
  readonly requiresAssignee: boolean;
  readonly requiresTargetDepartment: boolean;
  readonly requiresResolutionSummary: boolean;
  readonly disputeWindowHours: number | null;
  readonly isActive: boolean;
}

export interface ReferencePolicyLookupPort {
  isCategoryActive(categoryId: string): Promise<boolean>;
  isDepartmentActive(departmentId: string): Promise<boolean>;
  getMinAnalyticsGroupThreshold(): Promise<number>;
  getAllowedWorkflowTransitions(
    role: CampusRole
  ): Promise<readonly WorkflowTransitionPolicyDto[]>;
  canRoleOverridePriority(
    role: CampusRole,
    priorityCode: string
  ): Promise<boolean>;
}

export interface AdminAuditRecordDto {
  readonly id: number;
  readonly actorId: string | null;
  readonly actorRoleSnapshot: string;
  readonly entityName: string;
  readonly entityId: string;
  readonly actionType: string;
  readonly createdAt: string;
}

export interface ReferenceDataSnapshotDto {
  readonly departments: readonly Record<string, unknown>[];
  readonly categories: readonly Record<string, unknown>[];
  readonly priorityPolicies: readonly Record<string, unknown>[];
  readonly workflowPolicies: readonly Record<string, unknown>[];
  readonly slaPolicies: readonly Record<string, unknown>[];
  readonly businessHours: readonly Record<string, unknown>[];
  readonly holidays: readonly Record<string, unknown>[];
  readonly escalationPolicies: readonly Record<string, unknown>[];
  readonly analyticsPolicies: readonly Record<string, unknown>[];
  readonly retentionPolicies: readonly Record<string, unknown>[];
}

export interface RoleGovernanceDirectoryDto {
  readonly profiles: readonly Record<string, unknown>[];
  readonly activeAssignments: readonly Record<string, unknown>[];
  readonly provisioningRequests: readonly Record<string, unknown>[];
  readonly roles?: readonly { readonly id: string; readonly code: CampusRole }[];
  readonly departments?: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  }[];
}

export interface PendingRoleRequestTargetDto {
  readonly requestId: string;
  readonly targetUserId: string | null;
  readonly targetEmail: string;
  readonly roleId: string;
  readonly roleCode: CampusRole;
  readonly departmentId: string | null;
  readonly status: string;
  readonly alreadyHasExactActiveRole: boolean;
}

export interface ApproveRoleRequestResultDto {
  readonly userId: string;
  readonly roleCode: CampusRole;
  readonly departmentId: string | null;
  readonly grantedAt: string;
  readonly requestId: string;
  readonly status: "approved";
}

export interface ActiveTaxonomyDto {
  readonly departments: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  }[];
  readonly categories: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly defaultDepartmentId: string | null;
    readonly isSensitiveDefault: boolean;
  }[];
  readonly priorities: readonly {
    readonly priorityCode: string;
    readonly displayLabel: string;
    readonly studentSelectable: boolean;
    readonly isDefault: boolean;
  }[];
}

export interface AssignableHandlerDto {
  readonly userId: string;
  readonly fullName: string;
  readonly role: CampusRole;
  readonly departmentId: string | null;
}

export type PolicyConfigInput = z.infer<typeof upsertPolicyConfigSchema>;

export interface AdministrationRepositoryPort {
  upsertDepartment(input: {
    id?: string;
    code: string;
    name: string;
    isActive: boolean;
  }): Promise<{ id: string; code: string; name: string; isActive: boolean }>;
  upsertCategory(input: {
    id?: string;
    code: string;
    name: string;
    parentCategoryId?: string | null;
    defaultDepartmentId?: string | null;
    isSensitiveDefault: boolean;
    isActive: boolean;
  }): Promise<{ id: string; code: string; name: string; isActive: boolean }>;
  listAllReferenceData(): Promise<ReferenceDataSnapshotDto>;
  upsertPolicyConfiguration(
    actorId: string,
    input: PolicyConfigInput
  ): Promise<Record<string, unknown>>;
  provisionUserRole(input: {
    targetUserId: string;
    roleCode: CampusRole;
    departmentId: string | null;
    approvalReference: string | null;
    requestId: string | null;
  }): Promise<{
    userId: string;
    roleCode: CampusRole;
    departmentId: string | null;
    grantedAt: string;
  }>;
  listRoleGovernanceDirectory(): Promise<RoleGovernanceDirectoryDto>;
  countActiveRolesForUser?(targetUserId: string): Promise<number>;
  resolvePendingRoleRequest?(
    requestId: string
  ): Promise<PendingRoleRequestTargetDto | null>;
  completeApprovedRequestForExistingRole?(input: {
    requestId: string;
    targetUserId: string;
    departmentId: string | null;
    actorUserId: string;
    roleCode: CampusRole;
    approvalReference: string | null;
  }): Promise<{ grantedAt: string }>;
  updateAccountStatusAndRevokeSessions(input: {
    targetUserId: string;
    accountStatus: AccountStatus;
    revokeActiveRoleAssignmentId?: string | null;
    revocationReason?: string | null;
    actorUserId: string;
  }): Promise<{ userId: string; accountStatus: AccountStatus }>;
  listAdminAuditLogs(
    pagination: PaginationParams
  ): Promise<PaginatedResult<AdminAuditRecordDto>>;
  recordAuditInspection(input: {
    actorUserId: string;
    actorRole: CampusRole;
  }): Promise<void>;
  listActiveTaxonomy(): Promise<ActiveTaxonomyDto>;
  listAssignableHandlers(
    departmentIdFilter: string | null
  ): Promise<readonly AssignableHandlerDto[]>;
}

export const upsertDepartmentSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  isActive: z.boolean().default(true),
});

export const upsertCategorySchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2).max(48),
  name: z.string().trim().min(2).max(120),
  parentCategoryId: z.string().uuid().nullable().optional(),
  defaultDepartmentId: z.string().uuid().nullable().optional(),
  isSensitiveDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const provisionRoleSchema = z.object({
  targetUserId: z.string().uuid(),
  roleCode: z.enum(CAMPUS_ROLES as [CampusRole, ...CampusRole[]]),
  departmentId: z.string().uuid().nullable().default(null),
  approvalReference: z.string().trim().max(200).nullable().default(null),
  requestId: z.string().uuid().nullable().default(null),
});

export const approveRoleRequestSchema = z.object({
  requestId: z.string().uuid(),
  approvalReference: z.string().trim().max(200).nullable().optional(),
});

export const updateAccountStatusSchema = z.object({
  targetUserId: z.string().uuid(),
  accountStatus: z.enum(ACCOUNT_STATUSES as [AccountStatus, ...AccountStatus[]]),
  revokeActiveRoleAssignmentId: z.string().uuid().nullable().optional(),
  revocationReason: z.string().trim().max(500).nullable().optional(),
});

const statusEnum = z.enum(
  COMPLAINT_STATUSES as unknown as [ComplaintStatus, ...ComplaintStatus[]]
);
const roleEnum = z.enum(CAMPUS_ROLES as [CampusRole, ...CampusRole[]]);

export const upsertPolicyConfigSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("priority_policy"),
    id: z.string().uuid().optional(),
    priorityCode: z.string().trim().min(1).max(32),
    displayLabel: z.string().trim().min(1).max(64),
    sortOrder: z.number().int().min(0),
    studentSelectable: z.boolean(),
    isDefault: z.boolean(),
    overrideRoleCodes: z.array(roleEnum),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("workflow_transition_policy"),
    id: z.string().uuid().optional(),
    fromStatus: statusEnum.refine((s) => s !== "Closed", "Cannot configure transitions from Closed."),
    toStatus: statusEnum,
    allowedRole: roleEnum,
    requiresReason: z.boolean(),
    requiresAssignee: z.boolean(),
    requiresTargetDepartment: z.boolean(),
    requiresResolutionSummary: z.boolean(),
    disputeWindowHours: z.number().int().min(0).nullable().default(null),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("sla_policy"),
    id: z.string().uuid().optional(),
    categoryId: z.string().uuid().nullable().default(null),
    priorityCode: z.string().trim().min(1).max(32),
    firstResponseMinutes: z.number().int().positive(),
    resolutionTargetMinutes: z.number().int().positive(),
    pauseOnStatuses: z.array(statusEnum),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("business_hours"),
    id: z.string().uuid().optional(),
    dayOfWeek: z.number().int().min(0).max(6),
    isWorkingDay: z.boolean(),
    startTimeLocal: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    endTimeLocal: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    timezone: z.string().trim().min(2).max(64),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("holiday"),
    id: z.string().uuid().optional(),
    holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    name: z.string().trim().min(2).max(120),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("escalation_policy"),
    id: z.string().uuid().optional(),
    escalationLevel: z.number().int().min(1),
    categoryId: z.string().uuid().nullable().default(null),
    priorityCode: z.string().trim().max(32).nullable().default(null),
    triggerOnStatus: statusEnum.nullable().default(null),
    triggerAfterMinutes: z.number().int().positive(),
    targetRole: z.enum(["HOD", "Director"]),
    targetDepartmentId: z.string().uuid().nullable().default(null),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("analytics_policy"),
    id: z.string().uuid().optional(),
    configKey: z.string().trim().min(2).max(64),
    minAggregationThreshold: z.number().int().min(1),
    autoCloseAfterHours: z.number().int().min(0).nullable().default(null),
    timezone: z.string().trim().min(2).max(64),
    isActive: z.boolean().default(true),
  }),
  z.object({
    kind: z.literal("retention_policy"),
    id: z.string().uuid().optional(),
    policyName: z.string().trim().min(2).max(80),
    retentionDays: z.number().int().positive(),
    archiveAfterDays: z.number().int().min(0).nullable().default(null),
    legalHoldEnabled: z.boolean(),
    isActive: z.boolean().default(true),
  }),
]);

function assertManagementAdmin(identity: VerifiedIdentityContext): void {
  if (identity.role !== "Institutional Management") {
    throw new ApplicationError(
      "FORBIDDEN",
      "Only Institutional Management may perform administrative configuration.",
      403
    );
  }
}

export class ManageDepartmentsUseCase {
  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<{ id: string; code: string; name: string; isActive: boolean }> {
    assertManagementAdmin(actor);
    const input = upsertDepartmentSchema.parse(rawInput);
    return this.adminRepo.upsertDepartment(input);
  }
}

export class ManageCategoriesUseCase {
  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<{ id: string; code: string; name: string; isActive: boolean }> {
    assertManagementAdmin(actor);
    const input = upsertCategorySchema.parse(rawInput);
    return this.adminRepo.upsertCategory(input);
  }
}

export class ManageReferenceDataUseCase {
  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async list(actor: VerifiedIdentityContext): Promise<ReferenceDataSnapshotDto> {
    assertManagementAdmin(actor);
    return this.adminRepo.listAllReferenceData();
  }

  async upsertPolicy(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<Record<string, unknown>> {
    assertManagementAdmin(actor);
    const input = upsertPolicyConfigSchema.parse(rawInput);
    return this.adminRepo.upsertPolicyConfiguration(actor.userId, input);
  }
}

export class ProvisionUserRoleUseCase {
  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async execute(actor: VerifiedIdentityContext, rawInput: unknown) {
    const input = provisionRoleSchema.parse(rawInput);
    const normalizedDepartmentId =
      input.roleCode === "Director" ||
      input.roleCode === "Institutional Management"
        ? null
        : input.departmentId;

    assertCanProvisionRole({
      actorUserId: actor.userId,
      actorRole: actor.role,
      targetUserId: input.targetUserId,
      requestedRole: input.roleCode,
      departmentId: normalizedDepartmentId,
    });

    return this.adminRepo.provisionUserRole({
      ...input,
      departmentId: normalizedDepartmentId,
    });
  }
}

export class ManageRoleGovernanceUseCase {
  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async listDirectory(
    actor: VerifiedIdentityContext
  ): Promise<RoleGovernanceDirectoryDto> {
    assertManagementAdmin(actor);
    return this.adminRepo.listRoleGovernanceDirectory();
  }

  async updateStatusOrRevoke(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<{ userId: string; accountStatus: AccountStatus }> {
    assertManagementAdmin(actor);
    const input = updateAccountStatusSchema.parse(rawInput);
    assertNotSelfElevation(actor.userId, input.targetUserId, "Institutional Management");

    if (
      input.accountStatus === "active" &&
      this.adminRepo.countActiveRolesForUser
    ) {
      const activeRoleCount = await this.adminRepo.countActiveRolesForUser(
        input.targetUserId
      );
      if (activeRoleCount === 0) {
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "Cannot activate an account with 0 active role assignments. Approve their pending request or provision a role first.",
          422
        );
      }
    }

    return this.adminRepo.updateAccountStatusAndRevokeSessions({
      targetUserId: input.targetUserId,
      accountStatus: input.accountStatus,
      revokeActiveRoleAssignmentId: input.revokeActiveRoleAssignmentId,
      revocationReason: input.revocationReason,
      actorUserId: actor.userId,
    });
  }

  async approveRequest(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<ApproveRoleRequestResultDto> {
    assertManagementAdmin(actor);
    const input = approveRoleRequestSchema.parse(rawInput);

    if (!this.adminRepo.resolvePendingRoleRequest) {
      throw new ApplicationError(
        "INTERNAL_ERROR",
        "Role request resolution repository hook is unavailable.",
        500
      );
    }

    const pending = await this.adminRepo.resolvePendingRoleRequest(
      input.requestId
    );
    if (!pending || pending.status !== "pending") {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Provisioning request was not found or is no longer pending.",
        422
      );
    }

    if (!pending.targetUserId) {
      throw new ApplicationError(
        "NOT_FOUND",
        "Target user account has not completed registration yet.",
        404
      );
    }

    const effectiveDepartmentId =
      pending.roleCode === "Director" ||
      pending.roleCode === "Institutional Management"
        ? null
        : pending.departmentId;

    assertCanProvisionRole({
      actorUserId: actor.userId,
      actorRole: actor.role,
      targetUserId: pending.targetUserId,
      requestedRole: pending.roleCode,
      departmentId: effectiveDepartmentId,
    });

    const resolvedReference =
      input.approvalReference?.trim() ||
      `REQ-${input.requestId.slice(0, 8).toUpperCase()}`;

    if (
      pending.alreadyHasExactActiveRole &&
      this.adminRepo.completeApprovedRequestForExistingRole
    ) {
      const done = await this.adminRepo.completeApprovedRequestForExistingRole({
        requestId: input.requestId,
        targetUserId: pending.targetUserId,
        departmentId: effectiveDepartmentId,
        actorUserId: actor.userId,
        roleCode: pending.roleCode,
        approvalReference: resolvedReference,
      });
      return {
        userId: pending.targetUserId,
        roleCode: pending.roleCode,
        departmentId: effectiveDepartmentId,
        grantedAt: done.grantedAt,
        requestId: input.requestId,
        status: "approved",
      };
    }

    const provisioned = await this.adminRepo.provisionUserRole({
      targetUserId: pending.targetUserId,
      roleCode: pending.roleCode,
      departmentId: effectiveDepartmentId,
      approvalReference: resolvedReference,
      requestId: input.requestId,
    });

    return {
      userId: provisioned.userId,
      roleCode: provisioned.roleCode,
      departmentId: provisioned.departmentId,
      grantedAt: provisioned.grantedAt,
      requestId: input.requestId,
      status: "approved",
    };
  }
}

export class InspectAdminAuditLogsUseCase {
  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    pagination: PaginationParams
  ): Promise<PaginatedResult<AdminAuditRecordDto>> {
    if (
      actor.role !== "Institutional Management" &&
      actor.role !== "Director"
    ) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Audit log inspection is restricted to Institutional Management and Director.",
        403
      );
    }
    await this.adminRepo.recordAuditInspection({
      actorUserId: actor.userId,
      actorRole: actor.role,
    });
    return this.adminRepo.listAdminAuditLogs(pagination);
  }
}

export class ListActiveReferenceTaxonomyUseCase {
  private inflightTaxonomy: Promise<ActiveTaxonomyDto> | null = null;

  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async execute(actor: VerifiedIdentityContext): Promise<ActiveTaxonomyDto> {
    if (actor.accountStatus !== "active") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Account must be active to access institutional taxonomy.",
        403
      );
    }
    if (!this.inflightTaxonomy) {
      this.inflightTaxonomy = this.adminRepo
        .listActiveTaxonomy()
        .catch((err) => {
          this.inflightTaxonomy = null;
          throw err;
        });
    }
    return this.inflightTaxonomy;
  }
}

export class ListAssignableHandlersUseCase {
  constructor(private readonly adminRepo: AdministrationRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    requestedDepartmentId?: string | null
  ): Promise<readonly AssignableHandlerDto[]> {
    if (
      actor.role !== "HOD" &&
      actor.role !== "Director" &&
      actor.role !== "Institutional Management"
    ) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Only HOD, Director, or Institutional Management can list assignable complaint handlers.",
        403
      );
    }

    let effectiveDepartmentId = requestedDepartmentId ?? null;
    if (actor.role === "HOD") {
      if (!actor.departmentId) {
        throw new ApplicationError(
          "FORBIDDEN",
          "HOD account must belong to a department.",
          403
        );
      }
      if (effectiveDepartmentId && effectiveDepartmentId !== actor.departmentId) {
        throw new ApplicationError(
          "FORBIDDEN",
          "HOD cannot enumerate handlers outside their department.",
          403
        );
      }
      effectiveDepartmentId = actor.departmentId;
    }

    return this.adminRepo.listAssignableHandlers(effectiveDepartmentId);
  }
}

export class ListActorWorkflowTransitionsUseCase {
  constructor(private readonly policyLookup: ReferencePolicyLookupPort) {}

  async execute(
    actor: VerifiedIdentityContext
  ): Promise<readonly WorkflowTransitionPolicyDto[]> {
    if (actor.accountStatus !== "active") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Account must be active to query workflow transition policies.",
        403
      );
    }
    return this.policyLookup.getAllowedWorkflowTransitions(actor.role);
  }
}
