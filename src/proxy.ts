/**
 * Campus Plus — Next.js 16 Session Refresh Proxy
 * Refreshes @supabase/ssr auth cookies safely via getClaims() and enforces no-store headers on API routes.
 */

import { NextResponse, type NextRequest } from "next/server";
import {
  getEnvironmentPresence,
  isProductionEnvironment,
  refreshSupabaseProxySession,
} from "@/shared/infrastructure";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const isApiRoute = request.nextUrl.pathname.startsWith("/api/");
  const isProduction = isProductionEnvironment();
  const presence = getEnvironmentPresence();

  let response: NextResponse;

  if (isProduction || presence.hasSupabaseUrlConfigured) {
    response = await refreshSupabaseProxySession(request);
  } else {
    // Allow Phase 1 static landing page verification in non-production template mode
    response = NextResponse.next({ request });
  }

  if (isApiRoute) {
    response.headers.set("Cache-Control", "no-store, private");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
    response.headers.set("X-Content-Type-Options", "nosniff");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
