/**
 * Campus Plus — Shared Application Contracts
 * Framework-independent orchestration contracts (TRD Section 2 & 8).
 */

export interface CorrelationContext {
  correlationId: string;
  requestedAtIso: string;
}

export interface PaginationParams {
  page: number;
  pageSize: number;
}

export interface PaginatedResult<T> {
  items: readonly T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export type ApplicationErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UNPROCESSABLE_ENTITY"
  | "INTERNAL_ERROR";

export class ApplicationError extends Error {
  public readonly code: ApplicationErrorCode;
  public readonly httpStatus: number;

  constructor(code: ApplicationErrorCode, message: string, httpStatus: number) {
    super(message);
    this.name = "ApplicationError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}
