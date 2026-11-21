/**
 * Campus Plus — Analytics Boundary
 * TRD Section 2.2:
 * - Owns: Permission-scoped aggregations and metric definitions.
 * - Must NOT own: Unfiltered access to raw complaint data.
 * Implementation deferred to Phase 09D/09E.
 */

export const ANALYTICS_MODULE_INFO = {
  name: "analytics",
  phase: "09D/09E",
  status: "deferred",
  description: "Permission-scoped aggregations and metric definitions",
} as const;
