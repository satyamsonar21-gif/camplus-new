/**
 * Campus Plus — Sanitized PostgREST / PostgreSQL RPC Error Translator (TRD Sec 8 & 11)
 * Maps SQLSTATE codes and domain exceptions to ApplicationError without disclosing DB internals.
 */

import { ApplicationError } from "@/shared/application";

interface PostgrestLikeError {
  code?: string;
  message?: string;
}

export function mapSupabaseError(
  err: PostgrestLikeError,
  fallbackMessage = "Database operation failed."
): ApplicationError {
  const code = err.code ?? "";
  const msg = err.message ?? fallbackMessage;

  if (msg.includes("IMMUTABLE_CLOSED_COMPLAINT")) {
    return new ApplicationError(
      "CONFLICT",
      "Closed complaints are immutable and cannot be modified.",
      409
    );
  }
  if (msg.includes("CONFLICT_STALE_VERSION") || code === "40001") {
    return new ApplicationError(
      "CONFLICT",
      "The complaint was updated by another actor; refresh and retry.",
      409
    );
  }
  if (msg.includes("IDEMPOTENCY_CONFLICT") || code === "23505") {
    return new ApplicationError(
      "CONFLICT",
      "Idempotency or uniqueness conflict detected.",
      409
    );
  }
  if (msg.includes("UNAUTHENTICATED")) {
    return new ApplicationError("UNAUTHENTICATED", "Authentication is required.", 401);
  }
  if (
    code === "42501" ||
    msg.includes("FORBIDDEN") ||
    msg.includes("WORKFLOW_TRANSITION_NOT_PERMITTED") ||
    msg.includes("DISPUTE_WINDOW_EXPIRED")
  ) {
    return new ApplicationError(
      "FORBIDDEN",
      "You are not authorized to perform this operation.",
      403
    );
  }
  if (msg.includes("NOT_FOUND") || code === "PGRST116") {
    return new ApplicationError("NOT_FOUND", "Requested record was not found.", 404);
  }
  if (code === "23514" || code === "23503" || msg.includes("VALIDATION_ERROR")) {
    return new ApplicationError(
      "UNPROCESSABLE_ENTITY",
      "Input or workflow constraints were violated.",
      422
    );
  }
  if (msg.includes("CONFIGURATION_REQUIRED")) {
    return new ApplicationError(
      "INTERNAL_ERROR",
      "Required institutional policy configuration is not active.",
      500
    );
  }

  return new ApplicationError("INTERNAL_ERROR", fallbackMessage, 500);
}
