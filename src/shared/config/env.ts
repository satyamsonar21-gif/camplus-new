/**
 * Campus Plus — Environment Configuration Helper
 * Grounded in TRD Section 4 (Environment and Configuration Requirements)
 *
 * Rules:
 * - Placeholders and presence checks only; NEVER log or expose real secrets.
 * - Server-only secrets are guarded against accidental browser access.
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

/**
 * Retrieves public, browser-safe application configuration.
 */
export function getPublicConfig(): PublicAppConfig {
  return {
    appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    appEnv: process.env.NEXT_PUBLIC_APP_ENV || "development",
  };
}

/**
 * Safe summary of environment presence without disclosing secrets.
 * Returns boolean presence indicators only.
 */
export function getEnvironmentPresence(): EnvironmentStatusSummary {
  const isBrowser = typeof window !== "undefined";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const isSupabaseConfigured = Boolean(
    supabaseUrl &&
    !supabaseUrl.includes("placeholder") &&
    supabaseUrl.startsWith("http")
  );

  const databaseUrl = !isBrowser ? process.env.DATABASE_URL : undefined;
  const isDatabaseConfigured = Boolean(
    databaseUrl &&
    !databaseUrl.includes("placeholder") &&
    databaseUrl.startsWith("postgresql://")
  );

  const serviceRoleKey = !isBrowser ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined;
  const isServiceRoleConfigured = Boolean(
    serviceRoleKey &&
    !serviceRoleKey.includes("placeholder") &&
    serviceRoleKey.length > 20
  );

  const config = getPublicConfig();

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
