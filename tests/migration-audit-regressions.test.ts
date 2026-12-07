import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, parsePlPgSQL } from "libpg-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/shared/infrastructure";

vi.mock("server-only", () => ({}));

const serviceRoleMockState = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock("@/shared/infrastructure/supabase/service-role", () => ({
  createServiceRoleClient: () => serviceRoleMockState.client,
}));

import { SupabaseAttachmentRepository } from "@/modules/attachments/infrastructure";
import { SupabaseAssignmentRepository } from "@/modules/assignments/infrastructure";
import {
  SupabaseIdentityRepository,
  SupabaseOAuthOnboardingAdapter,
} from "@/modules/identity/infrastructure";
import { SupabaseAdministrationRepository } from "@/modules/administration/infrastructure";

const ROOT = path.resolve(import.meta.dirname, "..");

function readMigration(filename: string): string {
  return fs.readFileSync(path.join(ROOT, "supabase", "migrations", filename), "utf8");
}

function extractFunctionBlock(sql: string, qualifiedName: string): string {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION ${qualifiedName}`);
  expect(start, `${qualifiedName} should exist`).toBeGreaterThanOrEqual(0);
  const end = sql.indexOf("$$;", start);
  expect(end, `${qualifiedName} should terminate with $$;`).toBeGreaterThan(start);
  return sql.slice(start, end + 3);
}

afterEach(() => {
  serviceRoleMockState.client = null;
  vi.restoreAllMocks();
});

describe("Migration Audit Remediations — SQL AST & Security Invariants", () => {
  it("parses all 13 migrations with libpg-query and contains zero destructive table/schema drops", async () => {
    const dir = path.join(ROOT, "supabase", "migrations");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    expect(files).toHaveLength(13);

    for (const file of files) {
      const sql = readMigration(file);
      const parsed = await parse(sql);
      expect(parsed.stmts?.length ?? 0, `${file} parsed empty`).toBeGreaterThan(0);

      for (const stmtWrapper of parsed.stmts ?? []) {
        const dropStmt = (stmtWrapper as { stmt?: { DropStmt?: { removeType?: string } } })
          .stmt?.DropStmt;
        if (dropStmt) {
          expect(["OBJECT_TRIGGER", "OBJECT_POLICY"]).toContain(dropStmt.removeType);
        }
        expect((stmtWrapper as { stmt?: { TruncateStmt?: unknown } }).stmt?.TruncateStmt).toBeUndefined();
      }

      if (sql.includes("LANGUAGE plpgsql")) {
        const blocks = sql
          .split(/(?=CREATE OR REPLACE FUNCTION)/g)
          .filter((b) => b.includes("LANGUAGE plpgsql"));
        for (const block of blocks) {
          const endIdx = block.indexOf("$$;");
          expect(endIdx).toBeGreaterThan(0);
          const plAst = await parsePlPgSQL(block.slice(0, endIdx + 3));
          expect(plAst).toBeDefined();
        }
      }
    }
  });

  it("Priority 0 #1: removes undeclared p_to_status from rpc_assign_complaint, rpc_forward_complaint, and rpc_submit_clarification", async () => {
    const sql000700 = readMigration("20261129000700_atomic_workflow_rpcs.sql");

    for (const fnName of [
      "public.rpc_assign_complaint",
      "public.rpc_forward_complaint",
      "public.rpc_submit_clarification",
    ]) {
      const fnBlock = extractFunctionBlock(sql000700, fnName);
      expect(fnBlock).not.toContain("p_to_status");
      const plAst = await parsePlPgSQL(fnBlock);
      expect(plAst).toBeDefined();
    }
  });

  it("Priority 0 #2: 000500 prefixes EVERY CREATE POLICY with DROP POLICY IF EXISTS and removes client UPDATE on complaint_attachments", async () => {
    const sql000500 = readMigration("20261129000500_rls_policies_and_private_storage.sql");
    const parsed = await parse(sql000500);
    const stmts = (parsed.stmts ?? []) as Array<{
      stmt?: {
        DropStmt?: {
          removeType?: string;
          missing_ok?: boolean;
          objects?: Array<{
            List?: { items?: Array<{ String?: { sval?: string } }> };
          }>;
        };
        CreatePolicyStmt?: {
          policy_name?: string;
          cmd_name?: string;
          table?: { schemaname?: string; relname?: string };
        };
      };
    }>;

    let policyCount = 0;
    for (let i = 0; i < stmts.length; i++) {
      const cp = stmts[i]?.stmt?.CreatePolicyStmt;
      if (!cp) continue;
      policyCount += 1;

      const prevDrop = i > 0 ? stmts[i - 1]?.stmt?.DropStmt : undefined;
      expect(
        prevDrop?.removeType,
        `CREATE POLICY "${cp.policy_name}" must be preceded by DROP POLICY IF EXISTS`
      ).toBe("OBJECT_POLICY");
      expect(prevDrop?.missing_ok).toBe(true);

      const dropParts =
        prevDrop?.objects?.[0]?.List?.items?.map((item) => item.String?.sval) ?? [];
      expect(dropParts).toEqual([
        cp.table?.schemaname,
        cp.table?.relname,
        cp.policy_name,
      ]);

      const table = cp.table;
      expect(table?.relname).toBeDefined();
      if (table?.schemaname === "public" && table?.relname === "complaint_attachments") {
        expect(cp.cmd_name).not.toBe("update");
        expect(cp.cmd_name).not.toBe("all");
      }
    }

    expect(policyCount).toBe(65);
    expect(sql000500).not.toContain("attachments_update_owner_pending");
    expect(sql000500).toContain("REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.complaint_attachments FROM authenticated;");
  });

  it("Priority 0 #3: adds private.is_active_handler_in_department and HOD handler visibility in role_assignments_select", () => {
    const sql000400 = readMigration("20261129000400_security_helpers_triggers_and_immutability.sql");
    const sql000500 = readMigration("20261129000500_rls_policies_and_private_storage.sql");
    const sql000700 = readMigration("20261129000700_atomic_workflow_rpcs.sql");

    const helperBlock = extractFunctionBlock(sql000400, "private.is_active_handler_in_department");
    expect(helperBlock).toContain("SECURITY DEFINER");
    expect(helperBlock).toContain("SET search_path = ''");
    expect(sql000400).toContain(
      "GRANT EXECUTE ON FUNCTION private.is_active_handler_in_department(uuid, uuid) TO authenticated;"
    );

    const assignRpc = extractFunctionBlock(sql000700, "public.rpc_assign_complaint");
    expect(assignRpc).toContain("private.is_active_handler_in_department(p_target_assignee_id, v_complaint.department_id)");

    expect(sql000500).toMatch(
      /CREATE POLICY "role_assignments_select"[\s\S]*?private\.has_department_role\('HOD', department_id\)/
    );
  });

  it("Priority 1 #4 & #5: enforces private.can_mutate_complaint, post-forward isolation, field guards, and REST lifecycle invariants", () => {
    const sql000400 = readMigration("20261129000400_security_helpers_triggers_and_immutability.sql");
    const sql000500 = readMigration("20261129000500_rls_policies_and_private_storage.sql");
    const sql000700 = readMigration("20261129000700_atomic_workflow_rpcs.sql");

    const canMutateBlock = extractFunctionBlock(sql000400, "private.can_mutate_complaint");
    expect(canMutateBlock).toContain("SECURITY DEFINER");
    expect(canMutateBlock).toContain("SET search_path = ''");
    expect(canMutateBlock).not.toContain("complaint_forwards");
    expect(canMutateBlock).toContain("private.has_department_role('HOD', c.department_id)");

    const lifecycleGuard = extractFunctionBlock(
      sql000400,
      "private.fn_enforce_complaint_lifecycle_invariants"
    );
    expect(lifecycleGuard).toContain("private.can_mutate_complaint(OLD.id)");
    expect(lifecycleGuard).toContain("v_policy.requires_resolution_summary");
    expect(lifecycleGuard).toContain("v_policy.dispute_window_hours");
    expect(lifecycleGuard).toContain("public.complaint_assignments");
    expect(lifecycleGuard).toContain("public.complaint_forwards");
    expect(lifecycleGuard).toContain("public.complaint_escalations");

    const profileGuard = extractFunctionBlock(sql000400, "private.fn_guard_profile_self_update");
    expect(profileGuard).toContain("NEW.created_at IS DISTINCT FROM OLD.created_at");

    expect(sql000500).toMatch(
      /CREATE POLICY "complaints_update_scoped_non_closed"[\s\S]*?private\.can_mutate_complaint\(id\)/
    );
    expect(sql000500).toMatch(
      /CREATE POLICY "complaints_insert_student"[\s\S]*?current_assignee_id IS NULL[\s\S]*?escalation_level = 0/
    );
    expect(sql000500).toMatch(
      /CREATE POLICY "forwards_insert_authorized"[\s\S]*?public\.workflow_transition_policies/
    );
    expect(sql000500).toMatch(
      /CREATE POLICY "escalations_update_authorized"[\s\S]*?private\.can_mutate_complaint\(complaint_id\)[\s\S]*?r\.code = 'HOD'/
    );

    const fieldGuard = extractFunctionBlock(sql000700, "private.fn_guard_complaint_field_mutations");
    for (const col of [
      "NEW.title",
      "NEW.description",
      "NEW.sensitivity_level",
      "NEW.recurrence_of_complaint_id",
      "NEW.sla_due_at",
      "NEW.version",
      "NEW.priority",
      "NEW.priority_source",
      "NEW.category_id",
      "NEW.department_id",
      "NEW.current_assignee_id",
      "NEW.escalation_level",
      "NEW.resolved_at",
      "NEW.resolved_by",
      "NEW.resolution_summary",
      "NEW.closed_by",
      "NEW.closed_at",
      "NEW.sla_paused_at",
      "NEW.sla_paused_total_seconds",
    ]) {
      expect(fieldGuard).toContain(col);
    }

    const fwdRpc = extractFunctionBlock(sql000700, "public.rpc_forward_complaint");
    expect(fwdRpc).toContain("private.can_mutate_complaint(p_complaint_id)");
    expect(fwdRpc).toContain("public.workflow_transition_policies");
  });

  it("Priority 1 #6 & Priority 2 #7/#8: locks clarification reply scope, provisioning checks, outbox retry index, default priority, and lowercase domains", () => {
    const sql000200 = readMigration("20261129000200_core_identity_and_reference_tables.sql");
    const sql000300 = readMigration("20261129000300_complaints_workflow_and_audit_tables.sql");
    const sql000700 = readMigration("20261129000700_atomic_workflow_rpcs.sql");

    expect(sql000200).toContain("idx_priority_policies_single_default");
    expect(sql000200).toContain("approved_identity_domains_lowercase_check");

    expect(sql000300).toContain("complaint_clarifications_note_visibility_check");
    expect(sql000300).toContain("WHERE delivery_status IN ('pending', 'failed')");

    const clarRpc = extractFunctionBlock(sql000700, "public.rpc_submit_clarification");
    expect(clarRpc).toContain("cc.complaint_id = p_complaint_id");

    const provRpc = extractFunctionBlock(sql000700, "public.rpc_provision_user_role");
    expect(provRpc).toContain("v_req.target_email");
    expect(provRpc).toContain("v_req.requested_role_id IS DISTINCT FROM v_role.id");
    expect(provRpc).toContain("ura.is_bootstrap_student = true");
  });

  it("000800 hardens authenticated ACLs via AST, splits role_provisioning policies idempotently, and revokes rls_auto_enable portably", async () => {
    const sql000800 = readMigration("20261205000800_harden_authenticated_acls_and_advisors.sql");
    const parsed = await parse(sql000800);

    type AstNode = {
      stmt?: {
        GrantStmt?: {
          is_grant?: boolean;
          targtype?: string;
          objtype?: string;
          objects?: Array<{
            RangeVar?: { schemaname?: string; relname?: string };
            String?: { sval?: string };
          }>;
          privileges?: Array<{ AccessPriv?: { priv_name?: string } }>;
          grantees?: Array<{ RoleSpec?: { roletype?: string; rolename?: string } }>;
        };
        DropStmt?: {
          removeType?: string;
          missing_ok?: boolean;
          objects?: Array<{
            List?: { items?: Array<{ String?: { sval?: string } }> };
          }>;
        };
        CreatePolicyStmt?: {
          policy_name?: string;
          cmd_name?: string;
          table?: { schemaname?: string; relname?: string };
        };
        DoStmt?: unknown;
      };
    };

    const stmts = (parsed.stmts ?? []) as AstNode[];
    expect(stmts.length).toBeGreaterThan(0);

    let revokedAllTablesForAuthenticated = false;
    let revokedAllSequencesForAuthenticated = false;
    let grantedIdempotencySeqUsage = false;
    let droppedOldWritePolicy = false;
    let doStmtCount = 0;
    const createdPolicies: Array<{ name: string; cmd: string }> = [];
    const grantedTablePrivs = new Map<string, Set<string>>();

    for (let i = 0; i < stmts.length; i++) {
      const s = stmts[i]?.stmt;
      if (!s) continue;

      if (s.DoStmt) {
        doStmtCount += 1;
      }

      if (s.DropStmt) {
        expect(s.DropStmt.removeType).toBe("OBJECT_POLICY");
        expect(s.DropStmt.missing_ok).toBe(true);
        const parts =
          s.DropStmt.objects?.[0]?.List?.items?.map((item) => item.String?.sval) ?? [];
        if (
          parts[0] === "public" &&
          parts[1] === "role_provisioning_requests" &&
          parts[2] === "role_provisioning_admin_write"
        ) {
          droppedOldWritePolicy = true;
        }
      }

      if (s.CreatePolicyStmt) {
        const cp = s.CreatePolicyStmt;
        const prevDrop = i > 0 ? stmts[i - 1]?.stmt?.DropStmt : undefined;
        expect(
          prevDrop?.removeType,
          `CREATE POLICY "${cp.policy_name}" must be immediately preceded by DROP POLICY IF EXISTS`
        ).toBe("OBJECT_POLICY");
        expect(prevDrop?.missing_ok).toBe(true);
        const dropParts =
          prevDrop?.objects?.[0]?.List?.items?.map((item) => item.String?.sval) ?? [];
        expect(dropParts).toEqual([
          cp.table?.schemaname,
          cp.table?.relname,
          cp.policy_name,
        ]);
        createdPolicies.push({
          name: cp.policy_name ?? "",
          cmd: cp.cmd_name ?? "",
        });
      }

      if (s.GrantStmt) {
        const gs = s.GrantStmt;
        const grantees = (gs.grantees ?? []).map((g) =>
          g.RoleSpec?.roletype === "ROLESPEC_PUBLIC"
            ? "PUBLIC"
            : g.RoleSpec?.rolename
        );

        if (
          !gs.is_grant &&
          gs.targtype === "ACL_TARGET_ALL_IN_SCHEMA" &&
          gs.objtype === "OBJECT_TABLE"
        ) {
          expect(grantees).toEqual(
            expect.arrayContaining(["PUBLIC", "anon", "authenticated"])
          );
          revokedAllTablesForAuthenticated = true;
        }

        if (
          !gs.is_grant &&
          gs.targtype === "ACL_TARGET_ALL_IN_SCHEMA" &&
          gs.objtype === "OBJECT_SEQUENCE"
        ) {
          expect(grantees).toEqual(
            expect.arrayContaining(["PUBLIC", "anon", "authenticated"])
          );
          revokedAllSequencesForAuthenticated = true;
        }

        if (gs.is_grant && gs.objtype === "OBJECT_SEQUENCE") {
          const seqNames = (gs.objects ?? []).map((o) => o.RangeVar?.relname);
          const privs = (gs.privileges ?? []).map((p) => p.AccessPriv?.priv_name);
          if (
            seqNames.includes("idempotency_keys_id_seq") &&
            privs.includes("usage") &&
            grantees.includes("authenticated")
          ) {
            grantedIdempotencySeqUsage = true;
          }
        }

        if (gs.is_grant && gs.objtype === "OBJECT_TABLE") {
          expect(grantees).toEqual(["authenticated"]);
          const privs = (gs.privileges ?? []).map((p) => p.AccessPriv?.priv_name ?? "");
          expect(privs).not.toContain("delete");
          expect(privs).not.toContain("truncate");
          expect(privs).not.toContain("all");
          for (const obj of gs.objects ?? []) {
            const rel = obj.RangeVar?.relname ?? "";
            const set = grantedTablePrivs.get(rel) ?? new Set<string>();
            for (const priv of privs) set.add(priv);
            grantedTablePrivs.set(rel, set);
          }
        }
      }
    }

    expect(revokedAllTablesForAuthenticated).toBe(true);
    expect(revokedAllSequencesForAuthenticated).toBe(true);
    expect(grantedIdempotencySeqUsage).toBe(true);
    expect(droppedOldWritePolicy).toBe(true);
    expect(doStmtCount).toBe(1);

    expect(createdPolicies).toEqual([
      { name: "role_provisioning_admin_insert", cmd: "insert" },
      { name: "role_provisioning_admin_update", cmd: "update" },
    ]);

    expect([...grantedTablePrivs.keys()].sort()).toHaveLength(27);
    expect([...(grantedTablePrivs.get("roles") ?? [])].sort()).toEqual(["select"]);
    expect([...(grantedTablePrivs.get("complaint_audit_history") ?? [])].sort()).toEqual(["select"]);
    expect([...(grantedTablePrivs.get("admin_audit_history") ?? [])].sort()).toEqual(["select"]);
    expect([...(grantedTablePrivs.get("complaint_attachments") ?? [])].sort()).toEqual([
      "insert",
      "select",
    ]);

    expect(sql000800).toContain("public.rls_auto_enable()");
    expect(sql000800).toContain(
      "REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated"
    );
  });

  it("000900 idempotently updates complaints_select_scoped for INSERT RETURNING with zero destructive DDL", async () => {
    const sql000900 = readMigration("20261205000900_fix_complaints_insert_returning_rls.sql");
    const parsed = await parse(sql000900);
    const stmts = parsed.stmts ?? [];
    expect(stmts).toHaveLength(2);

    const dropStmt = (
      stmts[0] as {
        stmt?: {
          DropStmt?: {
            removeType?: string;
            missing_ok?: boolean;
            objects?: Array<{
              List?: { items?: Array<{ String?: { sval?: string } }> };
            }>;
          };
        };
      }
    )?.stmt?.DropStmt;

    expect(dropStmt?.removeType).toBe("OBJECT_POLICY");
    expect(dropStmt?.missing_ok).toBe(true);
    const dropParts =
      dropStmt?.objects?.[0]?.List?.items?.map((item) => item.String?.sval) ?? [];
    expect(dropParts).toEqual(["public", "complaints", "complaints_select_scoped"]);

    const createPolicy = (
      stmts[1] as {
        stmt?: {
          CreatePolicyStmt?: {
            policy_name?: string;
            cmd_name?: string;
            table?: { schemaname?: string; relname?: string };
          };
        };
      }
    )?.stmt?.CreatePolicyStmt;

    expect(createPolicy?.policy_name).toBe("complaints_select_scoped");
    expect(createPolicy?.cmd_name).toBe("select");
    expect(createPolicy?.table?.schemaname).toBe("public");
    expect(createPolicy?.table?.relname).toBe("complaints");

    expect(sql000900).toContain("creator_id = (select auth.uid())");
    expect(sql000900).toContain("(select private.is_active_account())");
    expect(sql000900).toContain("(select private.can_read_complaint(id))");
  });
});

describe("Migration Audit Remediations — Infrastructure Adapter Regression Tests", () => {
  it("SupabaseAttachmentRepository updates verification status via service_role only, never user client", async () => {
    const userFromSpy = vi.fn(() => {
      throw new Error("Caller JWT client must never update complaint_attachments");
    });
    const userClient = { from: userFromSpy } as unknown as SupabaseClient<Database>;

    const eqPendingSpy = vi.fn(async () => ({ error: null }));
    const eqIdSpy = vi.fn(() => ({ eq: eqPendingSpy }));
    const updateSpy = vi.fn(() => ({ eq: eqIdSpy }));
    const adminFromSpy = vi.fn(() => ({ update: updateSpy }));
    serviceRoleMockState.client = { from: adminFromSpy };

    const repo = new SupabaseAttachmentRepository(userClient);
    await repo.markAttachmentVerified({
      attachmentId: "att-1",
      sniffedMimeType: "image/png",
      sha256Checksum: null,
    });
    await repo.markAttachmentRejected("att-2");

    expect(userFromSpy).not.toHaveBeenCalled();
    expect(adminFromSpy).toHaveBeenCalledTimes(2);
    expect(eqPendingSpy).toHaveBeenCalledWith("upload_status", "pending_verification");
  });

  it("SupabaseAssignmentRepository.findTargetHandlerProfile resolves assignable handler role over Student role", async () => {
    const client = {
      from: (table: string) => {
        if (table === "user_profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "handler-1",
                    account_status: "active",
                    primary_department_id: "dept-cse",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "user_role_assignments") {
          return {
            select: () => ({
              eq: () => ({
                is: () => ({
                  order: async () => ({
                    data: [
                      { role_id: "role-student", department_id: null },
                      { role_id: "role-faculty", department_id: "dept-cse" },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "roles") {
          return {
            select: () => ({
              in: async () => ({
                data: [
                  { id: "role-student", code: "Student" },
                  { id: "role-faculty", code: "Faculty" },
                ],
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as unknown as SupabaseClient<Database>;

    const repo = new SupabaseAssignmentRepository(client);
    const handler = await repo.findTargetHandlerProfile("handler-1");
    expect(handler).toEqual({
      userId: "handler-1",
      accountStatus: "active",
      role: "Faculty",
      departmentId: "dept-cse",
    });
  });

  it("SupabaseIdentityRepository resolves deterministic canonical role precedence over granted_at order", async () => {
    const client = {
      from: (table: string) => {
        if (table === "user_profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "user-1",
                    email: "user1@campus.edu",
                    full_name: "User One",
                    primary_department_id: null,
                    account_status: "active",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "user_role_assignments") {
          return {
            select: () => ({
              eq: () => ({
                is: () => ({
                  order: async () => ({
                    data: [
                      {
                        role_id: "r-stu",
                        department_id: null,
                        granted_at: "2026-12-01T10:00:00Z",
                      },
                      {
                        role_id: "r-hod",
                        department_id: "dept-cse",
                        granted_at: "2026-11-01T10:00:00Z",
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "roles") {
          return {
            select: () => ({
              in: async () => ({
                data: [
                  { id: "r-stu", code: "Student" },
                  { id: "r-hod", code: "HOD" },
                ],
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as unknown as SupabaseClient<Database>;

    const repo = new SupabaseIdentityRepository(client);
    const identity = await repo.findVerifiedIdentityByUserId("user-1");
    expect(identity?.role).toBe("HOD");
    expect(identity?.departmentId).toBe("dept-cse");
    expect(identity?.activeRoles).toEqual(["HOD", "Student"]);
  });

  it("SupabaseIdentityRepository resolves Director accounts whose department_id is null cleanly", async () => {
    const dirClient = {
      from: (table: string) => {
        if (table === "user_profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "dir-1",
                    email: "director@campus.edu",
                    full_name: "Dr. Director",
                    primary_department_id: null,
                    account_status: "active",
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "user_role_assignments") {
          return {
            select: () => ({
              eq: () => ({
                is: () => ({
                  order: async () => ({
                    data: [
                      {
                        role_id: "r-dir",
                        department_id: null,
                        granted_at: "2026-12-07T10:00:00Z",
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "roles") {
          return {
            select: () => ({
              in: async () => ({
                data: [{ id: "r-dir", code: "Director" }],
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as unknown as SupabaseClient<Database>;

    const dirRepo = new SupabaseIdentityRepository(dirClient);
    const dirIdentity = await dirRepo.findVerifiedIdentityByUserId("dir-1");
    expect(dirIdentity).toEqual({
      userId: "dir-1",
      email: "director@campus.edu",
      fullName: "Dr. Director",
      role: "Director",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Director"],
    });
  });

  it("SupabaseOAuthOnboardingAdapter queries approved_identity_domains with normalized lowercase domain", async () => {
    const eqDomainSpy = vi.fn(() => ({
      eq: () => ({
        maybeSingle: async () => ({ data: { auto_approve_role_id: "role-stu" }, error: null }),
      }),
    }));

    serviceRoleMockState.client = {
      from: (table: string) => {
        if (table === "user_profiles") {
          return {
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
            insert: async () => ({ error: null }),
            update: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        if (table === "role_provisioning_requests") {
          return {
            select: () => ({
              ilike: () => ({
                eq: () => ({
                  order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
                }),
              }),
            }),
          };
        }
        if (table === "approved_identity_domains") {
          return { select: () => ({ eq: eqDomainSpy }) };
        }
        if (table === "roles") {
          return {
            select: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: { id: "role-stu", code: "Student" }, error: null }) }),
            }),
          };
        }
        if (table === "user_role_assignments") {
          return { insert: async () => ({ error: null }) };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const adapter = new SupabaseOAuthOnboardingAdapter({} as SupabaseClient<Database>);
    const outcome = await adapter.ensureServerOnboardedProfile({
      id: "user-stu",
      email: "Student@CAMPUS.EDU",
      emailVerified: true,
      displayName: "Student",
    });

    expect(eqDomainSpy).toHaveBeenCalledWith("email_domain", "campus.edu");
    expect(outcome.provisionedRole).toBe("Student");
  });

  it("SupabaseAdministrationRepository.upsertPolicyConfiguration updates existing active rows instead of naive partial-index upserts", async () => {
    const operations: string[] = [];

    const client = {
      from: (table: string) => {
        if (table === "roles") {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({ data: { id: "role-hod" }, error: null }),
              }),
            }),
          };
        }
        if (table === "sla_policies") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  is: () => ({
                    maybeSingle: async () => {
                      operations.push("sla:lookup");
                      return { data: { id: "sla-existing-1" }, error: null };
                    },
                  }),
                }),
              }),
            }),
            update: () => ({
              eq: (_col: string, id: string) => ({
                select: () => ({
                  single: async () => {
                    operations.push(`sla:update:${id}`);
                    return { data: { id }, error: null };
                  },
                }),
              }),
            }),
            insert: () => {
              throw new Error("Should update matched active SLA row instead of inserting duplicate");
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as unknown as SupabaseClient<Database>;

    const repo = new SupabaseAdministrationRepository(client);
    const updated = await repo.upsertPolicyConfiguration("admin-1", {
      kind: "sla_policy",
      categoryId: null,
      priorityCode: "High",
      firstResponseMinutes: 60,
      resolutionTargetMinutes: 480,
      pauseOnStatuses: ["Awaiting information"],
      isActive: true,
    });

    expect(operations).toEqual(["sla:lookup", "sla:update:sla-existing-1"]);
    expect(updated).toEqual({ id: "sla-existing-1" });
  });

  it("001000 AST check: tightens private.can_mutate_complaint for Faculty and permits service_role in fn_guard_profile_self_update", async () => {
    const sql001000 = readMigration(
      "20261205001000_harden_faculty_mutation_and_service_role_profile_guard.sql"
    );
    const parsed = await parse(sql001000);
    expect(parsed.stmts?.length ?? 0).toBe(2);

    const canMutateBlock = extractFunctionBlock(
      sql001000,
      "private.can_mutate_complaint"
    );
    expect(canMutateBlock).toContain("SECURITY DEFINER");
    expect(canMutateBlock).toContain("SET search_path = ''");
    expect(canMutateBlock).toContain("c.current_assignee_id = (select auth.uid())");
    expect(canMutateBlock).not.toContain("has_department_role('Faculty'");

    const profileGuardBlock = extractFunctionBlock(
      sql001000,
      "private.fn_guard_profile_self_update"
    );
    expect(profileGuardBlock).toContain("SECURITY DEFINER");
    expect(profileGuardBlock).toContain("SET search_path = ''");
    expect(profileGuardBlock).toContain("request.jwt.claim.role");
    expect(profileGuardBlock).toContain("'service_role'");
    expect(profileGuardBlock).toContain("(select auth.uid()) IS NULL");
    const plAst = await parsePlPgSQL(profileGuardBlock);
    expect(plAst).toBeDefined();
  });

  it("SupabaseOAuthOnboardingAdapter resolves active role precedence for returning profiles", async () => {
    let profileStatus = "active";
    serviceRoleMockState.client = {
      from: (table: string) => {
        if (table === "user_profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: "user-ret", account_status: profileStatus },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "user_role_assignments") {
          return {
            select: () => ({
              eq: () => ({
                is: async () => ({
                  data: [{ role_id: "r-fac" }, { role_id: "r-hod" }],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "roles") {
          return {
            select: () => ({
              in: async () => ({
                data: [
                  { id: "r-fac", code: "Faculty" },
                  { id: "r-hod", code: "HOD" },
                ],
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const adapter = new SupabaseOAuthOnboardingAdapter({} as SupabaseClient<Database>);
    const activeOutcome = await adapter.ensureServerOnboardedProfile({
      id: "user-ret",
      email: "hod@campus.edu",
      emailVerified: true,
      displayName: "HOD",
    });
    expect(activeOutcome.accountStatus).toBe("active");
    expect(activeOutcome.provisionedRole).toBe("HOD");

    profileStatus = "pending_approval";
    const pendingOutcome = await adapter.ensureServerOnboardedProfile({
      id: "user-ret",
      email: "hod@campus.edu",
      emailVerified: true,
      displayName: "HOD",
    });
    expect(pendingOutcome.accountStatus).toBe("pending_approval");
    expect(pendingOutcome.provisionedRole).toBeNull();
  });

  it("SupabaseOAuthOnboardingAdapter.registerUserWithOnboarding activates approved Student domains and keeps Faculty pending with zero self-elevation", async () => {
    const insertedProfiles: Array<Record<string, unknown>> = [];
    const insertedRoles: Array<Record<string, unknown>> = [];
    const insertedProvRequests: Array<Record<string, unknown>> = [];
    let createdCounter = 0;

    serviceRoleMockState.client = {
      auth: {
        admin: {
          createUser: async ({ email }: { email: string }) => {
            createdCounter += 1;
            return {
              data: { user: { id: `auth-user-${createdCounter}`, email } },
              error: null,
            };
          },
          deleteUser: async () => ({ error: null }),
        },
      },
      from: (table: string) => {
        if (table === "departments") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: "dept-comp", is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "user_profiles") {
          return {
            select: () => ({
              ilike: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
            insert: async (row: Record<string, unknown>) => {
              insertedProfiles.push(row);
              return { error: null };
            },
          };
        }
        if (table === "roles") {
          return {
            select: async () => ({
              data: [
                { id: "role-stu", code: "Student" },
                { id: "role-fac", code: "Faculty" },
              ],
              error: null,
            }),
          };
        }
        if (table === "approved_identity_domains") {
          return {
            select: () => ({
              eq: (_col: string, domain: string) => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data:
                      domain === "rcpit.ac.in"
                        ? { auto_approve_role_id: "role-stu" }
                        : null,
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "user_role_assignments") {
          return {
            insert: async (row: Record<string, unknown>) => {
              insertedRoles.push(row);
              return { error: null };
            },
          };
        }
        if (table === "role_provisioning_requests") {
          return {
            select: () => ({
              ilike: () => ({
                eq: () => ({
                  eq: () => ({
                    order: () => ({
                      limit: () => ({
                        maybeSingle: async () => ({ data: null, error: null }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
            insert: (row: Record<string, unknown>) => {
              insertedProvRequests.push(row);
              return {
                select: () => ({
                  single: async () => ({ data: { id: "req-new-1" }, error: null }),
                }),
              };
            },
          };
        }
        if (table === "admin_audit_history") {
          return { insert: async () => ({ error: null }) };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const adapter = new SupabaseOAuthOnboardingAdapter({} as SupabaseClient<Database>);

    const activeStudent = await adapter.registerUserWithOnboarding({
      requestedRole: "Student",
      fullName: "Approved Student",
      institutionalCode: "STU-1",
      email: "student@rcpit.ac.in",
      departmentId: "dept-comp",
      courseProgram: "B.Tech COMP",
      academicYear: "Second Year",
      password: "Password123!",
    });
    expect(activeStudent.status).toBe("active");
    expect(insertedRoles).toHaveLength(1);
    expect(insertedRoles[0]?.role_id).toBe("role-stu");
    expect(insertedRoles[0]?.is_bootstrap_student).toBe(true);

    const pendingFaculty = await adapter.registerUserWithOnboarding({
      requestedRole: "Faculty",
      fullName: "Faculty Applicant",
      institutionalCode: "EMP-1",
      email: "prof@rcpit.ac.in",
      departmentId: "dept-comp",
      courseProgram: "Assistant Professor",
      academicYear: null,
      password: "Password123!",
    });
    expect(pendingFaculty.status).toBe("pending_approval");
    expect(pendingFaculty.roleStatus).toBe("pending_admin_approval");
    expect(insertedRoles).toHaveLength(1); // Still 1: ZERO Faculty self-grant
    expect(insertedProvRequests).toHaveLength(1);
    expect(insertedProvRequests[0]?.status).toBe("pending");
    expect(insertedProfiles[1]?.account_status).toBe("pending_approval");
  });

  it("001100 AST check: replaces unassigned v_priority_row record with scalar v_resolved_priority in SECURITY INVOKER rpc_submit_complaint", async () => {
    const sql001100 = readMigration(
      "20261205001100_fix_submit_complaint_null_priority.sql"
    );
    const parsed = await parse(sql001100);
    expect(parsed.stmts?.length ?? 0).toBe(3);

    const rpcBlock = extractFunctionBlock(
      sql001100,
      "public.rpc_submit_complaint"
    );
    expect(rpcBlock).toContain("SECURITY INVOKER");
    expect(rpcBlock).toContain("SET search_path = ''");
    expect(rpcBlock).toContain("v_resolved_priority text := NULL;");
    expect(rpcBlock).not.toContain("v_priority_row");

    const plAst = await parsePlPgSQL(rpcBlock);
    expect(plAst).toBeDefined();

    expect(sql001100).toContain(
      "REVOKE ALL ON FUNCTION public.rpc_submit_complaint(text, text, uuid, uuid, text, uuid, text, text) FROM PUBLIC, anon;"
    );
    expect(sql001100).toContain(
      "GRANT EXECUTE ON FUNCTION public.rpc_submit_complaint(text, text, uuid, uuid, text, uuid, text, text) TO authenticated;"
    );
  });
});
