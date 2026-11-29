import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  parseJsonBody,
  withAuthenticatedRoute,
} from "../../_lib/route-utils";

const referenceMutationSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("department"),
    data: z.unknown(),
  }),
  z.object({
    entity: z.literal("category"),
    data: z.unknown(),
  }),
  z.object({
    entity: z.literal("policy"),
    data: z.unknown(),
  }),
]);

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const snapshot = await container.manageReferenceDataUseCase.list(actor);
    return NextResponse.json(snapshot, { status: 200 });
  });
}

async function handleUpsert(
  request: NextRequest,
  successStatus: 200 | 201
): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const rawBody = await parseJsonBody(request);
    const parsed = referenceMutationSchema.parse(rawBody);

    switch (parsed.entity) {
      case "department": {
        const res = await container.manageDepartmentsUseCase.execute(
          actor,
          parsed.data
        );
        return NextResponse.json(res, { status: successStatus });
      }
      case "category": {
        const res = await container.manageCategoriesUseCase.execute(
          actor,
          parsed.data
        );
        return NextResponse.json(res, { status: successStatus });
      }
      case "policy": {
        const res = await container.manageReferenceDataUseCase.upsertPolicy(
          actor,
          parsed.data
        );
        return NextResponse.json(res, { status: successStatus });
      }
    }
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleUpsert(request, 201);
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  return handleUpsert(request, 200);
}
