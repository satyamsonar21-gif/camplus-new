import { z } from "zod";
import {
  ApplicationError,
  type PaginatedResult,
  type PaginationParams,
} from "@/shared/application";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  stripInternalFieldsFromNotification,
  type SanitizedNotificationPayload,
} from "../domain";

export interface NotificationItemDto {
  readonly id: number;
  readonly complaintId: string | null;
  readonly eventType: string;
  readonly channel: "in_app" | "email";
  readonly payload: SanitizedNotificationPayload;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface NotificationOutboxPort {
  enqueue(input: {
    recipientId: string;
    complaintId: string;
    channel: string;
    payload: SanitizedNotificationPayload;
  }): Promise<void>;
}

export interface NotificationQueryRepositoryPort {
  listForRecipient(
    recipientId: string,
    pagination: PaginationParams
  ): Promise<PaginatedResult<NotificationItemDto>>;
  markRead(recipientId: string, notificationId: number): Promise<void>;
}

export const markNotificationReadSchema = z.object({
  notificationId: z.number().int().positive(),
});

export class ListMyNotificationsUseCase {
  constructor(private readonly repo: NotificationQueryRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    pagination: PaginationParams
  ): Promise<PaginatedResult<NotificationItemDto>> {
    const result = await this.repo.listForRecipient(actor.userId, pagination);
    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        payload: stripInternalFieldsFromNotification(item.payload),
      })),
    };
  }
}

export class MarkNotificationReadUseCase {
  constructor(private readonly repo: NotificationQueryRepositoryPort) {}

  async execute(actor: VerifiedIdentityContext, rawInput: unknown): Promise<void> {
    const parsed = markNotificationReadSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Invalid notification ID.",
        400
      );
    }
    await this.repo.markRead(actor.userId, parsed.data.notificationId);
  }
}
