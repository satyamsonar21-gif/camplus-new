import { NextResponse, type NextRequest } from "next/server";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";
import {
  getCorrelationId,
  toErrorResponse,
  withSecurityHeaders,
} from "../../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const container = await createAuthCallbackContainer();
    const departments = await container.listPublicDepartmentsUseCase.execute();

    return withSecurityHeaders(
      NextResponse.json({ departments }, { status: 200 }),
      correlationId
    );
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
