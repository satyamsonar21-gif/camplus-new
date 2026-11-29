/**
 * Campus Plus — Core Baseline Types & Compatibility Barrel
 * Re-exports pure domain types and database identity types so existing Phase 1 consumers remain intact.
 */

export {
  CAMPUS_ROLES,
  ACCOUNT_STATUSES,
  COMPLAINT_STATUSES,
  ATTACHMENT_LIMITS,
  DomainError,
  isTerminalComplaintStatus,
} from "@/shared/domain";

export type {
  CampusRole,
  AccountStatus,
  ComplaintStatus,
  ModuleBoundary,
  AllowedAttachmentMime,
  DomainErrorCode,
} from "@/shared/domain";

export * from "./database";
