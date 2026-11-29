/**
 * Campus Plus — Environment Configuration Compatibility Barrel
 * Re-exports fail-fast validators from @/shared/infrastructure/env so existing Phase 1 imports stay valid.
 */

export {
  getPublicConfig,
  getEnvironmentPresence,
  assertProductionDatabaseConfig,
  assertProductionRuntimeConfig,
  getSupabaseServerConfig,
  getServiceRoleConfig,
  getCronConfig,
  getStorageConfig,
  isProductionEnvironment,
} from "@/shared/infrastructure/env";

export type {
  PublicAppConfig,
  EnvironmentStatusSummary,
  DatabaseConfigValidation,
  SupabaseServerConfig,
  ServiceRoleConfig,
  StorageRuntimeConfig,
  ProductionRuntimeConfig,
  EnvLookup,
} from "@/shared/infrastructure/env";
