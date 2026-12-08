import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createAuthCallbackContainer } from "@/shared/infrastructure/composition";

function applySignoutHeaders(
  response: NextResponse,
  correlationId: string
): NextResponse {
  response.headers.set("Cache-Control", "no-store, private");
  response.headers.set("Clear-Site-Data", '"cache"');
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Correlation-Id", correlationId);
  return response;
}

async function expireSupabaseAuthCookies(
  request: NextRequest,
  response: NextResponse
): Promise<void> {
  const cookieNames = new Set<string>();
  for (const cookie of request.cookies.getAll()) {
    if (cookie.name.startsWith("sb-")) {
      cookieNames.add(cookie.name);
    }
  }

  try {
    const cookieStore = await cookies();
    for (const cookie of cookieStore.getAll()) {
      if (cookie.name.startsWith("sb-")) {
        cookieNames.add(cookie.name);
      }
    }
  } catch {
    // Request cookie store may be unavailable inside isolated unit tests
  }

  const isSecure =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";

  for (const name of cookieNames) {
    response.cookies.set(name, "", {
      path: "/",
      maxAge: 0,
      expires: new Date(0),
      sameSite: "lax",
      secure: isSecure,
    });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const correlationId =
    request.headers.get("x-correlation-id") ?? crypto.randomUUID();

  try {
    const container = await createAuthCallbackContainer();
    await container.signOutUseCase.execute();

    const response = NextResponse.json({ ok: true }, { status: 200 });
    await expireSupabaseAuthCookies(request, response);
    return applySignoutHeaders(response, correlationId);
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
    await expireSupabaseAuthCookies(request, response);
    return applySignoutHeaders(response, correlationId);
  }
}
