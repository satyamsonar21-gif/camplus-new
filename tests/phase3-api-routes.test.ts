import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { ApplicationError } from "@/shared/application";
import type { CampusRole, ComplaintStatus } from "@/shared/domain";
import {
  ResolveVerifiedIdentityUseCase,
  CompleteOAuthCallbackUseCase,
  InitiateGoogleOAuthUseCase,
  ListPublicDepartmentsUseCase,
  RegisterAccountUseCase,
  RequestPasswordResetUseCase,
  SignInWithPasswordUseCase,
  SignOutUseCase,
  GetMyProfileUseCase,
  UpdateMyProfileUseCase,
  type VerifiedIdentityContext,
  type UserProfileDetailsDto,
  type ProfileRepositoryPort,
} from "@/modules/identity";
import {
  SubmitComplaintUseCase,
  ListComplaintsUseCase,
  GetComplaintDetailUseCase,
  TransitionComplaintStatusUseCase,
  UpdateComplaintAttributesUseCase,
  SubmitClarificationUseCase,
  ListHandlerNotesUseCase,
  type ComplaintRepositoryPort,
  type HandlerNotesPort,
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
import {
  ListMyNotificationsUseCase,
  MarkNotificationReadUseCase,
} from "@/modules/notifications";
import {
  GetScopedAnalyticsSummaryUseCase,
  ExportScopedAnalyticsUseCase,
} from "@/modules/analytics";
import {
  ManageDepartmentsUseCase,
  ManageCategoriesUseCase,
  ManageReferenceDataUseCase,
  ProvisionUserRoleUseCase,
  ManageRoleGovernanceUseCase,
  InspectAdminAuditLogsUseCase,
  type ReferencePolicyLookupPort,
  type AdministrationRepositoryPort,
} from "@/modules/administration";

vi.mock("server-only", () => ({}));

const mockState = vi.hoisted(() => ({
  authUserId: null as string | null,
  identity: null as VerifiedIdentityContext | null,
  rawComplaint: null as RawComplaintDetailRecord | null,
  throwUnexpectedDbError: false,
  storageBytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
  deletedPaths: [] as string[],
  oauthAccountStatus: "active" as "active" | "pending_approval" | "suspended",
  oauthRole: "Student" as CampusRole,
  oauthRedirectTo: null as string | null,
  oauthStartThrows: false,
  duplicateRegisterEmail: false,
  resetEmailsRequested: [] as string[],
  cronEscalationRuns: 0,
}));

vi.mock("@/shared/infrastructure/composition", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/shared/infrastructure/composition")
    >();
  const { assertValidCronSecret } = await import(
    "@/shared/infrastructure/cron-auth"
  );

  const policyLookup: ReferencePolicyLookupPort = {
    isCategoryActive: async () => true,
    isDepartmentActive: async () => true,
    getMinAnalyticsGroupThreshold: async () => 5,
    getAllowedWorkflowTransitions: async () => [
      {
        fromStatus: "In progress",
        toStatus: "Resolved",
        allowedRole: "Faculty",
        requiresReason: false,
        requiresAssignee: false,
        requiresTargetDepartment: false,
        requiresResolutionSummary: true,
        disputeWindowHours: null,
        isActive: true,
      },
      {
        fromStatus: "Resolved",
        toStatus: "Closed",
        allowedRole: "Director",
        requiresReason: false,
        requiresAssignee: false,
        requiresTargetDepartment: false,
        requiresResolutionSummary: false,
        disputeWindowHours: null,
        isActive: true,
      },
    ],
    canRoleOverridePriority: async (role) =>
      role === "HOD" || role === "Director",
  };

  const complaintRepo: ComplaintRepositoryPort = {
    canReadComplaint: async () => true,
    getComplaintScopeSubject: async (id) =>
      mockState.rawComplaint && mockState.rawComplaint.id === id
        ? {
            id: mockState.rawComplaint.id,
            creatorId: mockState.rawComplaint.creatorId,
            departmentId: mockState.rawComplaint.departmentId,
            currentAssigneeId: mockState.rawComplaint.currentAssigneeId,
            sensitivityLevel: mockState.rawComplaint.sensitivityLevel,
            status: mockState.rawComplaint.status,
            version: mockState.rawComplaint.version,
          }
        : null,
    submitComplaintAtomic: async (input) => ({
      id: "11111111-1111-4111-8111-111111111111",
      trackingRef: "CMP-2026-ABCDEF1234",
      status: "Submitted" as ComplaintStatus,
      priority: input.suggestedPriority ?? "Medium",
      prioritySource: "system_policy",
      version: 1,
      createdAt: "2026-11-29T12:00:00.000Z",
      replayed: false,
    }),
    listScopedComplaints: async () => {
      if (mockState.throwUnexpectedDbError) {
        throw new Error(
          "postgres://postgres:supersecret@db.internal:5432/postgres relation public.complaints error"
        );
      }
      return { items: [], page: 1, pageSize: 20, totalCount: 0 };
    },
    getComplaintDetail: async (id) =>
      mockState.rawComplaint && mockState.rawComplaint.id === id
        ? { raw: mockState.rawComplaint, forwardedDepartmentIds: [] }
        : null,
    transitionStatusAtomic: async (input) => ({
      id: input.complaintId,
      status: input.toStatus,
      version: input.expectedVersion + 1,
      updatedAt: "2026-11-29T12:05:00.000Z",
    }),
    submitClarificationAtomic: async (input) => ({
      clarificationId: "22222222-2222-4222-8222-222222222222",
      complaintId: input.complaintId,
      status: "In progress" as ComplaintStatus,
      version: (input.expectedVersion ?? 1) + 1,
    }),
    updateAttributesAtomic: async (input) => ({
      id: input.complaintId,
      priority: input.priority ?? "High",
      categoryId: input.categoryId ?? "33333333-3333-4333-8333-333333333333",
      version: input.expectedVersion + 1,
      updatedAt: "2026-11-29T12:06:00.000Z",
    }),
  };

  const adminRepo: AdministrationRepositoryPort = {
    upsertDepartment: async (i) => ({
      id: i.id ?? "44444444-4444-4444-8444-444444444444",
      code: i.code,
      name: i.name,
      isActive: i.isActive,
    }),
    upsertCategory: async (i) => ({
      id: i.id ?? "55555555-5555-4555-8555-555555555555",
      code: i.code,
      name: i.name,
      isActive: i.isActive,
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
    upsertPolicyConfiguration: async (_actorId, i) => ({ ...i }),
    provisionUserRole: async (i) => ({
      userId: i.targetUserId,
      roleCode: i.roleCode,
      departmentId: i.departmentId,
      grantedAt: "2026-11-29T12:00:00.000Z",
    }),
    listRoleGovernanceDirectory: async () => ({
      profiles: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          email: "soham21@gmail.com",
          full_name: "Soham",
          primary_department_id: "77777777-7777-4777-8777-777777777777",
          account_status: "pending_approval",
          created_at: "2026-12-07T10:57:42.000Z",
        },
      ],
      activeAssignments: [],
      provisioningRequests: [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          target_email: "soham21@gmail.com",
          target_user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          requested_role_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          requested_role_code: "HOD",
          department_id: "77777777-7777-4777-8777-777777777777",
          department_code: "COMP",
          department_name: "Computer Engineering",
          status: "pending",
          created_at: "2026-12-07T10:57:42.000Z",
        },
      ],
      roles: [
        { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", code: "HOD" },
      ],
      departments: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          code: "COMP",
          name: "Computer Engineering",
        },
      ],
    }),
    resolvePendingRoleRequest: async (requestId: string) => {
      if (requestId === "dddddddd-dddd-4ddd-8ddd-dddddddddddd") {
        return {
          requestId,
          targetUserId: MGMT_ID,
          targetEmail: "mgmt@rcpit.ac.in",
          roleId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          roleCode: "Director",
          departmentId: null,
          status: "pending",
          alreadyHasExactActiveRole: false,
        };
      }
      if (requestId === "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb") {
        return {
          requestId,
          targetUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          targetEmail: "soham21@gmail.com",
          roleId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          roleCode: "HOD",
          departmentId: "77777777-7777-4777-8777-777777777777",
          status: "pending",
          alreadyHasExactActiveRole: false,
        };
      }
      if (requestId === "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee") {
        return {
          requestId,
          targetUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          targetEmail: "director@rcpit.ac.in",
          roleId: "dddddddd-dddd-4ddd-8ddd-111111111111",
          roleCode: "Director",
          departmentId: null,
          status: "pending",
          alreadyHasExactActiveRole: false,
        };
      }
      return null;
    },
    countActiveRolesForUser: async (targetUserId: string) =>
      targetUserId === "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" ? 0 : 1,
    updateAccountStatusAndRevokeSessions: async (i) => ({
      userId: i.targetUserId,
      accountStatus: i.accountStatus,
    }),
    listAdminAuditLogs: async () => ({
      items: [],
      page: 1,
      pageSize: 20,
      totalCount: 0,
    }),
    recordAuditInspection: async () => undefined,
    listActiveTaxonomy: async () => ({
      departments: [],
      categories: [],
      priorities: [],
    }),
    listAssignableHandlers: async () => [],
  };

  const identityRepo = {
    findVerifiedIdentityByUserId: async () => mockState.identity,
  };

  let mockStoredFullName = "Mock Authenticated User";
  let mockInAppPref = true;

  const profileRepo: ProfileRepositoryPort = {
    getProfileWithPreferences: async (actor) => ({
      userId: actor.userId,
      email: actor.email,
      fullName: mockStoredFullName,
      institutionalCode: "INST-2026-01",
      primaryDepartmentId: actor.departmentId,
      departmentName: "Computer Engineering",
      departmentCode: "COMP",
      courseProgram: "B.Tech Computer",
      academicYear: "TY",
      role: actor.role,
      activeRoles: actor.activeRoles,
      accountStatus: actor.accountStatus,
      createdAt: "2026-11-29T00:00:00.000Z",
      notificationPreferences: {
        inAppEnabled: mockInAppPref,
        emailEnabled: true,
        channels: [
          {
            eventType: "status_changed",
            label: "Complaint Status Updates",
            inAppEnabled: mockInAppPref,
            emailEnabled: true,
          },
        ],
      },
    }),
    updateSafeProfileAndPreferences: async (actor, input) => {
      if (input.fullName !== undefined) mockStoredFullName = input.fullName;
      if (input.notificationPreferences?.inAppEnabled !== undefined) {
        mockInAppPref = input.notificationPreferences.inAppEnabled;
      }
      if (input.notificationPreferences?.channels?.[0]) {
        mockInAppPref = input.notificationPreferences.channels[0].inAppEnabled;
      }
      return profileRepo.getProfileWithPreferences(actor);
    },
  };

  const notesPort: HandlerNotesPort = {
    listScopedHandlerNotes: async ({ actorUserId }) => [
      {
        id: "note-1",
        complaintId: "11111111-1111-4111-8111-111111111111",
        trackingRef: "CMP-2026-NOTE1",
        complaintTitle: "Projector flicker",
        complaintStatus: "In progress",
        departmentId: "77777777-7777-4777-8777-777777777777",
        body: "Replaced HDMI cable on bench 2.",
        authorId: actorUserId,
        authorRoleSnapshot: "Faculty",
        createdAt: "2026-12-01T10:00:00.000Z",
      },
    ],
  };

  const assignmentRepo = {
    findTargetHandlerProfile: async () => ({
      userId: "66666666-6666-4666-8666-666666666666",
      accountStatus: "active" as const,
      role: "Faculty" as CampusRole,
      departmentId: "77777777-7777-4777-8777-777777777777",
    }),
    assignComplaintAtomic: async (i: { complaintId: string; targetAssigneeId: string; expectedVersion: number }) => ({
      id: i.complaintId,
      status: "Assigned" as ComplaintStatus,
      currentAssigneeId: i.targetAssigneeId,
      version: i.expectedVersion + 1,
      updatedAt: "2026-11-29T12:00:00.000Z",
    }),
    forwardComplaintAtomic: async (i: { complaintId: string; toDepartmentId: string; expectedVersion: number }) => ({
      id: i.complaintId,
      status: "Forwarded" as ComplaintStatus,
      departmentId: i.toDepartmentId,
      version: i.expectedVersion + 1,
      updatedAt: "2026-11-29T12:00:00.000Z",
    }),
  };

  const escalationRepo = {
    listActiveRules: async () => [],
    listBusinessHours: async () => [],
    listActiveHolidays: async () => [],
    escalateComplaintAtomic: async (i: { complaintId: string; expectedVersion: number }) => ({
      id: i.complaintId,
      status: "Escalated" as ComplaintStatus,
      escalationLevel: 1,
      version: i.expectedVersion + 1,
      updatedAt: "2026-11-29T12:00:00.000Z",
    }),
  };

  const attachmentRepo = {
    countActiveOrPendingForComplaint: async () => 0,
    createPendingAttachmentRecord: async () => undefined,
    findAttachmentById: async (id: string) => ({
      id,
      complaintId: "11111111-1111-4111-8111-111111111111",
      uploadedBy: mockState.authUserId ?? "stu-1",
      storageBucket: "complaint-attachments",
      storagePath: `complaints/11111111-1111-4111-8111-111111111111/${id}`,
      originalFilename: "evidence.jpg",
      declaredMimeType: "image/jpeg" as const,
      byteSize: 1024,
      uploadStatus: "pending_verification" as const,
    }),
    markAttachmentVerified: async () => undefined,
    markAttachmentRejected: async () => undefined,
  };

  const storageAdapter = {
    bucketName: "complaint-attachments",
    createSignedUploadUrl: async () => "https://storage.local/upload",
    readHeaderBytesAndSize: async () => ({
      bytes: mockState.storageBytes,
      actualByteSize: mockState.storageBytes.length,
    }),
    deleteObject: async (p: string) => {
      mockState.deletedPaths.push(p);
    },
    createSignedDownloadUrl: async () => "https://storage.local/download?token=short",
  };

  const notificationRepo = {
    listForRecipient: async () => ({ items: [], page: 1, pageSize: 20, totalCount: 0 }),
    markRead: async () => undefined,
  };

  const analyticsRepo = {
    fetchScopedRawSummary: async () => ({
      totalCount: 3,
      openCount: 2,
      escalatedCount: 1,
      resolvedCount: 0,
      closedCount: 0,
      byCategory: [{ key: "c1", label: "Hostel", count: 3 }],
    }),
  };

  return {
    ...actual,
    createRequestContainer: async () => {
      const resolveIdentityUseCase = new ResolveVerifiedIdentityUseCase(identityRepo);
      const summaryUseCase = new GetScopedAnalyticsSummaryUseCase(analyticsRepo, policyLookup);
      return {
        resolveCallerIdentity: () =>
          resolveIdentityUseCase.execute(mockState.authUserId),
        resolveIdentityUseCase,
        getMyProfileUseCase: new GetMyProfileUseCase(profileRepo),
        updateMyProfileUseCase: new UpdateMyProfileUseCase(profileRepo),
        submitComplaintUseCase: new SubmitComplaintUseCase(complaintRepo, policyLookup),
        listComplaintsUseCase: new ListComplaintsUseCase(complaintRepo),
        getComplaintDetailUseCase: new GetComplaintDetailUseCase(complaintRepo),
        transitionComplaintStatusUseCase: new TransitionComplaintStatusUseCase(
          complaintRepo,
          policyLookup
        ),
        updateComplaintAttributesUseCase: new UpdateComplaintAttributesUseCase(
          complaintRepo,
          policyLookup
        ),
        submitClarificationUseCase: new SubmitClarificationUseCase(complaintRepo),
        listHandlerNotesUseCase: new ListHandlerNotesUseCase(notesPort),
        assignComplaintUseCase: new AssignComplaintUseCase(assignmentRepo, complaintRepo),
        forwardComplaintUseCase: new ForwardComplaintUseCase(
          assignmentRepo,
          complaintRepo,
          policyLookup
        ),
        manualEscalateComplaintUseCase: new ManualEscalateComplaintUseCase(
          escalationRepo,
          complaintRepo,
          policyLookup
        ),
        createAttachmentUploadIntentUseCase: new CreateAttachmentUploadIntentUseCase(
          attachmentRepo,
          storageAdapter,
          complaintRepo
        ),
        verifyAndFinalizeAttachmentUseCase: new VerifyAndFinalizeAttachmentUseCase(
          attachmentRepo,
          storageAdapter
        ),
        generateSignedDownloadUrlUseCase: new GenerateSignedDownloadUrlUseCase(
          attachmentRepo,
          storageAdapter,
          complaintRepo
        ),
        listMyNotificationsUseCase: new ListMyNotificationsUseCase(notificationRepo),
        markNotificationReadUseCase: new MarkNotificationReadUseCase(notificationRepo),
        getScopedAnalyticsSummaryUseCase: summaryUseCase,
        exportScopedAnalyticsUseCase: new ExportScopedAnalyticsUseCase(summaryUseCase),
        manageDepartmentsUseCase: new ManageDepartmentsUseCase(adminRepo),
        manageCategoriesUseCase: new ManageCategoriesUseCase(adminRepo),
        manageReferenceDataUseCase: new ManageReferenceDataUseCase(adminRepo),
        provisionUserRoleUseCase: new ProvisionUserRoleUseCase(adminRepo),
        manageRoleGovernanceUseCase: new ManageRoleGovernanceUseCase(adminRepo),
        inspectAdminAuditLogsUseCase: new InspectAdminAuditLogsUseCase(adminRepo),
      };
    },
    createAuthCallbackContainer: async () => {
      const oauthPort = {
        exchangeCodeForVerifiedUser: async () => ({
          id: "99999999-9999-4999-8999-999999999999",
          email: "student@rcpit.ac.in",
          emailVerified: true,
          displayName: "Student User",
        }),
        ensureServerOnboardedProfile: async () => ({
          userId: "99999999-9999-4999-8999-999999999999",
          accountStatus: mockState.oauthAccountStatus,
          provisionedRole:
            mockState.oauthAccountStatus === "active"
              ? mockState.oauthRole
              : null,
        }),
        signInWithPassword: async () => ({
          id: "99999999-9999-4999-8999-999999999999",
          email: "student@rcpit.ac.in",
          emailVerified: true,
          displayName: "Student User",
        }),
        getGoogleOAuthStartUrl: async (redirectTo: string) => {
          if (mockState.oauthStartThrows) {
            throw new Error("Google sign-in is not currently available.");
          }
          mockState.oauthRedirectTo = redirectTo;
          return `https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=${encodeURIComponent(redirectTo)}`;
        },
        signOutCurrentSession: async () => undefined,
        listActiveDepartments: async () => [
          {
            id: "77777777-7777-4777-8777-777777777777",
            code: "COMP",
            name: "Computer Engineering",
          },
          {
            id: "88888888-8888-4888-8888-888888888888",
            code: "IT",
            name: "Information Technology",
          },
        ],
        registerUserWithOnboarding: async (input: {
          requestedRole: CampusRole;
          email: string;
        }) => {
          if (mockState.duplicateRegisterEmail) {
            throw new ApplicationError(
              "CONFLICT",
              "An account with this email address is already registered.",
              409
            );
          }
          if (input.requestedRole === "Student") {
            const approved = input.email.endsWith("@rcpit.ac.in");
            return approved
              ? {
                  status: "active" as const,
                  roleStatus: "activated_student_domain" as const,
                  message: "Verified Student account activated.",
                }
              : {
                  status: "pending_approval" as const,
                  roleStatus: "pending_domain_verification" as const,
                  message: "Pending domain verification.",
                };
          }
          return {
            status: "pending_approval" as const,
            roleStatus: "pending_admin_approval" as const,
            message: `Pending Institutional Management approval for ${input.requestedRole}.`,
          };
        },
        requestPasswordReset: async (email: string) => {
          mockState.resetEmailsRequested.push(email);
        },
      };
      return {
        canonicalOrigin: "http://localhost:3000",
        completeOAuthCallbackUseCase: new CompleteOAuthCallbackUseCase(oauthPort),
        signInWithPasswordUseCase: new SignInWithPasswordUseCase(oauthPort),
        initiateGoogleOAuthUseCase: new InitiateGoogleOAuthUseCase(oauthPort),
        signOutUseCase: new SignOutUseCase(oauthPort),
        listPublicDepartmentsUseCase: new ListPublicDepartmentsUseCase(oauthPort),
        registerAccountUseCase: new RegisterAccountUseCase(oauthPort),
        requestPasswordResetUseCase: new RequestPasswordResetUseCase(oauthPort),
      };
    },
    createCronWorkerContainer: (headers: Headers) => {
      assertValidCronSecret(headers, {
        CRON_SECRET: "super-secure-cron-secret-value-over-24-chars",
      });
      return {
        runAutomatedEscalationSweep: async () => {
          mockState.cronEscalationRuns += 1;
          return { scannedCount: 2, escalatedCount: 1 };
        },
        runNotificationOutboxBatch: async () => ({
          polledCount: 3,
          sentCount: 3,
          retriedCount: 0,
          deadLetteredCount: 0,
        }),
        runExpiredAttachmentCleanup: async () => ({
          expiredFoundCount: 1,
          cleanedCount: 1,
        }),
      };
    },
  };
});

