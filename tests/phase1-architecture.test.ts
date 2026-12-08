import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { ESLint } from "eslint";
import { parse, parsePlPgSQL } from "libpg-query";

vi.mock("server-only", () => ({}));

import {
  assertProductionRuntimeConfig,
  getSupabaseServerConfig,
  getServiceRoleConfig,
  getCronConfig,
  getStorageConfig,
} from "@/shared/infrastructure/env";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
import {
  assertComplaintMutable,
  isPreClosureDisputeTransition,
  clearResolutionFieldsForDispute,
} from "@/modules/complaints";
import { assertNotSelfElevation } from "@/modules/administration";
import { detectMimeFromMagicBytes } from "@/modules/attachments";

const WORKSPACE_ROOT = path.resolve(import.meta.dirname, "..");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Phase 1 — Fail-Fast Environment & TC-09 Enforcement", () => {
  it("accepts the modern Supabase publishable key for server-side Auth clients", () => {
    const publishableKey = "sb_publishable_valid_key_value_over_20_chars";
    const config = getSupabaseServerConfig({
      NODE_ENV: "development",
      NEXT_PUBLIC_SUPABASE_URL: "https://xyzproject.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    });

    expect(config.supabaseAnonKey).toBe(publishableKey);
  });

  it("fails fast in production when Supabase URL, anon key, or APP_SECRET are missing or placeholder", () => {
    expect(() =>
      assertProductionRuntimeConfig({
        NODE_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
        APP_SECRET: "",
      })
    ).toThrow(/FATAL \[TC-09\]/);

    expect(() =>
      assertProductionRuntimeConfig({
        NODE_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://actual-project.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "placeholder-anon-key",
        APP_SECRET: "super-secret-value-at-least-32-characters-long",
        NEXT_PUBLIC_APP_URL: "https://campusplus.example.edu",
      })
    ).toThrow(/Production Supabase anon\/publishable key is missing or placeholder/);

    expect(() =>
      assertProductionRuntimeConfig({
        NODE_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://actual-project.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.real_key_payload",
        APP_SECRET: "short",
        NEXT_PUBLIC_APP_URL: "https://campusplus.example.edu",
      })
    ).toThrow(/Production APP_SECRET must be at least 32 characters/);
  });

  it("rejects ephemeral PGlite, memory, idb, file, and sqlite fallbacks in production without leaking secrets", () => {
    const secretUrl = "pglite://super-secret-local-token";
    expect(() =>
      assertProductionRuntimeConfig({
        NODE_ENV: "production",
        DATABASE_URL: secretUrl,
        NEXT_PUBLIC_SUPABASE_URL: "https://actual-project.supabase.co",
      })
    ).toThrow(/Ephemeral in-memory database fallback \(PGlite\) is strictly prohibited/);

    try {
      assertProductionRuntimeConfig({
        NODE_ENV: "production",
        DATABASE_URL: secretUrl,
      });
    } catch (err) {
      expect((err as Error).message).not.toContain("super-secret-local-token");
    }

    for (const badUrl of [
      "memory://ephemeral",
      "idb://campusplus",
      "file:///tmp/local.db",
      "sqlite://local.sqlite",
    ]) {
      expect(() =>
        getSupabaseServerConfig({
          NODE_ENV: "production",
          NEXT_PUBLIC_SUPABASE_URL: badUrl,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_key",
        })
      ).toThrow(/Ephemeral in-memory database fallback/);
    }
  });

  it("accepts complete valid production configuration and validates storage/cron bounds", () => {
    const cfg = assertProductionRuntimeConfig({
      NODE_ENV: "production",
      NEXT_PUBLIC_APP_ENV: "production",
      NEXT_PUBLIC_APP_URL: "https://grievances.rcpit.ac.in",
      NEXT_PUBLIC_SUPABASE_URL: "https://xyzproject.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_anon_key_payload",
      APP_SECRET: "a".repeat(48),
      STORAGE_BUCKET_ATTACHMENTS: "complaint-attachments",
      STORAGE_MAX_FILE_SIZE_BYTES: "5242880",
    });

    expect(cfg.storage.bucketName).toBe("complaint-attachments");
    expect(cfg.storage.maxFileSizeBytes).toBe(5_242_880);

    expect(() =>
      getStorageConfig({
        STORAGE_BUCKET_ATTACHMENTS: "complaint-attachments",
        STORAGE_MAX_FILE_SIZE_BYTES: "5242881",
      })
    ).toThrow(/STORAGE_MAX_FILE_SIZE_BYTES/);

    expect(() => getCronConfig({ CRON_SECRET: "placeholder-cron-secret" })).toThrow(
      /CRON_SECRET/
    );
  });
});

