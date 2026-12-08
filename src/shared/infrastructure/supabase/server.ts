/**
 * Campus Plus — Request-Scoped SSR Supabase Client (ADR-001 Option B)
 * Executes strictly with the caller's verified JWT via PostgREST + RLS.
 * Never uses SUPABASE_SERVICE_ROLE_KEY or raw PostgreSQL connections.
 */

import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabaseServerConfig, type EnvLookup } from "../env";
import type { Database } from "./database.types";

async function buildServerSupabaseClient(env: EnvLookup = process.env) {
  if (typeof window !== "undefined") {
    throw new Error(
      "SECURITY [ADR-001]: createServerSupabaseClient() must only run on the server."
    );
  }

  const { supabaseUrl, supabaseAnonKey } = getSupabaseServerConfig(env);
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate response headers/cookies directly;
          // proxy.ts refreshes expired sessions before render.
        }
      },
    },
  });
}

const getCachedDefaultSupabaseClient = cache(() =>
  buildServerSupabaseClient(process.env)
);

export async function createServerSupabaseClient(
  env: EnvLookup = process.env
) {
  if (env === process.env) {
    return getCachedDefaultSupabaseClient();
  }
  return buildServerSupabaseClient(env);
}

async function resolveVerifiedAuthUser(
  env: EnvLookup = process.env
): Promise<User | null> {
  const supabase = await createServerSupabaseClient(env);
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return null;
  }
  return data.user;
}

const getCachedDefaultVerifiedAuthUser = cache(() =>
  resolveVerifiedAuthUser(process.env)
);

/**
 * Verifies the user identity against Supabase Auth server once per HTTP request.
 * Never trusts unverified cookie session payloads alone.
 */
export async function getVerifiedAuthUser(
  env: EnvLookup = process.env
): Promise<User | null> {
  if (env === process.env) {
    return getCachedDefaultVerifiedAuthUser();
  }
  return resolveVerifiedAuthUser(env);
}