import * as complaintsRoute from "@/app/api/complaints/route";
import * as complaintByIdRoute from "@/app/api/complaints/[id]/route";
import * as assignmentsRoute from "@/app/api/complaints/[id]/assignments/route";
import * as escalationsRoute from "@/app/api/complaints/[id]/escalations/route";
import * as resolveRoute from "@/app/api/complaints/[id]/resolve/route";
import * as verifyAttachmentRoute from "@/app/api/complaints/[id]/attachments/[attachmentId]/verify/route";
import * as notificationsRoute from "@/app/api/notifications/route";
import * as analyticsSummaryRoute from "@/app/api/analytics/summary/route";
import * as analyticsExportRoute from "@/app/api/analytics/export/route";
import * as adminRefDataRoute from "@/app/api/admin/reference-data/route";
import * as adminRoleAssignmentsRoute from "@/app/api/admin/role-assignments/route";
import * as adminAuditLogsRoute from "@/app/api/admin/audit-logs/route";
import * as oauthCallbackRoute from "@/app/(auth)/auth/callback/route";
import * as googleOAuthRoute from "@/app/api/auth/oauth/google/route";
import * as signoutRoute from "@/app/api/auth/signout/route";
import * as publicDepartmentsRoute from "@/app/api/public/departments/route";
import * as authRegisterRoute from "@/app/api/auth/register/route";
import * as authForgotPasswordRoute from "@/app/api/auth/forgot-password/route";
import * as authLoginRoute from "@/app/api/auth/login/route";
import * as profileRoute from "@/app/api/profile/route";
import * as complaintNotesRoute from "@/app/api/complaints/notes/route";
import * as cronEscalationsRoute from "@/app/api/internal/cron/escalations/route";
import * as cronNotificationsRoute from "@/app/api/internal/cron/notifications/route";
import * as cronStorageCleanupRoute from "@/app/api/internal/cron/storage-cleanup/route";

