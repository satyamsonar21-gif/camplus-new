import { z } from "zod";
import {
  ApplicationError,
  type PaginatedResult,
  type PaginationParams,
} from "@/shared/application";
import {
  COMPLAINT_STATUSES,
  type ComplaintStatus,
} from "@/shared/domain";
import {
  evaluateComplaintReadScope,
  type ComplaintScopeSubject,
  type VerifiedIdentityContext,
} from "@/modules/identity";
import type { ReferencePolicyLookupPort } from "@/modules/administration";
import {
  assertComplaintMutable,
  assertFacultyAssignedHandler,
  assertHodDepartmentWriteOwnership,
  assertValidRecurrenceLink,
  redactComplaintDetailForRole,
  validateComplaintTransition,
  type RawComplaintDetailRecord,
  type RedactedComplaintDetailDto,
} from "../domain";

export interface ComplaintSummaryDto {
  readonly id: string;
  readonly trackingRef: string;
  readonly title: string;
  readonly status: ComplaintStatus;
  readonly priority: string;
  readonly departmentId: string;
  readonly categoryId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ComplaintListFilters {
  readonly status?: ComplaintStatus;
  readonly priority?: string;
  readonly departmentId?: string;
  readonly categoryId?: string;
  readonly search?: string;
  readonly scope?: "assigned" | "inbox" | "all";
  readonly assignedToUserId?: string;
  readonly assignedOrUnassignedInboxUserId?: string;
}

export interface HandlerNoteItemDto {
  readonly id: string;
  readonly complaintId: string;
  readonly trackingRef: string;
  readonly complaintTitle: string;
  readonly complaintStatus: ComplaintStatus;
  readonly departmentId: string;
  readonly body: string;
  readonly authorId: string;
  readonly authorRoleSnapshot: string;
  readonly createdAt: string;
}

export interface PersonalStatusSliceDto {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly tone: "amber" | "blue" | "violet" | "rose" | "emerald" | "slate";
}

export interface PersonalDashboardMetricsDto {
  readonly totalCount: number;
  readonly inProgressCount: number;
  readonly awaitingInfoCount: number;
  readonly resolvedCount: number;
  readonly closedCount: number;
  readonly newAssignmentsCount: number;
  readonly directIntakeCount?: number;
  readonly underInvestigationCount: number;
  readonly escalatedCount: number;
  readonly firstActiveComplaintId: string | null;
  readonly firstResolvedComplaintId: string | null;
  readonly firstAwaitingInfoComplaintId: string | null;
  readonly statusBreakdown: readonly PersonalStatusSliceDto[];
  readonly recentComplaints: readonly ComplaintSummaryDto[];
}

export interface HandlerNotesPort {
  listScopedHandlerNotes(input: {
    readonly actorUserId: string;
    readonly actorRole: VerifiedIdentityContext["role"];
    readonly search?: string;
  }): Promise<readonly HandlerNoteItemDto[]>;
}

export interface PersonalDashboardMetricsPort {
  getPersonalDashboardMetrics(input: {
    readonly actorUserId: string;
    readonly actorRole: "Student" | "Faculty";
  }): Promise<PersonalDashboardMetricsDto>;
}

export interface SubmitComplaintResultDto {
  readonly id: string;
  readonly trackingRef: string;
  readonly status: ComplaintStatus;
  readonly priority: string;
  readonly prioritySource: string;
  readonly version: number;
  readonly createdAt: string;
  readonly replayed: boolean;
}

export interface TransitionComplaintResultDto {
  readonly id: string;
  readonly status: ComplaintStatus;
  readonly version: number;
  readonly updatedAt: string;
}

export interface SubmitClarificationResultDto {
  readonly clarificationId: string;
  readonly complaintId: string;
  readonly status: ComplaintStatus;
  readonly version: number;
}

export interface ComplaintReadScopePort {
  canReadComplaint(userId: string, complaintId: string): Promise<boolean>;
  getComplaintScopeSubject(
    complaintId: string
  ): Promise<
    | (ComplaintScopeSubject & {
        readonly id: string;
        readonly status: ComplaintStatus;
        readonly version: number;
      })
    | null
  >;
}

export interface ComplaintRepositoryPort extends ComplaintReadScopePort {
  submitComplaintAtomic(input: {
    title: string;
    description: string;
    categoryId: string;
    departmentId: string;
    suggestedPriority: string | null;
    recurrenceOfComplaintId: string | null;
    idempotencyKey: string | null;
    requestPayloadHash: string | null;
  }): Promise<SubmitComplaintResultDto>;
  listScopedComplaints(
    filters: ComplaintListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResult<ComplaintSummaryDto>>;
  getComplaintDetail(
    complaintId: string
  ): Promise<{
    raw: RawComplaintDetailRecord;
    forwardedDepartmentIds: readonly string[];
  } | null>;
  transitionStatusAtomic(input: {
    complaintId: string;
    toStatus: ComplaintStatus;
    expectedVersion: number;
    reason: string | null;
    resolutionSummary: string | null;
    internalNote: string | null;
  }): Promise<TransitionComplaintResultDto>;
  submitClarificationAtomic(input: {
    complaintId: string;
    messageType: "request" | "response" | "handler_note";
    visibility: "complainant_and_handlers" | "handlers_only";
    body: string;
    inReplyToId: string | null;
    expectedVersion: number | null;
  }): Promise<SubmitClarificationResultDto>;
  updateAttributesAtomic(input: {
    complaintId: string;
    expectedVersion: number;
    priority?: string;
    categoryId?: string;
  }): Promise<{
    id: string;
    priority: string;
    categoryId: string;
    version: number;
    updatedAt: string;
  }>;
}

export const submitComplaintSchema = z.object({
  title: z.string().trim().min(5).max(200),
  description: z.string().trim().min(20).max(5000),
  categoryId: z.string().uuid(),
  departmentId: z.string().uuid(),
  suggestedPriority: z.string().trim().min(1).max(32).nullable().default(null),
  recurrenceOfComplaintId: z.string().uuid().nullable().default(null),
  idempotencyKey: z.string().trim().min(8).max(128).nullable().default(null),
});

export const transitionStatusSchema = z.object({
  complaintId: z.string().uuid(),
  toStatus: z.enum(
    COMPLAINT_STATUSES as unknown as [ComplaintStatus, ...ComplaintStatus[]]
  ),
  expectedVersion: z.number().int().positive(),
  reason: z.string().trim().max(1000).nullable().default(null),
  resolutionSummary: z.string().trim().max(3000).nullable().default(null),
  internalNote: z.string().trim().max(3000).nullable().default(null),
});

export const submitClarificationSchema = z.object({
  complaintId: z.string().uuid(),
  messageType: z.enum(["request", "response", "handler_note"]),
  visibility: z.enum(["complainant_and_handlers", "handlers_only"]),
  body: z.string().trim().min(1).max(3000),
  inReplyToId: z.string().uuid().nullable().default(null),
  expectedVersion: z.number().int().positive().nullable().default(null),
});

export const updateComplaintAttributesSchema = z
  .object({
    complaintId: z.string().uuid(),
    expectedVersion: z.number().int().positive(),
    priority: z.string().trim().min(1).max(32).optional(),
    categoryId: z.string().uuid().optional(),
  })
  .refine(
    (v) => v.priority !== undefined || v.categoryId !== undefined,
    "At least one allowlisted attribute (priority or categoryId) must be supplied."
  );

function deterministicPayloadHash(input: Record<string, unknown>): string {
  const canonical = JSON.stringify(input, Object.keys(input).sort());
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const code = canonical.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export class SubmitComplaintUseCase {
  constructor(
    private readonly complaintRepo: ComplaintRepositoryPort,
    private readonly policyLookup: ReferencePolicyLookupPort
  ) {}

  async execute(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<SubmitComplaintResultDto> {
    if (actor.role !== "Student") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Only active Students may submit complaints.",
        403
      );
    }

    const input = submitComplaintSchema.parse(rawInput);

    const [catActive, deptActive] = await Promise.all([
      this.policyLookup.isCategoryActive(input.categoryId),
      this.policyLookup.isDepartmentActive(input.departmentId),
    ]);

    if (!catActive) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Selected complaint category is inactive or invalid.",
        422
      );
    }
    if (!deptActive) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Selected department is inactive or invalid.",
        422
      );
    }

    if (input.recurrenceOfComplaintId) {
      const parent = await this.complaintRepo.getComplaintScopeSubject(
        input.recurrenceOfComplaintId
      );
      if (!parent) {
        throw new ApplicationError(
          "NOT_FOUND",
          "Referenced closed complaint for recurrence was not found.",
          404
        );
      }
      assertValidRecurrenceLink({
        newCreatorId: actor.userId,
        parentComplaint: {
          id: parent.id,
          creatorId: parent.creatorId,
          status: parent.status,
        },
      });
    }

    const requestPayloadHash = input.idempotencyKey
      ? deterministicPayloadHash({
          title: input.title,
          description: input.description,
          categoryId: input.categoryId,
          departmentId: input.departmentId,
          suggestedPriority: input.suggestedPriority,
          recurrenceOfComplaintId: input.recurrenceOfComplaintId,
        })
      : null;

    return this.complaintRepo.submitComplaintAtomic({
      title: input.title,
      description: input.description,
      categoryId: input.categoryId,
      departmentId: input.departmentId,
      suggestedPriority: input.suggestedPriority,
      recurrenceOfComplaintId: input.recurrenceOfComplaintId,
      idempotencyKey: input.idempotencyKey,
      requestPayloadHash,
    });
  }
}