describe("Phase 1 — Service-Role Client Browser & Key Isolation (ADR-001)", () => {
  it("throws immediately if createServiceRoleClient is invoked in a browser-like context (window defined)", () => {
    vi.stubGlobal("window", {});
    expect(() =>
      createServiceRoleClient({
        SUPABASE_URL: "https://xyzproject.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service_role_secret_key_that_is_very_long_12345",
      })
    ).toThrow(/strictly prohibited in browser contexts/);
  });

  it("throws immediately if document is defined even without window", () => {
    vi.stubGlobal("document", {});
    expect(() =>
      getServiceRoleConfig({
        SUPABASE_URL: "https://xyzproject.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service_role_secret_key_that_is_very_long_12345",
      })
    ).toThrow(/cannot be accessed in browser contexts/);
  });

  it("rejects service role key if identical to anon key or placeholder", () => {
    expect(() =>
      getServiceRoleConfig({
        SUPABASE_URL: "https://xyzproject.supabase.co",
        SUPABASE_ANON_KEY: "identical_key_value_longer_than_24_chars",
        SUPABASE_SERVICE_ROLE_KEY: "identical_key_value_longer_than_24_chars",
      })
    ).toThrow(/must not match the public anon key/);

    expect(() =>
      getServiceRoleConfig({
        SUPABASE_URL: "https://xyzproject.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
          "identical_publishable_key_value_longer_than_24_chars",
        SUPABASE_SERVICE_ROLE_KEY:
          "identical_publishable_key_value_longer_than_24_chars",
      })
    ).toThrow(/must not match the public anon key/);
  });

  it("initializes isolated service-role client in valid server environment", () => {
    const client = createServiceRoleClient({
      SUPABASE_URL: "https://xyzproject.supabase.co",
      SUPABASE_ANON_KEY: "anon_key_value_longer_than_24_chars",
      SUPABASE_SERVICE_ROLE_KEY: "service_role_secret_key_that_is_very_long_12345",
    });
    expect(client).toBeDefined();
  });
});

