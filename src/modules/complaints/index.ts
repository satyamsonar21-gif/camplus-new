/**
 * Campus Plus — Complaints Boundary
 * TRD Section 2.2:
 * - Owns: Create/read/update use cases and lifecycle orchestration.
 * - Must NOT own: Direct UI rendering or provider-specific token parsing.
 */

export const COMPLAINTS_MODULE_INFO = {
  name: "complaints",
  phase: "09D",
  status: "deferred",
  description: "Create/read/update use cases and lifecycle orchestration",
} as const;

export {
  assertComplaintMutable,
  assertFacultyAssignedHandler,
  assertHodDepartmentWriteOwnership,
  isPreClosureDisputeTransition,
  clearResolutionFieldsForDispute,
  assertValidRecurrenceLink,
  validateComplaintTransition,
  redactTimelineForRole,
  redactClarificationsForRole,
  redactComplaintDetailForRole,
} from "./domain";
export type {
  ComplaintResolutionSnapshot,
  WorkflowTransitionPolicyRule,
  TransitionValidationInput,
  TransitionDecision,
  FacultyScopeCheckOptions,
  RawAuditEventRecord,
  RedactedTimelineEventDto,
  RawClarificationRecord,
  RedactedClarificationDto,
  RawComplaintDetailRecord,
  RedactedComplaintDetailDto,
  RedactedAttachmentMetaDto,
  ReporterMetadataDto,
  EscalationRecordDto,
} from "./domain";
export {
  SubmitComplaintUseCase,
  ListComplaintsUseCase,
  GetComplaintDetailUseCase,
  TransitionComplaintStatusUseCase,
  SubmitClarificationUseCase,
  UpdateComplaintAttributesUseCase,
  ListHandlerNotesUseCase,
  GetPersonalDashboardMetricsUseCase,
  submitComplaintSchema,
  transitionStatusSchema,
  submitClarificationSchema,
  updateComplaintAttributesSchema,
} from "./application";
export type {
  ComplaintSummaryDto,
  ComplaintListFilters,
  SubmitComplaintResultDto,
  TransitionComplaintResultDto,
  SubmitClarificationResultDto,
  ComplaintReadScopePort,
  ComplaintRepositoryPort,
  HandlerNoteItemDto,
  HandlerNotesPort,
  PersonalStatusSliceDto,
  PersonalDashboardMetricsDto,
  PersonalDashboardMetricsPort,
} from "./application";
