import { NextResponse, type NextRequest } from "next/server";
import { assertSafeInternalRedirect } from "@/modules/identity";
import { getRoleHomePath } from "@/presentation/formatting";
import type { CampusRole } from "@/shared/domain";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";
import {
  getCorrelationId,
  parseJsonBody,
  toErrorResponse,
  withSecurityHeaders,
} from "../../_lib/route-utils";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  try {
    const body = (await parseJsonBody(request)) as {
      email?: unknown;
      password?: unknown;
      next?: unknown;
    };
    const nextPath =
      typeof body?.next === "string" && body.next.trim().length > 0
        ? body.next
        : null;

    const container = await createAuthCallbackContainer();
    const { outcome } = await container.signInWithPasswordUseCase.execute({
      email: body?.email,
      password: body?.password,
    });

    const defaultHome =
      outcome.accountStatus === "active" && outcome.provisionedRole
        ? getRoleHomePath(outcome.provisionedRole as CampusRole)
        : "/pending-approval";

    const redirectPath =
      outcome.accountStatus !== "active"
        ? "/pending-approval"
        : assertSafeInternalRedirect(
            nextPath,
            container.canonicalOrigin,
            defaultHome
          );

    return withSecurityHeaders(
      NextResponse.json(
        {
          accountStatus: outcome.accountStatus,
          provisionedRole: outcome.provisionedRole,
          redirectPath,
        },
        { status: 200 }
      ),
      correlationId
    );
  } catch (error) {
    return toErrorResponse(error, correlationId);
  }
}
