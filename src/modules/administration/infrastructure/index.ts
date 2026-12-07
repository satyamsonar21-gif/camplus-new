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
  PendingRoleRequestTargetDto,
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

  private async ensureUserAuthConfirmedAndUnbanned(
    userId: string
  ): Promise<void> {
    const admin = createServiceRoleClient();
    if (typeof admin?.auth?.admin?.updateUserById === "function") {
      await admin.auth.admin.updateUserById(userId, {
        email_confirm: true,
        ban_duration: "none",
      });
    }
  }

  async countActiveRolesForUser(targetUserId: string): Promise<number> {
    const { count, error } = await this.supabase
      .from("user_role_assignments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", targetUserId)
      .is("revoked_at", null);
    if (error) throw mapSupabaseError(error, "Failed to verify active roles.");
    return count ?? 0;
  }

  async provisionUserRole(input: {
    targetUserId: string;
    roleCode: CampusRole;
    departmentId: string | null;
    approvalReference: string | null;
    requestId: string | null;
  }) {
    const isInstitutionWide =
      input.roleCode === "Director" ||
      input.roleCode === "Institutional Management";
    const effectiveDepartmentId = isInstitutionWide ? null : input.departmentId;

    const [{ data: roleRow, error: roleErr }, { data: targetProf }, { data: existingAssigns }] =
      await Promise.all([
        this.supabase
          .from("roles")
          .select("id, code")
          .eq("code", input.roleCode)
          .single(),
        this.supabase
          .from("user_profiles")
          .select("id, email")
          .eq("id", input.targetUserId)
          .maybeSingle(),
        this.supabase
          .from("user_role_assignments")
          .select("id, role_id, department_id, granted_at")
          .eq("user_id", input.targetUserId)
          .is("revoked_at", null),
      ]);

    if (roleErr || !roleRow) {
      throw mapSupabaseError(
        roleErr ?? { message: "Target role was not found." },
        "Failed to resolve role definition."
      );
    }

    let effectiveRequestId = input.requestId;
    if (!effectiveRequestId) {
      const { data: pendingReqs } = await this.supabase
        .from("role_provisioning_requests")
        .select("id, target_user_id, target_email, requested_role_id, department_id")
        .eq("status", "pending")
        .eq("requested_role_id", roleRow.id)
        .order("created_at", { ascending: true });

      const targetEmailLower = targetProf?.email?.trim().toLowerCase() ?? "";
      const matched = (pendingReqs ?? []).find((req) => {
        const userMatches =
          req.target_user_id === input.targetUserId ||
          (targetEmailLower.length > 0 &&
            req.target_email.trim().toLowerCase() === targetEmailLower);
        const deptMatches =
          isInstitutionWide ||
          !req.department_id ||
          req.department_id === effectiveDepartmentId;
        return userMatches && deptMatches;
      });
      if (matched) {
        effectiveRequestId = matched.id;
      }
    }

    // Ensure legacy Director/Management pending rows with non-null department_id do not trip rpc_provision_user_role's metadata equality check
    if (effectiveRequestId && isInstitutionWide) {
      await this.supabase
        .from("role_provisioning_requests")
        .update({ department_id: null })
        .eq("id", effectiveRequestId)
        .eq("status", "pending");
    }

    const matchingExisting = (existingAssigns ?? []).find(
      (a) =>
        a.role_id === roleRow.id &&
        (a.department_id ?? null) === effectiveDepartmentId
    );

    if (matchingExisting) {
      const { error: activateErr } = await this.supabase
        .from("user_profiles")
        .update({
          account_status: "active",
          ...(effectiveDepartmentId
            ? { primary_department_id: effectiveDepartmentId }
            : {}),
        })
        .eq("id", input.targetUserId);
      if (activateErr) {
        throw mapSupabaseError(activateErr, "Failed to activate user profile.");
      }

      if (effectiveRequestId) {
        const {
          data: { user: actorAuth },
        } = await this.supabase.auth.getUser();
        const { error: reqErr } = await this.supabase
          .from("role_provisioning_requests")
          .update({
            status: "approved",
            target_user_id: input.targetUserId,
            reviewed_by: actorAuth?.id ?? null,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", effectiveRequestId)
          .eq("status", "pending");
        if (reqErr) {
          throw mapSupabaseError(reqErr, "Failed to approve provisioning request.");
        }
      }

      await this.ensureUserAuthConfirmedAndUnbanned(input.targetUserId);

      return {
        userId: input.targetUserId,
        roleCode: input.roleCode,
        departmentId: effectiveDepartmentId,
        grantedAt: matchingExisting.granted_at,
      };
    }

    const { data, error } = await this.supabase.rpc("rpc_provision_user_role", {
      p_target_user_id: input.targetUserId,
      p_role_code: input.roleCode,
      p_department_id: effectiveDepartmentId,
      p_approval_reference: input.approvalReference,
      p_request_id: effectiveRequestId,
    });

    if (error) throw mapSupabaseError(error, "Failed to provision user role.");

    await this.ensureUserAuthConfirmedAndUnbanned(input.targetUserId);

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

  async resolvePendingRoleRequest(
    requestId: string
  ): Promise<PendingRoleRequestTargetDto | null> {
    const [{ data: req, error: reqErr }, { data: roles, error: rolesErr }] =
      await Promise.all([
        this.supabase
          .from("role_provisioning_requests")
          .select(
            "id, target_email, target_user_id, requested_role_id, department_id, status"
          )
          .eq("id", requestId)
          .maybeSingle(),
        this.supabase.from("roles").select("id, code"),
      ]);

    if (reqErr) throw mapSupabaseError(reqErr);
    if (rolesErr) throw mapSupabaseError(rolesErr);
    if (!req) return null;

    const roleCode = (roles ?? []).find(
      (r) => r.id === req.requested_role_id
    )?.code as CampusRole | undefined;
    if (!roleCode) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Requested role definition no longer exists.",
        422
      );
    }

    let profile: {
      id: string;
      primary_department_id: string | null;
    } | null = null;
    if (req.target_user_id) {
      const { data: profData, error: profErr } = await this.supabase
        .from("user_profiles")
        .select("id, primary_department_id")
        .eq("id", req.target_user_id)
        .maybeSingle();
      if (profErr) throw mapSupabaseError(profErr);
      profile = profData;
    } else {
      const { data: profData, error: profErr } = await this.supabase
        .from("user_profiles")
        .select("id, primary_department_id")
        .ilike("email", req.target_email.trim())
        .maybeSingle();
      if (profErr) throw mapSupabaseError(profErr);
      profile = profData;
    }

    const targetUserId = profile?.id ?? req.target_user_id ?? null;
    const isInstitutionWide =
      roleCode === "Director" || roleCode === "Institutional Management";
    const resolvedDepartmentId = isInstitutionWide
      ? null
      : req.department_id ??
        (roleCode === "Faculty" || roleCode === "HOD"
          ? profile?.primary_department_id ?? null
          : null);

    let alreadyHasExactActiveRole = false;
    if (targetUserId) {
      const { data: existingAssigns, error: assignErr } = await this.supabase
        .from("user_role_assignments")
        .select("id, role_id, department_id")
        .eq("user_id", targetUserId)
        .is("revoked_at", null);
      if (assignErr) throw mapSupabaseError(assignErr);
      alreadyHasExactActiveRole = (existingAssigns ?? []).some(
        (a) =>
          a.role_id === req.requested_role_id &&
          (a.department_id ?? null) === (resolvedDepartmentId ?? null)
      );
    }

    return {
      requestId: req.id,
      targetUserId,
      targetEmail: req.target_email,
      roleId: req.requested_role_id,
      roleCode,
      departmentId: resolvedDepartmentId,
      status: req.status,
      alreadyHasExactActiveRole,
    };
  }

  async completeApprovedRequestForExistingRole(input: {
    requestId: string;
    targetUserId: string;
    departmentId: string | null;
    actorUserId: string;
    roleCode: CampusRole;
    approvalReference: string | null;
  }): Promise<{ grantedAt: string }> {
    const nowIso = new Date().toISOString();

    const [{ error: profErr }, { error: reqErr }] = await Promise.all([
      this.supabase
        .from("user_profiles")
        .update({
          account_status: "active",
          ...(input.departmentId
            ? { primary_department_id: input.departmentId }
            : {}),
        })
        .eq("id", input.targetUserId),
      this.supabase
        .from("role_provisioning_requests")
        .update({
          status: "approved",
          target_user_id: input.targetUserId,
          reviewed_by: input.actorUserId,
          reviewed_at: nowIso,
        })
        .eq("id", input.requestId)
        .eq("status", "pending"),
    ]);

    if (profErr) throw mapSupabaseError(profErr);
    if (reqErr) throw mapSupabaseError(reqErr);

    const admin = createServiceRoleClient();
    await admin.from("admin_audit_history").insert({
      actor_id: input.actorUserId,
      actor_role_snapshot: "Institutional Management",
      entity_name: "role_provisioning_requests",
      entity_id: input.requestId,
      action_type: "ROLE_REQUEST_APPROVED",
      after_snapshot: {
        target_user_id: input.targetUserId,
        role_code: input.roleCode,
        department_id: input.departmentId,
        approval_reference: input.approvalReference,
      },
    });

    await this.ensureUserAuthConfirmedAndUnbanned(input.targetUserId);

    return { grantedAt: nowIso };
  }

  async listRoleGovernanceDirectory(): Promise<RoleGovernanceDirectoryDto> {
    const [profiles, assignments, requests, roles, departments] =
      await Promise.all([
        this.supabase
          .from("user_profiles")
          .select(
            "id, email, full_name, institutional_code, primary_department_id, account_status, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(100),
        this.supabase
          .from("user_role_assignments")
          .select("id, user_id, role_id, department_id, granted_by, granted_at")
          .is("revoked_at", null)
          .order("granted_at", { ascending: false }),
        this.supabase
          .from("role_provisioning_requests")
          .select(
            "id, target_email, target_user_id, requested_role_id, department_id, status, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(100),
        this.supabase.from("roles").select("id, code"),
        this.supabase
          .from("departments")
          .select("id, code, name")
          .order("name", { ascending: true }),
      ]);

    if (profiles.error) throw mapSupabaseError(profiles.error);
    if (assignments.error) throw mapSupabaseError(assignments.error);
    if (requests.error) throw mapSupabaseError(requests.error);
    if (roles.error) throw mapSupabaseError(roles.error);
    if (departments.error) throw mapSupabaseError(departments.error);

    const roleCodeById = new Map(
      (roles.data ?? []).map((r) => [r.id, r.code as CampusRole])
    );
    const deptById = new Map(
      (departments.data ?? []).map((d) => [d.id, { code: d.code, name: d.name }])
    );

    const enrichedAssignments = (assignments.data ?? []).map((a) => {
      const dept = a.department_id ? deptById.get(a.department_id) : undefined;
      return {
        ...a,
        role_code: roleCodeById.get(a.role_id) ?? null,
        department_code: dept?.code ?? null,
        department_name: dept?.name ?? null,
      };
    });

    const enrichedRequests = (requests.data ?? []).map((req) => {
      const dept = req.department_id
        ? deptById.get(req.department_id)
        : undefined;
      return {
        ...req,
        requested_role_code: roleCodeById.get(req.requested_role_id) ?? null,
        department_code: dept?.code ?? null,
        department_name: dept?.name ?? null,
      };
    });

    const enrichedProfiles = (profiles.data ?? []).map((profile) => {
      const profDept = profile.primary_department_id
        ? deptById.get(profile.primary_department_id)
        : undefined;
      const emailLower = profile.email.trim().toLowerCase();

      const activeRoles = enrichedAssignments.filter(
        (a) => a.user_id === profile.id
      );
      const pendingRequests = enrichedRequests.filter(
        (req) =>
          req.status === "pending" &&
          (req.target_user_id === profile.id ||
            req.target_email.trim().toLowerCase() === emailLower)
      );

      return {
        ...profile,
        department_code: profDept?.code ?? null,
        department_name: profDept?.name ?? null,
        active_roles: activeRoles,
        pending_requests: pendingRequests,
      };
    });

    return {
      profiles: enrichedProfiles,
      activeAssignments: enrichedAssignments,
      provisioningRequests: enrichedRequests,
      roles: (roles.data ?? []).map((r) => ({
        id: r.id,
        code: r.code as CampusRole,
      })),
      departments: (departments.data ?? []).map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
      })),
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