export class ListComplaintsUseCase {
  constructor(private readonly complaintRepo: ComplaintRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    filters: ComplaintListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResult<ComplaintSummaryDto>> {
    const scopedFilters: ComplaintListFilters =
      actor.role === "Faculty" && filters.scope === "assigned"
        ? { ...filters, assignedToUserId: actor.userId }
        : actor.role === "Faculty" && filters.scope === "inbox"
          ? { ...filters, assignedOrUnassignedInboxUserId: actor.userId }
          : filters;
    return this.complaintRepo.listScopedComplaints(scopedFilters, pagination);
  }
}

export class GetComplaintDetailUseCase {
  constructor(private readonly complaintRepo: ComplaintRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    complaintId: string
  ): Promise<RedactedComplaintDetailDto> {
    const loaded = await this.complaintRepo.getComplaintDetail(complaintId);
    if (!loaded) {
      throw new ApplicationError("NOT_FOUND", "Complaint not found.", 404);
    }

    const canRead = evaluateComplaintReadScope(
      actor,
      {
        creatorId: loaded.raw.creatorId,
        departmentId: loaded.raw.departmentId,
        currentAssigneeId: loaded.raw.currentAssigneeId,
        sensitivityLevel: loaded.raw.sensitivityLevel,
      },
      loaded.forwardedDepartmentIds
    );

    if (!canRead) {
      throw new ApplicationError(
        "FORBIDDEN",
        "You do not have permission to view this complaint.",
        403
      );
    }

    return redactComplaintDetailForRole(loaded.raw, actor.role);
  }
}

export class TransitionComplaintStatusUseCase {
  constructor(
    private readonly complaintRepo: ComplaintRepositoryPort,
    private readonly policyLookup: ReferencePolicyLookupPort
  ) {}

