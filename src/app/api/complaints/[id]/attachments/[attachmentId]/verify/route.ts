import { NextResponse, type NextRequest } from "next/server";
import {
  parseUuidParam,
  withAuthenticatedRoute,
} from "../../../../../_lib/route-utils";

type RouteContext = {
  params: Promise<{ id: string; attachmentId: string }>;
};

export async function POST(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const { id, attachmentId: rawAttachmentId } = await context.params;
    const complaintId = parseUuidParam(id, "complaintId");
    const attachmentId = parseUuidParam(rawAttachmentId, "attachmentId");

    const result =
      await container.verifyAndFinalizeAttachmentUseCase.execute(
        actor,
        attachmentId,
        complaintId
      );
    return NextResponse.json(result, { status: 200 });
  });
}
