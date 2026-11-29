import { NextResponse, type NextRequest } from "next/server";
import {
  parseUuidParam,
  withAuthenticatedRoute,
} from "../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const rawDepartmentId = request.nextUrl.searchParams.get("departmentId");
    const departmentId = rawDepartmentId
      ? parseUuidParam(rawDepartmentId, "departmentId")
      : null;

    const handlers = await container.listAssignableHandlersUseCase.execute(
      actor,
      departmentId
    );
    return NextResponse.json({ handlers }, { status: 200 });
  });
}
