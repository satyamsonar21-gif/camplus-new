import { NextResponse, type NextRequest } from "next/server";
import {
  parsePaginationQuery,
  withAuthenticatedRoute,
} from "../../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const pagination = parsePaginationQuery(request);
    const logs = await container.inspectAdminAuditLogsUseCase.execute(
      actor,
      pagination
    );
    return NextResponse.json(logs, { status: 200 });
  });
}
