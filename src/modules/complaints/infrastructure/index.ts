import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaginatedResult, PaginationParams } from "@/shared/application";
import type { CampusRole, ComplaintStatus } from "@/shared/domain";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import type {
  ComplaintListFilters,
  ComplaintRepositoryPort,
  ComplaintSummaryDto,
  HandlerNoteItemDto,
  HandlerNotesPort,
  PersonalDashboardMetricsDto,
  PersonalDashboardMetricsPort,
  PersonalStatusSliceDto,
  SubmitClarificationResultDto,
  SubmitComplaintResultDto,
  TransitionComplaintResultDto,
} from "../application";
import type {
  EscalationRecordDto,
  RawAuditEventRecord,
  RawClarificationRecord,
  RawComplaintDetailRecord,
  ReporterMetadataDto,
} from "../domain";

export class SupabaseComplaintRepository
  implements
    ComplaintRepositoryPort,
    HandlerNotesPort,
    PersonalDashboardMetricsPort
{
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async canReadComplaint(
    _userId: string,
    complaintId: string
  ): Promise<boolean> {
    const { data, error } = await this.supabase
      .from("complaints")
      .select("id")
      .eq("id", complaintId)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    return data !== null;
  }

  async getComplaintScopeSubject(complaintId: string) {
    const { data, error } = await this.supabase
      .from("complaints")
      .select(
        "id, creator_id, department_id, current_assignee_id, sensitivity_level, status, version"
      )
      .eq("id", complaintId)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    if (!data) return null;

    return {
      id: data.id,
      creatorId: data.creator_id,
      departmentId: data.department_id,
      currentAssigneeId: data.current_assignee_id,
      sensitivityLevel: data.sensitivity_level,
      status: data.status,
      version: data.version,
    };
  }

  async submitComplaintAtomic(input: {
    title: string;
    description: string;
    categoryId: string;
    departmentId: string;
    suggestedPriority: string | null;
    recurrenceOfComplaintId: string | null;
    idempotencyKey: string | null;
    requestPayloadHash: string | null;
  }): Promise<SubmitComplaintResultDto> {
    const { data, error } = await this.supabase.rpc("rpc_submit_complaint", {
      p_title: input.title,
      p_description: input.description,
      p_category_id: input.categoryId,
      p_department_id: input.departmentId,
      p_suggested_priority: input.suggestedPriority,
      p_recurrence_of_complaint_id: input.recurrenceOfComplaintId,
      p_idempotency_key: input.idempotencyKey,
      p_request_payload_hash: input.requestPayloadHash,
    });

    if (error) throw mapSupabaseError(error, "Failed to submit complaint.");

    const r = data as {
      id: string;
      tracking_ref: string;
      status: ComplaintStatus;
      priority: string;
      priority_source: string;
      version: number;
      created_at: string;
      replayed: boolean;
    };

    return {
      id: r.id,
      trackingRef: r.tracking_ref,
      status: r.status,
      priority: r.priority,
      prioritySource: r.priority_source,
      version: r.version,
      createdAt: r.created_at,
      replayed: r.replayed,
    };
  }

  async listScopedComplaints(
    filters: ComplaintListFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResult<ComplaintSummaryDto>> {
    const from = (pagination.page - 1) * pagination.pageSize;
    const to = from + pagination.pageSize - 1;

    let query = this.supabase
      .from("complaints")
      .select(
        "id, tracking_ref, title, status, priority, department_id, category_id, created_at, updated_at",
        { count: "exact" }
      );

    if (filters.status) {
      query = query.eq("status", filters.status);
    }
    if (filters.priority) {
      if (filters.priority === "Critical") {
        query = query.in("priority", ["Urgent", "Critical"]);
      } else {
        query = query.eq("priority", filters.priority);
      }
    }
    if (filters.assignedToUserId) {
      query = query.eq("current_assignee_id", filters.assignedToUserId);
    }
    if (filters.assignedOrUnassignedInboxUserId) {
      const uid = filters.assignedOrUnassignedInboxUserId;
      query = query.or(
        `current_assignee_id.eq.${uid},and(current_assignee_id.is.null,status.in.(Submitted,"Under review",Forwarded))`
      );
    }
    if (filters.departmentId) {
      query = query.eq("department_id", filters.departmentId);
    }
    if (filters.categoryId) {
      query = query.eq("category_id", filters.categoryId);
    }
    if (filters.search?.trim()) {
      const term = filters.search.trim();
      query = query.or(`title.ilike.%${term}%,tracking_ref.ilike.%${term}%`);
    }

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw mapSupabaseError(error);

    return {
      items: (data ?? []).map((row) => ({
        id: row.id,
        trackingRef: row.tracking_ref,
        title: row.title,
        status: row.status,
        priority: row.priority,
        departmentId: row.department_id,
        categoryId: row.category_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      page: pagination.page,
      pageSize: pagination.pageSize,
      totalCount: count ?? 0,
    };
  }

  async getComplaintDetail(complaintId: string): Promise<{
    raw: RawComplaintDetailRecord;
    forwardedDepartmentIds: readonly string[];
  } | null> {
    const { data: c, error: cErr } = await this.supabase
      .from("complaints")
      .select(
        "id, tracking_ref, creator_id, department_id, category_id, title, description, status, priority, sensitivity_level, current_assignee_id, recurrence_of_complaint_id, sla_due_at, sla_paused_at, escalation_level, resolution_summary, resolved_at, closed_at, version, created_at, updated_at"
      )
      .eq("id", complaintId)
      .maybeSingle();

    if (cErr) throw mapSupabaseError(cErr);
    if (!c) return null;

    const [auditRes, clarRes, fwdRes, attRes, escRes] = await Promise.all([
      this.supabase
        .from("complaint_audit_history")
        .select(
          "id, action_type, from_status, to_status, is_internal, public_summary, actor_role_snapshot, actor_id, metadata, correlation_id, created_at"
        )
        .eq("complaint_id", complaintId)
        .order("created_at", { ascending: true }),
      this.supabase
        .from("complaint_clarifications")
        .select(
          "id, message_type, visibility, body, author_id, author_role_snapshot, created_at"
        )
        .eq("complaint_id", complaintId)
        .order("created_at", { ascending: true }),
      this.supabase
        .from("complaint_forwards")
        .select("from_department_id, to_department_id")
        .eq("complaint_id", complaintId),
      this.supabase
        .from("complaint_attachments")
        .select("id, original_filename, declared_mime_type, byte_size, verified_at")
        .eq("complaint_id", complaintId)
        .eq("upload_status", "verified")
        .order("created_at", { ascending: true }),
      this.supabase
        .from("complaint_escalations")
        .select(
          "id, escalation_level, trigger_type, triggered_by, target_role_id, target_department_id, reason, status, created_at"
        )
        .eq("complaint_id", complaintId)
        .order("created_at", { ascending: true }),
    ]);

    if (auditRes.error) throw mapSupabaseError(auditRes.error);
    if (clarRes.error) throw mapSupabaseError(clarRes.error);
    if (fwdRes.error) throw mapSupabaseError(fwdRes.error);
    if (attRes.error) throw mapSupabaseError(attRes.error);
    if (escRes.error) throw mapSupabaseError(escRes.error);

    const escalationRows = escRes.data ?? [];
    const profileIdsToFetch = Array.from(
      new Set(
        [
          c.creator_id,
          ...escalationRows
            .map((e) => e.triggered_by)
            .filter((v): v is string => typeof v === "string" && v.length > 0),
        ]
      )
    );
    const targetRoleIds = Array.from(
      new Set(escalationRows.map((e) => e.target_role_id))
    );

    const [profilesRes, rolesRes] = await Promise.all([
      profileIdsToFetch.length > 0
        ? this.supabase
            .from("user_profiles")
            .select(
              "id, full_name, email, institutional_code, primary_department_id"
            )
            .in("id", profileIdsToFetch)
        : Promise.resolve({ data: [], error: null }),
      targetRoleIds.length > 0
        ? this.supabase
            .from("roles")
            .select("id, code")
            .in("id", targetRoleIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const profileById = new Map(
      (!profilesRes.error ? (profilesRes.data ?? []) : []).map((p) => [
        p.id,
        p,
      ])
    );
    const roleById = new Map(
      (!rolesRes.error ? (rolesRes.data ?? []) : []).map((r) => [r.id, r.code])
    );

    const creatorProfile = profileById.get(c.creator_id);
    const reporter: ReporterMetadataDto | null = creatorProfile
      ? {
          fullName: creatorProfile.full_name,
          email: creatorProfile.email,
          institutionalCode: creatorProfile.institutional_code,
          departmentId: creatorProfile.primary_department_id,
        }
      : null;

    const auditHistory: RawAuditEventRecord[] = (auditRes.data ?? []).map(
      (a) => ({
        id: a.id,
        actionType: a.action_type,
        fromStatus: a.from_status,
        toStatus: a.to_status,
        isInternal: a.is_internal,
        publicSummary: a.public_summary,
        actorRoleSnapshot: a.actor_role_snapshot,
        actorId: a.actor_id,
        metadata: (a.metadata ?? {}) as Record<string, unknown>,
        correlationId: a.correlation_id,
        createdAt: a.created_at,
      })
    );

    const escalationRoleByActorLevel = new Map<string, CampusRole>();
    for (const evt of auditHistory) {
      if (
        evt.actionType === "COMPLAINT_ESCALATED" &&
        evt.actorId &&
        (evt.actorRoleSnapshot === "Faculty" ||
          evt.actorRoleSnapshot === "HOD" ||
          evt.actorRoleSnapshot === "Director")
      ) {
        const lvl = Number(evt.metadata?.escalation_level ?? 0);
        escalationRoleByActorLevel.set(
          `${evt.actorId}:${lvl}`,
          evt.actorRoleSnapshot as CampusRole
        );
      }
    }

    const escalations: EscalationRecordDto[] = escalationRows.map((esc) => {
      const targetCode = roleById.get(esc.target_role_id);
      const triggerProfile = esc.triggered_by
        ? profileById.get(esc.triggered_by)
        : undefined;
      return {
        id: esc.id,
        escalationLevel: esc.escalation_level,
        triggerType: esc.trigger_type,
        targetRoleCode: targetCode === "Director" ? "Director" : "HOD",
        targetDepartmentId: esc.target_department_id,
        reason: esc.reason,
        status: esc.status,
        triggeredByName: triggerProfile?.full_name ?? null,
        triggeredByRole: esc.triggered_by
          ? (escalationRoleByActorLevel.get(
              `${esc.triggered_by}:${esc.escalation_level}`
            ) ?? null)
          : null,
        createdAt: esc.created_at,
      };
    });

    const clarifications: RawClarificationRecord[] = (clarRes.data ?? []).map(
      (cl) => ({
        id: cl.id,
        messageType: cl.message_type,
        visibility: cl.visibility,
        body: cl.body,
        authorId: cl.author_id,
        authorRoleSnapshot: cl.author_role_snapshot,
        createdAt: cl.created_at,
      })
    );

    const forwardedDepartmentIds = new Set<string>();
    for (const fwd of fwdRes.data ?? []) {
      forwardedDepartmentIds.add(fwd.from_department_id);
      forwardedDepartmentIds.add(fwd.to_department_id);
    }

    return {
      raw: {
        id: c.id,
        trackingRef: c.tracking_ref,
        creatorId: c.creator_id,
        departmentId: c.department_id,
        categoryId: c.category_id,
        title: c.title,
        description: c.description,
        status: c.status,
        priority: c.priority,
        sensitivityLevel: c.sensitivity_level,
        currentAssigneeId: c.current_assignee_id,
        recurrenceOfComplaintId: c.recurrence_of_complaint_id,
        slaDueAt: c.sla_due_at,
        slaPausedAt: c.sla_paused_at,
        escalationLevel: c.escalation_level,
        resolutionSummary: c.resolution_summary,
        resolvedAt: c.resolved_at,
        reporter,
        escalations,
        closedAt: c.closed_at,
        version: c.version,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
        auditHistory,
        clarifications,
        attachments: (attRes.data ?? []).map((att) => ({
          id: att.id,
          originalFilename: att.original_filename,
          mimeType: att.declared_mime_type,
          byteSize: att.byte_size,
          verifiedAt: att.verified_at,
        })),
      },
      forwardedDepartmentIds: [...forwardedDepartmentIds],
    };
  }

  async transitionStatusAtomic(input: {
    complaintId: string;
    toStatus: ComplaintStatus;
    expectedVersion: number;
    reason: string | null;
    resolutionSummary: string | null;
    internalNote: string | null;
  }): Promise<TransitionComplaintResultDto> {
    const { data, error } = await this.supabase.rpc(
      "rpc_transition_complaint_status",
      {
        p_complaint_id: input.complaintId,
        p_to_status: input.toStatus,
        p_expected_version: input.expectedVersion,
        p_reason: input.reason,
        p_resolution_summary: input.resolutionSummary,
        p_internal_note: input.internalNote,
      }
    );

    if (error) throw mapSupabaseError(error, "Failed to transition status.");

    const r = data as {
      id: string;
      status: ComplaintStatus;
      version: number;
      updated_at: string;
    };

    return {
      id: r.id,
      status: r.status,
      version: r.version,
      updatedAt: r.updated_at,
    };
  }

  async submitClarificationAtomic(input: {
    complaintId: string;
    messageType: "request" | "response" | "handler_note";
    visibility: "complainant_and_handlers" | "handlers_only";
    body: string;
    inReplyToId: string | null;
    expectedVersion: number | null;
  }): Promise<SubmitClarificationResultDto> {
    const { data, error } = await this.supabase.rpc(
      "rpc_submit_clarification",
      {
        p_complaint_id: input.complaintId,
        p_message_type: input.messageType,
        p_visibility: input.visibility,
        p_body: input.body,
        p_in_reply_to_id: input.inReplyToId,
        p_expected_version: input.expectedVersion,
      }
    );

    if (error) throw mapSupabaseError(error, "Failed to submit clarification.");

    const r = data as {
      clarification_id: string;
      complaint_id: string;
      status: ComplaintStatus;
      version: number;
    };

    return {
      clarificationId: r.clarification_id,
      complaintId: r.complaint_id,
      status: r.status,
      version: r.version,
    };
  }

  async updateAttributesAtomic(input: {
    complaintId: string;
    expectedVersion: number;
    priority?: string;
    categoryId?: string;
  }) {
    const patch: Database["public"]["Tables"]["complaints"]["Update"] = {};
    if (input.priority !== undefined) {
      patch.priority = input.priority;
      patch.priority_source = "authority_override";
    }
    if (input.categoryId !== undefined) {
      patch.category_id = input.categoryId;
    }

    const { data, error } = await this.supabase
      .from("complaints")
      .update(patch)
      .eq("id", input.complaintId)
      .eq("version", input.expectedVersion)
      .select("id, priority, category_id, version, updated_at")
      .maybeSingle();

    if (error) throw mapSupabaseError(error, "Failed to update complaint.");
    if (!data) {
      throw mapSupabaseError(
        { code: "40001", message: "CONFLICT_STALE_VERSION" },
        "Stale complaint version."
      );
    }

    return {
      id: data.id,
      priority: data.priority,
      categoryId: data.category_id,
      version: data.version,
      updatedAt: data.updated_at,
    };
  }

  async listScopedHandlerNotes(input: {
    readonly actorUserId: string;
    readonly actorRole:
      | "Student"
      | "Faculty"
      | "HOD"
      | "Director"
      | "Institutional Management";
    readonly search?: string;
  }): Promise<readonly HandlerNoteItemDto[]> {
    // Runs strictly under caller's RLS JWT (clarifications_select_scoped)
    const { data: noteRows, error: notesErr } = await this.supabase
      .from("complaint_clarifications")
      .select(
        "id, complaint_id, author_id, author_role_snapshot, message_type, visibility, body, created_at"
      )
      .eq("message_type", "handler_note")
      .eq("visibility", "handlers_only")
      .order("created_at", { ascending: false })
      .limit(100);

    if (notesErr) throw mapSupabaseError(notesErr, "Failed to load handler notes.");
    const rows = noteRows ?? [];
    if (rows.length === 0) return [];

    const complaintIds = Array.from(new Set(rows.map((r) => r.complaint_id)));
    const { data: compRows, error: compErr } = await this.supabase
      .from("complaints")
      .select("id, tracking_ref, title, status, department_id, current_assignee_id")
      .in("id", complaintIds);

    if (compErr) throw mapSupabaseError(compErr, "Failed to resolve note complaints.");

    const complaintMap = new Map(
      (compRows ?? []).map((c) => [c.id, c])
    );

    const searchLower = input.search?.toLowerCase() ?? "";
    const results: HandlerNoteItemDto[] = [];

    for (const n of rows) {
      const comp = complaintMap.get(n.complaint_id);
      if (!comp) continue;

      if (
        input.actorRole === "Faculty" &&
        comp.current_assignee_id !== input.actorUserId &&
        n.author_id !== input.actorUserId
      ) {
        continue;
      }

      if (searchLower) {
        const matchesSearch =
          n.body.toLowerCase().includes(searchLower) ||
          comp.title.toLowerCase().includes(searchLower) ||
          comp.tracking_ref.toLowerCase().includes(searchLower);
        if (!matchesSearch) continue;
      }

      results.push({
        id: n.id,
        complaintId: comp.id,
        trackingRef: comp.tracking_ref,
        complaintTitle: comp.title,
        complaintStatus: comp.status,
        departmentId: comp.department_id,
        body: n.body,
        authorId: n.author_id,
        authorRoleSnapshot: n.author_role_snapshot,
        createdAt: n.created_at,
      });
    }

    return results;
  }

  async getPersonalDashboardMetrics(input: {
    readonly actorUserId: string;
    readonly actorRole: "Student" | "Faculty";
  }): Promise<PersonalDashboardMetricsDto> {
    let query = this.supabase
      .from("complaints")
      .select(
        "id, tracking_ref, title, status, priority, department_id, category_id, current_assignee_id, created_at, updated_at"
      )
      .order("updated_at", { ascending: false });

    if (input.actorRole === "Student") {
      query = query.eq("creator_id", input.actorUserId);
    }

    const { data, error } = await query;
    if (error) {
      throw mapSupabaseError(error, "Failed to load dashboard complaint metrics.");
    }

    const rawRows = data ?? [];
    const rows =
      input.actorRole === "Student"
        ? rawRows
        : rawRows.filter(
            (row) =>
              row.current_assignee_id === input.actorUserId ||
              (row.current_assignee_id === null &&
                (row.status === "Submitted" ||
                  row.status === "Under review" ||
                  row.status === "Forwarded"))
          );
    let submittedOrReviewCount = 0;
    let directIntakeCount = 0;
    let newAssignmentsCount = 0;
    let underInvestigationCount = 0;
    let awaitingInfoCount = 0;
    let escalatedCount = 0;
    let resolvedOnlyCount = 0;
    let closedCount = 0;

    let firstActiveComplaintId: string | null = null;
    let firstResolvedComplaintId: string | null = null;
    let firstAwaitingInfoComplaintId: string | null = null;

    for (const row of rows) {
      if (
        row.current_assignee_id === null &&
        (row.status === "Submitted" ||
          row.status === "Under review" ||
          row.status === "Forwarded")
      ) {
        directIntakeCount += 1;
      }
      switch (row.status) {
        case "Submitted":
        case "Under review":
          submittedOrReviewCount += 1;
          if (!firstActiveComplaintId) firstActiveComplaintId = row.id;
          break;
        case "Assigned":
          newAssignmentsCount += 1;
          if (!firstActiveComplaintId) firstActiveComplaintId = row.id;
          break;
        case "In progress":
        case "Forwarded":
          underInvestigationCount += 1;
          if (!firstActiveComplaintId) firstActiveComplaintId = row.id;
          break;
        case "Awaiting information":
          awaitingInfoCount += 1;
          if (!firstAwaitingInfoComplaintId) {
            firstAwaitingInfoComplaintId = row.id;
          }
          if (!firstActiveComplaintId) firstActiveComplaintId = row.id;
          break;
        case "Escalated":
          escalatedCount += 1;
          if (!firstActiveComplaintId) firstActiveComplaintId = row.id;
          break;
        case "Resolved":
          resolvedOnlyCount += 1;
          if (!firstResolvedComplaintId) firstResolvedComplaintId = row.id;
          break;
        case "Closed":
          closedCount += 1;
          break;
      }
    }

    const inProgressTotal =
      submittedOrReviewCount +
      newAssignmentsCount +
      underInvestigationCount +
      escalatedCount;

    const statusBreakdown: PersonalStatusSliceDto[] = [
      {
        key: "submitted_review",
        label: "Submitted / Under Review",
        count: submittedOrReviewCount,
        tone: "slate",
      },
      {
        key: "in_progress",
        label: "In Progress",
        count: newAssignmentsCount + underInvestigationCount,
        tone: "blue",
      },
      {
        key: "awaiting_info",
        label: "Awaiting Response",
        count: awaitingInfoCount,
        tone: "amber",
      },
      {
        key: "escalated",
        label: "Escalated",
        count: escalatedCount,
        tone: "rose",
      },
      {
        key: "resolved",
        label: "Resolved & Closed",
        count: resolvedOnlyCount + closedCount,
        tone: "emerald",
      },
    ];

    const recentComplaints: ComplaintSummaryDto[] = rows.slice(0, 6).map((r) => ({
      id: r.id,
      trackingRef: r.tracking_ref,
      title: r.title,
      status: r.status,
      priority: r.priority,
      departmentId: r.department_id,
      categoryId: r.category_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return {
      totalCount: rows.length,
      inProgressCount: inProgressTotal,
      awaitingInfoCount,
      resolvedCount: resolvedOnlyCount + closedCount,
      closedCount,
      newAssignmentsCount,
      directIntakeCount,
      underInvestigationCount: underInvestigationCount + escalatedCount,
      escalatedCount,
      firstActiveComplaintId,
      firstResolvedComplaintId,
      firstAwaitingInfoComplaintId,
      statusBreakdown,
      recentComplaints,
    };
  }
}
