import { NextResponse, type NextRequest } from "next/server";
import { createCronWorkerContainer } from "@/shared/infrastructure/composition";
import {
  getCorrelationId,
  toErrorResponse,
  withSecurityHeaders,
} from "../../../_lib/route-utils";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const workers = createCronWorkerContainer(request.headers);
    const summary = await workers.runAutomatedEscalationSweep();
    return withSecurityHeaders(
      NextResponse.json(summary, { status: 200 }),
      correlationId
    );
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
