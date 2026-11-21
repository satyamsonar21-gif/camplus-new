/**
 * Campus Plus — Attachments Boundary
 * TRD Section 2.2:
 * - Owns: Upload authorization, metadata, signed access.
 * - Must NOT own: Public bucket exposure or trust in file extension alone.
 * Implementation deferred to Phase 09B-3.
 */

export const ATTACHMENTS_MODULE_INFO = {
  name: "attachments",
  phase: "09B-3",
  status: "deferred",
  description: "Upload authorization, metadata, signed access",
} as const;
