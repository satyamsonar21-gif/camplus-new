import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ComplaintStatus } from "@/shared/domain";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import type {
  BusinessHoursRule,
  EscalationThresholdRule,
  HolidayRule,
} from "../domain";
import type { EscalationRepositoryPort } from "../application";
export { runAutomatedEscalationSweep } from "./cron-worker";

export class SupabaseEscalationRepository implements EscalationRepositoryPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async listActiveRules(): Promise<readonly EscalationThresholdRule[]> {
    const { data, error } = await this.supabase
      .from("escalation_policies")
      .select(
        "id, escalation_level, category_id, priority_code, trigger_on_status, trigger_after_minutes"
      )
      .eq("is_active", true)
      .order("escalation_level", { ascending: true });

    if (error) throw mapSupabaseError(error);

    return (data ?? []).map((row) => ({
      policyId: row.id,
      escalationLevel: row.escalation_level,
      categoryId: row.category_id,
      priorityCode: row.priority_code,
      triggerOnStatus: row.trigger_on_status,
      triggerAfterMinutes: row.trigger_after_minutes,
    }));
  }

  async listBusinessHours(): Promise<readonly BusinessHoursRule[]> {
    const { data, error } = await this.supabase
      .from("institutional_business_hours")
      .select(
        "day_of_week, is_working_day, start_time_local, end_time_local, timezone"
      )
      .eq("is_active", true)
      .order("day_of_week", { ascending: true });

    if (error) throw mapSupabaseError(error);

    return (data ?? []).map((row) => ({
      dayOfWeek: row.day_of_week,
      isWorkingDay: row.is_working_day,
      startTimeLocal: row.start_time_local,
      endTimeLocal: row.end_time_local,
      timezone: row.timezone,
    }));
  }

  async listActiveHolidays(): Promise<readonly HolidayRule[]> {
    const { data, error } = await this.supabase
      .from("institutional_holidays")
      .select("holiday_date, is_active")
      .eq("is_active", true);

    if (error) throw mapSupabaseError(error);

    return (data ?? []).map((row) => ({
      holidayDate: row.holiday_date,
      isActive: row.is_active,
    }));
  }

  async escalateComplaintAtomic(input: {
    complaintId: string;
    targetRoleCode: "HOD" | "Director";
    targetDepartmentId: string | null;
    reason: string;
    expectedVersion: number;
  }) {
    const { data, error } = await this.supabase.rpc("rpc_escalate_complaint", {
      p_complaint_id: input.complaintId,
      p_target_role_code: input.targetRoleCode,
      p_reason: input.reason,
      p_expected_version: input.expectedVersion,
      p_target_department_id: input.targetDepartmentId,
    });

    if (error) throw mapSupabaseError(error, "Failed to escalate complaint.");

    const r = data as {
      id: string;
      status: ComplaintStatus;
      escalation_level: number;
      version: number;
      updated_at: string;
    };

    return {
      id: r.id,
      status: r.status,
      escalationLevel: r.escalation_level,
      version: r.version,
      updatedAt: r.updated_at,
    };
  }
}
