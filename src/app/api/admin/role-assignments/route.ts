import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  parseJsonBody,
  withAuthenticatedRoute,
} from "../../_lib/route-utils";

const roleActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("provision"),
    data: z.unknown(),
  }),
  z.object({
    action: z.literal("grant_role"),
    data: z.unknown(),
  }),
  z.object({
    action: z.literal("approve_request"),
    data: z.unknown(),
  }),
  z.object({
    action: z.literal("update_status"),
    data: z.unknown(),
  }),
]);

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const directory =
      await container.manageRoleGovernanceUseCase.listDirectory(actor);
    return NextResponse.json(directory, { status: 200 });
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return withAuthenticatedRoute(request, async ({ container, actor }) => {
    const rawBody = await parseJsonBody(request);
    // Support explicit { action, data } or direct provision payload
    if (
      rawBody !== null &&
      typeof rawBody === "object" &&
      "action" in (rawBody as Record<string, unknown>)
    ) {
      const parsed = roleActionSchema.parse(rawBody);
      if (parsed.action === "approve_request") {
        const approved =
          await container.manageRoleGovernanceUseCase.approveRequest(
            actor,
            parsed.data
          );
        return NextResponse.json(approved, { status: 200 });
      }
      if (parsed.action === "update_status") {
        const updated =
          await container.manageRoleGovernanceUseCase.updateStatusOrRevoke(
            actor,
            parsed.data
          );
        return NextResponse.json(updated, { status: 200 });
      }
      const provisioned = await container.provisionUserRoleUseCase.execute(
        actor,
        parsed.data
      );
      return NextResponse.json(provisioned, { status: 201 });
    }

    const provisioned = await container.provisionUserRoleUseCase.execute(
      actor,
      rawBody
    );
    return NextResponse.json(provisioned, { status: 201 });
  });
}
