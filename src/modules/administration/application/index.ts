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
    assertCanProvisionRole({
      actorUserId: actor.userId,
      actorRole: actor.role,
      targetUserId: input.targetUserId,
      requestedRole: input.roleCode,
      departmentId: input.departmentId,
    });

    return this.adminRepo.provisionUserRole(input);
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

    return this.adminRepo.updateAccountStatusAndRevokeSessions({
      targetUserId: input.targetUserId,
      accountStatus: input.accountStatus,
      revokeActiveRoleAssignmentId: input.revokeActiveRoleAssignmentId,
      revocationReason: input.revocationReason,
      actorUserId: actor.userId,
    });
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
