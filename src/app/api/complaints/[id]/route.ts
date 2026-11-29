import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { COMPLAINT_STATUSES, type ComplaintStatus } from "@/shared/domain";
import {
  parseJsonBody,
  parseUuidParam,
  withAuthenticatedRoute,
} from "../../_lib/route-utils";

type RouteContext = { params: Promise<{ id: string }> };

const patchComplaintSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    toStatus: z
      .enum(
        COMPLAINT_STATUSES as unknown as [ComplaintStatus, ...ComplaintStatus[]]
      )
      .optional(),
    reason: z.string().trim().max(1000).nullable().optional(),
    resolutionSummary: z.string().trim().max(3000).nullable().optional(),
    internalNote: z.string().trim().max(3000).nullable().optional(),
    priority: z.string().trim().min(1).max(32).optional(),
    categoryId: z.string().uuid().optional(),
  })
  .strict();

export async function GET(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const { id } = await context.params;
    const complaintId = parseUuidParam(id, "complaintId");

    const detail = await container.getComplaintDetailUseCase.execute(
      actor,
      complaintId
    );
    return NextResponse.json(detail, { status: 200 });
  });
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const { id } = await context.params;
    const complaintId = parseUuidParam(id, "complaintId");
    const rawBody = await parseJsonBody(request);
    const body = patchComplaintSchema.parse(rawBody);

    let currentVersion = body.expectedVersion;
    let attributeResult: unknown = null;
    let transitionResult: unknown = null;

    if (body.priority !== undefined || body.categoryId !== undefined) {
      const updated = await container.updateComplaintAttributesUseCase.execute(
        actor,
        {
          complaintId,
          expectedVersion: currentVersion,
          priority: body.priority,
          categoryId: body.categoryId,
        }
      );
      attributeResult = updated;
      currentVersion = updated.version;
    }

    if (body.toStatus !== undefined) {
      transitionResult =
        await container.transitionComplaintStatusUseCase.execute(actor, {
          complaintId,
          toStatus: body.toStatus,
          expectedVersion: currentVersion,
          reason: body.reason ?? null,
          resolutionSummary: body.resolutionSummary ?? null,
          internalNote: body.internalNote ?? null,
        });
    }

    return NextResponse.json(
      transitionResult ?? attributeResult ?? { id: complaintId, version: currentVersion },
      { status: 200 }
    );
  });
}
