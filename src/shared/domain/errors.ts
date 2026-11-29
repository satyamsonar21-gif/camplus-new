/**
 * Campus Plus — Pure Domain Error Primitives
 * Zero framework or persistence imports.
 */

export type DomainErrorCode =
  | "VALIDATION_ERROR"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "IMMUTABLE_CLOSED_COMPLAINT"
  | "INVALID_STATE_TRANSITION";

export class DomainError extends Error {
  public readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}
