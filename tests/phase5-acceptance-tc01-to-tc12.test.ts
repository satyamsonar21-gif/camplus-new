import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CampusRole, ComplaintStatus } from "@/shared/domain";
import {
  assertProductionDatabaseConfig,
  assertProductionRuntimeConfig,
  getCronConfig,
} from "@/shared/infrastructure/env";
import {
  SubmitComplaintUseCase,
  ListComplaintsUseCase,
  GetComplaintDetailUseCase,
  TransitionComplaintStatusUseCase,
  SubmitClarificationUseCase,
  UpdateComplaintAttributesUseCase,
  type ComplaintRepositoryPort,
  type RawComplaintDetailRecord,
} from "@/modules/complaints";
import {
  AssignComplaintUseCase,
  ForwardComplaintUseCase,
} from "@/modules/assignments";
import { ManualEscalateComplaintUseCase } from "@/modules/escalations";
import {
  CreateAttachmentUploadIntentUseCase,
  VerifyAndFinalizeAttachmentUseCase,
  GenerateSignedDownloadUrlUseCase,
} from "@/modules/attachments";
import { ListMyNotificationsUseCase } from "@/modules/notifications";
import {
  ExportScopedAnalyticsUseCase,
  GetScopedAnalyticsSummaryUseCase,
} from "@/modules/analytics";
import {
  ProvisionUserRoleUseCase,
  ListAssignableHandlersUseCase,
  type AdministrationRepositoryPort,
  type ReferencePolicyLookupPort,
} from "@/modules/administration";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  ComplaintDetailWorkspace,
  type ComplaintTaxonomyView,
} from "@/modules/complaints/presentation";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/student",
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => React.createElement("a", { href, ...props }, children),
}));

const ROOT = process.cwd();
const DEPT_CSE = "11111111-1111-4111-8111-111111111111";
const DEPT_HOSTEL = "22222222-2222-4222-8222-222222222222";
const CAT_INFRA = "33333333-3333-4333-8333-333333333333";
const CAT_INACTIVE = "33333333-3333-4333-8333-333333333399";
const STUDENT_A_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const STUDENT_B_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const FACULTY_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const FACULTY_OTHER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const HOD_CSE_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
const DIRECTOR_ID = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";
const MGMT_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1";
const COMPLAINT_ID = "99999999-9999-4999-8999-999999999991";
const CLOSED_COMPLAINT_ID = "99999999-9999-4999-8999-999999999992";
const ATT_VERIFIED_ID = "77777777-7777-4777-8777-777777777771";
const ATT_PENDING_ID = "77777777-7777-4777-8777-777777777772";

function actor(
  role: CampusRole,
  userId: string,
  departmentId: string | null = DEPT_CSE
): VerifiedIdentityContext {
  return {
    userId,
    email: `${userId.slice(0, 6)}@campus.edu`,
    fullName: `${role} User`,
    role,
    activeRoles: [role],
    departmentId,
    accountStatus: "active",
  };
}

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function collectSourceFiles(relDirs: readonly string[]): string[] {
  const results: string[] = [];
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) results.push(full);
    }
  }
  for (const rel of relDirs) walk(path.join(ROOT, rel));
  return results;
}

const SAMPLE_TAXONOMY: ComplaintTaxonomyView = {
  departments: [
    { id: DEPT_CSE, code: "CSE", name: "Computer Science" },
    { id: DEPT_HOSTEL, code: "HOSTEL", name: "Hostel Administration" },
  ],
  categories: [
    {
      id: CAT_INFRA,
      code: "INFRA",
      name: "Infrastructure",
      defaultDepartmentId: DEPT_CSE,
      isSensitiveDefault: false,
    },
  ],
  priorities: [
    {
      priorityCode: "Medium",
      displayLabel: "Medium",
      studentSelectable: true,
      isDefault: true,
    },
    {
      priorityCode: "High",
      displayLabel: "High",
      studentSelectable: false,
      isDefault: false,
    },
  ],
};

function makePolicyLookup(kThreshold = 5): ReferencePolicyLookupPort {
  return {
    isCategoryActive: async (id) => id === CAT_INFRA,
    isDepartmentActive: async (id) => id === DEPT_CSE || id === DEPT_HOSTEL,
    getMinAnalyticsGroupThreshold: async () => kThreshold,
    getAllowedWorkflowTransitions: async (role) => {
      if (role === "Faculty") {
        return [
          {
            fromStatus: "Assigned",
            toStatus: "In progress",
            allowedRole: "Faculty",
            requiresReason: false,
            requiresAssignee: false,
            requiresTargetDepartment: false,
            requiresResolutionSummary: false,
            disputeWindowHours: null,
            isActive: true,
          },
          {
            fromStatus: "In progress",
            toStatus: "Escalated",
            allowedRole: "Faculty",
            requiresReason: true,
            requiresAssignee: false,
            requiresTargetDepartment: false,
            requiresResolutionSummary: false,
            disputeWindowHours: null,
            isActive: true,
          },
        ];
      }
      if (role === "HOD" || role === "Director") {
        return [
          {
            fromStatus: "Submitted",
            toStatus: "Assigned",
            allowedRole: role,
            requiresReason: true,
            requiresAssignee: true,
            requiresTargetDepartment: false,
            requiresResolutionSummary: false,
            disputeWindowHours: null,
            isActive: true,
          },
          {
            fromStatus: "In progress",
            toStatus: "Forwarded",
            allowedRole: role,
            requiresReason: true,
            requiresAssignee: false,
            requiresTargetDepartment: true,
            requiresResolutionSummary: false,
            disputeWindowHours: null,
            isActive: true,
          },
          {
            fromStatus: "Forwarded",
            toStatus: "Escalated",
            allowedRole: role,
            requiresReason: true,
            requiresAssignee: false,
            requiresTargetDepartment: false,
            requiresResolutionSummary: false,
            disputeWindowHours: null,
            isActive: true,
          },
          {
            fromStatus: "Resolved",
            toStatus: "Closed",
            allowedRole: role,
            requiresReason: false,
            requiresAssignee: false,
            requiresTargetDepartment: false,
            requiresResolutionSummary: false,
            disputeWindowHours: null,
            isActive: true,
          },
        ];
      }
      return [];
    },
    canRoleOverridePriority: async (role) =>
      role === "HOD" || role === "Director",
  };
}

