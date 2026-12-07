import { ZodError } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import type { CampusRole } from "@/shared/domain";
import { resolvePostAuthenticationPath } from "@/modules/identity";
import { getRoleHomePath } from "@/presentation/formatting";
import { ApplicationError } from "@/shared/application";
import { DomainError } from "@/shared/domain";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";
import {
  clearOAuthStateCookie,
  OAUTH_STATE_COOKIE_NAME,
} from "@/app/api/auth/_lib/oauth-state";

function applyNoStoreHeaders(
  response: NextResponse,
  correlationId: string,
  secure: boolean
): NextResponse {
  clearOAuthStateCookie(response, secure);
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
    const appState = request.nextUrl.searchParams.get("app_state");
    const expectedAppState =
      request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value ?? null;

    const container = await createAuthCallbackContainer();
    const { redirectPath, outcome } =
      await container.completeOAuthCallbackUseCase.execute({
        code,
        next: nextParam,
        appState,
        expectedAppState,
        canonicalOrigin: container.canonicalOrigin,
      });

    const provisionedRole = (outcome.provisionedRole as CampusRole | null) ?? null;
    const roleHomePath =
      outcome.accountStatus === "active" && provisionedRole
        ? getRoleHomePath(provisionedRole)
        : "/pending-approval";

    const resolvedRedirectPath = resolvePostAuthenticationPath({
      accountStatus: outcome.accountStatus,
      provisionedRole,
      nextPath: redirectPath,
      canonicalOrigin: container.canonicalOrigin,
      roleHomePath,
    });

    const targetUrl = new URL(resolvedRedirectPath, container.canonicalOrigin);
    const response = NextResponse.redirect(targetUrl);
    if (outcome.accountStatus === "active") {
      response.cookies.set("cp_just_logged_in", "1", {
        path: "/",
        maxAge: 60,
        sameSite: "lax",
        httpOnly: false,
        secure: request.nextUrl.protocol === "https:",
      });
    }
    return applyNoStoreHeaders(
      response,
      correlationId,
      request.nextUrl.protocol === "https:"
    );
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
        correlationId,
        request.nextUrl.protocol === "https:"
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
        correlationId,
        request.nextUrl.protocol === "https:"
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
        correlationId,
        request.nextUrl.protocol === "https:"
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
      correlationId,
      request.nextUrl.protocol === "https:"
    );
  }
}
