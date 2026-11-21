/**
 * Campus Plus — Core Baseline Types and Constraints
 * Grounded in Campus Plus PRD v1.0 and TRD v1.0
 */

/**
 * The five primary user roles confirmed by PRD Section 5 & TRD Section 7.
 * Note: Exact permissions and onboarding workflows are subject to institutional approval.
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

/**
 * Baseline attachment limits confirmed by PRD Section 7 (BR-012..014) and TRD Section 9.
 */
export const ATTACHMENT_LIMITS = {
  MAX_COUNT: 3,
  MAX_SIZE_BYTES: 5_242_880, // 5 MiB (5 * 1024 * 1024)
  ALLOWED_MIME_TYPES: [
    "image/jpeg",
    "image/png",
    "application/pdf",
  ] as const,
  ALLOWED_EXTENSIONS: [".jpg", ".jpeg", ".png", ".pdf"] as const,
} as const;

/**
 * Module boundary identifier matching TRD Section 2.2 modular monolith domains.
 */
export type ModuleBoundary =
  | "identity"
  | "complaints"
  | "assignments"
  | "escalations"
  | "attachments"
  | "notifications"
  | "analytics"
  | "administration";

export * from "./database";

