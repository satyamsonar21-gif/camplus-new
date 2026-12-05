import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CampusRole } from "@/shared/domain";
import {
  mapSupabaseError,
  type Database,
} from "@/shared/infrastructure";
import type { VerifiedIdentityContext } from "../domain";
import type { IdentityRepositoryPort } from "../application";

export { SupabaseOAuthOnboardingAdapter } from "./onboarding";

export class SupabaseIdentityRepository implements IdentityRepositoryPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async findVerifiedIdentityByUserId(
    userId: string
  ): Promise<VerifiedIdentityContext | null> {
    const { data: profile, error: profileErr } = await this.supabase
      .from("user_profiles")
      .select("id, email, full_name, primary_department_id, account_status")
      .eq("id", userId)
      .maybeSingle();

    if (profileErr) {
      throw mapSupabaseError(profileErr, "Failed to resolve user profile.");
    }
    if (!profile) {
      return null;
    }

    const { data: assignments, error: roleErr } = await this.supabase
      .from("user_role_assignments")
      .select("role_id, department_id, granted_at")
      .eq("user_id", userId)
      .is("revoked_at", null)
      .order("granted_at", { ascending: false });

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

    const { data: roles, error: rolesErr } = await this.supabase
      .from("roles")
      .select("id, code")
      .in("id", roleIds);

    if (rolesErr) {
      throw mapSupabaseError(rolesErr, "Failed to look up role definitions.");
    }

    const roleById = new Map<string, CampusRole>(
      (roles ?? []).map((r) => [r.id, r.code])
    );

    const rolePrecedence: Record<CampusRole, number> = {
      "Institutional Management": 5,
      Director: 4,
      HOD: 3,
      Faculty: 2,
      Student: 1,
    };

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
      .sort((a, b) => rolePrecedence[b.role] - rolePrecedence[a.role]);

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
