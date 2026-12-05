import { NextResponse, type NextRequest } from "next/server";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";
import { setOAuthStateCookie } from "@/app/api/auth/_lib/oauth-state";
import {
  getCorrelationId,
  toErrorResponse,
  withSecurityHeaders,
} from "../../../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const nextParam = request.nextUrl.searchParams.get("next");
    const appState = crypto.randomUUID();
    const container = await createAuthCallbackContainer();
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
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
