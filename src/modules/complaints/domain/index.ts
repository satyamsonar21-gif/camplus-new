/**
 * Campus Plus — Complaints Pure Domain Model
 * Grounded in PRD Section 7, 9, 10, 11 (BR-017..020, FR-020..023, FR-028, TC-06, TC-08).
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 * Zero hardcoded transition policies — exact allowlist comes from DB workflow_transition_policies.
 */

import {
  DomainError,
  isTerminalComplaintStatus,
  type CampusRole,
  type ComplaintStatus,
} from "@/shared/domain";

export interface ComplaintResolutionSnapshot {
  readonly resolvedAt: string | null;
  readonly resolvedBy: string | null;
  readonly resolutionSummary: string | null;
}

export interface WorkflowTransitionPolicyRule {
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

export interface TransitionValidationInput {
  readonly fromStatus: ComplaintStatus;
  readonly toStatus: ComplaintStatus;
  readonly actorRole: CampusRole;
  readonly actorUserId?: string | null;
  readonly actorDepartmentId?: string | null;
  readonly complaintDepartmentId?: string;
  readonly sensitivityLevel?:
    | "standard"
    | "sensitive"
    | "restricted_confidential";
  readonly currentAssigneeId?: string | null;
  readonly reason?: string | null;
  readonly targetAssigneeId?: string | null;
  readonly targetDepartmentId?: string | null;
  readonly resolutionSummary?: string | null;
  readonly resolvedAtIso?: string | null;
  readonly nowIso: string;
  readonly policies: readonly WorkflowTransitionPolicyRule[];
}

export interface TransitionDecision {
  readonly allowed: true;
  readonly clearResolutionFields: boolean;
  readonly clearedResolutionSnapshot?: ComplaintResolutionSnapshot;
}

export function assertComplaintMutable(status: ComplaintStatus): void {
  if (isTerminalComplaintStatus(status)) {
    throw new DomainError(
      "IMMUTABLE_CLOSED_COMPLAINT",
      "Closed complaints cannot be modified; recurrence must create a new complaint."
    );
  }
}

export function isPreClosureDisputeTransition(
  fromStatus: ComplaintStatus,
  toStatus: ComplaintStatus
): boolean {
  return (
    fromStatus === "Resolved" &&
    (toStatus === "In progress" || toStatus === "Under review")
  );
}

export function clearResolutionFieldsForDispute(): ComplaintResolutionSnapshot {
  return {
    resolvedAt: null,
    resolvedBy: null,
    resolutionSummary: null,
  };
}

export function assertValidRecurrenceLink(input: {
  readonly newCreatorId: string;
  readonly parentComplaint: {
    readonly id: string;
    readonly creatorId: string;
    readonly status: ComplaintStatus;
  };
}): void {
  if (input.parentComplaint.status !== "Closed") {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Recurrence linkage is only permitted against a Closed complaint (BR-019)."
    );
  }
  if (input.parentComplaint.creatorId !== input.newCreatorId) {
    throw new DomainError(
      "FORBIDDEN",
      "Recurrence linkage is only permitted for complaints belonging to the same complainant."
    );
  }
}

const STUDENT_FORBIDDEN_TARGETS: ReadonlySet<ComplaintStatus> = new Set([
  "Under review",
  "Assigned",
  "Forwarded",
  "Escalated",
  "Resolved",
]);

export interface FacultyScopeCheckOptions {
  readonly actorDepartmentId?: string | null;
  readonly complaintDepartmentId?: string;
  readonly sensitivityLevel?:
    | "standard"
    | "sensitive"
    | "restricted_confidential";
}

export function assertFacultyAssignedHandler(
  actorRole: CampusRole,
  actorUserId: string | null | undefined,
  currentAssigneeId: string | null | undefined,
  options?: FacultyScopeCheckOptions
): void {
  if (actorRole !== "Faculty" || !actorUserId) {
    return;
  }
  if (currentAssigneeId === actorUserId) {
    return;
  }
  if (currentAssigneeId !== null && currentAssigneeId !== undefined) {
    throw new DomainError(
      "FORBIDDEN",
      "Faculty handlers may only modify complaints directly assigned to them or unassigned standard department cases."
    );
  }
  if (
    options?.actorDepartmentId &&
    options?.complaintDepartmentId &&
    options.actorDepartmentId === options.complaintDepartmentId &&
    options.sensitivityLevel === "standard"
  ) {
    return;
  }
  throw new DomainError(
    "FORBIDDEN",
    "Faculty handlers may only modify complaints directly assigned to them or unassigned standard department cases."
  );
}

