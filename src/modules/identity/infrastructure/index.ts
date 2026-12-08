import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CAMPUS_ROLES, type CampusRole } from "@/shared/domain";
import {
  mapSupabaseError,
  type Database,
} from "@/shared/infrastructure";
import {
  CAMPUS_ROLE_PRECEDENCE,
  type VerifiedIdentityContext,
} from "../domain";
import type { IdentityRepositoryPort } from "../application";

export { SupabaseOAuthOnboardingAdapter } from "./onboarding";
export { SupabaseProfileRepository } from "./profile";

export class SupabaseIdentityRepository implements IdentityRepositoryPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async findVerifiedIdentityByUserId(
    userId: string
  ): Promise<VerifiedIdentityContext | null> {
    const [
      { data: profile, error: profileErr },
      { data: assignments, error: roleErr },
      { data: roles, error: rolesErr },
    ] = await Promise.all([
      this.supabase
        .from("user_profiles")
        .select("id, email, full_name, primary_department_id, account_status")
        .eq("id", userId)
        .maybeSingle(),
      this.supabase
        .from("user_role_assignments")
        .select("role_id, department_id, granted_at")
        .eq("user_id", userId)
        .is("revoked_at", null)
        .order("granted_at", { ascending: false }),
      this.supabase
        .from("roles")
        .select("id, code")
        .in("code", [...CAMPUS_ROLES]),
    ]);

    if (profileErr) {
      throw mapSupabaseError(profileErr, "Failed to resolve user profile.");
    }
    if (!profile) {
      return null;
    }

    if (roleErr) {
      throw mapSupabaseError(roleErr, "Failed to resolve user roles.");
    }

    const roleIds = (assignments ?? []).map((a) => a.role_id);
    if (roleIds.length === 0) {
      return {
        userId: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        role: "Student",
        departmentId: profile.primary_department_id,
        accountStatus: profile.account_status,
        activeRoles: [],
      };
    }

    if (rolesErr) {
      throw mapSupabaseError(rolesErr, "Failed to look up role definitions.");
    }

    const roleById = new Map<string, CampusRole>(
      (roles ?? []).map((r) => [r.id, r.code])
    );

    const resolvedAssignments = (assignments ?? [])
      .map((assignment) => ({
        role: roleById.get(assignment.role_id),
        departmentId: assignment.department_id,
        grantedAt: assignment.granted_at,
      }))
      .filter(
        (
          entry
        ): entry is {
          role: CampusRole;
          departmentId: string | null;
          grantedAt: string;
        } => entry.role !== undefined
      )
      .sort(
        (a, b) => CAMPUS_ROLE_PRECEDENCE[b.role] - CAMPUS_ROLE_PRECEDENCE[a.role]
      );

    const activeRoles: CampusRole[] = [];
    let primaryDepartmentId = profile.primary_department_id;
    for (const assignment of resolvedAssignments) {
      if (!activeRoles.includes(assignment.role)) {
        activeRoles.push(assignment.role);
      }
      if (primaryDepartmentId === null && assignment.departmentId) {
        primaryDepartmentId = assignment.departmentId;
      }
    }

    const primaryRole = activeRoles[0] ?? "Student";

    return {
      userId: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: primaryRole,
      departmentId: primaryDepartmentId,
      accountStatus: profile.account_status,
      activeRoles,
    };
  }
}
