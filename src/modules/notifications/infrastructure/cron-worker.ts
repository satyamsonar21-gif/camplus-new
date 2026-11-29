/**
 * Campus Plus — Durable Notification Outbox Cron Worker (ADR-001, FR-027, FR-028)
 * Processes pending/retryable outbox events strictly stripped of internal notes & signed URLs.
 */

import "server-only";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
import {
  stripInternalFieldsFromNotification,
  type SanitizedNotificationPayload,
} from "../domain";

export interface NotificationCronSummary {
  readonly polledCount: number;
  readonly sentCount: number;
  readonly retriedCount: number;
  readonly deadLetteredCount: number;
}

const MAX_DELIVERY_ATTEMPTS = 5;

export async function runNotificationOutboxBatch(
  nowIso: string = new Date().toISOString()
): Promise<NotificationCronSummary> {
  const admin = createServiceRoleClient();

  const { data: batch, error } = await admin
    .from("notification_outbox")
    .select("id, event_type, channel, payload_sanitized, attempt_count")
    .in("delivery_status", ["pending", "failed"])
    .lte("next_attempt_at", nowIso)
    .order("next_attempt_at", { ascending: true })
    .limit(100);

  if (error) {
    throw new Error("NOTIFICATION_CRON_ERROR: Unable to poll notification outbox.");
  }

  let sentCount = 0;
  let retriedCount = 0;
  let deadLetteredCount = 0;

  for (const row of batch ?? []) {
    try {
      const raw = (row.payload_sanitized ?? {}) as Record<string, unknown>;
      const sanitizedInput: SanitizedNotificationPayload & Record<string, unknown> = {
        ...raw,
        eventType: row.event_type,
        summary:
          typeof raw.summary === "string"
            ? raw.summary
            : `Campus Plus notification (${row.event_type})`,
      };
      // Enforce domain redaction invariant before dispatch
      stripInternalFieldsFromNotification(sanitizedInput);

      // In-app notifications are persisted directly in notification_outbox for recipient read;
      // external email adapter can hook here when OD-PRD-08 provider is enabled.
      const { error: updErr } = await admin
        .from("notification_outbox")
        .update({
          delivery_status: "sent",
          attempt_count: row.attempt_count + 1,
        })
        .eq("id", row.id);

      if (updErr) throw updErr;
      sentCount += 1;
    } catch {
      const nextAttempts = row.attempt_count + 1;
      const deadLetter = nextAttempts >= MAX_DELIVERY_ATTEMPTS;
      const backoffMs = Math.min(3_600_000, 60_000 * 2 ** row.attempt_count);
      const nextAttemptAt = new Date(Date.now() + backoffMs).toISOString();

      await admin
        .from("notification_outbox")
        .update({
          delivery_status: deadLetter ? "dead_letter" : "failed",
          attempt_count: nextAttempts,
          next_attempt_at: nextAttemptAt,
        })
        .eq("id", row.id);

      if (deadLetter) {
        deadLetteredCount += 1;
      } else {
        retriedCount += 1;
      }
    }
  }

  return {
    polledCount: (batch ?? []).length,
    sentCount,
    retriedCount,
    deadLetteredCount,
  };
}
