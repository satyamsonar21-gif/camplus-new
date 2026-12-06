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
    const body = await parseJsonBody(request);
    const container = await createAuthCallbackContainer();
    const result = await container.registerAccountUseCase.execute(body);

    return withSecurityHeaders(
      NextResponse.json(
        {
          status: result.status,
          roleStatus: result.roleStatus,
          message: result.message,
        },
        { status: 201 }
      ),
      correlationId
    );
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
