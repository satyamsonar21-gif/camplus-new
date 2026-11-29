import { NextResponse, type NextRequest } from "next/server";
import { createCronWorkerContainer } from "@/shared/infrastructure/composition";
import {
  getCorrelationId,
  toErrorResponse,
  withSecurityHeaders,
} from "../../../_lib/route-utils";

/**
 * Triggered by Vercel Cron (GET with Authorization: Bearer <CRON_SECRET>)
 * or external trusted schedulers (POST). Timing-safe verified in createCronWorkerContainer.
 */
async function handleStorageCleanupCron(
  request: NextRequest
): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const workers = createCronWorkerContainer(request.headers);
    const summary = await workers.runExpiredAttachmentCleanup();
    return withSecurityHeaders(
      NextResponse.json(summary, { status: 200 }),
      correlationId
    );
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleStorageCleanupCron(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleStorageCleanupCron(request);
}