const COMPLAINT_ID = "11111111-1111-4111-8111-111111111111";
const ATTACHMENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STUDENT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHER_STUDENT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const MGMT_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const OAUTH_STATE = "test-oauth-state-value";

function makeReq(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}
): NextRequest {
  return new NextRequest(url, {
    method: init.method ?? "GET",
    headers: {
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

beforeEach(() => {
  mockState.authUserId = null;
  mockState.identity = null;
  mockState.throwUnexpectedDbError = false;
  mockState.storageBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  mockState.deletedPaths = [];
  mockState.oauthAccountStatus = "active";
  mockState.oauthRole = "Student";
  mockState.oauthRedirectTo = null;
  mockState.oauthStartThrows = false;
  mockState.duplicateRegisterEmail = false;
  mockState.resetEmailsRequested = [];
  mockState.cronEscalationRuns = 0;
  mockState.rawComplaint = {
    id: COMPLAINT_ID,
    trackingRef: "CMP-2026-ABCDEF1234",
    creatorId: STUDENT_ID,
    departmentId: "77777777-7777-4777-8777-777777777777",
    categoryId: "55555555-5555-4555-8555-555555555555",
    title: "Water cooler outage in Block B",
    description: "Drinking water cooler on floor 2 is non-functional since Monday.",
    status: "In progress",
    priority: "High",
    sensitivityLevel: "standard",
    currentAssigneeId: "66666666-6666-4666-8666-666666666666",
    recurrenceOfComplaintId: null,
    slaDueAt: "2026-12-01T10:00:00.000Z",
    slaPausedAt: null,
    escalationLevel: 1,
    resolutionSummary: null,
    resolvedAt: null,
    closedAt: null,
    version: 2,
    createdAt: "2026-11-29T06:00:00.000Z",
    updatedAt: "2026-11-29T08:00:00.000Z",
    auditHistory: [
      {
        id: 1,
        actionType: "COMPLAINT_SUBMITTED",
        fromStatus: null,
        toStatus: "Submitted",
        isInternal: false,
        publicSummary: "Complaint submitted.",
        actorRoleSnapshot: "Student",
        actorId: STUDENT_ID,
        metadata: { triageScore: 10 },
        correlationId: "corr-hidden",
        createdAt: "2026-11-29T06:00:00.000Z",
      },
      {
        id: 2,
        actionType: "INTERNAL_NOTE_ADDED",
        fromStatus: "In progress",
        toStatus: "In progress",
        isInternal: true,
        publicSummary: "SECRET INTERNAL NOTE: Do not expose to student.",
        actorRoleSnapshot: "Faculty",
        actorId: "66666666-6666-4666-8666-666666666666",
        metadata: { internalFlag: true },
        correlationId: "corr-hidden-2",
        createdAt: "2026-11-29T07:00:00.000Z",
      },
    ],
    clarifications: [
      {
        id: "clar-pub",
        messageType: "request",
        visibility: "complainant_and_handlers",
        body: "Please confirm exact wing.",
        authorId: "66666666-6666-4666-8666-666666666666",
        authorRoleSnapshot: "Faculty",
        createdAt: "2026-11-29T06:30:00.000Z",
      },
      {
        id: "clar-int",
        messageType: "handler_note",
        visibility: "handlers_only",
        body: "INTERNAL HANDLER MEMO: Vendor contract pending.",
        authorId: "66666666-6666-4666-8666-666666666666",
        authorRoleSnapshot: "Faculty",
        createdAt: "2026-11-29T07:30:00.000Z",
      },
    ],
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Phase 3 — Unauthenticated Fail-Closed (401) & Cache-Control Headers", () => {
  it("returns 401 and Cache-Control: no-store, private across all protected endpoints", async () => {
    const idCtx = { params: Promise.resolve({ id: COMPLAINT_ID }) };

    const responses = await Promise.all([
      complaintsRoute.GET(makeReq("http://localhost:3000/api/complaints")),
      complaintsRoute.POST(
        makeReq("http://localhost:3000/api/complaints", {
          method: "POST",
          headers: { "idempotency-key": "idem-12345678" },
          body: {},
        })
      ),
      complaintByIdRoute.GET(
        makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}`),
        idCtx
      ),
      assignmentsRoute.POST(
        makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}/assignments`, {
          method: "POST",
          body: {},
        }),
        idCtx
      ),
      escalationsRoute.POST(
        makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}/escalations`, {
          method: "POST",
          body: {},
        }),
        idCtx
      ),
      resolveRoute.POST(
        makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}/resolve`, {
          method: "POST",
          body: {},
        }),
        idCtx
      ),
      notificationsRoute.GET(makeReq("http://localhost:3000/api/notifications")),
      analyticsSummaryRoute.GET(
        makeReq("http://localhost:3000/api/analytics/summary")
      ),
      analyticsExportRoute.GET(
        makeReq("http://localhost:3000/api/analytics/export")
      ),
      adminRefDataRoute.GET(
        makeReq("http://localhost:3000/api/admin/reference-data")
      ),
      adminRoleAssignmentsRoute.POST(
        makeReq("http://localhost:3000/api/admin/role-assignments", {
          method: "POST",
          body: {},
        })
      ),
      adminAuditLogsRoute.GET(
        makeReq("http://localhost:3000/api/admin/audit-logs")
      ),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toBe("no-store, private");
    }
  });

  it("denies pending_approval or suspended accounts with 403", async () => {
    mockState.authUserId = STUDENT_ID;
    mockState.identity = {
      userId: STUDENT_ID,
      email: "pending@rcpit.ac.in",
      fullName: "Pending User",
      role: "Student",
      departmentId: null,
      accountStatus: "pending_approval",
      activeRoles: ["Student"],
    };

    const res = await complaintsRoute.GET(
      makeReq("http://localhost:3000/api/complaints")
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store, private");
  });
});

describe("Phase 3 — Student RBAC, ABAC Scope & DTO Redaction (TC-03, TC-08)", () => {
  beforeEach(() => {
    mockState.authUserId = STUDENT_ID;
    mockState.identity = {
      userId: STUDENT_ID,
      email: "student@rcpit.ac.in",
      fullName: "Test Student",
      role: "Student",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Student"],
    };
  });

  it("denies Student access to admin, assignment, escalation, resolve, and export endpoints with 403", async () => {
    const idCtx = { params: Promise.resolve({ id: COMPLAINT_ID }) };

    const adminPost = await adminRoleAssignmentsRoute.POST(
      makeReq("http://localhost:3000/api/admin/role-assignments", {
        method: "POST",
        body: {
          targetUserId: OTHER_STUDENT_ID,
          roleCode: "Director",
        },
      })
    );
    expect(adminPost.status).toBe(403);

    const refDataPost = await adminRefDataRoute.POST(
      makeReq("http://localhost:3000/api/admin/reference-data", {
        method: "POST",
        body: {
          entity: "department",
          data: { code: "HACK", name: "Hacked Dept" },
        },
      })
    );
    expect(refDataPost.status).toBe(403);

    const auditGet = await adminAuditLogsRoute.GET(
      makeReq("http://localhost:3000/api/admin/audit-logs")
    );
    expect(auditGet.status).toBe(403);

    const assignPost = await assignmentsRoute.POST(
      makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}/assignments`, {
        method: "POST",
        body: {
          targetAssigneeId: "66666666-6666-4666-8666-666666666666",
          reason: "Self assign attempt",
          expectedVersion: 2,
        },
      }),
      idCtx
    );
    expect(assignPost.status).toBe(403);

    const escalatePost = await escalationsRoute.POST(
      makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}/escalations`, {
        method: "POST",
        body: {
          targetRoleCode: "Director",
          reason: "Escalation attempt",
          expectedVersion: 2,
        },
      }),
      idCtx
    );
    expect(escalatePost.status).toBe(403);

    const resolvePost = await resolveRoute.POST(
      makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}/resolve`, {
        method: "POST",
        body: {
          expectedVersion: 2,
          resolutionSummary: "Self resolve attempt",
        },
      }),
      idCtx
    );
    expect(resolvePost.status).toBe(403);

    const exportGet = await analyticsExportRoute.GET(
      makeReq("http://localhost:3000/api/analytics/export")
    );
    expect(exportGet.status).toBe(403);
  });

  it("strips is_internal notes and handlers_only clarifications from GET /api/complaints/[id] for Student (TC-08)", async () => {
    const res = await complaintByIdRoute.GET(
      makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}`),
      { params: Promise.resolve({ id: COMPLAINT_ID }) }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, private");

    const bodyText = await res.text();
    const json = JSON.parse(bodyText);

    expect(json.timeline).toHaveLength(1);
    expect(json.clarifications).toHaveLength(1);
    expect(bodyText).not.toContain("SECRET INTERNAL NOTE");
    expect(bodyText).not.toContain("INTERNAL HANDLER MEMO");
    expect(bodyText).not.toContain("corr-hidden");
    expect(json.slaDueAt).toBeUndefined();
    expect(json.escalationLevel).toBeUndefined();
  });

  it("blocks Student A from reading Student B's complaint (TC-03)", async () => {
    mockState.authUserId = OTHER_STUDENT_ID;
    mockState.identity = {
      userId: OTHER_STUDENT_ID,
      email: "other@rcpit.ac.in",
      fullName: "Other Student",
      role: "Student",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Student"],
    };

    const res = await complaintByIdRoute.GET(
      makeReq(`http://localhost:3000/api/complaints/${COMPLAINT_ID}`),
      { params: Promise.resolve({ id: COMPLAINT_ID }) }
    );
    expect(res.status).toBe(403);
  });

  it("requires Idempotency-Key header on POST /api/complaints and commits with 201 when valid", async () => {
    const missingIdem = await complaintsRoute.POST(
      makeReq("http://localhost:3000/api/complaints", {
        method: "POST",
        body: {
          title: "Broken projector",
          description: "Projector in room 204 refuses to turn on before classes.",
          categoryId: "55555555-5555-4555-8555-555555555555",
          departmentId: "77777777-7777-4777-8777-777777777777",
        },
      })
    );
    expect(missingIdem.status).toBe(400);

    const validRes = await complaintsRoute.POST(
      makeReq("http://localhost:3000/api/complaints", {
        method: "POST",
        headers: { "idempotency-key": "submit-unique-key-1234" },
        body: {
          title: "Broken projector",
          description: "Projector in room 204 refuses to turn on before classes.",
          categoryId: "55555555-5555-4555-8555-555555555555",
          departmentId: "77777777-7777-4777-8777-777777777777",
        },
      })
    );
    expect(validRes.status).toBe(201);
    const created = await validRes.json();
    expect(created.trackingRef).toBe("CMP-2026-ABCDEF1234");
  });

  it("rejects spoofed attachment EXE magic bytes with 422 and deletes orphaned storage object", async () => {
    mockState.storageBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]); // 'MZ' EXE
    const res = await verifyAttachmentRoute.POST(
      makeReq(
        `http://localhost:3000/api/complaints/${COMPLAINT_ID}/attachments/${ATTACHMENT_ID}/verify`,
        { method: "POST" }
      ),
      {
        params: Promise.resolve({
          id: COMPLAINT_ID,
          attachmentId: ATTACHMENT_ID,
        }),
      }
    );
    expect(res.status).toBe(422);
    expect(mockState.deletedPaths).toContain(
      `complaints/${COMPLAINT_ID}/${ATTACHMENT_ID}`
    );
  });
});