export function assertHodDepartmentWriteOwnership(
  actorRole: CampusRole,
  actorDepartmentId: string | null | undefined,
  complaintDepartmentId: string
): void {
  if (actorRole === "HOD" && actorDepartmentId !== complaintDepartmentId) {
    throw new DomainError(
      "FORBIDDEN",
      "HOD may only modify complaints currently belonging to their department."
    );
  }
}

export function validateComplaintTransition(
  input: TransitionValidationInput
): TransitionDecision {
  // Invariant 1: Closed is strictly terminal and immutable (BR-018, TC-06)
  assertComplaintMutable(input.fromStatus);

  // Invariant 2: Evaluate role authorization BEFORE state-transition checks (403 before 409)
  if (input.actorRole === "Institutional Management") {
    throw new DomainError(
      "FORBIDDEN",
      "Institutional Management cannot perform case-handling lifecycle transitions."
    );
  }

  assertFacultyAssignedHandler(
    input.actorRole,
    input.actorUserId,
    input.currentAssigneeId,
    input.complaintDepartmentId
      ? {
          actorDepartmentId: input.actorDepartmentId,
          complaintDepartmentId: input.complaintDepartmentId,
          sensitivityLevel: input.sensitivityLevel,
        }
      : undefined
  );

  if (
    input.actorRole === "Student" &&
    STUDENT_FORBIDDEN_TARGETS.has(input.toStatus) &&
    !(
      input.fromStatus === "Awaiting information" &&
      input.toStatus === "Under review"
    )
  ) {
    throw new DomainError(
      "FORBIDDEN",
      `Students cannot transition a complaint to ${input.toStatus}.`
    );
  }

  // Invariant 3: Cannot jump straight from Submitted to Closed
  if (
    input.fromStatus === "Submitted" &&
    input.toStatus === "Closed"
  ) {
    throw new DomainError(
      "INVALID_STATE_TRANSITION",
      `Cannot transition directly from Submitted to ${input.toStatus}.`
    );
  }

  // Invariant 4: Cannot jump directly to Closed without passing through Resolved
  if (input.toStatus === "Closed" && input.fromStatus !== "Resolved") {
    throw new DomainError(
      "INVALID_STATE_TRANSITION",
      `Cannot transition directly from ${input.fromStatus} to Closed; complaint must be Resolved first.`
    );
  }

  // Invariant 6: Must match an active DB-configured workflow_transition_policies row (OD-PRD-03)
  const matchingPolicy = input.policies.find(
    (p) =>
      p.isActive &&
      p.fromStatus === input.fromStatus &&
      p.toStatus === input.toStatus &&
      p.allowedRole === input.actorRole
  );

  if (!matchingPolicy) {
    throw new DomainError(
      "INVALID_STATE_TRANSITION",
      `Transition from "${input.fromStatus}" to "${input.toStatus}" is not permitted for role "${input.actorRole}".`
    );
  }

  if (matchingPolicy.requiresReason && !input.reason?.trim()) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `Transition from "${input.fromStatus}" to "${input.toStatus}" requires a non-empty reason.`
    );
  }

  if (matchingPolicy.requiresAssignee && !input.targetAssigneeId?.trim()) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Assignment transition requires a validated target assignee."
    );
  }

  if (
    matchingPolicy.requiresTargetDepartment &&
    !input.targetDepartmentId?.trim()
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Forward transition requires a validated target department."
    );
  }

  if (
    matchingPolicy.requiresResolutionSummary &&
    !input.resolutionSummary?.trim()
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Resolving a complaint requires a non-empty resolution summary."
    );
  }

  // OD-PRD-10: Student pre-closure dispute window check (from DB policy)
  const isDispute = isPreClosureDisputeTransition(
    input.fromStatus,
    input.toStatus
  );
  if (
    isDispute &&
    input.actorRole === "Student" &&
    matchingPolicy.disputeWindowHours !== null
  ) {
    if (!input.resolvedAtIso) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Cannot evaluate dispute window without resolvedAt timestamp."
      );
    }
    const elapsedMs =
      Date.parse(input.nowIso) - Date.parse(input.resolvedAtIso);
    const maxWindowMs = matchingPolicy.disputeWindowHours * 3_600_000;
    if (Number.isNaN(elapsedMs) || elapsedMs > maxWindowMs) {
      throw new DomainError(
        "FORBIDDEN",
        "The configured pre-closure dispute window has expired."
      );
    }
  }

  if (isDispute) {
    return {
      allowed: true,
      clearResolutionFields: true,
      clearedResolutionSnapshot: clearResolutionFieldsForDispute(),
    };
  }

  return {
    allowed: true,
    clearResolutionFields: false,
  };
}

