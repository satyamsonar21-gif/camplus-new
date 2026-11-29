/**
 * Campus Plus — Automated SLA Escalation Cron Worker (ADR-001, OD-PRD-04, OD-PRD-05)
 * Uses strictly isolated service_role client ONLY inside cron-secret-verified worker.
 * Evaluates SLA thresholds strictly from DB policies, business hours, and holidays.
 */

import "server-only";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
import {
  computeElapsedBusinessMinutes,
  evaluateEscalationCandidates,
  type BusinessHoursRule,
  type EscalationThresholdRule,
  type HolidayRule,
} from "../domain";

export interface EscalationCronSummary {
  readonly scannedCount: number;
  readonly escalatedCount: number;
  readonly skippedReason?: string;
}

export async function runAutomatedEscalationSweep(
  nowIso: string = new Date().toISOString()
): Promise<EscalationCronSummary> {
  const admin = createServiceRoleClient();

  const [rulesRes, hoursRes, holidaysRes] = await Promise.all([
    admin
      .from("escalation_policies")
      .select(
        "id, escalation_level, category_id, priority_code, trigger_on_status, trigger_after_minutes, target_role_id, target_department_id"
      )
      .eq("is_active", true)
      .order("escalation_level", { ascending: true }),
    admin
      .from("institutional_business_hours")
      .select("day_of_week, is_working_day, start_time_local, end_time_local, timezone")
      .eq("is_active", true),
    admin
      .from("institutional_holidays")
      .select("holiday_date, is_active")
      .eq("is_active", true),
  ]);

  if (rulesRes.error || hoursRes.error || holidaysRes.error) {
    throw new Error("ESCALATION_CRON_ERROR: Unable to load DB escalation configuration.");
  }

  const rawRules = rulesRes.data ?? [];
  const rawHours = hoursRes.data ?? [];
  if (rawRules.length === 0 || rawHours.length === 0) {
    return {
      scannedCount: 0,
      escalatedCount: 0,
      skippedReason: "Institutional escalation or business-hours policies are not configured.",
    };
  }

  const rules: EscalationThresholdRule[] = rawRules.map((r) => ({
    policyId: r.id,
    escalationLevel: r.escalation_level,
    categoryId: r.category_id,
    priorityCode: r.priority_code,
    triggerOnStatus: r.trigger_on_status,
    triggerAfterMinutes: r.trigger_after_minutes,
  }));
  const ruleMetaById = new Map(rawRules.map((r) => [r.id, r]));

  const businessHours: BusinessHoursRule[] = rawHours.map((h) => ({
    dayOfWeek: h.day_of_week,
    isWorkingDay: h.is_working_day,
    startTimeLocal: h.start_time_local,
    endTimeLocal: h.end_time_local,
    timezone: h.timezone,
  }));

  const holidays: HolidayRule[] = (holidaysRes.data ?? []).map((h) => ({
    holidayDate: h.holiday_date,
    isActive: h.is_active,
  }));

  const { data: candidates, error: candErr } = await admin
    .from("complaints")
    .select(
      "id, status, category_id, priority, escalation_level, sla_paused_at, sla_paused_total_seconds, created_at, department_id"
    )
    .not("status", "in", "(Resolved,Closed)")
    .is("sla_paused_at", null)
    .order("created_at", { ascending: true })
    .limit(200);

  if (candErr) {
    throw new Error("ESCALATION_CRON_ERROR: Failed to scan open complaints.");
  }

  let escalatedCount = 0;

  for (const c of candidates ?? []) {
    const elapsedBusinessMinutes = computeElapsedBusinessMinutes({
      startIso: c.created_at,
      endIso: nowIso,
      businessHours,
      holidays,
      preAccumulatedPausedSeconds: c.sla_paused_total_seconds,
    });

    const triggered = evaluateEscalationCandidates({
      currentStatus: c.status,
      currentLevel: c.escalation_level,
      categoryId: c.category_id,
      priorityCode: c.priority,
      elapsedBusinessMinutes,
      rules,
    });

    if (!triggered) continue;

    const meta = ruleMetaById.get(triggered.policyId);
    if (!meta) continue;

    const { error: escErr } = await admin.from("complaint_escalations").insert({
      complaint_id: c.id,
      escalation_policy_id: triggered.policyId,
      escalation_level: triggered.escalationLevel,
      trigger_type: "automated_sla",
      triggered_by: null,
      target_role_id: meta.target_role_id,
      target_department_id: meta.target_department_id ?? c.department_id,
      reason: `Automated SLA threshold reached (${elapsedBusinessMinutes} business minutes).`,
      status: "open",
    });

    if (escErr) continue;

    const { error: updErr } = await admin
      .from("complaints")
      .update({
        status: "Escalated",
        escalation_level: triggered.escalationLevel,
      })
      .eq("id", c.id)
      .not("status", "eq", "Closed");

    if (!updErr) {
      escalatedCount += 1;
    }
  }

  return {
    scannedCount: (candidates ?? []).length,
    escalatedCount,
  };
}
