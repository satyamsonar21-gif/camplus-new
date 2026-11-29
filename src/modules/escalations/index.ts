/**
 * Campus Plus — Escalations Boundary
 * TRD Section 2.2:
 * - Owns: Escalation rules and events.
 * - Must NOT own: Hardcoded institutional SLA values.
 */

export const ESCALATIONS_MODULE_INFO = {
  name: "escalations",
  phase: "09D",
  status: "deferred",
  description: "Escalation rules and policy-driven events",
} as const;

export type {
  BusinessHoursRule,
  HolidayRule,
  PauseInterval,
  EscalationThresholdRule,
} from "./domain";
export {
  computeElapsedBusinessMinutes,
  computeSlaDueAtIso,
  shouldTriggerEscalation,
  evaluateEscalationCandidates,
  assertCanManualEscalate,
} from "./domain";
export {
  ManualEscalateComplaintUseCase,
  EvaluateSlaAndEscalationsUseCase,
  manualEscalateSchema,
} from "./application";
export type {
  EscalationEvaluationPort,
  EscalationRepositoryPort,
} from "./application";