// =============================================================================
// Complaint DTO Redaction (FR-028, BR-020, TC-08)
// =============================================================================

export interface RawAuditEventRecord {
  readonly id: number;
  readonly actionType: string;
  readonly fromStatus: ComplaintStatus | null;
  readonly toStatus: ComplaintStatus | null;
  readonly isInternal: boolean;
  readonly publicSummary: string | null;
  readonly actorRoleSnapshot: string;
  readonly actorId: string | null;
  readonly metadata: Record<string, unknown>;
  readonly correlationId: string;
  readonly createdAt: string;
}

export interface RedactedTimelineEventDto {
  readonly id: number;
  readonly actionType: string;
  readonly fromStatus: ComplaintStatus | null;
  readonly toStatus: ComplaintStatus | null;
  readonly summary: string | null;
  readonly actorRole: string;
  readonly createdAt: string;
  readonly isInternal?: boolean;
  readonly metadata?: Record<string, unknown>;
}

export interface RawClarificationRecord {
  readonly id: string;
  readonly messageType: "request" | "response" | "handler_note";
  readonly visibility: "complainant_and_handlers" | "handlers_only";
  readonly body: string;
  readonly authorId: string;
  readonly authorRoleSnapshot: string;
  readonly createdAt: string;
}

export interface RedactedClarificationDto {
  readonly id: string;
  readonly messageType: "request" | "response" | "handler_note";
  readonly visibility: "complainant_and_handlers" | "handlers_only";
  readonly body: string;
  readonly authorRole: string;
  readonly createdAt: string;
}

export interface RedactedAttachmentMetaDto {
  readonly id: string;
  readonly originalFilename: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly verifiedAt: string | null;
}

export interface ReporterMetadataDto {
  readonly fullName: string;
  readonly email: string;
  readonly institutionalCode: string | null;
  readonly departmentId: string | null;
}

export interface EscalationRecordDto {
  readonly id: string;
  readonly escalationLevel: number;
  readonly triggerType: "automated_sla" | "manual";
  readonly targetRoleCode: "HOD" | "Director";
  readonly targetDepartmentId: string | null;
  readonly reason: string;
  readonly status: "open" | "acknowledged" | "resolved";
  readonly triggeredByName: string | null;
  readonly triggeredByRole: CampusRole | null;
  readonly createdAt: string;
}

export interface RawComplaintDetailRecord {
  readonly id: string;
  readonly trackingRef: string;
  readonly creatorId: string;
  readonly departmentId: string;
  readonly categoryId: string;
  readonly title: string;
  readonly description: string;
  readonly status: ComplaintStatus;
  readonly priority: string;
  readonly sensitivityLevel: "standard" | "sensitive" | "restricted_confidential";
  readonly currentAssigneeId: string | null;
  readonly recurrenceOfComplaintId: string | null;
  readonly slaDueAt: string | null;
  readonly slaPausedAt: string | null;
  readonly escalationLevel: number;
  readonly resolutionSummary: string | null;
  readonly resolvedAt: string | null;
  readonly resolvedByRole?: CampusRole | null;
  readonly reporter?: ReporterMetadataDto | null;
  readonly escalations?: readonly EscalationRecordDto[];
  readonly closedAt: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly auditHistory: readonly RawAuditEventRecord[];
  readonly clarifications: readonly RawClarificationRecord[];
  readonly attachments?: readonly RedactedAttachmentMetaDto[];
}

export interface RedactedComplaintDetailDto {
  readonly id: string;
  readonly trackingRef: string;
  readonly departmentId: string;
  readonly categoryId: string;
  readonly title: string;
  readonly description: string;
  readonly status: ComplaintStatus;
  readonly priority: string;
  readonly recurrenceOfComplaintId: string | null;
  readonly resolutionSummary: string | null;
  readonly resolvedAt: string | null;
  readonly resolvedByRole?: CampusRole | null;
  readonly reporter?: ReporterMetadataDto | null;
  readonly escalations?: readonly EscalationRecordDto[];
  readonly closedAt: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly timeline: readonly RedactedTimelineEventDto[];
  readonly clarifications: readonly RedactedClarificationDto[];
  readonly attachments?: readonly RedactedAttachmentMetaDto[];
  readonly escalationLevel?: number;
  readonly slaDueAt?: string | null;
  readonly currentAssigneeId?: string | null;
}