  async execute(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<TransitionComplaintResultDto> {
    const input = transitionStatusSchema.parse(rawInput);

    const loaded = await this.complaintRepo.getComplaintDetail(
      input.complaintId
    );
    if (!loaded) {
      throw new ApplicationError("NOT_FOUND", "Complaint not found.", 404);
    }

    const canAccess = evaluateComplaintReadScope(
      actor,
      {
        creatorId: loaded.raw.creatorId,
        departmentId: loaded.raw.departmentId,
        currentAssigneeId: loaded.raw.currentAssigneeId,
        sensitivityLevel: loaded.raw.sensitivityLevel,
      },
      loaded.forwardedDepartmentIds
    );
    if (!canAccess) {
      throw new ApplicationError(
        "FORBIDDEN",
        "You do not have permission to transition this complaint.",
        403
      );
    }

    assertHodDepartmentWriteOwnership(
      actor.role,
      actor.departmentId,
      loaded.raw.departmentId
    );
    assertFacultyAssignedHandler(
      actor.role,
      actor.userId,
      loaded.raw.currentAssigneeId,
      {
        actorDepartmentId: actor.departmentId,
        complaintDepartmentId: loaded.raw.departmentId,
        sensitivityLevel: loaded.raw.sensitivityLevel,
      }
    );

    const policies = await this.policyLookup.getAllowedWorkflowTransitions(
      actor.role
    );

    validateComplaintTransition({
      fromStatus: loaded.raw.status,
      toStatus: input.toStatus,
      actorRole: actor.role,
      actorUserId: actor.userId,
      actorDepartmentId: actor.departmentId,
      complaintDepartmentId: loaded.raw.departmentId,
      sensitivityLevel: loaded.raw.sensitivityLevel,
      currentAssigneeId: loaded.raw.currentAssigneeId,
      reason: input.reason,
      resolutionSummary: input.resolutionSummary,
      resolvedAtIso: loaded.raw.resolvedAt,
      nowIso: new Date().toISOString(),
      policies,
    });

    if (actor.role === "Student" && input.internalNote) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Students cannot attach internal handler notes.",
        403
      );
    }

    return this.complaintRepo.transitionStatusAtomic({
      complaintId: input.complaintId,
      toStatus: input.toStatus,
      expectedVersion: input.expectedVersion,
      reason: input.reason,
      resolutionSummary: input.resolutionSummary,
      internalNote: input.internalNote,
    });
  }
}

export class SubmitClarificationUseCase {
  constructor(private readonly complaintRepo: ComplaintRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<SubmitClarificationResultDto> {
    const input = submitClarificationSchema.parse(rawInput);

    if (actor.role === "Institutional Management") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Institutional Management cannot post complaint clarifications or notes.",
        403
      );
    }

    const complaint = await this.complaintRepo.getComplaintScopeSubject(
      input.complaintId
    );
    if (!complaint) {
      throw new ApplicationError("NOT_FOUND", "Complaint not found.", 404);
    }

