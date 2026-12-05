import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountStatus, CampusRole, ComplaintStatus } from "@/shared/domain";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import type {
  AssignComplaintCommand,
  AssignmentRepositoryPort,
  ForwardComplaintCommand,
} from "../application";

export class SupabaseAssignmentRepository implements AssignmentRepositoryPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async findTargetHandlerProfile(userId: string): Promise<{
    readonly userId: string;
    readonly accountStatus: AccountStatus;
    readonly role: CampusRole;
    readonly departmentId: string | null;
  } | null> {
    const { data: profile, error: profileErr } = await this.supabase
      .from("user_profiles")
      .select("id, account_status, primary_department_id")
      .eq("id", userId)
      .maybeSingle();

    if (profileErr) throw mapSupabaseError(profileErr);
    if (!profile) return null;

    const { data: assignments, error: roleErr } = await this.supabase
      .from("user_role_assignments")
      .select("role_id, department_id")
      .eq("user_id", userId)
      .is("revoked_at", null)
      .order("granted_at", { ascending: false });

    if (roleErr) throw mapSupabaseError(roleErr);
    if (!assignments || assignments.length === 0) return null;

    const { data: roleRows, error: roleLookupErr } = await this.supabase
      .from("roles")
      .select("id, code")
      .in(
        "id",
        assignments.map((a) => a.role_id)
      );

    if (roleLookupErr) throw mapSupabaseError(roleLookupErr);
    if (!roleRows || roleRows.length === 0) return null;

    const roleById = new Map<string, CampusRole>(
      roleRows.map((r) => [r.id, r.code])
    );
    const handlerPrecedence: Record<CampusRole, number> = {
      Director: 5,
      HOD: 4,
      Faculty: 3,
      "Institutional Management": 2,
      Student: 1,
    };

    let selected:
      | { readonly role: CampusRole; readonly departmentId: string | null }
      | null = null;
    for (const assignment of assignments) {
      const code = roleById.get(assignment.role_id);
      if (!code) continue;
      if (
        selected === null ||
        handlerPrecedence[code] > handlerPrecedence[selected.role]
      ) {
        selected = {
          role: code,
          departmentId: assignment.department_id ?? profile.primary_department_id,
        };
      }
    }

    if (!selected) return null;

    return {
      userId: profile.id,
      accountStatus: profile.account_status,
      role: selected.role,
      departmentId: selected.departmentId,
    };
  }

  async assignComplaintAtomic(input: AssignComplaintCommand) {
    const { data, error } = await this.supabase.rpc("rpc_assign_complaint", {
      p_complaint_id: input.complaintId,
      p_target_assignee_id: input.targetAssigneeId,
      p_reason: input.reason,
      p_expected_version: input.expectedVersion,
    });

    if (error) throw mapSupabaseError(error, "Failed to assign complaint.");

    const r = data as {
      id: string;
      status: ComplaintStatus;
      current_assignee_id: string;
      version: number;
      updated_at: string;
    };

    return {
      id: r.id,
      status: r.status,
      currentAssigneeId: r.current_assignee_id,
      version: r.version,
      updatedAt: r.updated_at,
    };
  }

  async forwardComplaintAtomic(input: ForwardComplaintCommand) {
    const { data, error } = await this.supabase.rpc("rpc_forward_complaint", {
      p_complaint_id: input.complaintId,
      p_to_department_id: input.toDepartmentId,
      p_reason: input.reason,
      p_expected_version: input.expectedVersion,
    });

    if (error) throw mapSupabaseError(error, "Failed to forward complaint.");

    const r = data as {
      id: string;
      status: ComplaintStatus;
      department_id: string;
      version: number;
      updated_at: string;
    };

    return {
      id: r.id,
      status: r.status,
      departmentId: r.department_id,
      version: r.version,
      updatedAt: r.updated_at,
    };
  }
}
