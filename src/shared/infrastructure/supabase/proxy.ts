/**
 * Campus Plus — Next.js 16 Proxy Session Refresher (@supabase/ssr)
 * Validates JWT signature via getClaims() and propagates CDN cache-control headers.
 */

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerConfig, type EnvLookup } from "../env";
import type { Database } from "./database.types";

export async function refreshSupabaseProxySession(
  request: NextRequest,
  env: EnvLookup = process.env
): Promise<NextResponse> {
  const { supabaseUrl, supabaseAnonKey } = getSupabaseServerConfig(env);

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
        if (headers) {
          for (const [key, value] of Object.entries(headers)) {
            supabaseResponse.headers.set(key, value);
          }
        }
      },
    },
  });

  await supabase.auth.getClaims();

  return supabaseResponse;
}
