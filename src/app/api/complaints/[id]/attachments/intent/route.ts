import { NextResponse, type NextRequest } from "next/server";
import {
  parseJsonBody,
  parseUuidParam,
  withAuthenticatedRoute,
} from "../../../../_lib/route-utils";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const { id } = await context.params;
    const complaintId = parseUuidParam(id, "complaintId");
    const rawBody = await parseJsonBody(request);
    const payload =
      rawBody !== null && typeof rawBody === "object"
        ? { ...(rawBody as Record<string, unknown>), complaintId }
        : { complaintId };

    const intent = await container.createAttachmentUploadIntentUseCase.execute(
      actor,
      payload
    );
    return NextResponse.json(intent, { status: 201 });
  });
}
