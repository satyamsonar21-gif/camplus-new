import { NextResponse, type NextRequest } from "next/server";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";
import { setOAuthStateCookie } from "@/app/api/auth/_lib/oauth-state";
import {
  getCorrelationId,
  withSecurityHeaders,
} from "../../../_lib/route-utils";

function buildOAuthUnavailableRedirect(
  request: NextRequest,
  correlationId: string,
  originOverride?: string
): NextResponse {
  const baseOrigin = originOverride || request.nextUrl.origin;
  const loginErrorUrl = new URL("/login", baseOrigin);
  loginErrorUrl.searchParams.set("error", "google_oauth_unavailable");
  return withSecurityHeaders(NextResponse.redirect(loginErrorUrl), correlationId);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  const oauthDisabledByConfig =
    process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === "false" ||
    (process.env.NODE_ENV !== "test" &&
      process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED !== "true");

  if (oauthDisabledByConfig) {
    return buildOAuthUnavailableRedirect(request, correlationId);
  }

  let canonicalOrigin: string | undefined;
  try {
    const nextParam = request.nextUrl.searchParams.get("next");
    const appState = crypto.randomUUID();
    const container = await createAuthCallbackContainer();
    canonicalOrigin = container.canonicalOrigin;
    const { url } = await container.initiateGoogleOAuthUseCase.execute({
      next: nextParam,
      canonicalOrigin: container.canonicalOrigin,
      appState,
    });

    const response = NextResponse.redirect(url);
    setOAuthStateCookie(
      response,
      appState,
      request.nextUrl.protocol === "https:"
    );
    return withSecurityHeaders(response, correlationId);
  } catch {
    return buildOAuthUnavailableRedirect(
      request,
      correlationId,
      canonicalOrigin
    );
  }
}
