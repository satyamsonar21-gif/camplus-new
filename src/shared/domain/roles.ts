/**
 * Campus Plus — Shared Domain Roles & Account Lifecycle Types
 * Grounded in PRD Section 5 & TRD Section 7, 10 (OD-TRD-02).
 * Pure TypeScript only — zero framework, UI, or database SDK imports.
 */

export type CampusRole =
  | "Student"
  | "Faculty"
  | "HOD"
  | "Director"
  | "Institutional Management";

export const CAMPUS_ROLES: readonly CampusRole[] = [
  "Student",
  "Faculty",
  "HOD",
  "Director",
  "Institutional Management",
] as const;

export type AccountStatus =
  | "pending_approval"
  | "active"
  | "suspended"
  | "deactivated";

export const ACCOUNT_STATUSES: readonly AccountStatus[] = [
  "pending_approval",
  "active",
  "suspended",
  "deactivated",
] as const;

export type ModuleBoundary =
  | "identity"
  | "complaints"
  | "assignments"
  | "escalations"
  | "attachments"
  | "notifications"
  | "analytics"
  | "administration";
