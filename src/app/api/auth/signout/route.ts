import { NextResponse, type NextRequest } from "next/server";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const correlationId =
    request.headers.get("x-correlation-id") ?? crypto.randomUUID();

  try {
    const container = await createAuthCallbackContainer();
    await container.signOutUseCase.execute();

    const response = NextResponse.json({ ok: true }, { status: 200 });
    response.headers.set("Cache-Control", "no-store, private");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Correlation-Id", correlationId);
    return response;
  } catch {
    const response = NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Unable to complete sign-out.",
          correlationId,
        },
      },
      { status: 500 }
    );
    response.headers.set("Cache-Control", "no-store, private");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Correlation-Id", correlationId);
    return response;
  }
}
