/**
 * Campus Plus — Notifications Boundary
 * TRD Section 2.2:
 * - Owns: Event-to-recipient mapping and delivery status.
 * - Must NOT own: Authoritative complaint state.
 * Implementation deferred to Phase 09D.
 */

export const NOTIFICATIONS_MODULE_INFO = {
  name: "notifications",
  phase: "09D",
  status: "deferred",
  description: "Event-to-recipient mapping and delivery status",
} as const;
