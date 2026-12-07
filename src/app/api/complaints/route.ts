import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApplicationError } from "@/shared/application";
import { COMPLAINT_STATUSES, type ComplaintStatus } from "@/shared/domain";
import {
  parseJsonBody,
  parsePaginationQuery,
  withAuthenticatedRoute,
} from "../_lib/route-utils";

const listQuerySchema = z.object({
  status: z
    .enum(
      COMPLAINT_STATUSES as unknown as [ComplaintStatus, ...ComplaintStatus[]]
    )
    .optional(),
  priority: z.string().trim().min(1).max(32).optional(),
  departmentId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
  scope: z.enum(["assigned", "inbox", "all"]).optional(),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const pagination = parsePaginationQuery(request);
    const sp = request.nextUrl.searchParams;
    const filters = listQuerySchema.parse({
      status: sp.get("status") ?? undefined,
      priority: sp.get("priority") ?? undefined,
      departmentId: sp.get("departmentId") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
      search: sp.get("search") ?? undefined,
      scope: sp.get("scope") ?? undefined,
    });

    const result = await container.listComplaintsUseCase.execute(
      actor,
      filters,
      pagination
    );
    return NextResponse.json(result, { status: 200 });
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Idempotency-Key header (8–128 characters) is required for complaint submission.",
        400
      );
    }

    const rawBody = await parseJsonBody(request);
    const payload =
      rawBody !== null && typeof rawBody === "object"
        ? { ...(rawBody as Record<string, unknown>), idempotencyKey }
        : { idempotencyKey };

    const created = await container.submitComplaintUseCase.execute(
      actor,
      payload
    );

    return NextResponse.json(created, {
      status: created.replayed ? 200 : 201,
    });
  });
}
