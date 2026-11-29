/**
 * Campus Plus — Shared Infrastructure Public Barrel
 * Intentionally does NOT re-export createServiceRoleClient to enforce explicit audited imports.
 */

export * from "./env";
export * from "./supabase/database.types";
export {
  createServerSupabaseClient,
  getVerifiedAuthUser,
} from "./supabase/server";
export { refreshSupabaseProxySession } from "./supabase/proxy";
export { mapSupabaseError } from "./supabase/error-mapper";
