import { NextResponse, type NextRequest } from "next/server";
import {
  parseUuidParam,
  withAuthenticatedRoute,
} from "../../../_lib/route-utils";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const { id } = await context.params;
    const attachmentId = parseUuidParam(id, "attachmentId");

    const result = await container.generateSignedDownloadUrlUseCase.execute(
      actor,
      attachmentId
    );
    return NextResponse.json(result, { status: 200 });
  });
}
