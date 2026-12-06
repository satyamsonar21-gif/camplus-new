import { NextResponse, type NextRequest } from "next/server";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";
import {
  getCorrelationId,
  parseJsonBody,
  toErrorResponse,
  withSecurityHeaders,
} from "../../_lib/route-utils";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const body = (await parseJsonBody(request)) as { email?: unknown };
    const container = await createAuthCallbackContainer();
    const result = await container.requestPasswordResetUseCase.execute({
      email: body?.email,
      canonicalOrigin: container.canonicalOrigin,
    });

    return withSecurityHeaders(
      NextResponse.json({ message: result.message }, { status: 200 }),
      correlationId
    );
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