describe("Phase 1 — ESLint 4-Layer & Acyclic DAG Boundary Enforcement", () => {
  const eslint = new ESLint({ cwd: WORKSPACE_ROOT });

  it("blocks React, Next.js, Zod, and Supabase imports inside domain layer", { timeout: 60000 }, async () => {
    const results = await eslint.lintText(
      `
      import React from "react";
      import { z } from "zod";
      import { createClient } from "@supabase/supabase-js";
      import { cookies } from "next/headers";
      export const x = [React, z, createClient, cookies];
      `,
      { filePath: path.join(WORKSPACE_ROOT, "src/modules/complaints/domain/violation.ts") }
    );
    const errors = results[0]?.messages.filter((m) => m.severity === 2) ?? [];
    expect(errors.length).toBeGreaterThanOrEqual(4);
    expect(errors.some((e) => e.ruleId === "no-restricted-imports")).toBe(true);
  });

  it("blocks circular DAG violation: administration importing notifications (Phase 0 Adj #1)", async () => {
    const results = await eslint.lintText(
      `
      import type { NotificationOutboxPort } from "@/modules/notifications";
      export type BadDep = NotificationOutboxPort;
      `,
      {
        filePath: path.join(
          WORKSPACE_ROOT,
          "src/modules/administration/application/bad-dag.ts"
        ),
      }
    );
    const errors = results[0]?.messages.filter((m) => m.severity === 2) ?? [];
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.ruleId === "boundaries/dependencies")).toBe(true);
  });

  it("blocks deep cross-module imports bypassing module barrel index.ts", async () => {
    const results = await eslint.lintText(
      `
      import type { VerifiedIdentity } from "@/modules/identity/domain";
      export type BadDeep = VerifiedIdentity;
      `,
      {
        filePath: path.join(
          WORKSPACE_ROOT,
          "src/modules/complaints/application/bad-deep.ts"
        ),
      }
    );
    const errors = results[0]?.messages.filter((m) => m.severity === 2) ?? [];
    expect(errors.length).toBeGreaterThan(0);
  });

  it("blocks service-role and infrastructure imports from presentation layer", async () => {
    const results = await eslint.lintText(
      `
      import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
      export const bad = createServiceRoleClient;
      `,
      {
        filePath: path.join(
          WORKSPACE_ROOT,
          "src/modules/complaints/presentation/bad-ui.tsx"
        ),
      }
    );
    const errors = results[0]?.messages.filter((m) => m.severity === 2) ?? [];
    expect(errors.length).toBeGreaterThan(0);
  });

  it("blocks raw pg drivers across src/ per ADR-001", async () => {
    const results = await eslint.lintText(
      `
      import { Pool } from "pg";
      export const badPool = Pool;
      `,
      {
        filePath: path.join(
          WORKSPACE_ROOT,
          "src/modules/identity/infrastructure/bad-pg.ts"
        ),
      }
    );
    const errors = results[0]?.messages.filter((m) => m.severity === 2) ?? [];
    expect(errors.some((e) => e.ruleId === "no-restricted-imports")).toBe(true);
  });
});

