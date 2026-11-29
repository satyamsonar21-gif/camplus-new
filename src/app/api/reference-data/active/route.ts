import { NextResponse, type NextRequest } from "next/server";
import { withAuthenticatedRoute } from "../../_lib/route-utils";

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const taxonomy =
      await container.listActiveReferenceTaxonomyUseCase.execute(actor);
    return NextResponse.json({ taxonomy }, { status: 200 });
  });
}