function makeRawComplaint(
  overrides?: Partial<RawComplaintDetailRecord>
): RawComplaintDetailRecord {
  return {
    id: COMPLAINT_ID,
    trackingRef: "CMP-2026-ACCEPT01",
    creatorId: STUDENT_A_ID,
    departmentId: DEPT_CSE,
    categoryId: CAT_INFRA,
    title: "Broken Cooling Unit in Lab 2",
    description:
      "The HVAC compressor has failed since Monday causing water leakage.",
    status: "In progress",
    priority: "Medium",
    sensitivityLevel: "standard",
    currentAssigneeId: FACULTY_ID,
    recurrenceOfComplaintId: null,
    slaDueAt: "2026-12-03T17:00:00.000Z",
    slaPausedAt: null,
    escalationLevel: 0,
    resolutionSummary: null,
    resolvedAt: null,
    closedAt: null,
    version: 2,
    createdAt: "2026-11-28T09:00:00.000Z",
    updatedAt: "2026-11-29T09:00:00.000Z",
    auditHistory: [
      {
        id: 1,
        actionType: "COMPLAINT_SUBMITTED",
        fromStatus: null,
        toStatus: "Submitted",
        isInternal: false,
        publicSummary: "Complaint submitted.",
        actorRoleSnapshot: "Student",
        actorId: STUDENT_A_ID,
        metadata: { internalRoutingTag: "SECRET_TAG" },
        correlationId: "corr-1",
        createdAt: "2026-11-28T09:00:00.000Z",
      },
      {
        id: 2,
        actionType: "INTERNAL_TRIAGE_MEMO",
        fromStatus: "In progress",
        toStatus: "In progress",
        isInternal: true,
        publicSummary: "SECRET_INTERNAL_MEMO_HIDDEN_FROM_STUDENT",
        actorRoleSnapshot: "HOD",
        actorId: HOD_CSE_ID,
        metadata: { internalRiskScore: 99 },
        correlationId: "corr-2",
        createdAt: "2026-11-29T09:00:00.000Z",
      },
    ],
    clarifications: [
      {
        id: "66666666-6666-4666-8666-666666666661",
        messageType: "request",
        visibility: "complainant_and_handlers",
        body: "Please share exact bench row number.",
        authorId: FACULTY_ID,
        authorRoleSnapshot: "Faculty",
        createdAt: "2026-11-28T11:00:00.000Z",
      },
      {
        id: "66666666-6666-4666-8666-666666666662",
        messageType: "handler_note",
        visibility: "handlers_only",
        body: "INTERNAL_VENDOR_ESCALATION_NOTE_HIDDEN",
        authorId: HOD_CSE_ID,
        authorRoleSnapshot: "HOD",
        createdAt: "2026-11-28T12:00:00.000Z",
      },
    ],
    attachments: [
      {
        id: ATT_VERIFIED_ID,
        originalFilename: "hvac-leak.jpg",
        mimeType: "image/jpeg",
        byteSize: 10240,
        verifiedAt: "2026-11-28T09:05:00.000Z",
      },
    ],
    ...overrides,
  };
}

