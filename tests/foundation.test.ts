import { describe, it, expect } from "vitest";
import { CAMPUS_ROLES, ATTACHMENT_LIMITS } from "@/shared/types";
import {
  getPublicConfig,
  getEnvironmentPresence,
  assertProductionDatabaseConfig,
} from "@/shared/config/env";
import { IDENTITY_MODULE_INFO } from "@/modules/identity";
import { COMPLAINTS_MODULE_INFO } from "@/modules/complaints";
import { ASSIGNMENTS_MODULE_INFO } from "@/modules/assignments";
import { ESCALATIONS_MODULE_INFO } from "@/modules/escalations";
import { ATTACHMENTS_MODULE_INFO } from "@/modules/attachments";
import { NOTIFICATIONS_MODULE_INFO } from "@/modules/notifications";
import { ANALYTICS_MODULE_INFO } from "@/modules/analytics";
import { ADMINISTRATION_MODULE_INFO } from "@/modules/administration";

describe("Campus Plus — Phase 1 Foundation Baseline", () => {
  it("defines the five confirmed primary roles from PRD Section 5", () => {
    expect(CAMPUS_ROLES).toHaveLength(5);
    expect(CAMPUS_ROLES).toContain("Student");
    expect(CAMPUS_ROLES).toContain("Faculty");
    expect(CAMPUS_ROLES).toContain("HOD");
    expect(CAMPUS_ROLES).toContain("Director");
    expect(CAMPUS_ROLES).toContain("Institutional Management");
  });

  it("enforces attachment constraints from PRD Section 7 & TRD Section 9", () => {
    expect(ATTACHMENT_LIMITS.MAX_COUNT).toBe(3);
    expect(ATTACHMENT_LIMITS.MAX_SIZE_BYTES).toBe(5_242_880); // 5 MiB
    expect(ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES).toEqual([
      "image/jpeg",
      "image/png",
      "application/pdf",
    ]);
  });

  it("exports all eight TRD Section 2.2 modular boundaries with deferred status", () => {
    const modules = [
      IDENTITY_MODULE_INFO,
      COMPLAINTS_MODULE_INFO,
      ASSIGNMENTS_MODULE_INFO,
      ESCALATIONS_MODULE_INFO,
      ATTACHMENTS_MODULE_INFO,
      NOTIFICATIONS_MODULE_INFO,
      ANALYTICS_MODULE_INFO,
      ADMINISTRATION_MODULE_INFO,
    ];

    expect(modules).toHaveLength(8);
    for (const mod of modules) {
      expect(mod.status).toBe("deferred");
      expect(mod.phase).toBeDefined();
      expect(mod.description.length).toBeGreaterThan(0);
    }
  });

  it("provides safe public configuration defaults without crashing", () => {
    const publicConfig = getPublicConfig();
    expect(publicConfig.appUrl).toBeDefined();
    expect(publicConfig.appEnv).toBeDefined();
  });

  it("accurately detects placeholder environment variables without leaking secrets", () => {
    const presence = getEnvironmentPresence();
    expect(typeof presence.hasSupabaseUrlConfigured).toBe("boolean");
    expect(typeof presence.hasDatabaseUrlConfigured).toBe("boolean");
    expect(typeof presence.hasServiceRoleKeyConfigured).toBe("boolean");
    // Under placeholder or default environment, secrets are not configured
    expect(presence.hasDatabaseUrlConfigured).toBe(false);
  });
});

describe("Campus Plus — Phase 09B-1 Database Architecture & TC-09 Fail-Fast", () => {
  it("allows non-production environment without throwing database errors", () => {
    const result = assertProductionDatabaseConfig({
      NEXT_PUBLIC_APP_ENV: "development",
    });
    expect(result.valid).toBe(true);
    expect(result.isProduction).toBe(false);
  });

  it("enforces TC-09: fails fast when production lacks database configuration", () => {
    expect(() =>
      assertProductionDatabaseConfig({
        NEXT_PUBLIC_APP_ENV: "production",
        DATABASE_URL: "",
        NEXT_PUBLIC_SUPABASE_URL: "",
      })
    ).toThrow(/FATAL \[TC-09\]: Production database configuration is missing/);
  });

  it("enforces TC-09: rejects placeholder configuration in production", () => {
    expect(() =>
      assertProductionDatabaseConfig({
        NEXT_PUBLIC_APP_ENV: "production",
        DATABASE_URL: "postgresql://postgres.placeholder:[PASSWORD]@aws-0.pooler.supabase.com:6543/postgres",
        NEXT_PUBLIC_SUPABASE_URL: "https://placeholder-project-ref.supabase.co",
      })
    ).toThrow(/FATAL \[TC-09\]: Production database configuration is missing or contains placeholder values/);
  });

  it("enforces TC-09: strictly rejects ephemeral PGlite / in-memory database fallback in production", () => {
    expect(() =>
      assertProductionDatabaseConfig({
        NEXT_PUBLIC_APP_ENV: "production",
        DATABASE_URL: "pglite://memory",
      })
    ).toThrow(/FATAL \[TC-09\]: Ephemeral in-memory database fallback \(PGlite\) is strictly prohibited/);

    expect(() =>
      assertProductionDatabaseConfig({
        NEXT_PUBLIC_APP_ENV: "production",
        DATABASE_URL: "memory://ephemeral-db",
      })
    ).toThrow(/FATAL \[TC-09\]: Ephemeral in-memory database fallback \(PGlite\) is strictly prohibited/);
  });

  it("accepts valid production database configurations without disclosing secrets", () => {
    const result = assertProductionDatabaseConfig({
      NEXT_PUBLIC_APP_ENV: "production",
      DATABASE_URL: "postgresql://postgres.actualproject:secretpassword@aws-0-region.pooler.supabase.com:6543/postgres?pgbouncer=true",
    });
    expect(result.valid).toBe(true);
    expect(result.isProduction).toBe(true);
    expect(result.mode).toBe("raw_pg");
  });
});
