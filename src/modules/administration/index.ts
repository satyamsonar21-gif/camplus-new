/**
 * Campus Plus — Administration Boundary
 * TRD Section 2.2:
 * - Owns: Reference data and authorized account workflows.
 * - Must NOT own: Self-service privilege elevation or direct notifications coupling.
 */

export const ADMINISTRATION_MODULE_INFO = {
  name: "administration",
  phase: "09C/09D",
  status: "deferred",
  description: "Reference data and authorized account workflows",
} as const;

export {
  assertNotSelfElevation,
  assertCanProvisionRole,
} from "./domain";
export type { RoleProvisioningInput } from "./domain";
export {
  ManageDepartmentsUseCase,
  ManageCategoriesUseCase,
  ManageReferenceDataUseCase,
  ProvisionUserRoleUseCase,
  ManageRoleGovernanceUseCase,
  InspectAdminAuditLogsUseCase,
  ListActiveReferenceTaxonomyUseCase,
  ListActorWorkflowTransitionsUseCase,
  ListAssignableHandlersUseCase,
  upsertDepartmentSchema,
  upsertCategorySchema,
  upsertPolicyConfigSchema,
  provisionRoleSchema,
  updateAccountStatusSchema,
} from "./application";
export type {
  ActiveTaxonomyDto,
  AssignableHandlerDto,
  WorkflowTransitionPolicyDto,
  ReferencePolicyLookupPort,
  AdminAuditRecordDto,
  ReferenceDataSnapshotDto,
  RoleGovernanceDirectoryDto,
  PolicyConfigInput,
  AdministrationRepositoryPort,
} from "./application";
