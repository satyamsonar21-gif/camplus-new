import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { ApplicationError } from "@/shared/application";
import { DomainError } from "@/shared/domain";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";

function applyNoStoreHeaders(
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

export async function GET(request: NextRequest): Promise<NextResponse> {
  const correlationId =
    request.headers.get("x-correlation-id") ?? crypto.randomUUID();

  try {
    const oauthError = request.nextUrl.searchParams.get("error");
    if (oauthError) {
      throw new ApplicationError(
        "UNAUTHENTICATED",
        "Authentication provider rejected sign-in.",
        401
      );
    }

    const code = request.nextUrl.searchParams.get("code");
    const nextParam =
      request.nextUrl.searchParams.get("next") ??
      request.nextUrl.searchParams.get("redirect_to");
    const state = request.nextUrl.searchParams.get("state");
    const expectedState =
      request.cookies.get("campus_oauth_state")?.value ?? null;

    const container = await createAuthCallbackContainer();
    const { redirectPath } =
      await container.completeOAuthCallbackUseCase.execute({
        code,
        next: nextParam,
        state,
        expectedState,
        canonicalOrigin: container.canonicalOrigin,
      });

    const targetUrl = new URL(redirectPath, container.canonicalOrigin);
    const response = NextResponse.redirect(targetUrl);
    if (expectedState) {
      response.cookies.delete("campus_oauth_state");
    }
    return applyNoStoreHeaders(response, correlationId);
  } catch (error) {
    if (error instanceof DomainError) {
      const status =
        error.code === "FORBIDDEN"
          ? 403
          : error.code === "VALIDATION_ERROR"
            ? 400
            : 422;
      return applyNoStoreHeaders(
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
      return applyNoStoreHeaders(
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
    if (error instanceof ZodError) {
      return applyNoStoreHeaders(
        NextResponse.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Invalid OAuth callback parameters.",
              correlationId,
            },
          },
          { status: 400 }
        ),
        correlationId
      );
    }

    return applyNoStoreHeaders(
      NextResponse.json(
        {
          error: {
            code: "INTERNAL_ERROR",
            message: "Unable to complete authentication callback.",
            correlationId,
          },
        },
        { status: 500 }
      ),
      correlationId
    );
  }
}
