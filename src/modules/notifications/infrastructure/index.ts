import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaginatedResult, PaginationParams } from "@/shared/application";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import type { SanitizedNotificationPayload } from "../domain";
import type {
  NotificationItemDto,
  NotificationQueryRepositoryPort,
} from "../application";
export { runNotificationOutboxBatch } from "./cron-worker";

export class SupabaseNotificationRepository
  implements NotificationQueryRepositoryPort
{
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async listForRecipient(
    recipientId: string,
    pagination: PaginationParams
  ): Promise<PaginatedResult<NotificationItemDto>> {
    const from = (pagination.page - 1) * pagination.pageSize;
    const to = from + pagination.pageSize - 1;

    const { data, error, count } = await this.supabase
      .from("notification_outbox")
      .select("id, complaint_id, event_type, channel, payload_sanitized, read_at, created_at", {
        count: "exact",
      })
      .eq("recipient_id", recipientId)
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw mapSupabaseError(error);

    return {
      items: (data ?? []).map((row) => {
        const rawPayload = (row.payload_sanitized ?? {}) as Record<
          string,
          unknown
        >;
        const payload: SanitizedNotificationPayload = {
          eventType: row.event_type,
          trackingRef:
            typeof rawPayload.tracking_ref === "string"
              ? rawPayload.tracking_ref
              : undefined,
          status:
            typeof rawPayload.status === "string"
              ? rawPayload.status
              : undefined,
          summary:
            typeof rawPayload.summary === "string"
              ? rawPayload.summary
              : `Complaint update (${row.event_type})`,
        };

        return {
          id: row.id,
          complaintId: row.complaint_id,
          eventType: row.event_type,
          channel: row.channel,
          payload,
          readAt: row.read_at,
          createdAt: row.created_at,
        };
      }),
      page: pagination.page,
      pageSize: pagination.pageSize,
      totalCount: count ?? 0,
    };
  }

  async markRead(recipientId: string, notificationId: number): Promise<void> {
    const { error } = await this.supabase
      .from("notification_outbox")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("recipient_id", recipientId);

    if (error) throw mapSupabaseError(error);
  }
}
