import { NextResponse, type NextRequest } from "next/server";
import {
  parseJsonBody,
  parsePaginationQuery,
  withAuthenticatedRoute,
} from "../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const pagination = parsePaginationQuery(request);
    const result = await container.listMyNotificationsUseCase.execute(
      actor,
      pagination
    );
    return NextResponse.json(result, { status: 200 });
  });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const rawBody = await parseJsonBody(request);
    await container.markNotificationReadUseCase.execute(actor, rawBody);
    return NextResponse.json({ ok: true }, { status: 200 });
  });
}
