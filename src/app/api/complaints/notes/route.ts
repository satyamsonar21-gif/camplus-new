import { NextResponse, type NextRequest } from "next/server";
import { withAuthenticatedRoute } from "../../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const notes = await container.listHandlerNotesUseCase.execute(actor, search);
    return NextResponse.json({ items: notes }, { status: 200 });
  });
}
