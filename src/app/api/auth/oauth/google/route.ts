import { NextResponse, type NextRequest } from "next/server";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";
import {
  getCorrelationId,
  toErrorResponse,
  withSecurityHeaders,
} from "../../../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const nextParam = request.nextUrl.searchParams.get("next");
    const container = await createAuthCallbackContainer();
    const { url } = await container.initiateGoogleOAuthUseCase.execute({
      next: nextParam,
      canonicalOrigin: container.canonicalOrigin,
    });

    return withSecurityHeaders(NextResponse.redirect(url), correlationId);
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
