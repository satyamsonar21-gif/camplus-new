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

const PUBLIC_COOKIE_FREE_PATHS = new Set([
  "/",
  "/login",
  "/register",
  "/help",
  "/privacy",
  "/terms",
]);

function isPublicStatelessRoute(pathname: string): boolean {
  return (
    PUBLIC_COOKIE_FREE_PATHS.has(pathname) ||
    pathname.startsWith("/api/public/")
  );
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  if (typeof request.cookies?.getAll !== "function") {
    return false;
  }
  return request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"));
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const pathname = request.nextUrl.pathname;
  if (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml"
  ) {
    return NextResponse.next({ request });
  }
  const isApiRoute = pathname.startsWith("/api/");
  const isProduction = isProductionEnvironment();
  const presence = getEnvironmentPresence();

  let response: NextResponse;

  const shouldSkipSessionRefresh =
    isPublicStatelessRoute(pathname) && !hasSupabaseAuthCookie(request);

  if (
    !shouldSkipSessionRefresh &&
    (isProduction || presence.hasSupabaseUrlConfigured)
  ) {
    response = await refreshSupabaseProxySession(request);
  } else {
    // Allow static/public routes without session cookies (and Phase 1 template mode)
    // to skip redundant Supabase getClaims() network roundtrips.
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
    "/((?!_next/static|_next/image|_next/data|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2)$).*)",
  ],
};
