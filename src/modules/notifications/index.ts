/**
 * Campus Plus — Notifications Boundary
 * TRD Section 2.2:
 * - Owns: Event-to-recipient mapping and delivery status.
 * - Must NOT own: Authoritative complaint state.
 */

export const NOTIFICATIONS_MODULE_INFO = {
  name: "notifications",
  phase: "09D",
  status: "deferred",
  description: "Event-to-recipient mapping and delivery status",
} as const;

export type {
  SanitizedNotificationPayload,
  RawNotificationSource,
} from "./domain";
export {
  buildSanitizedNotificationPayload,
  stripInternalFieldsFromNotification,
  assertNotificationSafeText,
} from "./domain";
export {
  ListMyNotificationsUseCase,
  MarkNotificationReadUseCase,
  markNotificationReadSchema,
} from "./application";
export type {
  NotificationItemDto,
  NotificationOutboxPort,
  NotificationQueryRepositoryPort,
} from "./application";
