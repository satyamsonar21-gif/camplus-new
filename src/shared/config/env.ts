/**
 * Campus Plus — Environment Configuration Helper
 * Grounded in TRD Section 4 (Environment and Configuration Requirements),
 * TRD Section 1 (Engineering Principles), and TRD Section 15 (TC-09)
 *
 * Rules:
 * - Placeholders and presence checks only; NEVER log or expose real secrets.
 * - Server-only secrets are guarded against accidental browser access.
 * - Production must fail fast when required infrastructure configuration is missing (no silent fallback).
 * - Ephemeral PGlite/in-memory database fallback is strictly prohibited in production.
 */

export interface PublicAppConfig {
  appUrl: string;
  appEnv: string;
}

export interface EnvironmentStatusSummary {
  appUrlConfigured: boolean;
  appEnv: string;
  isProduction: boolean;
  isBrowser: boolean;
  hasSupabaseUrlConfigured: boolean;
  hasDatabaseUrlConfigured: boolean;
  hasServiceRoleKeyConfigured: boolean;
}

export interface DatabaseConfigValidation {
  valid: boolean;
  isProduction: boolean;
  mode?: "raw_pg" | "postgrest";
  error?: string;
}

export type EnvLookup = Record<string, string | undefined>;

/**
 * Retrieves public, browser-safe application configuration.
 */
export function getPublicConfig(env: EnvLookup = process.env): PublicAppConfig {
  return {
    appUrl: env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    appEnv: env.NEXT_PUBLIC_APP_ENV || env.NODE_ENV || "development",
  };
}

/**
 * Safe summary of environment presence without disclosing secrets.
 * Returns boolean presence indicators only.
 */
export function getEnvironmentPresence(env: EnvLookup = process.env): EnvironmentStatusSummary {
  const isBrowser = typeof window !== "undefined";

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const isSupabaseConfigured = Boolean(
    supabaseUrl &&
    !supabaseUrl.includes("placeholder") &&
    supabaseUrl.startsWith("http")
  );

  const databaseUrl = !isBrowser ? env.DATABASE_URL : undefined;
  const isDatabaseConfigured = Boolean(
    databaseUrl &&
    !databaseUrl.includes("placeholder") &&
    databaseUrl.startsWith("postgresql://")
  );

  const serviceRoleKey = !isBrowser ? env.SUPABASE_SERVICE_ROLE_KEY : undefined;
  const isServiceRoleConfigured = Boolean(
    serviceRoleKey &&
    !serviceRoleKey.includes("placeholder") &&
    serviceRoleKey.length > 20
  );

  const config = getPublicConfig(env);

  return {
    appUrlConfigured: Boolean(config.appUrl),
    appEnv: config.appEnv,
    isProduction: config.appEnv === "production",
    isBrowser,
    hasSupabaseUrlConfigured: isSupabaseConfigured,
    hasDatabaseUrlConfigured: isDatabaseConfigured,
    hasServiceRoleKeyConfigured: isServiceRoleConfigured,
  };
}

/**
 * Enforces TRD Section 1, 12, and TC-09 fail-fast validation in production:
 * 1. Production must fail fast when required database configuration is missing.
 * 2. Ephemeral PGlite / in-memory database fallback is strictly prohibited.
 * 3. Never prints or leaks sensitive connection strings or passwords in error messages.
 *
 * @throws {Error} Sanitized error message if production constraints are violated.
 */
export function assertProductionDatabaseConfig(
  env: EnvLookup = process.env
): DatabaseConfigValidation {
  const isProduction =
    env.NEXT_PUBLIC_APP_ENV === "production" || env.NODE_ENV === "production";

  if (!isProduction) {
    return {
      valid: true,
      isProduction: false,
    };
  }

  const databaseUrl = env.DATABASE_URL;
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;

  // Check 1: Check for forbidden ephemeral/PGlite persistence in production (TRD Sec 12, TC-09)
  if (databaseUrl) {
    const lowerDbUrl = databaseUrl.toLowerCase();
    if (
      lowerDbUrl.startsWith("memory://") ||
      lowerDbUrl.startsWith("pglite://") ||
      lowerDbUrl.startsWith("idb://") ||
      lowerDbUrl.startsWith("file://") ||
      lowerDbUrl.includes("pglite")
    ) {
      throw new Error(
        "FATAL [TC-09]: Ephemeral in-memory database fallback (PGlite) is strictly prohibited in production per TRD Section 12."
      );
    }
  }

  // Check 2: Check for presence of real database configuration
  const hasRawPg = Boolean(
    databaseUrl &&
    !databaseUrl.includes("placeholder") &&
    databaseUrl.startsWith("postgresql://")
  );

  const hasPostgrest = Boolean(
    supabaseUrl &&
    !supabaseUrl.includes("placeholder") &&
    supabaseUrl.startsWith("https://")
  );

  if (!hasRawPg && !hasPostgrest) {
    throw new Error(
      "FATAL [TC-09]: Production database configuration is missing or contains placeholder values. Silent fallback is prohibited per TRD Section 1 & 16."
    );
  }

  return {
    valid: true,
    isProduction: true,
    mode: hasRawPg ? "raw_pg" : "postgrest",
  };
}