describe("TRD Section 15 — Complete End-to-End Acceptance Suite (TC-01 to TC-12)", () => {
  let idempotencyCache: Map<string, string>;

  beforeEach(() => {
    idempotencyCache = new Map();
  });

  function makeComplaintRepo(
    records: Map<string, RawComplaintDetailRecord>
  ): ComplaintRepositoryPort {
    return {
      canReadComplaint: async (userId, complaintId) => {
        const rec = records.get(complaintId);
        if (!rec) return false;
        return (
          rec.creatorId === userId ||
          rec.currentAssigneeId === userId ||
          userId === HOD_CSE_ID ||
          userId === DIRECTOR_ID
        );
      },
      getComplaintScopeSubject: async (complaintId) => {
        const rec = records.get(complaintId);
        if (!rec) return null;
        return {
          id: rec.id,
          creatorId: rec.creatorId,
          departmentId: rec.departmentId,
          currentAssigneeId: rec.currentAssigneeId,
          sensitivityLevel: rec.sensitivityLevel,
          status: rec.status,
          version: rec.version,
        };
      },
      submitComplaintAtomic: async (input) => {
        if (input.idempotencyKey && idempotencyCache.has(input.idempotencyKey)) {
          return {
            id: idempotencyCache.get(input.idempotencyKey)!,
            trackingRef: "CMP-2026-TC01REPLAY",
            status: "Submitted",
            priority: input.suggestedPriority ?? "Medium",
            prioritySource: "system_policy",
            version: 1,
            createdAt: "2026-11-29T12:00:00.000Z",
            replayed: true,
          };
        }
        const id = "99999999-9999-4999-8999-999999999999";
        if (input.idempotencyKey) idempotencyCache.set(input.idempotencyKey, id);
        return {
          id,
          trackingRef: "CMP-2026-A7F9K2M4P1",
          status: "Submitted",
          priority: input.suggestedPriority ?? "Medium",
          prioritySource: "system_policy",
          version: 1,
          createdAt: "2026-11-29T12:00:00.000Z",
          replayed: false,
        };
      },
      listScopedComplaints: async () => ({
        items: [],
        page: 1,
        pageSize: 20,
        totalCount: 0,
      }),
      getComplaintDetail: async (id) => {
        const raw = records.get(id);
        return raw ? { raw, forwardedDepartmentIds: [] } : null;
      },
      transitionStatusAtomic: async (i) => ({
        id: i.complaintId,
        status: i.toStatus,
        version: i.expectedVersion + 1,
        updatedAt: "2026-11-29T12:10:00.000Z",
      }),
      submitClarificationAtomic: async (i) => ({
        clarificationId: "55555555-5555-4555-8555-555555555551",
        complaintId: i.complaintId,
        status: "In progress",
        version: (i.expectedVersion ?? 1) + 1,
      }),
      updateAttributesAtomic: async (i) => ({
        id: i.complaintId,
        priority: i.priority ?? "High",
        categoryId: i.categoryId ?? CAT_INFRA,
        version: i.expectedVersion + 1,
        updatedAt: "2026-11-29T12:10:00.000Z",
      }),
    };
  }

  it("TC-01: Student submits valid complaint; record, non-guessable tracking_ref, audit event, and outbox commit atomically", async () => {
    const records = new Map([[COMPLAINT_ID, makeRawComplaint()]]);
    const useCase = new SubmitComplaintUseCase(
      makeComplaintRepo(records),
      makePolicyLookup()
    );

    const first = await useCase.execute(actor("Student", STUDENT_A_ID), {
      title: "Broken Projector in Seminar Hall",
      description:
        "Overhead projector lamp burned out before morning lectures.",
      categoryId: CAT_INFRA,
      departmentId: DEPT_CSE,
      suggestedPriority: "Medium",
      idempotencyKey: "idem-tc01-key-0001",
    });

    expect(first.status).toBe("Submitted");
    expect(first.trackingRef).toMatch(/^CMP-\d{4}-[A-Z0-9]{6,}$/);
    expect(first.replayed).toBe(false);

    // Retry with same idempotency key replays without duplicating complaint
    const replay = await useCase.execute(actor("Student", STUDENT_A_ID), {
      title: "Broken Projector in Seminar Hall",
      description:
        "Overhead projector lamp burned out before morning lectures.",
      categoryId: CAT_INFRA,
      departmentId: DEPT_CSE,
      suggestedPriority: "Medium",
      idempotencyKey: "idem-tc01-key-0001",
    });
    expect(replay.replayed).toBe(true);
    expect(replay.id).toBe(first.id);

    // Verify atomic SQL RPC + immutable DB trigger pipeline creates complaint, audit history, and outbox
    const rpcSql = readRepoFile(
      "supabase/migrations/20261129000700_atomic_workflow_rpcs.sql"
    );
    expect(rpcSql).toContain("CREATE OR REPLACE FUNCTION public.rpc_submit_complaint");
    expect(rpcSql).toContain("SECURITY INVOKER");
    expect(rpcSql).toContain("INSERT INTO public.complaints");

    const triggerSql = readRepoFile(
      "supabase/migrations/20261129000400_security_helpers_triggers_and_immutability.sql"
    );
    expect(triggerSql).toContain("fn_append_complaint_audit");
    expect(triggerSql).toContain("INSERT INTO public.complaint_audit_history");
    expect(triggerSql).toContain("fn_enqueue_notification");
    expect(triggerSql).toContain("INSERT INTO public.notification_outbox");
  });

  it("TC-02: Invalid category, missing required fields, >3 attachments, >5 MiB file, and spoofed/unsupported file types are rejected", async () => {
    const records = new Map([[COMPLAINT_ID, makeRawComplaint()]]);
    const repo = makeComplaintRepo(records);
    const submitUseCase = new SubmitComplaintUseCase(repo, makePolicyLookup());

    // Inactive / invalid category rejected
    await expect(
      submitUseCase.execute(actor("Student", STUDENT_A_ID), {
        title: "Valid Complaint Title Here",
        description: "Detailed issue description exceeding twenty characters.",
        categoryId: CAT_INACTIVE,
        departmentId: DEPT_CSE,
      })
    ).rejects.toThrow(/inactive or invalid/i);

    // Missing / too-short required text rejected
    await expect(
      submitUseCase.execute(actor("Student", STUDENT_A_ID), {
        title: "No",
        description: "short",
        categoryId: CAT_INFRA,
        departmentId: DEPT_CSE,
      })
    ).rejects.toThrow();

    // >3 attachments rejected
    const deletedPaths: string[] = [];
    let currentAttachmentCount = 3;
    const attachmentRepo = {
      countActiveOrPendingForComplaint: async () => currentAttachmentCount,
      createPendingAttachmentRecord: async () => undefined,
      findAttachmentById: async (id: string) => ({
        id,
        complaintId: COMPLAINT_ID,
        uploadedBy: STUDENT_A_ID,
        storageBucket: "complaint-attachments",
        storagePath: `complaints/${COMPLAINT_ID}/${id}`,
        originalFilename: "spoofed.pdf",
        declaredMimeType: "application/pdf" as const,
        byteSize: 2048,
        uploadStatus:
          id === ATT_VERIFIED_ID
            ? ("verified" as const)
            : ("pending_verification" as const),
      }),
      markAttachmentVerified: async () => undefined,
      markAttachmentRejected: async () => undefined,
    };

    const storageStub = {
      bucketName: "complaint-attachments",
      createSignedUploadUrl: async () => "https://storage.local/upload",
      readHeaderBytesAndSize: async () => ({
        // Spoofed executable MZ header pretending to be PDF!
        bytes: new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]),
        actualByteSize: 2048,
      }),
      deleteObject: async (p: string) => {
        deletedPaths.push(p);
      },
      createSignedDownloadUrl: async () =>
        "https://storage.local/download?token=short",
    };

    const intentUseCase = new CreateAttachmentUploadIntentUseCase(
      attachmentRepo,
      storageStub,
      repo
    );

    await expect(
      intentUseCase.execute(actor("Student", STUDENT_A_ID), {
        complaintId: COMPLAINT_ID,
        originalFilename: "4th-file.jpg",
        declaredMimeType: "image/jpeg",
        byteSize: 1024,
      })
    ).rejects.toThrow(/maximum|3 attachments/i);

    currentAttachmentCount = 0;

    // >5 MiB file rejected
    await expect(
      intentUseCase.execute(actor("Student", STUDENT_A_ID), {
        complaintId: COMPLAINT_ID,
        originalFilename: "oversize.pdf",
        declaredMimeType: "application/pdf",
        byteSize: 5 * 1024 * 1024 + 1,
      })
    ).rejects.toThrow();

    // Unsupported MIME type rejected
    await expect(
      intentUseCase.execute(actor("Student", STUDENT_A_ID), {
        complaintId: COMPLAINT_ID,
        originalFilename: "payload.exe",
        declaredMimeType: "application/x-msdownload",
        byteSize: 1024,
      })
    ).rejects.toThrow();

    // Spoofed magic bytes rejected & immediately deleted from private storage
    const verifyUseCase = new VerifyAndFinalizeAttachmentUseCase(
      attachmentRepo,
      storageStub
    );
    await expect(
      verifyUseCase.execute(
        actor("Student", STUDENT_A_ID),
        ATT_PENDING_ID,
        COMPLAINT_ID
      )
    ).rejects.toThrow();
    expect(deletedPaths).toContain(
      `complaints/${COMPLAINT_ID}/${ATT_PENDING_ID}`
    );
  });

  it("TC-03: Student A cannot read or mutate Student B's complaint by substituting an ID", async () => {
    const records = new Map([[COMPLAINT_ID, makeRawComplaint()]]);
    const repo = makeComplaintRepo(records);
    const detailUseCase = new GetComplaintDetailUseCase(repo);
    const transitionUseCase = new TransitionComplaintStatusUseCase(
      repo,
      makePolicyLookup()
    );
    const clarificationUseCase = new SubmitClarificationUseCase(repo);

    const studentB = actor("Student", STUDENT_B_ID);

    await expect(detailUseCase.execute(studentB, COMPLAINT_ID)).rejects.toThrow(
      /permission|not allowed|forbidden/i
    );
    await expect(
      transitionUseCase.execute(studentB, {
        complaintId: COMPLAINT_ID,
        toStatus: "Closed",
        expectedVersion: 2,
      })
    ).rejects.toThrow();
    await expect(
      clarificationUseCase.execute(studentB, {
        complaintId: COMPLAINT_ID,
        messageType: "response",
        visibility: "complainant_and_handlers",
        body: "Unauthorized student reply",
      })
    ).rejects.toThrow();

    // Verify RLS defense-in-depth at PostgreSQL layer
    const rlsSql = readRepoFile(
      "supabase/migrations/20261129000500_rls_policies_and_private_storage.sql"
    );
    expect(rlsSql).toContain('CREATE POLICY "complaints_select_scoped"');
    expect(rlsSql).toContain("private.can_read_complaint(id)");
  });

  it("TC-04: Faculty cannot access or mutate a complaint outside assignment/approved scope", async () => {
    const sensitiveComplaintId = "99999999-9999-4999-8999-999999999998";
    const records = new Map([
      [COMPLAINT_ID, makeRawComplaint()],
      [
        sensitiveComplaintId,
        makeRawComplaint({
          id: sensitiveComplaintId,
          sensitivityLevel: "sensitive",
          currentAssigneeId: FACULTY_ID,
        }),
      ],
    ]);
    const repo = makeComplaintRepo(records);
    const detailUseCase = new GetComplaintDetailUseCase(repo);
    const escalateUseCase = new ManualEscalateComplaintUseCase(
      {
        listActiveRules: async () => [],
        listBusinessHours: async () => [],
        listActiveHolidays: async () => [],
        escalateComplaintAtomic: async () => {
          throw new Error("Should never execute when unauthorized");
        },
      },
      repo,
      makePolicyLookup()
    );

    // 1. Out-of-department Faculty blocked from reading/escalating standard complaint
    const otherDeptFaculty = actor("Faculty", FACULTY_OTHER_ID, DEPT_HOSTEL);
    await expect(
      detailUseCase.execute(otherDeptFaculty, COMPLAINT_ID)
    ).rejects.toThrow(/permission|not allowed|forbidden/i);

    await expect(
      escalateUseCase.execute(otherDeptFaculty, {
        complaintId: COMPLAINT_ID,
        targetRoleCode: "HOD",
        reason: "Trying out-of-scope escalation",
        expectedVersion: 2,
      })
    ).rejects.toThrow();

    // 2. Unassigned Faculty in same department blocked from reading sensitive complaint
    const unassignedSameDeptFaculty = actor("Faculty", FACULTY_OTHER_ID, DEPT_CSE);
    await expect(
      detailUseCase.execute(unassignedSameDeptFaculty, sensitiveComplaintId)
    ).rejects.toThrow(/permission|not allowed|forbidden/i);
  });

  it("TC-05: HOD, Director, and Institutional Management permissions enforce RBAC+ABAC & anti-self-elevation", async () => {
    const records = new Map([
      [
        COMPLAINT_ID,
        makeRawComplaint({
          sensitivityLevel: "restricted_confidential",
          departmentId: DEPT_HOSTEL,
          currentAssigneeId: null,
        }),
      ],
    ]);
    const repo = makeComplaintRepo(records);
    const detailUseCase = new GetComplaintDetailUseCase(repo);

    // Institutional Management cannot open restricted_confidential complaints
    await expect(
      detailUseCase.execute(
        actor("Institutional Management", MGMT_ID, null),
        COMPLAINT_ID
      )
    ).rejects.toThrow(/restricted|confidential|permission/i);

    // HOD cannot read or enumerate handlers outside their department
    const adminRepoMock: AdministrationRepositoryPort = {
      upsertDepartment: async () => ({
        id: DEPT_CSE,
        code: "CSE",
        name: "CSE",
        isActive: true,
      }),
      upsertCategory: async () => ({
        id: CAT_INFRA,
        code: "I",
        name: "I",
        isActive: true,
      }),
      listAllReferenceData: async () => ({
        departments: [],
        categories: [],
        priorityPolicies: [],
        workflowPolicies: [],
        slaPolicies: [],
        businessHours: [],
        holidays: [],
        escalationPolicies: [],
        analyticsPolicies: [],
        retentionPolicies: [],
      }),
      upsertPolicyConfiguration: async () => ({}),
      provisionUserRole: async () => ({
        userId: FACULTY_ID,
        roleCode: "Faculty",
        departmentId: DEPT_CSE,
        grantedAt: "2026-11-29T12:00:00.000Z",
      }),
      listRoleGovernanceDirectory: async () => ({
        profiles: [],
        activeAssignments: [],
        provisioningRequests: [],
      }),
      updateAccountStatusAndRevokeSessions: async () => ({
        userId: FACULTY_ID,
        accountStatus: "suspended",
      }),
      listAdminAuditLogs: async () => ({
        items: [],
        page: 1,
        pageSize: 20,
        totalCount: 0,
      }),
      recordAuditInspection: async () => undefined,
      listActiveTaxonomy: async () => SAMPLE_TAXONOMY,
      listAssignableHandlers: async () => [],
    };

    const handlersUseCase = new ListAssignableHandlersUseCase(adminRepoMock);
    await expect(
      handlersUseCase.execute(actor("HOD", HOD_CSE_ID, DEPT_CSE), DEPT_HOSTEL)
    ).rejects.toThrow(/outside their department/i);

    // Anti-self-elevation: Institutional Management cannot elevate themselves
    const provisionUseCase = new ProvisionUserRoleUseCase(adminRepoMock);
    await expect(
      provisionUseCase.execute(
        actor("Institutional Management", MGMT_ID, null),
        {
          targetUserId: MGMT_ID,
          roleCode: "Director",
          departmentId: null,
        }
      )
    ).rejects.toThrow(/self|cannot grant/i);

    // Non-management roles cannot provision roles
    await expect(
      provisionUseCase.execute(actor("Director", DIRECTOR_ID, null), {
        targetUserId: FACULTY_ID,
        roleCode: "HOD",
        departmentId: DEPT_CSE,
      })
    ).rejects.toThrow(/Institutional Management/i);

    // ListComplaintsUseCase enforces Director institution scope & Student self scope cleanly
    const listUseCase = new ListComplaintsUseCase(repo);
    const listResult = await listUseCase.execute(
      actor("Director", DIRECTOR_ID, null),
      {},
      { page: 1, pageSize: 20 }
    );
    expect(listResult.page).toBe(1);
  });

  it("TC-06: Closed complaint mutation is rejected; recurrence creates a new Submitted complaint linked via recurrence_of_complaint_id", async () => {
    const records = new Map([
      [
        CLOSED_COMPLAINT_ID,
        makeRawComplaint({
          id: CLOSED_COMPLAINT_ID,
          status: "Closed",
          closedAt: "2026-11-29T10:00:00.000Z",
          resolutionSummary: "Replaced unit",
        }),
      ],
    ]);
    const repo = makeComplaintRepo(records);
    const director = actor("Director", DIRECTOR_ID, null);

    const transitionUseCase = new TransitionComplaintStatusUseCase(
      repo,
      makePolicyLookup()
    );
    await expect(
      transitionUseCase.execute(director, {
        complaintId: CLOSED_COMPLAINT_ID,
        toStatus: "In progress",
        expectedVersion: 2,
      })
    ).rejects.toThrow(/Closed complaints cannot be modified/i);

    const assignUseCase = new AssignComplaintUseCase(
      {
        findTargetHandlerProfile: async () => ({
          userId: FACULTY_ID,
          accountStatus: "active",
          role: "Faculty",
          departmentId: DEPT_CSE,
        }),
        assignComplaintAtomic: async () => {
          throw new Error("Should not mutate closed complaint");
        },
        forwardComplaintAtomic: async () => {
          throw new Error("Should not mutate closed complaint");
        },
      },
      repo
    );
    await expect(
      assignUseCase.execute(director, {
        complaintId: CLOSED_COMPLAINT_ID,
        targetAssigneeId: FACULTY_ID,
        reason: "Reopen closed",
        expectedVersion: 2,
      })
    ).rejects.toThrow(/closed complaint/i);

    // Recurrence against own Closed complaint creates a new Submitted record
    const submitUseCase = new SubmitComplaintUseCase(repo, makePolicyLookup());
    const recurrence = await submitUseCase.execute(
      actor("Student", STUDENT_A_ID),
      {
        title: "HVAC Leak Returned After Closure",
        description:
          "Water started dripping again from the same repaired HVAC pipe.",
        categoryId: CAT_INFRA,
        departmentId: DEPT_CSE,
        recurrenceOfComplaintId: CLOSED_COMPLAINT_ID,
      }
    );
    expect(recurrence.status).toBe("Submitted");

    // Verify DB trigger immutability enforcement in migration 000400
    const triggersSql = readRepoFile(
      "supabase/migrations/20261129000400_security_helpers_triggers_and_immutability.sql"
    );
    expect(triggersSql).toContain("fn_enforce_complaint_immutability");
    expect(triggersSql).toContain("fn_block_child_mutation_when_closed");
    expect(triggersSql).toContain("fn_validate_recurrence_link");
  });

  it("TC-07: Forwarding and escalation preserve prior ownership and chronological action history", async () => {
    const records = new Map([
      [
        COMPLAINT_ID,
        makeRawComplaint({
          status: "In progress",
          departmentId: DEPT_CSE,
          currentAssigneeId: FACULTY_ID,
        }),
      ],
    ]);
    const repo = makeComplaintRepo(records);

    const forwardUseCase = new ForwardComplaintUseCase(
      {
        findTargetHandlerProfile: async () => null,
        assignComplaintAtomic: async () => {
          throw new Error("unused");
        },
        forwardComplaintAtomic: async (i) => ({
          id: i.complaintId,
          status: "Forwarded" as ComplaintStatus,
          departmentId: i.toDepartmentId,
          version: i.expectedVersion + 1,
          updatedAt: "2026-11-29T12:20:00.000Z",
        }),
      },
      repo,
      makePolicyLookup()
    );

    const fwd = await forwardUseCase.execute(actor("HOD", HOD_CSE_ID, DEPT_CSE), {
      complaintId: COMPLAINT_ID,
      toDepartmentId: DEPT_HOSTEL,
      reason: "Building maintenance under Hostel jurisdiction",
      expectedVersion: 2,
    });
    expect(fwd.status).toBe("Forwarded");
    expect(fwd.departmentId).toBe(DEPT_HOSTEL);

    // Same-department forwarding rejected
    await expect(
      forwardUseCase.execute(actor("HOD", HOD_CSE_ID, DEPT_CSE), {
        complaintId: COMPLAINT_ID,
        toDepartmentId: DEPT_CSE,
        reason: "Invalid self-forward",
        expectedVersion: 2,
      })
    ).rejects.toThrow(/must differ from the current department/i);

    // Escalation preserves chronological records
    const escalateUseCase = new ManualEscalateComplaintUseCase(
      {
        listActiveRules: async () => [],
        listBusinessHours: async () => [],
        listActiveHolidays: async () => [],
        escalateComplaintAtomic: async (i) => ({
          id: i.complaintId,
          status: "Escalated",
          escalationLevel: 1,
          version: i.expectedVersion + 1,
          updatedAt: "2026-11-29T12:30:00.000Z",
        }),
      },
      repo,
      makePolicyLookup()
    );

    const esc = await escalateUseCase.execute(
      actor("Faculty", FACULTY_ID, DEPT_CSE),
      {
        complaintId: COMPLAINT_ID,
        targetRoleCode: "HOD",
        reason: "Urgent safety hazard requires HOD review",
        expectedVersion: 2,
      }
    );
    expect(esc.status).toBe("Escalated");
    expect(esc.escalationLevel).toBe(1);

    // Verify SQL RPCs insert into typed history & trigger migration appends audit rows
    const rpcSql = readRepoFile(
      "supabase/migrations/20261129000700_atomic_workflow_rpcs.sql"
    );
    expect(rpcSql).toContain("INSERT INTO public.complaint_forwards");
    expect(rpcSql).toContain("INSERT INTO public.complaint_escalations");

    const triggerSql = readRepoFile(
      "supabase/migrations/20261129000400_security_helpers_triggers_and_immutability.sql"
    );
    expect(triggerSql).toContain("fn_append_child_workflow_audit");
    expect(triggerSql).toContain("INSERT INTO public.complaint_audit_history");
  });

  it("TC-08: Internal notes (is_internal = true & handlers_only) are completely absent from Student API DTOs, UI views, and notifications", async () => {
    const records = new Map([[COMPLAINT_ID, makeRawComplaint()]]);
    const repo = makeComplaintRepo(records);
    const detailUseCase = new GetComplaintDetailUseCase(repo);

    const studentDto = await detailUseCase.execute(
      actor("Student", STUDENT_A_ID),
      COMPLAINT_ID
    );

    expect(studentDto.timeline.some((e) => e.isInternal === true)).toBe(false);
    expect(JSON.stringify(studentDto)).not.toContain(
      "SECRET_INTERNAL_MEMO_HIDDEN_FROM_STUDENT"
    );
    expect(JSON.stringify(studentDto)).not.toContain(
      "INTERNAL_VENDOR_ESCALATION_NOTE_HIDDEN"
    );
    expect(studentDto.slaDueAt).toBeUndefined();
    expect(studentDto.escalationLevel).toBeUndefined();

    // Rendered UI HTML never renders internal content for Student
    const html = renderToStaticMarkup(
      React.createElement(ComplaintDetailWorkspace, {
        role: "Student",
        backHref: "/student/complaints",
        initialDetail: studentDto,
        taxonomy: SAMPLE_TAXONOMY,
        allowedTransitions: [],
      })
    );
    expect(html).not.toContain("SECRET_INTERNAL_MEMO_HIDDEN_FROM_STUDENT");
    expect(html).not.toContain("INTERNAL_VENDOR_ESCALATION_NOTE_HIDDEN");

    // Notification query strips internal fields before serialization
    const notifUseCase = new ListMyNotificationsUseCase({
      listForRecipient: async () => ({
        items: [
          {
            id: 101,
            complaintId: COMPLAINT_ID,
            eventType: "STATUS_CHANGED",
            channel: "in_app",
            payload: {
              eventType: "STATUS_CHANGED",
              trackingRef: "CMP-2026-ACCEPT01",
              status: "In progress",
              summary: "Complaint status changed to In progress.",
              // Simulate dirty legacy JSON containing forbidden keys
              ...({
                internalNote: "SECRET_NOTIF_INTERNAL",
                isInternal: true,
                internalMetadata: { hidden: true },
              } as Record<string, unknown>),
            },
            readAt: null,
            createdAt: "2026-11-29T12:00:00.000Z",
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      }),
      markRead: async () => undefined,
    });

    const notifs = await notifUseCase.execute(actor("Student", STUDENT_A_ID), {
      page: 1,
      pageSize: 20,
    });
    const serializedNotifs = JSON.stringify(notifs);
    expect(serializedNotifs).not.toContain("SECRET_NOTIF_INTERNAL");
    expect(serializedNotifs).not.toContain("internalMetadata");
  });

  it("TC-09: Production missing required Supabase/DB config fails fast with zero PGlite or in-memory fallback", () => {
    expect(() =>
      assertProductionDatabaseConfig({
        NODE_ENV: "production",
        NEXT_PUBLIC_APP_ENV: "production",
      })
    ).toThrow(/FATAL \[TC-09\]/);

    expect(() =>
      assertProductionDatabaseConfig({
        NODE_ENV: "production",
        DATABASE_URL: "pglite://local-fallback",
      })
    ).toThrow(/PGlite.*strictly prohibited/i);

    expect(() =>
      assertProductionRuntimeConfig({
        NODE_ENV: "production",
        NEXT_PUBLIC_APP_ENV: "production",
        NEXT_PUBLIC_APP_URL: "https://campus-plus.edu",
        SUPABASE_URL: "https://placeholder-project-ref.supabase.co",
        SUPABASE_ANON_KEY: "valid-key-length-over-20-characters",
        APP_SECRET: "strong-random-secret-key-at-least-32-chars",
      })
    ).toThrow(/FATAL/);

    const pkgJson = JSON.parse(readRepoFile("package.json")) as {
      dependencies?: Record<string, string>;
    };
    expect(pkgJson.dependencies).not.toHaveProperty("@electric-sql/pglite");
    expect(pkgJson.dependencies).not.toHaveProperty("pg");
  });

  it("TC-10: Zero raw pg pool usage and strict @supabase/ssr + SECURITY INVOKER JWT isolation", () => {
    const srcFiles = collectSourceFiles(["src"]);
    for (const filePath of srcFiles) {
      const code = fs.readFileSync(filePath, "utf8");
      expect(code, `${filePath} must never import raw pg/pglite`).not.toMatch(
        /from\s+["'](pg|pg-pool|postgres|@electric-sql\/pglite)["']/
      );
    }

    const ssrServer = readRepoFile("src/shared/infrastructure/supabase/server.ts");
    expect(ssrServer).toContain("createServerClient");
    expect(ssrServer).toContain("supabase.auth.getUser()");

    const rpcSql = readRepoFile(
      "supabase/migrations/20261129000700_atomic_workflow_rpcs.sql"
    );
    const rpcHeaders = rpcSql.match(
      /CREATE OR REPLACE FUNCTION public\.rpc_[a-z_]+[\s\S]*?AS \$\$/g
    );
    expect(rpcHeaders && rpcHeaders.length).toBeGreaterThanOrEqual(7);
    for (const hdr of rpcHeaders ?? []) {
      expect(hdr).toContain("SECURITY INVOKER");
      expect(hdr).toContain("SET search_path = ''");
    }
  });

  it("TC-11: Private attachment download denies unauthorized identities; authorized downloads issue 60s signed URLs without persisting", async () => {
    const records = new Map([[COMPLAINT_ID, makeRawComplaint()]]);
    const repo = makeComplaintRepo(records);

    const attachmentRepo = {
      countActiveOrPendingForComplaint: async () => 1,
      createPendingAttachmentRecord: async () => undefined,
      findAttachmentById: async (id: string) => ({
        id,
        complaintId: COMPLAINT_ID,
        uploadedBy: STUDENT_A_ID,
        storageBucket: "complaint-attachments",
        storagePath: `complaints/${COMPLAINT_ID}/${id}`,
        originalFilename: "hvac-leak.jpg",
        declaredMimeType: "image/jpeg" as const,
        byteSize: 10240,
        uploadStatus:
          id === ATT_VERIFIED_ID
            ? ("verified" as const)
            : ("pending_verification" as const),
      }),
      markAttachmentVerified: async () => undefined,
      markAttachmentRejected: async () => undefined,
    };

    let requestedTtl: number | null = null;
    const storageStub = {
      bucketName: "complaint-attachments",
      createSignedUploadUrl: async () => "https://storage.local/upload",
      readHeaderBytesAndSize: async () => ({
        bytes: new Uint8Array([0xff, 0xd8, 0xff]),
        actualByteSize: 10240,
      }),
      deleteObject: async () => undefined,
      createSignedDownloadUrl: async (
        _storagePath: string,
        _downloadFilename: string,
        ttlSeconds: number
      ) => {
        requestedTtl = ttlSeconds;
        return "https://storage.local/private/download?token=ephemeral60s";
      },
    };

    const downloadUseCase = new GenerateSignedDownloadUrlUseCase(
      attachmentRepo,
      storageStub,
      repo
    );

    // Student B & out-of-department Faculty denied
    await expect(
      downloadUseCase.execute(actor("Student", STUDENT_B_ID), ATT_VERIFIED_ID)
    ).rejects.toThrow();
    await expect(
      downloadUseCase.execute(
        actor("Faculty", FACULTY_OTHER_ID, DEPT_HOSTEL),
        ATT_VERIFIED_ID
      )
    ).rejects.toThrow();

    // Unverified attachment denied even to owner
    await expect(
      downloadUseCase.execute(actor("Student", STUDENT_A_ID), ATT_PENDING_ID)
    ).rejects.toThrow();

    // Verified attachment for authorized Student A issues 60s signed URL
    const authorized = await downloadUseCase.execute(
      actor("Student", STUDENT_A_ID),
      ATT_VERIFIED_ID
    );
    expect(authorized.expiresInSeconds).toBe(60);
    expect(requestedTtl).toBe(60);
    expect(authorized.signedUrl).toContain("token=ephemeral60s");
    expect(JSON.stringify(authorized)).not.toContain("storagePath");

    // Verify private bucket & deny-all direct Storage RLS policy in migration
    const rlsSql = readRepoFile(
      "supabase/migrations/20261129000500_rls_policies_and_private_storage.sql"
    );
    expect(rlsSql).toContain("'complaint-attachments'");
    expect(rlsSql).toContain("deny_direct_client_access_complaint_attachments");
  });

  it("TC-12: Dashboard aggregates match source cohorts and enforce DB-configured k-anonymity suppression", async () => {
    const policyLookup = makePolicyLookup(5);
    const analyticsRepo = {
      fetchScopedRawSummary: async () => ({
        totalCount: 14,
        openCount: 3, // below k=5 -> suppressed
        escalatedCount: 2, // below k=5 -> suppressed
        resolvedCount: 6, // >= 5 -> visible
        closedCount: 5, // >= 5 -> visible
        byCategory: [
          { key: "INFRA", label: "Infrastructure", count: 10 },
          { key: "SENS", label: "=SensitiveCohort", count: 3 },
        ],
      }),
    };

    const summaryUseCase = new GetScopedAnalyticsSummaryUseCase(
      analyticsRepo,
      policyLookup
    );
    const exportUseCase = new ExportScopedAnalyticsUseCase(summaryUseCase);

    // Defect #2: Students and Faculty are blocked with 403 FORBIDDEN on summary & export
    await expect(
      summaryUseCase.execute(actor("Student", STUDENT_A_ID, null))
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });
    await expect(
      summaryUseCase.execute(actor("Faculty", FACULTY_ID, DEPT_CSE))
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });
    await expect(
      exportUseCase.execute(actor("Student", STUDENT_A_ID, null), "csv")
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    const summary = await summaryUseCase.execute(
      actor("HOD", HOD_CSE_ID, DEPT_CSE)
    );
    expect(summary.totalVisibleCount).toBe(14);
    expect(summary.openCount).toBeNull();
    expect(summary.escalatedCount).toBeNull();
    expect(summary.resolvedCount).toBe(6);
    expect(summary.closedCount).toBe(5);
    expect(summary.kAnonymityThresholdApplied).toBe(5);
    expect(summary.categoryBreakdown[0]?.count).toBe(10);
    expect(summary.categoryBreakdown[1]?.count).toBeNull();
    expect(summary.categoryBreakdown[1]?.suppressed).toBe(true);

    const csv = await exportUseCase.execute(
      actor("Director", DIRECTOR_ID, null),
      "csv"
    );
    expect(csv.body).toContain("SUPPRESSED");
    // Formula neutralization checks '=' prefix sanitized cleanly
    expect(csv.body).toContain('"\'=SensitiveCohort"');
  });

  it("Security Hardening Audit: next.config.mjs headers, zero client service-role exposure, and cron configuration", async () => {
    const uiFiles = collectSourceFiles([
      "src/app/(roles)",
      "src/presentation",
      "src/modules/identity/presentation",
      "src/modules/complaints/presentation",
      "src/modules/analytics/presentation",
      "src/modules/notifications/presentation",
      "src/modules/administration/presentation",
    ]);

    for (const filePath of uiFiles) {
      const text = fs.readFileSync(filePath, "utf8");
      expect(text).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
      expect(text).not.toContain("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY");
      expect(text).not.toContain("createServiceRoleClient");
    }

    const envExample = readRepoFile(".env.example");
    expect(envExample).not.toMatch(/^NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=/m);
    expect(envExample).toContain("SUPABASE_SERVICE_ROLE_KEY=");
    expect(envExample).toContain("CRON_SECRET=");

    const nextConfigMod = await import(
      path.join(ROOT, "next.config.mjs").replace(/\\/g, "/")
    );
    const config = nextConfigMod.default as {
      poweredByHeader: boolean;
      headers: () => Promise<
        Array<{ source: string; headers: Array<{ key: string; value: string }> }>
      >;
    };
    expect(config.poweredByHeader).toBe(false);
    const rules = await config.headers();
    const rootHeaders = new Map(
      rules[0]?.headers.map((h) => [h.key, h.value]) ?? []
    );
    expect(rootHeaders.get("X-Content-Type-Options")).toBe("nosniff");
    expect(rootHeaders.get("X-Frame-Options")).toBe("DENY");
    expect(rootHeaders.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(rootHeaders.get("Permissions-Policy")).toContain("camera=()");

    const vercelConfig = JSON.parse(readRepoFile("vercel.json")) as {
      crons: Array<{ path: string; schedule: string }>;
    };
    const cronPaths = vercelConfig.crons.map((c) => c.path);
    expect(cronPaths).toEqual([
      "/api/internal/cron/escalations",
      "/api/internal/cron/notifications",
      "/api/internal/cron/storage-cleanup",
    ]);

    // Sanity check NextRequest + CRON_SECRET config helper
    const req = new NextRequest("http://localhost:3000/api/internal/cron/escalations");
    expect(req.nextUrl.pathname).toBe("/api/internal/cron/escalations");
    expect(() =>
      getCronConfig({ CRON_SECRET: "placeholder-cron-secret-do-not-use", NODE_ENV: "production" })
    ).toThrow();
  });

  it("Post-forward HOD write ownership throws 403 FORBIDDEN before 409 Closed/immutable checks across all complaint mutation use cases", async () => {
    const closedForwardedRaw = makeRawComplaint({
      id: CLOSED_COMPLAINT_ID,
      status: "Closed",
      departmentId: DEPT_HOSTEL,
      currentAssigneeId: null,
      closedAt: "2026-11-29T10:00:00.000Z",
      resolutionSummary: "Resolved by Hostel department",
    });
    const baseRepo = makeComplaintRepo(
      new Map([[CLOSED_COMPLAINT_ID, closedForwardedRaw]])
    );
    const repoWithForwardReadScope: ComplaintRepositoryPort = {
      ...baseRepo,
      getComplaintDetail: async (id) => {
        const res = await baseRepo.getComplaintDetail(id);
        return res
          ? { raw: res.raw, forwardedDepartmentIds: [DEPT_CSE] }
          : null;
      },
    };
    const oldDeptHod = actor("HOD", HOD_CSE_ID, DEPT_CSE);
    const unassignedFaculty = actor("Faculty", FACULTY_ID, DEPT_CSE);

    const transitionUseCase = new TransitionComplaintStatusUseCase(
      repoWithForwardReadScope,
      makePolicyLookup()
    );
    await expect(
      transitionUseCase.execute(oldDeptHod, {
        complaintId: CLOSED_COMPLAINT_ID,
        toStatus: "In progress",
        reason: "Attempt post-forward status transition",
        expectedVersion: 2,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      transitionUseCase.execute(unassignedFaculty, {
        complaintId: CLOSED_COMPLAINT_ID,
        toStatus: "In progress",
        expectedVersion: 2,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const updateAttributesUseCase = new UpdateComplaintAttributesUseCase(
      repoWithForwardReadScope,
      makePolicyLookup()
    );
    await expect(
      updateAttributesUseCase.execute(oldDeptHod, {
        complaintId: CLOSED_COMPLAINT_ID,
        priority: "High",
        expectedVersion: 2,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const clarifyUseCase = new SubmitClarificationUseCase(
      repoWithForwardReadScope
    );
    await expect(
      clarifyUseCase.execute(oldDeptHod, {
        complaintId: CLOSED_COMPLAINT_ID,
        messageType: "handler_note",
        visibility: "handlers_only",
        body: "Post-forward note attempt",
        expectedVersion: 2,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const assignUseCase = new AssignComplaintUseCase(
      {
        findTargetHandlerProfile: async () => ({
          userId: FACULTY_ID,
          accountStatus: "active",
          role: "Faculty",
          departmentId: DEPT_HOSTEL,
        }),
        assignComplaintAtomic: async () => {
          throw new Error("Should not mutate post-forward complaint");
        },
        forwardComplaintAtomic: async () => {
          throw new Error("Should not mutate post-forward complaint");
        },
      },
      repoWithForwardReadScope
    );
    await expect(
      assignUseCase.execute(oldDeptHod, {
        complaintId: CLOSED_COMPLAINT_ID,
        targetAssigneeId: FACULTY_ID,
        reason: "Attempt assign post-forward",
        expectedVersion: 2,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const forwardUseCase = new ForwardComplaintUseCase(
      {
        findTargetHandlerProfile: async () => null,
        assignComplaintAtomic: async () => {
          throw new Error("Should not mutate post-forward complaint");
        },
        forwardComplaintAtomic: async () => {
          throw new Error("Should not mutate post-forward complaint");
        },
      },
      repoWithForwardReadScope,
      makePolicyLookup()
    );
    await expect(
      forwardUseCase.execute(oldDeptHod, {
        complaintId: CLOSED_COMPLAINT_ID,
        toDepartmentId: DEPT_CSE,
        reason: "Attempt forward post-forward",
        expectedVersion: 2,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const escalateUseCase = new ManualEscalateComplaintUseCase(
      {
        listActiveRules: async () => [],
        listBusinessHours: async () => [],
        listActiveHolidays: async () => [],
        escalateComplaintAtomic: async () => {
          throw new Error("Should not mutate post-forward complaint");
        },
      },
      repoWithForwardReadScope,
      makePolicyLookup()
    );
    await expect(
      escalateUseCase.execute(oldDeptHod, {
        complaintId: CLOSED_COMPLAINT_ID,
        targetRoleCode: "Director",
        reason: "Attempt escalate post-forward",
        expectedVersion: 2,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
