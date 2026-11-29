import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  parseJsonBody,
  parseUuidParam,
  withAuthenticatedRoute,
} from "../../../_lib/route-utils";

type RouteContext = { params: Promise<{ id: string }> };

const closeBodySchema = z.object({
  expectedVersion: z.number().int().positive(),
  reason: z.string().trim().max(1000).nullable().optional(),
});

export async function POST(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const { id } = await context.params;
    const complaintId = parseUuidParam(id, "complaintId");
    const rawBody = await parseJsonBody(request);
    const parsed = closeBodySchema.parse(rawBody);

    const result = await container.transitionComplaintStatusUseCase.execute(
      actor,
      {
        complaintId,
        toStatus: "Closed",
        expectedVersion: parsed.expectedVersion,
        reason: parsed.reason ?? null,
      }
    );
    return NextResponse.json(result, { status: 200 });
  });
}
