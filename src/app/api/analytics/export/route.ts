import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withAuthenticatedRoute } from "../../_lib/route-utils";

const formatSchema = z.enum(["csv", "json"]).default("csv");

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const rawFormat = request.nextUrl.searchParams.get("format") ?? "csv";
    const format = formatSchema.parse(rawFormat);

    const exported = await container.exportScopedAnalyticsUseCase.execute(
      actor,
      format
    );

    return new NextResponse(exported.body, {
      status: 200,
      headers: {
        "Content-Type": exported.contentType,
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
      },
    });
  });
}