describe("Phase 3 — OAuth Callback Open-Redirect Rejection & Sign-Out", () => {
  it("FR-003: starts Google OAuth with a short-lived, HttpOnly callback state cookie", async () => {
    const response = await googleOAuthRoute.GET(
      makeReq("http://localhost:3000/api/auth/oauth/google?next=%2Fstudent")
    );

    expect(response.status).toBe(307);
    const stateCookie = response.cookies.get("campus_oauth_state");
    expect(stateCookie?.value).toMatch(/^[0-9a-f-]{36}$/i);
    expect(stateCookie?.httpOnly).toBe(true);
    expect(stateCookie?.secure).toBe(false);
    expect(stateCookie?.sameSite).toBe("lax");
    expect(stateCookie?.path).toBe("/auth/callback");
    expect(stateCookie?.maxAge).toBe(600);

    const callbackUrl = new URL(mockState.oauthRedirectTo ?? "");
    expect(callbackUrl.pathname).toBe("/auth/callback");
    expect(callbackUrl.searchParams.get("app_state")).toBe(stateCookie?.value);
  });

  it("redirects cleanly to /login?error=google_oauth_unavailable when Google OAuth fails or is disabled", async () => {
    mockState.oauthStartThrows = true;
    const errorRedirect = await googleOAuthRoute.GET(
      makeReq("http://localhost:3000/api/auth/oauth/google?next=%2Fstudent")
    );
    expect(errorRedirect.status).toBe(307);
    expect(errorRedirect.headers.get("location")).toBe(
      "http://localhost:3000/login?error=google_oauth_unavailable"
    );
    expect(errorRedirect.headers.get("cache-control")).toBe("no-store, private");

    const prevFlag = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED;
    process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED = "false";
    try {
      const disabledRedirect = await googleOAuthRoute.GET(
        makeReq("http://localhost:3000/api/auth/oauth/google")
      );
      expect(disabledRedirect.status).toBe(307);
      expect(disabledRedirect.headers.get("location")).toBe(
        "http://localhost:3000/login?error=google_oauth_unavailable"
      );
    } finally {
      if (prevFlag === undefined) {
        delete process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED;
      } else {
        process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED = prevFlag;
      }
    }
  });

  it("FR-003: rejects OAuth callbacks when app state is missing or does not match the cookie", async () => {
    const missingState = await oauthCallbackRoute.GET(
      makeReq("http://localhost:3000/auth/callback?code=valid-oauth-code")
    );
    expect(missingState.status).toBe(403);

    const missingCookie = await oauthCallbackRoute.GET(
      makeReq(
        `http://localhost:3000/auth/callback?code=valid-oauth-code&app_state=${OAUTH_STATE}`
      )
    );
    expect(missingCookie.status).toBe(403);

    const mismatchedState = await oauthCallbackRoute.GET(
      makeReq(
        `http://localhost:3000/auth/callback?code=valid-oauth-code&app_state=${OAUTH_STATE}`,
        { headers: { cookie: "campus_oauth_state=another-state-value" } }
      )
    );
    expect(mismatchedState.status).toBe(403);
  });

  it("rejects external, protocol-relative, backslash, and javascript open-redirect URLs with 400", async () => {
    for (const evilNext of [
      "https://evil.example.com/steal",
      "//evil.example.com",
      "/\\evil.example.com",
      "javascript:alert(1)",
      "/%2f%2fevil.example.com",
    ]) {
      const url = `http://localhost:3000/auth/callback?code=valid-oauth-code&next=${encodeURIComponent(evilNext)}&app_state=${OAUTH_STATE}`;
      const res = await oauthCallbackRoute.GET(
        makeReq(url, { headers: { cookie: `campus_oauth_state=${OAUTH_STATE}` } })
      );
      expect(res.status, `Expected 400 for ${evilNext}`).toBe(400);
      expect(res.headers.get("cache-control")).toBe("no-store, private");
    }
  });

  it("allows safe internal redirect paths and routes pending_approval users to /pending-approval", async () => {
    const okRes = await oauthCallbackRoute.GET(
      makeReq(
        `http://localhost:3000/auth/callback?code=valid-oauth-code&next=%2Fstudent%2Fcomplaints&app_state=${OAUTH_STATE}`,
        { headers: { cookie: `campus_oauth_state=${OAUTH_STATE}` } }
      )
    );
    expect(okRes.status).toBe(307);
    expect(okRes.headers.get("location")).toBe(
      "http://localhost:3000/student/complaints"
    );
    expect(okRes.headers.get("cache-control")).toBe("no-store, private");
    expect(okRes.cookies.get("campus_oauth_state")?.value).toBe("");
    expect(okRes.cookies.get("campus_oauth_state")?.maxAge).toBe(0);

    mockState.oauthAccountStatus = "pending_approval";
    const pendingRes = await oauthCallbackRoute.GET(
      makeReq(
        `http://localhost:3000/auth/callback?code=valid-oauth-code&next=%2Fstudent&app_state=${OAUTH_STATE}`,
        { headers: { cookie: `campus_oauth_state=${OAUTH_STATE}` } }
      )
    );
    expect(pendingRes.status).toBe(307);
    expect(pendingRes.headers.get("location")).toBe(
      "http://localhost:3000/pending-approval"
    );
  });

  it("clears session on POST /api/auth/signout with Cache-Control: no-store, private, Clear-Site-Data, and expired sb-* cookies", async () => {
    const res = await signoutRoute.POST(
      makeReq("http://localhost:3000/api/auth/signout", {
        method: "POST",
        headers: {
          cookie:
            "sb-fqmvtqmmbmyfraibqbmt-auth-token.0=chunk0; sb-fqmvtqmmbmyfraibqbmt-auth-token.1=chunk1; cp_theme=light",
        },
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, private");
    expect(res.headers.get("clear-site-data")).toBe('"cache"');
    const setCookies =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [res.headers.get("set-cookie") ?? ""];
    const joinedSetCookies = setCookies.join("\n");
    expect(joinedSetCookies).toContain("sb-fqmvtqmmbmyfraibqbmt-auth-token.0=");
    expect(joinedSetCookies).toContain("sb-fqmvtqmmbmyfraibqbmt-auth-token.1=");
    expect(joinedSetCookies).toContain("Max-Age=0");
    expect(joinedSetCookies).not.toContain("cp_theme=");
  });
});

describe("Phase 3 — Cron Timing-Safe Authorization, Anti-Self-Elevation & Error Sanitization", () => {
  it("rejects missing or invalid CRON_SECRET with 401 across all 3 cron routes", async () => {
    for (const handler of [
      cronEscalationsRoute.POST,
      cronNotificationsRoute.POST,
      cronStorageCleanupRoute.POST,
    ]) {
      const missingRes = await handler(
        makeReq("http://localhost:3000/api/internal/cron/test", { method: "POST" })
      );
      expect(missingRes.status).toBe(401);
      expect(missingRes.headers.get("cache-control")).toBe("no-store, private");

      const wrongRes = await handler(
        makeReq("http://localhost:3000/api/internal/cron/test", {
          method: "POST",
          headers: { authorization: "Bearer wrong-secret-value" },
        })
      );
      expect(wrongRes.status).toBe(401);
    }
  });

  it("executes cron workers when valid CRON_SECRET is provided", async () => {
    const res = await cronEscalationsRoute.POST(
      makeReq("http://localhost:3000/api/internal/cron/escalations", {
        method: "POST",
        headers: {
          authorization: "Bearer super-secure-cron-secret-value-over-24-chars",
        },
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, private");
    expect(mockState.cronEscalationRuns).toBe(1);
    const body = await res.json();
    expect(body).toEqual({ scannedCount: 2, escalatedCount: 1 });
  });

  it("prevents Institutional Management self-elevation on POST /api/admin/role-assignments", async () => {
    mockState.authUserId = MGMT_ID;
    mockState.identity = {
      userId: MGMT_ID,
      email: "mgmt@rcpit.ac.in",
      fullName: "Admin User",
      role: "Institutional Management",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Institutional Management"],
    };

    const res = await adminRoleAssignmentsRoute.POST(
      makeReq("http://localhost:3000/api/admin/role-assignments", {
        method: "POST",
        body: {
          targetUserId: MGMT_ID,
          roleCode: "Director",
        },
      })
    );
    expect(res.status).toBe(403);
  });

  it("never leaks stack traces or raw DB error strings on unexpected 500 failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockState.authUserId = STUDENT_ID;
    mockState.identity = {
      userId: STUDENT_ID,
      email: "student@rcpit.ac.in",
      fullName: "Test Student",
      role: "Student",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Student"],
    };
    mockState.throwUnexpectedDbError = true;

    const res = await complaintsRoute.GET(
      makeReq("http://localhost:3000/api/complaints")
    );
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store, private");
    const text = await res.text();
    expect(text).not.toContain("postgres://");
    expect(text).not.toContain("supersecret");
    expect(text).not.toContain("public.complaints");
    expect(text).not.toContain("Error:");
    const json = JSON.parse(text);
    expect(json.error.code).toBe("INTERNAL_ERROR");
    expect(typeof json.error.correlationId).toBe("string");
  });

  it("serves public active departments cleanly with no-store security headers on GET /api/public/departments", async () => {
    const res = await publicDepartmentsRoute.GET(
      makeReq("http://localhost:3000/api/public/departments")
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, private");
    const json = (await res.json()) as {
      departments: Array<{ id: string; code: string; name: string }>;
    };
    expect(json.departments).toHaveLength(2);
    expect(json.departments[0]).toEqual({
      id: "77777777-7777-4777-8777-777777777777",
      code: "COMP",
      name: "Computer Engineering",
    });
  });

  it("enforces controlled onboarding and zero self-elevation on POST /api/auth/register", async () => {
    const deptId = "77777777-7777-4777-8777-777777777777";

    // 1. Approved-domain Student activates cleanly
    const activeStudentRes = await authRegisterRoute.POST(
      makeReq("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: {
          requestedRole: "Student",
          fullName: "Aarav Patil",
          institutionalCode: "STU-2026-001",
          email: "aarav@rcpit.ac.in",
          departmentId: deptId,
          courseProgram: "B.Tech COMP",
          academicYear: "Third Year",
          password: "CampusUser2026!",
          acceptedTerms: true,
        },
      })
    );
    expect(activeStudentRes.status).toBe(201);
    expect(activeStudentRes.headers.get("cache-control")).toBe("no-store, private");
    expect(await activeStudentRes.json()).toMatchObject({
      status: "active",
      roleStatus: "activated_student_domain",
    });

    // 2. Non-approved-domain Student stays pending_approval
    const pendingStudentRes = await authRegisterRoute.POST(
      makeReq("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: {
          requestedRole: "Student",
          fullName: "Neha Joshi",
          institutionalCode: "STU-2026-002",
          email: "neha@external-org.example",
          departmentId: deptId,
          password: "CampusUser2026!",
          acceptedTerms: true,
        },
      })
    );
    expect(pendingStudentRes.status).toBe(201);
    expect(await pendingStudentRes.json()).toMatchObject({
      status: "pending_approval",
      roleStatus: "pending_domain_verification",
    });

    // 3. Privileged roles NEVER self-activate on public signup
    for (const privRole of ["Faculty", "HOD", "Director", "Institutional Management"]) {
      const privRes = await authRegisterRoute.POST(
        makeReq("http://localhost:3000/api/auth/register", {
          method: "POST",
          body: {
            requestedRole: privRole,
            fullName: "Staff Applicant",
            institutionalCode: `EMP-${privRole}`,
            email: `${privRole.toLowerCase().replace(/\s+/g, ".")}@rcpit.ac.in`,
            departmentId: deptId,
            password: "CampusUser2026!",
            acceptedTerms: true,
          },
        })
      );
      expect(privRes.status).toBe(201);
      expect(await privRes.json()).toMatchObject({
        status: "pending_approval",
        roleStatus: "pending_admin_approval",
      });
    }

    // 4. Duplicate email returns 409 Conflict
    mockState.duplicateRegisterEmail = true;
    const dupRes = await authRegisterRoute.POST(
      makeReq("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: {
          requestedRole: "Student",
          fullName: "Duplicate User",
          institutionalCode: "STU-2026-999",
          email: "aarav@rcpit.ac.in",
          departmentId: deptId,
          password: "CampusUser2026!",
          acceptedTerms: true,
        },
      })
    );
    expect(dupRes.status).toBe(409);

    // 5. Weak password rejects with 422
    const weakRes = await authRegisterRoute.POST(
      makeReq("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: {
          requestedRole: "Student",
          fullName: "Weak Pw",
          institutionalCode: "STU-2026-003",
          email: "weak@rcpit.ac.in",
          departmentId: deptId,
          password: "onlyletters",
          acceptedTerms: true,
        },
      })
    );
    expect(weakRes.status).toBe(422);
  });

  it("handles POST /api/auth/forgot-password safely without email enumeration & surfaces selectedRole guidance on /api/auth/login", async () => {
    const forgotRes = await authForgotPasswordRoute.POST(
      makeReq("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        body: { email: "anyone@rcpit.ac.in" },
      })
    );
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.headers.get("cache-control")).toBe("no-store, private");
    expect(mockState.resetEmailsRequested).toEqual(["anyone@rcpit.ac.in"]);

    // Login ignores client selectedRole for access & routes cleanly to server-verified role portal
    mockState.oauthAccountStatus = "active";
    mockState.oauthRole = "Student";
    const loginRes = await authLoginRoute.POST(
      makeReq("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: {
          email: "student@rcpit.ac.in",
          password: "Password123!",
          selectedRole: "Director",
          rememberMe: false,
        },
      })
    );
    expect(loginRes.status).toBe(200);
    const loginJson = (await loginRes.json()) as {
      provisionedRole: string;
      redirectPath: string;
      roleMismatchNotice: string | null;
      rememberMe: boolean;
    };
    expect(loginJson.provisionedRole).toBe("Student");
    expect(loginJson.redirectPath).toBe("/student");
    expect(loginJson.roleMismatchNotice).toContain("Student");
    expect(loginJson.rememberMe).toBe(false);
  });

  it("enforces authentication, anti-self-elevation & safe edits on /api/profile and handler isolation on /api/complaints/notes", async () => {
    // 1. Unauthenticated /api/profile returns 401
    mockState.authUserId = null;
    mockState.identity = null;
    const unauthProfile = await profileRoute.GET(
      makeReq("http://localhost:3000/api/profile")
    );
    expect(unauthProfile.status).toBe(401);

    // 2. Authenticated Student GET /api/profile returns profile + no-store
    mockState.authUserId = STUDENT_ID;
    mockState.identity = {
      userId: STUDENT_ID,
      email: "student@rcpit.ac.in",
      fullName: "Test Student",
      role: "Student",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Student"],
    };
    const getProfRes = await profileRoute.GET(
      makeReq("http://localhost:3000/api/profile")
    );
    expect(getProfRes.status).toBe(200);
    expect(getProfRes.headers.get("cache-control")).toBe("no-store, private");
    const profJson = (await getProfRes.json()) as UserProfileDetailsDto;
    expect(profJson.role).toBe("Student");
    expect(profJson.notificationPreferences.inAppEnabled).toBe(true);

    // 3. PATCH /api/profile blocks self-elevation / department edits with 403
    for (const forbiddenPayload of [
      { role: "Director" },
      { departmentId: "77777777-7777-4777-8777-777777777777" },
      { accountStatus: "suspended" },
      { email: "hijack@rcpit.ac.in" },
    ]) {
      const forbiddenRes = await profileRoute.PATCH(
        makeReq("http://localhost:3000/api/profile", {
          method: "PATCH",
          body: forbiddenPayload,
        })
      );
      expect(forbiddenRes.status).toBe(403);
    }

    // 4. PATCH /api/profile safely updates fullName + notification preferences
    const okPatchRes = await profileRoute.PATCH(
      makeReq("http://localhost:3000/api/profile", {
        method: "PATCH",
        body: {
          fullName: "Aarav Deshmukh Updated",
          notificationPreferences: {
            channels: [
              {
                eventType: "status_changed",
                inAppEnabled: false,
                emailEnabled: true,
              },
            ],
          },
        },
      })
    );
    expect(okPatchRes.status).toBe(200);
    const patchedJson = (await okPatchRes.json()) as UserProfileDetailsDto;
    expect(patchedJson.fullName).toBe("Aarav Deshmukh Updated");
    expect(patchedJson.notificationPreferences.inAppEnabled).toBe(false);

    // 5. GET /api/complaints/notes strictly forbids Student and Institutional Management
    const stuNotes = await complaintNotesRoute.GET(
      makeReq("http://localhost:3000/api/complaints/notes")
    );
    expect(stuNotes.status).toBe(403);

    mockState.authUserId = MGMT_ID;
    mockState.identity = {
      userId: MGMT_ID,
      email: "mgmt@rcpit.ac.in",
      fullName: "Test Management",
      role: "Institutional Management",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Institutional Management"],
    };
    const mgmtNotes = await complaintNotesRoute.GET(
      makeReq("http://localhost:3000/api/complaints/notes")
    );
    expect(mgmtNotes.status).toBe(403);

    // 6. Faculty receives scoped internal notes with no-store
    mockState.authUserId = "66666666-6666-4666-8666-666666666666";
    mockState.identity = {
      userId: "66666666-6666-4666-8666-666666666666",
      email: "faculty@rcpit.ac.in",
      fullName: "Test Faculty",
      role: "Faculty",
      departmentId: "77777777-7777-4777-8777-777777777777",
      accountStatus: "active",
      activeRoles: ["Faculty"],
    };
    const facNotes = await complaintNotesRoute.GET(
      makeReq("http://localhost:3000/api/complaints/notes")
    );
    expect(facNotes.status).toBe(200);
    expect(facNotes.headers.get("cache-control")).toBe("no-store, private");
    const notesPayload = (await facNotes.json()) as {
      items: Array<{ trackingRef: string; body: string }>;
    };
    expect(notesPayload.items).toHaveLength(1);
    expect(notesPayload.items[0]?.trackingRef).toBe("CMP-2026-NOTE1");
  });

  it("supports 1-click role request approval, enriched directory listing, and hardened post-login redirects", async () => {
    mockState.authUserId = MGMT_ID;
    mockState.identity = {
      userId: MGMT_ID,
      email: "mgmt@rcpit.ac.in",
      fullName: "Admin User",
      role: "Institutional Management",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Institutional Management"],
    };

    const dirRes = await adminRoleAssignmentsRoute.GET(
      makeReq("http://localhost:3000/api/admin/role-assignments")
    );
    expect(dirRes.status).toBe(200);
    expect(dirRes.headers.get("cache-control")).toBe("no-store, private");
    const dirJson = (await dirRes.json()) as {
      provisioningRequests: Array<{ requested_role_code?: string }>;
    };
    expect(dirJson.provisioningRequests[0]?.requested_role_code).toBe("HOD");

    const approveRes = await adminRoleAssignmentsRoute.POST(
      makeReq("http://localhost:3000/api/admin/role-assignments", {
        method: "POST",
        body: {
          action: "approve_request",
          data: {
            requestId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          },
        },
      })
    );
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as {
      userId: string;
      roleCode: string;
      departmentId: string | null;
      status: string;
    };
    expect(approveJson).toMatchObject({
      userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      roleCode: "HOD",
      departmentId: "77777777-7777-4777-8777-777777777777",
      status: "approved",
    });

    const selfApproveRes = await adminRoleAssignmentsRoute.POST(
      makeReq("http://localhost:3000/api/admin/role-assignments", {
        method: "POST",
        body: {
          action: "approve_request",
          data: {
            requestId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          },
        },
      })
    );
    expect(selfApproveRes.status).toBe(403);

    // Approved HOD with stale next=/pending-approval or /student redirects strictly to /hod
    mockState.oauthAccountStatus = "active";
    mockState.oauthRole = "HOD";
    const hodLoginRes = await authLoginRoute.POST(
      makeReq("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: {
          email: "soham21@gmail.com",
          password: "Password123!",
          next: "/pending-approval",
          selectedRole: "HOD",
        },
      })
    );
    expect(hodLoginRes.status).toBe(200);
    expect(hodLoginRes.headers.get("cache-control")).toBe("no-store, private");
    const hodLoginJson = (await hodLoginRes.json()) as { redirectPath: string };
    expect(hodLoginJson.redirectPath).toBe("/hod");

    mockState.oauthRole = "Faculty";
    const facLoginRes = await authLoginRoute.POST(
      makeReq("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: {
          email: "faculty@rcpit.ac.in",
          password: "Password123!",
          next: "/student/complaints",
          selectedRole: "Faculty",
        },
      })
    );
    expect(facLoginRes.status).toBe(200);
    const facLoginJson = (await facLoginRes.json()) as { redirectPath: string };
    expect(facLoginJson.redirectPath).toBe("/faculty");

    // Director approval ALWAYS normalizes departmentId=null, and Set active on 0-role user is blocked (422)
    mockState.authUserId = MGMT_ID;
    mockState.identity = {
      userId: MGMT_ID,
      email: "mgmt@rcpit.ac.in",
      fullName: "Admin User",
      role: "Institutional Management",
      departmentId: null,
      accountStatus: "active",
      activeRoles: ["Institutional Management"],
    };

    const dirApproveRes = await adminRoleAssignmentsRoute.POST(
      makeReq("http://localhost:3000/api/admin/role-assignments", {
        method: "POST",
        body: {
          action: "approve_request",
          data: {
            requestId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          },
        },
      })
    );
    expect(dirApproveRes.status).toBe(200);
    const dirApproveJson = (await dirApproveRes.json()) as {
      roleCode: string;
      departmentId: string | null;
      status: string;
    };
    expect(dirApproveJson).toMatchObject({
      roleCode: "Director",
      departmentId: null,
      status: "approved",
    });

    const dirManualGrantRes = await adminRoleAssignmentsRoute.POST(
      makeReq("http://localhost:3000/api/admin/role-assignments", {
        method: "POST",
        body: {
          action: "grant_role",
          data: {
            targetUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            roleCode: "Director",
            departmentId: "77777777-7777-4777-8777-777777777777",
          },
        },
      })
    );
    expect(dirManualGrantRes.status).toBe(201);
    const dirManualJson = (await dirManualGrantRes.json()) as {
      roleCode: string;
      departmentId: string | null;
    };
    expect(dirManualJson.departmentId).toBeNull();

    const blockedSetActiveRes = await adminRoleAssignmentsRoute.POST(
      makeReq("http://localhost:3000/api/admin/role-assignments", {
        method: "POST",
        body: {
          action: "update_status",
          data: {
            targetUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            accountStatus: "active",
          },
        },
      })
    );
    expect(blockedSetActiveRes.status).toBe(422);

    // Director login resolves /director
    mockState.oauthAccountStatus = "active";
    mockState.oauthRole = "Director";
    const dirLoginRes = await authLoginRoute.POST(
      makeReq("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: {
          email: "director@rcpit.ac.in",
          password: "Password123!",
          next: "/pending-approval",
          selectedRole: "Student",
        },
      })
    );
    expect(dirLoginRes.status).toBe(200);
    expect(((await dirLoginRes.json()) as { redirectPath: string }).redirectPath).toBe(
      "/director"
    );

    // Registration: Director allowed with departmentId=null, Faculty blocked without departmentId
    const dirRegRes = await authRegisterRoute.POST(
      makeReq("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: {
          requestedRole: "Director",
          fullName: "Dr. Director",
          institutionalCode: "DIR-101",
          email: "director.new@gmail.com",
          departmentId: null,
          password: "Password123",
          acceptedTerms: true,
        },
      })
    );
    expect(dirRegRes.status).toBe(201);

    const facNoDeptRegRes = await authRegisterRoute.POST(
      makeReq("http://localhost:3000/api/auth/register", {
        method: "POST",
        body: {
          requestedRole: "Faculty",
          fullName: "Prof. Missing Dept",
          institutionalCode: "FAC-NO-DEPT",
          email: "fac.nodept@gmail.com",
          departmentId: null,
          password: "Password123",
          acceptedTerms: true,
        },
      })
    );
    expect(facNoDeptRegRes.status).toBe(422);
  });
});
