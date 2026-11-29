/**
 * Campus Plus — Confirmed Attachment Policy Constants
 * Grounded in PRD Section 7 (BR-012..014), FR-012, FR-013, and TRD Section 9.
 * Pure TypeScript only.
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

export type AllowedAttachmentMime =
  (typeof ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES)[number];
