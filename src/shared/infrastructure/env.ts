/**
 * Campus Plus — Fail-Fast Environment Configuration & Validation
 * Grounded in TRD Section 1, 4, 12, 16, TC-09, and ADR-001.
 *
 * Security Rules:
 * - Never log or include actual secret values, passwords, or keys in error messages.
 * - Production MUST fail fast when required Supabase/App configuration is missing or placeholder.
 * - Ephemeral PGlite / in-memory persistence fallbacks are strictly prohibited in production.
 * - Server-only secrets must never be accessed from browser contexts.
 */

import { z } from "zod";
import { ATTACHMENT_LIMITS } from "@/shared/domain";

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

export interface SupabaseServerConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface ServiceRoleConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
}

export interface StorageRuntimeConfig {
  bucketName: string;
  maxFileSizeBytes: number;
}

export interface ProductionRuntimeConfig {
  appUrl: string;
  appEnv: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  appSecret: string;
  storage: StorageRuntimeConfig;
}

export type EnvLookup = Record<string, string | undefined>;

const EPHEMERAL_PROTOCOLS = [
  "memory://",
  "pglite://",
  "idb://",
  "file://",
  "sqlite://",
  "sqlite:",
] as const;

const PLACEHOLDER_TOKENS = [
  "placeholder",
  "replace-with",
  "your-project-ref",
  "changeme",
  "example.supabase.co",
] as const;

function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (trimmed.length === 0) return true;
  const lower = trimmed.toLowerCase();
  return PLACEHOLDER_TOKENS.some((token) => lower.includes(token));
}

function containsEphemeralDbProtocol(value: string | undefined): boolean {
  if (!value) return false;
  const lower = value.trim().toLowerCase();
  return (
    EPHEMERAL_PROTOCOLS.some((proto) => lower.startsWith(proto)) ||
    lower.includes("pglite")
  );
}

export function isProductionEnvironment(env: EnvLookup = process.env): boolean {
  return (
    env.NEXT_PUBLIC_APP_ENV === "production" || env.NODE_ENV === "production"
  );
}

const httpsOrLocalUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (v) => v.startsWith("https://") || v.startsWith("http://"),
    "Must be an HTTP/HTTPS URL."
  );

const productionHttpsUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((v) => v.startsWith("https://"), "Must be an HTTPS URL in production.");

const maxFileSizeSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(ATTACHMENT_LIMITS.MAX_SIZE_BYTES);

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
 */
