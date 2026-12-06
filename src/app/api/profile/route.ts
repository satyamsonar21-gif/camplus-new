import { NextResponse, type NextRequest } from "next/server";
import {
  parseJsonBody,
  withAuthenticatedRoute,
} from "../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const profile = await container.getMyProfileUseCase.execute(actor);
    return NextResponse.json(profile, { status: 200 });
  });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const body = await parseJsonBody(request);
    const updated = await container.updateMyProfileUseCase.execute(actor, body);
    return NextResponse.json(updated, { status: 200 });
  });
}