    if (!evaluateComplaintReadScope(actor, complaint)) {
      throw new ApplicationError(
        "FORBIDDEN",
        "You do not have permission to participate in this complaint.",
        403
      );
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

    if (
      actor.role === "Student" &&
      (input.messageType !== "response" ||
        input.visibility !== "complainant_and_handlers")
    ) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Students may only submit complainant-visible clarification responses.",
        403
      );
    }

    if (
      input.messageType === "handler_note" &&
      input.visibility !== "handlers_only"
    ) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Handler internal notes must be restricted to handlers_only visibility.",
        403
      );
    }

    return this.complaintRepo.submitClarificationAtomic(input);
  }
}

export class UpdateComplaintAttributesUseCase {
  constructor(
    private readonly complaintRepo: ComplaintRepositoryPort,
    private readonly policyLookup: ReferencePolicyLookupPort
  ) {}

  async execute(actor: VerifiedIdentityContext, rawInput: unknown) {
    if (actor.role !== "HOD" && actor.role !== "Director") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Only HOD or Director may update complaint classification or priority.",
        403
      );
    }

    const input = updateComplaintAttributesSchema.parse(rawInput);

    const loaded = await this.complaintRepo.getComplaintDetail(
      input.complaintId
    );
    if (!loaded) {
      throw new ApplicationError("NOT_FOUND", "Complaint not found.", 404);
    }

    const canAccess = evaluateComplaintReadScope(
      actor,
      {
        creatorId: loaded.raw.creatorId,
        departmentId: loaded.raw.departmentId,
        currentAssigneeId: loaded.raw.currentAssigneeId,
        sensitivityLevel: loaded.raw.sensitivityLevel,
      },
      loaded.forwardedDepartmentIds
    );
    if (!canAccess) {
      throw new ApplicationError(
        "FORBIDDEN",
        "You do not have permission to transition this complaint.",
        403
      );
    }

    assertHodDepartmentWriteOwnership(
      actor.role,
      actor.departmentId,
      loaded.raw.departmentId
    );

    if (loaded.raw.status === "Closed") {
      throw new ApplicationError(
        "CONFLICT",
        "Closed complaints are immutable and cannot be modified.",
        409
      );
    }

    if (loaded.raw.version !== input.expectedVersion) {
      throw new ApplicationError(
        "CONFLICT",
        "The complaint was updated by another actor; refresh and retry.",
        409
      );
    }

    if (input.categoryId) {
      const active = await this.policyLookup.isCategoryActive(input.categoryId);
      if (!active) {
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "Selected category is inactive or invalid.",
          422
        );
      }
    }

    if (input.priority) {
      const allowed = await this.policyLookup.canRoleOverridePriority(
        actor.role,
        input.priority
      );
      if (!allowed) {
        throw new ApplicationError(
          "FORBIDDEN",
          "Active priority policy does not permit overriding to this priority.",
          403
        );
      }
    }

    return this.complaintRepo.updateAttributesAtomic({
      complaintId: input.complaintId,
      expectedVersion: input.expectedVersion,
      priority: input.priority,
      categoryId: input.categoryId,
    });
  }
}

export class ListHandlerNotesUseCase {
  constructor(private readonly notesPort: HandlerNotesPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    search?: string
  ): Promise<readonly HandlerNoteItemDto[]> {
    if (actor.role === "Student" || actor.role === "Institutional Management") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Internal handler notes are strictly restricted to Faculty, HOD, and Director handlers.",
        403
      );
    }

    return this.notesPort.listScopedHandlerNotes({
      actorUserId: actor.userId,
      actorRole: actor.role,
      search: search?.trim() || undefined,
    });
  }
}

export class GetPersonalDashboardMetricsUseCase {
  private readonly inflightMetricsByActor = new Map<
    string,
    Promise<PersonalDashboardMetricsDto>
  >();

  constructor(private readonly metricsPort: PersonalDashboardMetricsPort) {}

  async execute(
    actor: VerifiedIdentityContext
  ): Promise<PersonalDashboardMetricsDto> {
    if (actor.role !== "Student" && actor.role !== "Faculty") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Personal dashboard metrics are scoped to Student and Faculty portals.",
        403
      );
    }

    const cacheKey = `${actor.userId}:${actor.role}`;
    const cached = this.inflightMetricsByActor.get(cacheKey);
    if (cached) {
      return cached;
    }

    const promise = this.metricsPort
      .getPersonalDashboardMetrics({
        actorUserId: actor.userId,
        actorRole: actor.role,
      })
      .catch((err) => {
        this.inflightMetricsByActor.delete(cacheKey);
        throw err;
      });
    this.inflightMetricsByActor.set(cacheKey, promise);
    return promise;
  }
}