describe("Phase 1 — PostgreSQL Migration Syntax, Triggers & RLS Verification", () => {
  const migrationsDir = path.join(WORKSPACE_ROOT, "supabase", "migrations");
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  it("parses every migration file cleanly with real PostgreSQL 18 parser (DDL + PL/pgSQL)", async () => {
    expect(migrationFiles.length).toBeGreaterThanOrEqual(6);

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      const parsed = await parse(sql);
      expect(parsed.stmts?.length ?? 0, `${file} should parse statements`).toBeGreaterThan(0);

      // Also validate PL/pgSQL syntax when CREATE FUNCTION blocks exist
      if (sql.includes("LANGUAGE plpgsql")) {
        const blocks = sql
          .split(/(?=CREATE OR REPLACE FUNCTION)/g)
          .filter((b) => b.includes("LANGUAGE plpgsql"));
        expect(blocks.length).toBeGreaterThan(0);
        for (const block of blocks) {
          const endIdx = block.indexOf("$$;");
          expect(endIdx).toBeGreaterThan(0);
          const fullFnStmt = block.slice(0, endIdx + 3);
          const plParsed = await parsePlPgSQL(fullFnStmt);
          expect(plParsed, `${file} PL/pgSQL function should parse cleanly`).toBeDefined();
        }
      }
    }
  });

  it("enforces ENABLE + FORCE ROW LEVEL SECURITY on all 27 public tables", () => {
    const schemaSql =
      fs.readFileSync(
        path.join(migrationsDir, "20261129000200_core_identity_and_reference_tables.sql"),
        "utf8"
      ) +
      "\n" +
      fs.readFileSync(
        path.join(migrationsDir, "20261129000300_complaints_workflow_and_audit_tables.sql"),
        "utf8"
      );

    const rlsSql = fs.readFileSync(
      path.join(migrationsDir, "20261129000500_rls_policies_and_private_storage.sql"),
      "utf8"
    );

    const tableNames = [...schemaSql.matchAll(/CREATE TABLE IF NOT EXISTS public\.([a-z_]+)/g)].map(
      (m) => m[1]!
    );
    expect(tableNames).toHaveLength(27);

    for (const table of tableNames) {
      expect(rlsSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(rlsSql).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
    }
  });

  it("contains Closed immutability, dispute field clearing, audit tamper locks, and private bucket rules", () => {
    const triggerSql = fs.readFileSync(
      path.join(migrationsDir, "20261129000400_security_helpers_triggers_and_immutability.sql"),
      "utf8"
    );
    const rlsSql = fs.readFileSync(
      path.join(migrationsDir, "20261129000500_rls_policies_and_private_storage.sql"),
      "utf8"
    );
    const seedSql = fs.readFileSync(
      path.join(migrationsDir, "20261129000600_seed_canonical_roles.sql"),
      "utf8"
    );

    // Closed immutability + Phase 0 Adjustment #2
    expect(triggerSql).toContain("IMMUTABLE_CLOSED_COMPLAINT");
    expect(triggerSql).toContain("IMMUTABLE_CLOSED_COMPLAINT_CHILD");
    expect(triggerSql).toContain("NEW.resolved_at := NULL;");
    expect(triggerSql).toContain("NEW.resolved_by := NULL;");
    expect(triggerSql).toContain("NEW.resolution_summary := NULL;");

    // Audit tamper resistance
    expect(triggerSql).toContain("BEFORE UPDATE OR DELETE ON public.complaint_audit_history");
    expect(triggerSql).toContain("BEFORE TRUNCATE ON public.complaint_audit_history");
    expect(triggerSql).toContain("BEFORE UPDATE OR DELETE ON public.admin_audit_history");
    expect(triggerSql).toContain("BEFORE TRUNCATE ON public.admin_audit_history");

    // Private storage bucket & policy
    expect(rlsSql).toContain("'complaint-attachments'");
    expect(rlsSql).toContain("5242880");
    expect(rlsSql).toContain("AS RESTRICTIVE");
    expect(rlsSql).toContain("bucket_id <> 'complaint-attachments'");

    // Seed contains only canonical 5 roles (no hardcoded SLA/categories)
    expect(seedSql).toContain("'Student'");
    expect(seedSql).toContain("'Institutional Management'");
    expect(seedSql).not.toContain("sla_policies");
    expect(seedSql).not.toContain("complaint_categories");
  });
});

describe("Phase 1 — Domain Invariants (Immutability, Dispute Clearing, Magic Bytes, Anti-Self-Elevation)", () => {
  it("enforces Closed complaint immutability and dispute resolution clearing", () => {
    expect(() => assertComplaintMutable("Closed")).toThrow(/Closed complaints cannot be modified/);
    expect(() => assertComplaintMutable("In progress")).not.toThrow();

    expect(isPreClosureDisputeTransition("Resolved", "In progress")).toBe(true);
    expect(isPreClosureDisputeTransition("Resolved", "Under review")).toBe(true);
    expect(isPreClosureDisputeTransition("Closed", "In progress")).toBe(false);

    expect(clearResolutionFieldsForDispute()).toEqual({
      resolvedAt: null,
      resolvedBy: null,
      resolutionSummary: null,
    });
  });

  it("validates attachment magic bytes and rejects spoofed files", () => {
    expect(detectMimeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(
      detectMimeFromMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ).toBe("image/png");
    expect(
      detectMimeFromMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]))
    ).toBe("application/pdf");
    expect(
      detectMimeFromMagicBytes(new TextEncoder().encode("<script>alert(1)</script>"))
    ).toBeNull();
  });

  it("blocks self-elevation in administration domain", () => {
    expect(() => assertNotSelfElevation("user-1", "user-1", "HOD")).toThrow(/cannot grant or modify/);
    expect(() => assertNotSelfElevation("admin-1", "user-2", "HOD")).not.toThrow();
  });
});
