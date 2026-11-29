/**
 * Campus Plus — Notifications Domain Redaction Rules (FR-028, BR-020, TC-08)
 * Ensures internal notes and signed URLs are NEVER included in notification payloads.
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 */

import { DomainError, type CampusRole } from "@/shared/domain";

export interface SanitizedNotificationPayload {
  readonly eventType: string;
  readonly trackingRef?: string;
  readonly status?: string;
  readonly summary: string;
}

export interface RawNotificationSource {
  readonly eventType: string;
  readonly recipientRole: CampusRole;
  readonly trackingRef?: string;
  readonly status?: string;
  readonly publicSummary: string;
  readonly internalNote?: string | null;
  readonly signedUrl?: string | null;
}

const FORBIDDEN_URL_TOKENS = [
  "token=",
  "x-amz-signature",
  "/storage/v1/object/sign",
] as const;

export function assertNotificationSafeText(summary: string): string {
  const lower = summary.toLowerCase();
  if (FORBIDDEN_URL_TOKENS.some((tok) => lower.includes(tok))) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Signed storage URLs must never be embedded in notifications."
    );
  }
  return summary.trim();
}

export function buildSanitizedNotificationPayload(
  source: RawNotificationSource
): SanitizedNotificationPayload {
  // Never propagate internalNote or signedUrl regardless of recipient role
  return {
    eventType: source.eventType,
    trackingRef: source.trackingRef,
    status: source.status,
    summary: assertNotificationSafeText(source.publicSummary),
  };
}

export function stripInternalFieldsFromNotification(
  payload: SanitizedNotificationPayload & {
    internalNotes?: unknown;
    internalNote?: unknown;
    signedUrl?: unknown;
    isInternal?: unknown;
  }
): SanitizedNotificationPayload {
  return {
    eventType: payload.eventType,
    trackingRef: payload.trackingRef,
    status: payload.status,
    summary: assertNotificationSafeText(payload.summary),
  };
}