export function redactTimelineForRole(
  events: readonly RawAuditEventRecord[],
  viewerRole: CampusRole
): readonly RedactedTimelineEventDto[] {
  if (viewerRole === "Student") {
    return events
      .filter((e) => !e.isInternal)
      .map((e) => ({
        id: e.id,
        actionType: e.actionType,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        summary: e.publicSummary,
        actorRole:
          e.actorRoleSnapshot === "Student" ? "Student" : "Campus Authority",
        createdAt: e.createdAt,
      }));
  }

  if (viewerRole === "Institutional Management") {
    return events
      .filter((e) => !e.isInternal)
      .map((e) => ({
        id: e.id,
        actionType: e.actionType,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        summary: e.publicSummary,
        actorRole: e.actorRoleSnapshot,
        createdAt: e.createdAt,
      }));
  }

  return events.map((e) => ({
    id: e.id,
    actionType: e.actionType,
    fromStatus: e.fromStatus,
    toStatus: e.toStatus,
    summary: e.publicSummary,
    actorRole: e.actorRoleSnapshot,
    createdAt: e.createdAt,
    isInternal: e.isInternal,
    metadata: e.metadata,
  }));
}

export function redactClarificationsForRole(
  items: readonly RawClarificationRecord[],
  viewerRole: CampusRole
): readonly RedactedClarificationDto[] {
  const canSeeInternal =
    viewerRole === "Faculty" ||
    viewerRole === "HOD" ||
    viewerRole === "Director";

  return items
    .filter(
      (item) =>
        canSeeInternal || item.visibility === "complainant_and_handlers"
    )
    .map((item) => ({
      id: item.id,
      messageType: item.messageType,
      visibility: item.visibility,
      body: item.body,
      authorRole:
        viewerRole === "Student" && item.authorRoleSnapshot !== "Student"
          ? "Campus Authority"
          : item.authorRoleSnapshot,
      createdAt: item.createdAt,
    }));
}

export function redactComplaintDetailForRole(
  raw: RawComplaintDetailRecord,
  viewerRole: CampusRole
): RedactedComplaintDetailDto {
  const isConfidentialRestricted =
    viewerRole === "Institutional Management" &&
    raw.sensitivityLevel === "restricted_confidential";

  if (isConfidentialRestricted) {
    throw new DomainError(
      "FORBIDDEN",
      "Confidential complaint details are restricted from this role."
    );
  }

  const resolvedEvent = [...raw.auditHistory]
    .reverse()
    .find(
      (evt) =>
        evt.actionType === "COMPLAINT_RESOLVED" || evt.toStatus === "Resolved"
    );
  const derivedResolvedRole: CampusRole | null =
    resolvedEvent &&
    (resolvedEvent.actorRoleSnapshot === "Faculty" ||
      resolvedEvent.actorRoleSnapshot === "HOD" ||
      resolvedEvent.actorRoleSnapshot === "Director")
      ? (resolvedEvent.actorRoleSnapshot as CampusRole)
      : null;
  const resolvedByRole =
    raw.resolvedByRole ??
    (raw.resolvedAt || raw.resolutionSummary ? derivedResolvedRole : null);

  const base: RedactedComplaintDetailDto = {
    id: raw.id,
    trackingRef: raw.trackingRef,
    departmentId: raw.departmentId,
    categoryId: raw.categoryId,
    title: raw.title,
    description: raw.description,
    status: raw.status,
    priority: raw.priority,
    recurrenceOfComplaintId: raw.recurrenceOfComplaintId,
    resolutionSummary: raw.resolutionSummary,
    resolvedAt: raw.resolvedAt,
    ...(resolvedByRole ? { resolvedByRole } : {}),
    closedAt: raw.closedAt,
    version: raw.version,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    timeline: redactTimelineForRole(raw.auditHistory, viewerRole),
    clarifications: redactClarificationsForRole(raw.clarifications, viewerRole),
    ...(viewerRole !== "Institutional Management" && raw.attachments
      ? { attachments: raw.attachments }
      : {}),
  };

  if (viewerRole === "Student") {
    return base;
  }

  return {
    ...base,
    ...(viewerRole !== "Institutional Management"
      ? {
          reporter: raw.reporter ?? null,
          escalations: raw.escalations ?? [],
        }
      : {}),
    escalationLevel: raw.escalationLevel,
    slaDueAt: raw.slaDueAt,
    currentAssigneeId: raw.currentAssigneeId,
  };
}
