import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError } from "zod";
import { ApplicationError, type PaginationParams } from "@/shared/application";
import { DomainError } from "@/shared/domain";
import type { VerifiedIdentityContext } from "@/modules/identity";
import { createRequestContainer } from "@/shared/infrastructure/composition";

export type RequestContainer = Awaited<
  ReturnType<typeof createRequestContainer>
>;

const uuidSchema = z.string().uuid();

export function getCorrelationId(request: NextRequest): string {
  return request.headers.get("x-correlation-id")?.trim() || crypto.randomUUID();
}

export function withSecurityHeaders(
  response: NextResponse,
  correlationId: string
): NextResponse {
  response.headers.set("Cache-Control", "no-store, private");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Correlation-Id", correlationId);
  return response;
}

export function parseUuidParam(
  value: string | undefined,
  fieldLabel = "id"
): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      `Invalid ${fieldLabel} identifier format.`,
      400
    );
  }
  return parsed.data;
}

export async function parseJsonBody(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "Malformed JSON request body.",
      400
    );
  }
}

export function parsePaginationQuery(request: NextRequest): PaginationParams {
  const pageRaw = request.nextUrl.searchParams.get("page") ?? "1";
  const sizeRaw = request.nextUrl.searchParams.get("pageSize") ?? "20";
  const schema = z.object({
    page: z.coerce.number().int().min(1).max(10000),
    pageSize: z.coerce.number().int().min(1).max(100),
  });
  const parsed = schema.safeParse({ page: pageRaw, pageSize: sizeRaw });
  if (!parsed.success) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "Invalid pagination parameters.",
      400
    );
  }
  return parsed.data;
}

export function toErrorResponse(
  error: unknown,
  correlationId: string
): NextResponse {
  if (error instanceof ZodError) {
    return withSecurityHeaders(
      NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed.",
            issues: error.issues.map((i) => ({
              path: i.path.join("."),
              message: i.message,
            })),
            correlationId,
          },
        },
        { status: 422 }
      ),
      correlationId
    );
  }

  if (error instanceof DomainError) {
    const status =
      error.code === "FORBIDDEN"
        ? 403
        : error.code === "NOT_FOUND"
          ? 404
          : error.code === "CONFLICT" ||
              error.code === "IMMUTABLE_CLOSED_COMPLAINT" ||
              error.code === "INVALID_STATE_TRANSITION"
            ? 409
            : 422;

    return withSecurityHeaders(
      NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
            correlationId,
          },
        },
        { status }
      ),
      correlationId
    );
  }

  if (error instanceof ApplicationError) {
    return withSecurityHeaders(
      NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
            correlationId,
          },
        },
        { status: error.httpStatus }
      ),
      correlationId
    );
  }

  // Never disclose stack traces, database error strings, or secret config in 500 responses
  console.error(
    JSON.stringify({
      level: "error",
      correlationId,
      message: "Unhandled API error",
      errorName: error instanceof Error ? error.name : "UnknownError",
    })
  );

  return withSecurityHeaders(
    NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected internal error occurred.",
          correlationId,
        },
      },
      { status: 500 }
    ),
    correlationId
  );
}

export async function withAuthenticatedRoute(
  request: NextRequest,
  handler: (ctx: {
    readonly container: RequestContainer;
    readonly actor: VerifiedIdentityContext;
    readonly correlationId: string;
  }) => Promise<NextResponse>
): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const container = await createRequestContainer();
    const actor = await container.resolveCallerIdentity();
    const response = await handler({ container, actor, correlationId });
    return withSecurityHeaders(response, correlationId);
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
