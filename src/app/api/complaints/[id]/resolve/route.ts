import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  parseJsonBody,
  parseUuidParam,
  withAuthenticatedRoute,
} from "../../../_lib/route-utils";

type RouteContext = { params: Promise<{ id: string }> };

const resolveBodySchema = z.object({
  expectedVersion: z.number().int().positive(),
  resolutionSummary: z.string().trim().min(5).max(3000),
  internalNote: z.string().trim().max(3000).nullable().optional(),
});

export async function POST(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const { id } = await context.params;
    const complaintId = parseUuidParam(id, "complaintId");
    const rawBody = await parseJsonBody(request);
    const parsed = resolveBodySchema.parse(rawBody);

    const result = await container.transitionComplaintStatusUseCase.execute(
      actor,
      {
        complaintId,
        toStatus: "Resolved",
        expectedVersion: parsed.expectedVersion,
        resolutionSummary: parsed.resolutionSummary,
        internalNote: parsed.internalNote ?? null,
      }
    );
    return NextResponse.json(result, { status: 200 });
  });
}
