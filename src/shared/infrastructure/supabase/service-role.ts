/**
 * Campus Plus — Strictly Isolated Privileged Service-Role Client (ADR-001)
 *
 * SECURITY INVARIANTS:
 * 1. Protected at compile time via `import "server-only"`.
 * 2. Protected at runtime via explicit browser context guards (`window` / `document`).
 * 3. NEVER used for user-facing complaint reads, queues, downloads, or analytics.
 * 4. Permitted ONLY in audited server-only workflows: cron SLA/outbox workers,
 *    controlled role/session sync, attachment magic-byte/orphan cleanup, and approved retention jobs.
 */

import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getServiceRoleConfig, type EnvLookup } from "../env";
import type { Database } from "./database.types";

export function createServiceRoleClient(env: EnvLookup = process.env) {
  if (typeof window !== "undefined" || typeof document !== "undefined") {
    throw new Error(
      "SECURITY [ADR-001]: createServiceRoleClient() is strictly prohibited in browser contexts."
    );
  }

  const { supabaseUrl, serviceRoleKey } = getServiceRoleConfig(env);

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
