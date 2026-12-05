import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ApplicationError,
  type PaginatedResult,
  type PaginationParams,
} from "@/shared/application";
import type { AccountStatus, CampusRole } from "@/shared/domain";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
import type {
  ActiveTaxonomyDto,
  AdminAuditRecordDto,
  AdministrationRepositoryPort,
  AssignableHandlerDto,
  PolicyConfigInput,
  ReferenceDataSnapshotDto,
  ReferencePolicyLookupPort,
  RoleGovernanceDirectoryDto,
  WorkflowTransitionPolicyDto,
} from "../application";

export class SupabaseAdministrationRepository
  implements ReferencePolicyLookupPort, AdministrationRepositoryPort
{
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async isCategoryActive(categoryId: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .from("complaint_categories")
      .select("is_active")
      .eq("id", categoryId)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    return data?.is_active === true;
  }

  async isDepartmentActive(departmentId: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .from("departments")
      .select("is_active")
      .eq("id", departmentId)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    return data?.is_active === true;
  }

  async getMinAnalyticsGroupThreshold(): Promise<number> {
    const { data, error } = await this.supabase
      .from("analytics_policy_configs")
      .select("min_aggregation_threshold")
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    if (!data) {
      throw new ApplicationError(
        "INTERNAL_ERROR",
        "Analytics k-anonymity policy configuration is missing in database.",
        500
      );
    }
    return data.min_aggregation_threshold;
  }

  async getAllowedWorkflowTransitions(
    role: CampusRole
  ): Promise<readonly WorkflowTransitionPolicyDto[]> {
    const { data: roleRow, error: roleErr } = await this.supabase
      .from("roles")
      .select("id, code")
      .eq("code", role)
      .maybeSingle();

    if (roleErr) throw mapSupabaseError(roleErr);
    if (!roleRow) return [];

    const { data, error } = await this.supabase
      .from("workflow_transition_policies")
      .select(
        "from_status, to_status, requires_reason, requires_assignee, requires_target_department, requires_resolution_summary, dispute_window_hours, is_active"
      )
      .eq("allowed_role_id", roleRow.id)
      .eq("is_active", true);

    if (error) throw mapSupabaseError(error);

    return (data ?? []).map((row) => ({
      fromStatus: row.from_status,
      toStatus: row.to_status,
      allowedRole: role,
      requiresReason: row.requires_reason,
      requiresAssignee: row.requires_assignee,
      requiresTargetDepartment: row.requires_target_department,
      requiresResolutionSummary: row.requires_resolution_summary,
      disputeWindowHours: row.dispute_window_hours,
      isActive: row.is_active,
    }));
  }

  async canRoleOverridePriority(
    role: CampusRole,
    priorityCode: string
  ): Promise<boolean> {
    const { data, error } = await this.supabase
      .from("priority_policies")
      .select("override_role_codes, is_active")
      .eq("priority_code", priorityCode)
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    if (!data) return false;
    return data.override_role_codes.includes(role);
  }

  async upsertDepartment(input: {
    id?: string;
    code: string;
    name: string;
    isActive: boolean;
  }) {
    const payload: Database["public"]["Tables"]["departments"]["Insert"] = {
      code: input.code,
      name: input.name,
      is_active: input.isActive,
    };
    if (input.id) payload.id = input.id;

    const { data, error } = await this.supabase
      .from("departments")
      .upsert(payload, { onConflict: "code" })
      .select("id, code, name, is_active")
      .single();

    if (error) throw mapSupabaseError(error);
    return {
      id: data.id,
      code: data.code,
      name: data.name,
      isActive: data.is_active,
    };
  }

  async upsertCategory(input: {
    id?: string;
    code: string;
    name: string;
    parentCategoryId?: string | null;
    defaultDepartmentId?: string | null;
    isSensitiveDefault: boolean;
    isActive: boolean;
  }) {
    const payload: Database["public"]["Tables"]["complaint_categories"]["Insert"] =
      {
        code: input.code,
        name: input.name,
        parent_category_id: input.parentCategoryId ?? null,
        default_department_id: input.defaultDepartmentId ?? null,
        is_sensitive_default: input.isSensitiveDefault,
        is_active: input.isActive,
      };
    if (input.id) payload.id = input.id;

    const { data, error } = await this.supabase
      .from("complaint_categories")
      .upsert(payload, { onConflict: "code" })
      .select("id, code, name, is_active")
      .single();

    if (error) throw mapSupabaseError(error);
    return {
      id: data.id,
      code: data.code,
      name: data.name,
      isActive: data.is_active,
    };
  }

  async listAllReferenceData(): Promise<ReferenceDataSnapshotDto> {
    const [
      depts,
      cats,
      priorities,
      workflows,
      slas,
      hours,
      holidays,
      escalations,
      analytics,
      retentions,
    ] = await Promise.all([
      this.supabase.from("departments").select("*").order("name"),
      this.supabase.from("complaint_categories").select("*").order("name"),
      this.supabase.from("priority_policies").select("*").order("sort_order"),
      this.supabase.from("workflow_transition_policies").select("*"),
      this.supabase.from("sla_policies").select("*"),
      this.supabase.from("institutional_business_hours").select("*").order("day_of_week"),
      this.supabase.from("institutional_holidays").select("*").order("holiday_date"),
      this.supabase.from("escalation_policies").select("*").order("escalation_level"),
      this.supabase.from("analytics_policy_configs").select("*"),
      this.supabase.from("retention_policies").select("*"),
    ]);

    for (const res of [
      depts,
      cats,
      priorities,
      workflows,
      slas,
      hours,
      holidays,
      escalations,
      analytics,
      retentions,
    ]) {
      if (res.error) throw mapSupabaseError(res.error);
    }

    return {
      departments: depts.data ?? [],
      categories: cats.data ?? [],
      priorityPolicies: priorities.data ?? [],
      workflowPolicies: workflows.data ?? [],
      slaPolicies: slas.data ?? [],
      businessHours: hours.data ?? [],
      holidays: holidays.data ?? [],
      escalationPolicies: escalations.data ?? [],
      analyticsPolicies: analytics.data ?? [],
      retentionPolicies: retentions.data ?? [],
    };
  }

  async upsertPolicyConfiguration(
    actorId: string,
    input: PolicyConfigInput
  ): Promise<Record<string, unknown>> {
    switch (input.kind) {
      case "priority_policy": {
        if (input.isDefault && input.isActive) {
          const { error: resetErr } = await this.supabase
            .from("priority_policies")
            .update({ is_default: false, updated_by: actorId })
            .neq("priority_code", input.priorityCode)
            .eq("is_default", true)
            .eq("is_active", true);
          if (resetErr) throw mapSupabaseError(resetErr);
        }

        const { data, error } = await this.supabase
          .from("priority_policies")
          .upsert(
            {
              ...(input.id ? { id: input.id } : {}),
              priority_code: input.priorityCode,
              display_label: input.displayLabel,
              sort_order: input.sortOrder,
              student_selectable: input.studentSelectable,
              is_default: input.isDefault,
              override_role_codes: input.overrideRoleCodes,
              is_active: input.isActive,
              updated_by: actorId,
            },
            { onConflict: "priority_code" }
          )
          .select("*")
          .single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
      case "workflow_transition_policy": {
        const { data: roleRow, error: roleErr } = await this.supabase
          .from("roles")
          .select("id")
          .eq("code", input.allowedRole)
          .single();
        if (roleErr) throw mapSupabaseError(roleErr);

        const payload = {
          from_status: input.fromStatus,
          to_status: input.toStatus,
          allowed_role_id: roleRow.id,
          requires_reason: input.requiresReason,
          requires_assignee: input.requiresAssignee,
          requires_target_department: input.requiresTargetDepartment,
          requires_resolution_summary: input.requiresResolutionSummary,
          dispute_window_hours: input.disputeWindowHours,
          is_active: input.isActive,
          updated_by: actorId,
        };

        let existingId = input.id;
        if (!existingId && input.isActive) {
          const { data: existing, error: findErr } = await this.supabase
            .from("workflow_transition_policies")
            .select("id")
            .eq("from_status", input.fromStatus)
            .eq("to_status", input.toStatus)
            .eq("allowed_role_id", roleRow.id)
            .eq("is_active", true)
            .maybeSingle();
          if (findErr) throw mapSupabaseError(findErr);
          existingId = existing?.id;
        }

        const query = existingId
          ? this.supabase
              .from("workflow_transition_policies")
              .update(payload)
              .eq("id", existingId)
          : this.supabase.from("workflow_transition_policies").insert(payload);

        const { data, error } = await query.select("*").single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
      case "sla_policy": {
        const payload = {
          category_id: input.categoryId,
          priority_code: input.priorityCode,
          first_response_minutes: input.firstResponseMinutes,
          resolution_target_minutes: input.resolutionTargetMinutes,
          pause_on_statuses: input.pauseOnStatuses,
          is_active: input.isActive,
          updated_by: actorId,
        };

        let existingId = input.id;
        if (!existingId && input.isActive) {
          let lookup = this.supabase
            .from("sla_policies")
            .select("id")
            .eq("priority_code", input.priorityCode)
            .eq("is_active", true);
          lookup = input.categoryId
            ? lookup.eq("category_id", input.categoryId)
            : lookup.is("category_id", null);
          const { data: existing, error: findErr } = await lookup.maybeSingle();
          if (findErr) throw mapSupabaseError(findErr);
          existingId = existing?.id;
        }

        const query = existingId
          ? this.supabase.from("sla_policies").update(payload).eq("id", existingId)
          : this.supabase.from("sla_policies").insert(payload);

        const { data, error } = await query.select("*").single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
      case "business_hours": {
        const payload = {
          day_of_week: input.dayOfWeek,
          is_working_day: input.isWorkingDay,
          start_time_local: input.startTimeLocal,
          end_time_local: input.endTimeLocal,
          timezone: input.timezone,
          is_active: input.isActive,
          updated_by: actorId,
        };

        let existingId = input.id;
        if (!existingId && input.isActive) {
          const { data: existing, error: findErr } = await this.supabase
            .from("institutional_business_hours")
            .select("id")
            .eq("day_of_week", input.dayOfWeek)
            .eq("is_active", true)
            .maybeSingle();
          if (findErr) throw mapSupabaseError(findErr);
          existingId = existing?.id;
        }

        const query = existingId
          ? this.supabase
              .from("institutional_business_hours")
              .update(payload)
              .eq("id", existingId)
          : this.supabase.from("institutional_business_hours").insert(payload);

        const { data, error } = await query.select("*").single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
      case "holiday": {
        const { data, error } = await this.supabase
          .from("institutional_holidays")
          .upsert(
            {
              ...(input.id ? { id: input.id } : {}),
              holiday_date: input.holidayDate,
              name: input.name,
              is_active: input.isActive,
              updated_by: actorId,
            },
            { onConflict: "holiday_date" }
          )
          .select("*")
          .single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
      case "escalation_policy": {
        const { data: roleRow, error: roleErr } = await this.supabase
          .from("roles")
          .select("id")
          .eq("code", input.targetRole)
          .single();
        if (roleErr) throw mapSupabaseError(roleErr);

        const payload = {
          escalation_level: input.escalationLevel,
          category_id: input.categoryId,
          priority_code: input.priorityCode,
          trigger_on_status: input.triggerOnStatus,
          trigger_after_minutes: input.triggerAfterMinutes,
          target_role_id: roleRow.id,
          target_department_id: input.targetDepartmentId,
          is_active: input.isActive,
          updated_by: actorId,
        };

        let existingId = input.id;
        if (!existingId && input.isActive) {
          let lookup = this.supabase
            .from("escalation_policies")
            .select("id")
            .eq("escalation_level", input.escalationLevel)
            .eq("target_role_id", roleRow.id)
            .eq("is_active", true);
          lookup = input.categoryId
            ? lookup.eq("category_id", input.categoryId)
            : lookup.is("category_id", null);
          lookup = input.priorityCode
            ? lookup.eq("priority_code", input.priorityCode)
            : lookup.is("priority_code", null);
          lookup = input.triggerOnStatus
            ? lookup.eq("trigger_on_status", input.triggerOnStatus)
            : lookup.is("trigger_on_status", null);
          const { data: existing, error: findErr } = await lookup.maybeSingle();
          if (findErr) throw mapSupabaseError(findErr);
          existingId = existing?.id;
        }

        const query = existingId
          ? this.supabase
              .from("escalation_policies")
              .update(payload)
              .eq("id", existingId)
          : this.supabase.from("escalation_policies").insert(payload);

        const { data, error } = await query.select("*").single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
      case "analytics_policy": {
        const { data, error } = await this.supabase
          .from("analytics_policy_configs")
          .upsert(
            {
              ...(input.id ? { id: input.id } : {}),
              config_key: input.configKey,
              min_aggregation_threshold: input.minAggregationThreshold,
              auto_close_after_hours: input.autoCloseAfterHours,
              timezone: input.timezone,
              is_active: input.isActive,
              updated_by: actorId,
            },
            { onConflict: "config_key" }
          )
          .select("*")
          .single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
      case "retention_policy": {
        const { data, error } = await this.supabase
          .from("retention_policies")
          .upsert(
            {
              ...(input.id ? { id: input.id } : {}),
              policy_name: input.policyName,
              retention_days: input.retentionDays,
              archive_after_days: input.archiveAfterDays,
              legal_hold_enabled: input.legalHoldEnabled,
              is_active: input.isActive,
              updated_by: actorId,
            },
            { onConflict: "policy_name" }
          )
          .select("*")
          .single();
        if (error) throw mapSupabaseError(error);
        return data;
      }
    }
  }

  async provisionUserRole(input: {
    targetUserId: string;
    roleCode: CampusRole;
    departmentId: string | null;
    approvalReference: string | null;
    requestId: string | null;
  }) {
    const { data, error } = await this.supabase.rpc("rpc_provision_user_role", {
      p_target_user_id: input.targetUserId,
      p_role_code: input.roleCode,
      p_department_id: input.departmentId,
      p_approval_reference: input.approvalReference,
      p_request_id: input.requestId,
    });

    if (error) throw mapSupabaseError(error, "Failed to provision user role.");

    const result = data as {
      user_id: string;
      role_code: CampusRole;
      department_id: string | null;
      granted_at: string;
    };

    return {
      userId: result.user_id,
      roleCode: result.role_code,
      departmentId: result.department_id,
      grantedAt: result.granted_at,
    };
  }

  async listRoleGovernanceDirectory(): Promise<RoleGovernanceDirectoryDto> {
    const [profiles, assignments, requests] = await Promise.all([
      this.supabase
        .from("user_profiles")
        .select("id, email, full_name, institutional_code, primary_department_id, account_status, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      this.supabase
        .from("user_role_assignments")
        .select("id, user_id, role_id, department_id, granted_by, granted_at")
        .is("revoked_at", null)
        .order("granted_at", { ascending: false }),
      this.supabase
        .from("role_provisioning_requests")
        .select("id, target_email, target_user_id, requested_role_id, department_id, status, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (profiles.error) throw mapSupabaseError(profiles.error);
    if (assignments.error) throw mapSupabaseError(assignments.error);
    if (requests.error) throw mapSupabaseError(requests.error);

    return {
      profiles: profiles.data ?? [],
      activeAssignments: assignments.data ?? [],
      provisioningRequests: requests.data ?? [],
    };
  }

  async updateAccountStatusAndRevokeSessions(input: {
    targetUserId: string;
    accountStatus: AccountStatus;
    revokeActiveRoleAssignmentId?: string | null;
    revocationReason?: string | null;
    actorUserId: string;
  }): Promise<{ userId: string; accountStatus: AccountStatus }> {
    const { error: profErr } = await this.supabase
      .from("user_profiles")
      .update({ account_status: input.accountStatus })
      .eq("id", input.targetUserId);

    if (profErr) throw mapSupabaseError(profErr);

    if (input.revokeActiveRoleAssignmentId) {
      const { error: revErr } = await this.supabase
        .from("user_role_assignments")
        .update({
          revoked_at: new Date().toISOString(),
          revoked_by: input.actorUserId,
          revocation_reason: input.revocationReason ?? "Administrative revocation",
        })
        .eq("id", input.revokeActiveRoleAssignmentId)
        .eq("user_id", input.targetUserId);

      if (revErr) throw mapSupabaseError(revErr);
    }

    // Invalidate active Supabase Auth sessions immediately on suspension, deactivation, or revocation
    if (
      input.accountStatus === "suspended" ||
      input.accountStatus === "deactivated" ||
      Boolean(input.revokeActiveRoleAssignmentId)
    ) {
      const admin = createServiceRoleClient();
      await admin.auth.admin.signOut(input.targetUserId);
    }

    return {
      userId: input.targetUserId,
      accountStatus: input.accountStatus,
    };
  }

  async listAdminAuditLogs(
    pagination: PaginationParams
  ): Promise<PaginatedResult<AdminAuditRecordDto>> {
    const from = (pagination.page - 1) * pagination.pageSize;
    const to = from + pagination.pageSize - 1;

    const { data, error, count } = await this.supabase
      .from("admin_audit_history")
      .select(
        "id, actor_id, actor_role_snapshot, entity_name, entity_id, action_type, created_at",
        { count: "exact" }
      )
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw mapSupabaseError(error);

    return {
      items: (data ?? []).map((row) => ({
        id: row.id,
        actorId: row.actor_id,
        actorRoleSnapshot: row.actor_role_snapshot,
        entityName: row.entity_name,
        entityId: row.entity_id,
        actionType: row.action_type,
        createdAt: row.created_at,
      })),
      page: pagination.page,
      pageSize: pagination.pageSize,
      totalCount: count ?? 0,
    };
  }

  async recordAuditInspection(input: {
    actorUserId: string;
    actorRole: CampusRole;
  }): Promise<void> {
    // FR-036: Administrative audit log access is itself monitored/recorded
    const admin = createServiceRoleClient();
    await admin.from("admin_audit_history").insert({
      actor_id: input.actorUserId,
      actor_role_snapshot: input.actorRole,
      entity_name: "admin_audit_history",
      entity_id: "inspection_query",
      action_type: "AUDIT_LOG_INSPECTED",
      after_snapshot: { viewer_role: input.actorRole },
    });
  }

  async listActiveTaxonomy(): Promise<ActiveTaxonomyDto> {
    const [departmentsRes, categoriesRes, prioritiesRes] = await Promise.all([
      this.supabase
        .from("departments")
        .select("id, code, name")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      this.supabase
        .from("complaint_categories")
        .select("id, code, name, default_department_id, is_sensitive_default")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      this.supabase
        .from("priority_policies")
        .select("priority_code, display_label, student_selectable, is_default")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
    ]);

    if (departmentsRes.error) throw mapSupabaseError(departmentsRes.error);
    if (categoriesRes.error) throw mapSupabaseError(categoriesRes.error);
    if (prioritiesRes.error) throw mapSupabaseError(prioritiesRes.error);

    return {
      departments: (departmentsRes.data ?? []).map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
      })),
      categories: (categoriesRes.data ?? []).map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        defaultDepartmentId: row.default_department_id,
        isSensitiveDefault: row.is_sensitive_default,
      })),
      priorities: (prioritiesRes.data ?? []).map((row) => ({
        priorityCode: row.priority_code,
        displayLabel: row.display_label,
        studentSelectable: row.student_selectable,
        isDefault: row.is_default,
      })),
    };
  }

  async listAssignableHandlers(
    departmentIdFilter: string | null
  ): Promise<readonly AssignableHandlerDto[]> {
    // Scoped handler lookup restricted to active Faculty/HOD/Director accounts.
    // RLS on user_role_assignments intentionally limits direct reads for HOD, so
    // the use case enforces role + department isolation prior to invoking this method.
    const admin = createServiceRoleClient();
    const { data: roleRows, error: rolesErr } = await admin
      .from("roles")
      .select("id, code")
      .in("code", ["Faculty", "HOD", "Director"]);

    if (rolesErr) throw mapSupabaseError(rolesErr);
    const roleMap = new Map<string, CampusRole>();
    for (const r of roleRows ?? []) {
      roleMap.set(r.id, r.code);
    }
    const handlerRoleIds = Array.from(roleMap.keys());
    if (handlerRoleIds.length === 0) return [];

    let assignmentQuery = admin
      .from("user_role_assignments")
      .select("user_id, role_id, department_id")
      .is("revoked_at", null)
      .in("role_id", handlerRoleIds);

    if (departmentIdFilter) {
      assignmentQuery = assignmentQuery.eq("department_id", departmentIdFilter);
    }

    const { data: assignments, error: assignErr } = await assignmentQuery;
    if (assignErr) throw mapSupabaseError(assignErr);
    if (!assignments || assignments.length === 0) return [];

    const userIds = Array.from(new Set(assignments.map((a) => a.user_id)));
    const { data: profiles, error: profErr } = await admin
      .from("user_profiles")
      .select("id, full_name, account_status")
      .in("id", userIds)
      .eq("account_status", "active");

    if (profErr) throw mapSupabaseError(profErr);

    const activeNames = new Map<string, string>();
    for (const p of profiles ?? []) {
      activeNames.set(p.id, p.full_name);
    }

    const handlers: AssignableHandlerDto[] = [];
    for (const a of assignments) {
      const fullName = activeNames.get(a.user_id);
      const roleCode = roleMap.get(a.role_id);
      if (!fullName || !roleCode) continue;
      handlers.push({
        userId: a.user_id,
        fullName,
        role: roleCode,
        departmentId: a.department_id,
      });
    }

    return handlers.sort((a, b) => a.fullName.localeCompare(b.fullName));
  }
}