export function getEnvironmentPresence(
  env: EnvLookup = process.env
): EnvironmentStatusSummary {
  const isBrowser = typeof window !== "undefined";

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const isSupabaseConfigured = Boolean(
    supabaseUrl &&
      !isPlaceholderValue(supabaseUrl) &&
      supabaseUrl.startsWith("http")
  );

  const databaseUrl = !isBrowser ? env.DATABASE_URL : undefined;
  const isDatabaseConfigured = Boolean(
    databaseUrl &&
      !isPlaceholderValue(databaseUrl) &&
      databaseUrl.startsWith("postgresql://")
  );

  const serviceRoleKey = !isBrowser ? env.SUPABASE_SERVICE_ROLE_KEY : undefined;
  const isServiceRoleConfigured = Boolean(
    serviceRoleKey &&
      !isPlaceholderValue(serviceRoleKey) &&
      serviceRoleKey.length > 20
  );

  const config = getPublicConfig(env);

  return {
    appUrlConfigured: Boolean(config.appUrl),
    appEnv: config.appEnv,
    isProduction: isProductionEnvironment(env),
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
 */
export function assertProductionDatabaseConfig(
  env: EnvLookup = process.env
): DatabaseConfigValidation {
  const isProduction = isProductionEnvironment(env);

  if (!isProduction) {
    return {
      valid: true,
      isProduction: false,
    };
  }

  const databaseUrl = env.DATABASE_URL;
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;

  if (
    containsEphemeralDbProtocol(databaseUrl) ||
    containsEphemeralDbProtocol(supabaseUrl)
  ) {
    throw new Error(
      "FATAL [TC-09]: Ephemeral in-memory database fallback (PGlite) is strictly prohibited in production per TRD Section 12."
    );
  }

  const hasRawPg = Boolean(
    databaseUrl &&
      !isPlaceholderValue(databaseUrl) &&
      databaseUrl.startsWith("postgresql://")
  );

  const hasPostgrest = Boolean(
    supabaseUrl &&
      !isPlaceholderValue(supabaseUrl) &&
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

/**
 * Validates complete ADR-001 Option B runtime configuration for production.
 * Fails fast on missing/placeholder Supabase URL/keys, weak APP_SECRET, invalid storage limits,
 * or ephemeral persistence URIs across any TRD Section 4 variable.
 */
export function assertProductionRuntimeConfig(
  env: EnvLookup = process.env
): ProductionRuntimeConfig {
  assertProductionDatabaseConfig(env);

  const isProduction = isProductionEnvironment(env);
  const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseAnonKey =
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "";
  const appUrl = env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const appEnv = env.NEXT_PUBLIC_APP_ENV || env.NODE_ENV || "development";
  const appSecret = env.APP_SECRET || "";

  if (
    containsEphemeralDbProtocol(supabaseUrl) ||
    containsEphemeralDbProtocol(appUrl)
  ) {
    throw new Error(
      "FATAL [TC-09]: Ephemeral in-memory database fallback (PGlite) is strictly prohibited."
    );
  }

  if (isProduction) {
    if (
      isPlaceholderValue(supabaseUrl) ||
      !productionHttpsUrlSchema.safeParse(supabaseUrl).success
    ) {
      throw new Error(
        "FATAL [TC-09]: Production Supabase URL is missing, placeholder, or non-HTTPS."
      );
    }

    if (isPlaceholderValue(supabaseAnonKey) || supabaseAnonKey.trim().length < 20) {
      throw new Error(
        "FATAL [TRD-Sec4]: Production Supabase anon/publishable key is missing or placeholder."
      );
    }

    if (isPlaceholderValue(appSecret) || appSecret.trim().length < 32) {
      throw new Error(
        "FATAL [TRD-Sec4]: Production APP_SECRET must be at least 32 characters and non-placeholder."
      );
    }

    if (
      isPlaceholderValue(env.NEXT_PUBLIC_APP_URL) ||
      !productionHttpsUrlSchema.safeParse(appUrl).success
    ) {
      throw new Error(
        "FATAL [TRD-Sec4]: Production NEXT_PUBLIC_APP_URL must be an explicit HTTPS URL."
      );
    }
  } else {
    if (supabaseUrl && !httpsOrLocalUrlSchema.safeParse(supabaseUrl).success) {
      throw new Error(
        "CONFIG_ERROR: Configured Supabase URL is not a valid HTTP/HTTPS URL."
      );
    }
  }

  const storage = getStorageConfig(env);

  return {
    appUrl,
    appEnv,
    supabaseUrl,
    supabaseAnonKey,
    appSecret,
    storage,
  };
}

/**
 * Resolves SSR Supabase URL + anon/publishable key for request-scoped clients.
 * Fails fast in production if required variables are missing or placeholders.
 */
export function getSupabaseServerConfig(
  env: EnvLookup = process.env
): SupabaseServerConfig {
  if (typeof window !== "undefined") {
    throw new Error(
      "SECURITY [ADR-001]: Server Supabase configuration must not be resolved in a browser runtime."
    );
  }

  const isProduction = isProductionEnvironment(env);
  const supabaseUrl = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const supabaseAnonKey = (
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();

  if (containsEphemeralDbProtocol(supabaseUrl)) {
    throw new Error(
      "FATAL [TC-09]: Ephemeral in-memory database fallback (PGlite) is strictly prohibited."
    );
  }

  if (isProduction) {
    assertProductionDatabaseConfig(env);
    if (
      isPlaceholderValue(supabaseUrl) ||
      !productionHttpsUrlSchema.safeParse(supabaseUrl).success
    ) {
      throw new Error(
        "FATAL [ADR-001]: Production SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL is missing or invalid."
      );
    }
    if (isPlaceholderValue(supabaseAnonKey) || supabaseAnonKey.length < 20) {
      throw new Error(
        "FATAL [ADR-001]: Production SUPABASE_ANON_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY is missing or placeholder."
      );
    }
  } else {
    if (
      isPlaceholderValue(supabaseUrl) ||
      !httpsOrLocalUrlSchema.safeParse(supabaseUrl).success ||
      isPlaceholderValue(supabaseAnonKey)
    ) {
      throw new Error(
        "CONFIG_ERROR: Supabase URL and anon key must be configured before creating a server client."
      );
    }
  }

  return { supabaseUrl, supabaseAnonKey };
}

/**
 * Resolves privileged service-role credentials strictly for isolated server workers.
 */
export function getServiceRoleConfig(
  env: EnvLookup = process.env
): ServiceRoleConfig {
  if (typeof window !== "undefined" || typeof document !== "undefined") {
    throw new Error(
      "SECURITY [ADR-001]: SUPABASE_SERVICE_ROLE_KEY cannot be accessed in browser contexts."
    );
  }

  const isProduction = isProductionEnvironment(env);
  const supabaseUrl = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const anonKey = (
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();

  if (containsEphemeralDbProtocol(supabaseUrl)) {
    throw new Error(
      "FATAL [TC-09]: Ephemeral database protocol is prohibited for service-role clients."
    );
  }

  if (
    isPlaceholderValue(supabaseUrl) ||
    (isProduction
      ? !productionHttpsUrlSchema.safeParse(supabaseUrl).success
      : !httpsOrLocalUrlSchema.safeParse(supabaseUrl).success)
  ) {
    throw new Error(
      "CONFIG_ERROR [ADR-001]: Valid Supabase URL is required for service-role client."
    );
  }

  if (isPlaceholderValue(serviceRoleKey) || serviceRoleKey.length < 24) {
    throw new Error(
      "CONFIG_ERROR [ADR-001]: Valid SUPABASE_SERVICE_ROLE_KEY is missing or placeholder."
    );
  }

  if (anonKey && serviceRoleKey === anonKey) {
    throw new Error(
      "SECURITY [ADR-001]: SUPABASE_SERVICE_ROLE_KEY must not match the public anon key."
    );
  }

  return { supabaseUrl, serviceRoleKey };
}

/**
 * Validates cron worker secret configuration (TRD Sec 4).
 */
export function getCronConfig(env: EnvLookup = process.env): { cronSecret: string } {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY: CRON_SECRET cannot be read in a browser context.");
  }
  const cronSecret = (env.CRON_SECRET || "").trim();
  if (isPlaceholderValue(cronSecret) || cronSecret.length < 24) {
    throw new Error(
      "CONFIG_ERROR [TRD-Sec4]: CRON_SECRET is missing, placeholder, or shorter than 24 characters."
    );
  }
  return { cronSecret };
}

/**
 * Validates private attachment storage configuration (ADR-003, TRD Sec 4, BR-013).
 */
export function getStorageConfig(
  env: EnvLookup = process.env
): StorageRuntimeConfig {
  const isProduction = isProductionEnvironment(env);
  const rawBucket = (env.STORAGE_BUCKET_ATTACHMENTS || "").trim();
  const bucketName = rawBucket || (isProduction ? "" : "complaint-attachments");

  if (!bucketName || isPlaceholderValue(bucketName)) {
    throw new Error(
      "CONFIG_ERROR [ADR-003]: STORAGE_BUCKET_ATTACHMENTS must be explicitly configured."
    );
  }

  const rawMaxBytes = env.STORAGE_MAX_FILE_SIZE_BYTES;
  const parsedSize = maxFileSizeSchema.safeParse(
    rawMaxBytes === undefined || rawMaxBytes === ""
      ? ATTACHMENT_LIMITS.MAX_SIZE_BYTES
      : rawMaxBytes
  );

  if (!parsedSize.success) {
    throw new Error(
      `CONFIG_ERROR [ADR-003]: STORAGE_MAX_FILE_SIZE_BYTES must be an integer between 1 and ${ATTACHMENT_LIMITS.MAX_SIZE_BYTES}.`
    );
  }

  return {
    bucketName,
    maxFileSizeBytes: parsedSize.data,
  };
}
