/**
 * Campus Plus — Escalations & SLA Pure Domain Calculator
 * Zero hardcoded institutional SLA durations, business hours, holidays, or thresholds.
 * All policy inputs are loaded from DB tables (OD-PRD-04, OD-PRD-05, OD-TRD-08).
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 */

import {
  DomainError,
  type CampusRole,
  type ComplaintStatus,
} from "@/shared/domain";

export interface BusinessHoursRule {
  readonly dayOfWeek: number; // 0 (Sun) .. 6 (Sat)
  readonly isWorkingDay: boolean;
  readonly startTimeLocal: string; // "HH:MM" or "HH:MM:SS"
  readonly endTimeLocal: string; // "HH:MM" or "HH:MM:SS"
  readonly timezone: string; // e.g., "Asia/Kolkata"
}

export interface HolidayRule {
  readonly holidayDate: string; // "YYYY-MM-DD" in institution timezone
  readonly isActive: boolean;
}

export interface PauseInterval {
  readonly pausedAtIso: string;
  readonly resumedAtIso: string | null;
}

export interface EscalationThresholdRule {
  readonly policyId: string;
  readonly escalationLevel: number;
  readonly categoryId?: string | null;
  readonly priorityCode?: string | null;
  readonly triggerOnStatus?: ComplaintStatus | null;
  readonly triggerAfterMinutes: number;
}

const WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function parseLocalTimeToMinutes(timeStr: string): number {
  const parts = timeStr.split(":");
  const hours = Number(parts[0] ?? 0);
  const minutes = Number(parts[1] ?? 0);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `Invalid business hours time format: ${timeStr}`
    );
  }
  return hours * 60 + minutes;
}

interface LocalDateParts {
  readonly dateKey: string; // YYYY-MM-DD
  readonly dayOfWeek: number;
  readonly minuteOfDay: number;
}

function getLocalParts(utcMs: number, timeZone: string): LocalDateParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date(utcMs));
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const year = map.year ?? "1970";
  const month = map.month ?? "01";
  const day = map.day ?? "01";
  const weekday = map.weekday ?? "Sun";
  const hour = Number(map.hour ?? "0");
  const minute = Number(map.minute ?? "0");

  return {
    dateKey: `${year}-${month}-${day}`,
    dayOfWeek: WEEKDAY_TO_INDEX[weekday] ?? 0,
    minuteOfDay: (hour === 24 ? 0 : hour) * 60 + minute,
  };
}

function assertValidBusinessHoursConfig(
  businessHours: readonly BusinessHoursRule[]
): { readonly timezone: string; readonly byDay: Map<number, BusinessHoursRule> } {
  if (businessHours.length === 0) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Institutional business hours configuration is empty."
    );
  }

  const byDay = new Map<number, BusinessHoursRule>();
  let hasAnyWorkingDay = false;
  let timezone = "";

  for (const rule of businessHours) {
    if (!timezone) timezone = rule.timezone;
    byDay.set(rule.dayOfWeek, rule);
    if (rule.isWorkingDay) {
      const start = parseLocalTimeToMinutes(rule.startTimeLocal);
      const end = parseLocalTimeToMinutes(rule.endTimeLocal);
      if (end <= start) {
        throw new DomainError(
          "VALIDATION_ERROR",
          "Business hours endTimeLocal must be after startTimeLocal."
        );
      }
      hasAnyWorkingDay = true;
    }
  }

  if (!hasAnyWorkingDay) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Institutional business hours must contain at least one working day."
    );
  }

  return { timezone, byDay };
}

/**
 * Pure business-minutes calculation between startIso and endIso,
 * respecting DB business hours, holidays, and Awaiting-information pauses.
 */
export function computeElapsedBusinessMinutes(input: {
  readonly startIso: string;
  readonly endIso: string;
  readonly businessHours: readonly BusinessHoursRule[];
  readonly holidays: readonly HolidayRule[];
  readonly pauseIntervals?: readonly PauseInterval[];
  readonly preAccumulatedPausedSeconds?: number;
}): number {
  const startMs = Date.parse(input.startIso);
  const endMs = Date.parse(input.endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throw new DomainError("VALIDATION_ERROR", "Invalid SLA timestamp.");
  }
  if (endMs <= startMs) {
    return 0;
  }

  const { timezone, byDay } = assertValidBusinessHoursConfig(
    input.businessHours
  );
  const holidaySet = new Set(
    input.holidays.filter((h) => h.isActive).map((h) => h.holidayDate)
  );

  const normalizedPauses = (input.pauseIntervals ?? []).map((p) => {
    const pStart = Date.parse(p.pausedAtIso);
    const pEnd = p.resumedAtIso ? Date.parse(p.resumedAtIso) : endMs;
    return { start: pStart, end: Math.max(pStart, pEnd) };
  });

  let workingMinutes = 0;
  const startMinuteBoundary = Math.floor(startMs / 60_000) * 60_000;
  const endMinuteBoundary = Math.floor(endMs / 60_000) * 60_000;

  for (
    let cursorMs = startMinuteBoundary;
    cursorMs < endMinuteBoundary;
    cursorMs += 60_000
  ) {
    const isPaused = normalizedPauses.some(
      (p) => cursorMs >= p.start && cursorMs < p.end
    );
    if (isPaused) continue;

    const local = getLocalParts(cursorMs, timezone);
    if (holidaySet.has(local.dateKey)) continue;

    const dayRule = byDay.get(local.dayOfWeek);
    if (!dayRule || !dayRule.isWorkingDay) continue;

    const winStart = parseLocalTimeToMinutes(dayRule.startTimeLocal);
    const winEnd = parseLocalTimeToMinutes(dayRule.endTimeLocal);
    if (local.minuteOfDay >= winStart && local.minuteOfDay < winEnd) {
      workingMinutes += 1;
    }
  }

  const prePausedMinutes = Math.floor(
    Math.max(0, input.preAccumulatedPausedSeconds ?? 0) / 60
  );
  return Math.max(0, workingMinutes - prePausedMinutes);
}

