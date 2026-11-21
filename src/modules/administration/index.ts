/**
 * Campus Plus — Administration Boundary
 * TRD Section 2.2:
 * - Owns: Reference data and authorized account workflows.
 * - Must NOT own: Self-service privilege elevation.
 * Implementation deferred to Phase 09C/09D.
 */

export const ADMINISTRATION_MODULE_INFO = {
  name: "administration",
  phase: "09C/09D",
  status: "deferred",
  description: "Reference data and authorized account workflows",
} as const;