/**
 * Projects SLA due timestamp by walking business hours and skipping holidays.
 */
export function computeSlaDueAtIso(input: {
  readonly startIso: string;
  readonly targetBusinessMinutes: number;
  readonly businessHours: readonly BusinessHoursRule[];
  readonly holidays: readonly HolidayRule[];
}): string {
  if (input.targetBusinessMinutes <= 0) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "SLA target minutes must be greater than zero."
    );
  }
  const startMs = Date.parse(input.startIso);
  if (Number.isNaN(startMs)) {
    throw new DomainError("VALIDATION_ERROR", "Invalid SLA start timestamp.");
  }

  const { timezone, byDay } = assertValidBusinessHoursConfig(
    input.businessHours
  );
  const holidaySet = new Set(
    input.holidays.filter((h) => h.isActive).map((h) => h.holidayDate)
  );

  let remaining = input.targetBusinessMinutes;
  let cursorMs = Math.ceil(startMs / 60_000) * 60_000;
  const maxIterations = 365 * 24 * 60; // 1 year safety bound
  let iterations = 0;

  while (remaining > 0) {
    if (++iterations > maxIterations) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Unable to compute SLA due date within 365 days under configured calendar."
      );
    }

    const local = getLocalParts(cursorMs, timezone);
    const dayRule = byDay.get(local.dayOfWeek);
    if (dayRule && dayRule.isWorkingDay && !holidaySet.has(local.dateKey)) {
      const winStart = parseLocalTimeToMinutes(dayRule.startTimeLocal);
      const winEnd = parseLocalTimeToMinutes(dayRule.endTimeLocal);
      if (local.minuteOfDay >= winStart && local.minuteOfDay < winEnd) {
        remaining -= 1;
      }
    }
    cursorMs += 60_000;
  }

  return new Date(cursorMs).toISOString();
}

export function shouldTriggerEscalation(
  elapsedBusinessMinutes: number,
  currentLevel: number,
  rule: EscalationThresholdRule
): boolean {
  return (
    rule.escalationLevel > currentLevel &&
    elapsedBusinessMinutes >= rule.triggerAfterMinutes
  );
}

export function evaluateEscalationCandidates(input: {
  readonly currentStatus: ComplaintStatus;
  readonly currentLevel: number;
  readonly categoryId: string;
  readonly priorityCode: string;
  readonly elapsedBusinessMinutes: number;
  readonly rules: readonly EscalationThresholdRule[];
}): EscalationThresholdRule | null {
  if (
    input.currentStatus === "Resolved" ||
    input.currentStatus === "Closed"
  ) {
    return null;
  }

  const eligible = input.rules
    .filter((r) => {
      if (r.categoryId && r.categoryId !== input.categoryId) return false;
      if (r.priorityCode && r.priorityCode !== input.priorityCode) return false;
      if (r.triggerOnStatus && r.triggerOnStatus !== input.currentStatus) {
        return false;
      }
      return shouldTriggerEscalation(
        input.elapsedBusinessMinutes,
        input.currentLevel,
        r
      );
    })
    .sort((a, b) => b.escalationLevel - a.escalationLevel);

  return eligible[0] ?? null;
}

export function assertCanManualEscalate(input: {
  readonly actorRole: CampusRole;
  readonly complaintStatus: ComplaintStatus;
  readonly reason: string;
  readonly allowFacultyEscalation: boolean;
}): void {
  if (
    input.complaintStatus === "Resolved" ||
    input.complaintStatus === "Closed"
  ) {
    throw new DomainError(
      "INVALID_STATE_TRANSITION",
      `Cannot escalate a complaint in "${input.complaintStatus}" state.`
    );
  }
  if (!input.reason.trim()) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Manual escalation requires a non-empty reason."
    );
  }
  if (input.actorRole === "HOD" || input.actorRole === "Director") {
    return;
  }
  if (input.actorRole === "Faculty" && input.allowFacultyEscalation) {
    return;
  }
  throw new DomainError(
    "FORBIDDEN",
    `Role "${input.actorRole}" is not authorized to trigger manual escalation.`
  );
}
