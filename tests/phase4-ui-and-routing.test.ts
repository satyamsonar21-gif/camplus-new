import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { describe, it, expect, vi } from "vitest";
import { ApplicationError } from "@/shared/application";
import { DomainError, type CampusRole } from "@/shared/domain";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  redactComplaintDetailForRole,
  type RawComplaintDetailRecord,
} from "@/modules/complaints";
import {
  ListActiveReferenceTaxonomyUseCase,
  ListAssignableHandlersUseCase,
  type AdministrationRepositoryPort,
} from "@/modules/administration";
import {
  resolveRoleGuard,
  requireRoleAccess,
  type RequestContainerType,
} from "@/app/(roles)/_lib/role-guard";
import {
  ComplaintDetailWorkspace,
  HandlerNotesView,
  type AllowedTransitionView,
  type ComplaintTaxonomyView,
} from "@/modules/complaints/presentation";
import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import { RoleGovernanceConsole } from "@/modules/administration/presentation";
import { LoginForm, PendingApprovalActions, RegisterForm } from "@/modules/identity/presentation";
import { StudentFaqClient } from "@/app/(roles)/student/faq/FaqClient";
import HomePage from "@/app/page";
import RegisterPage from "@/app/(auth)/register/page";
import {
  ActionRequiredBanner,
  AppShell,
  Breadcrumbs,
  ComplaintTimeline,
  ComplaintWorkflowBriefing,
  ConflictModal,
  DonutChartCard,
  KpiCard,
  LifecycleStepper,
  MotionProvider,
  ProfileSettingsView,
  ToastProvider,
  TrendLineChartCard,
  formatUtcToLocal,
  getRoleNavItems,
  getRoleTheme,
} from "@/presentation";

const redirectMock = vi.fn((url: string) => {
  const err = new Error(`NEXT_REDIRECT:${url}`);
  throw err;
});

vi.mock("server-only", () => ({}));
vi.mock("@/shared/infrastructure/composition", () => ({
  createRequestContainer: async () => ({
    resolveCallerIdentity: async () => {
      throw new ApplicationError("UNAUTHENTICATED", "No session", 401);
    },
  }),
  createAuthCallbackContainer: async () => ({
    listPublicDepartmentsUseCase: {
      execute: async () => [
        {
          id: "11111111-1111-4111-8111-111111111111",
          code: "COMP",
          name: "Computer Engineering",
        },
      ],
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
    push: vi.fn(),
  }),
  usePathname: () => "/student",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    prefetch?: boolean;
    [key: string]: unknown;
  }) => {
    const anchorProps = { ...props };
    delete anchorProps.prefetch;
    return React.createElement("a", { href, ...anchorProps }, children);
  },
}));

function makeActor(
  role: CampusRole,
  accountStatus: VerifiedIdentityContext["accountStatus"] = "active",
  departmentId: string | null = "11111111-1111-4111-8111-111111111111"
): VerifiedIdentityContext {
  return {
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: `${role.toLowerCase().replace(/\s+/g, ".")}@campus.edu`,
    fullName: `Test ${role}`,
    accountStatus,
    role,
    activeRoles: [role],
    departmentId,
  };
}

const SAMPLE_TAXONOMY: ComplaintTaxonomyView = {
  departments: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      code: "CSE",
      name: "Computer Science",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      code: "HOSTEL",
      name: "Hostel Administration",
    },
  ],
  categories: [
    {
      id: "33333333-3333-4333-8333-333333333333",
      code: "INFRA",
      name: "Infrastructure",
      defaultDepartmentId: "11111111-1111-4111-8111-111111111111",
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

function makeRawComplaint(
  status: RawComplaintDetailRecord["status"]
): RawComplaintDetailRecord {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    trackingRef: "CMP-2026-PHASE4TEST",
    creatorId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    departmentId: "11111111-1111-4111-8111-111111111111",
    categoryId: "33333333-3333-4333-8333-333333333333",
    title: "Broken HVAC in Main Lab",
    description: "Air conditioning unit has leaked water near lab benches.",
    status,
    priority: "High",
    sensitivityLevel: "standard",
    currentAssigneeId: "55555555-5555-4555-8555-555555555555",
    recurrenceOfComplaintId: null,
    slaDueAt: "2026-12-02T17:00:00.000Z",
    slaPausedAt: null,
    escalationLevel: 1,
    resolutionSummary:
      status === "Closed" || status === "Resolved"
        ? "Replaced faulty compressor valve and tested cooling."
        : null,
    resolvedAt:
      status === "Closed" || status === "Resolved"
        ? "2026-11-28T10:00:00.000Z"
        : null,
    closedAt: status === "Closed" ? "2026-11-29T10:00:00.000Z" : null,
    version: 3,
    createdAt: "2026-11-25T09:00:00.000Z",
    updatedAt: "2026-11-29T10:00:00.000Z",
    auditHistory: [
      {
        id: 1,
        actionType: "STATUS_CHANGED",
        fromStatus: "Submitted",
        toStatus: "In progress",
        isInternal: false,
        publicSummary: "Technician dispatched for inspection.",
        actorRoleSnapshot: "Faculty",
        actorId: "55555555-5555-4555-8555-555555555555",
        metadata: { internalTicket: "INT-999" },
        correlationId: "corr-1",
        createdAt: "2026-11-26T10:00:00.000Z",
      },
      {
        id: 2,
        actionType: "INTERNAL_ESCALATION_NOTE",
        fromStatus: "In progress",
        toStatus: "In progress",
        isInternal: true,
        publicSummary: "CONFIDENTIAL_INTERNAL_MEMO_DO_NOT_SHOW_STUDENT",
        actorRoleSnapshot: "HOD",
        actorId: "66666666-6666-4666-8666-666666666666",
        metadata: { auditFlag: "SECRET_META" },
        correlationId: "corr-2",
        createdAt: "2026-11-27T10:00:00.000Z",
      },
    ],
    clarifications: [
      {
        id: "77777777-7777-4777-8777-777777777771",
        messageType: "request",
        visibility: "complainant_and_handlers",
        body: "Which bay number in the lab is leaking?",
        authorId: "55555555-5555-4555-8555-555555555555",
        authorRoleSnapshot: "Faculty",
        createdAt: "2026-11-26T11:00:00.000Z",
      },
      {
        id: "77777777-7777-4777-8777-777777777772",
        messageType: "handler_note",
        visibility: "handlers_only",
        body: "INTERNAL_HANDLERS_ONLY_NOTE_BUDGET_CONCERN",
        authorId: "66666666-6666-4666-8666-666666666666",
        authorRoleSnapshot: "HOD",
        createdAt: "2026-11-26T12:00:00.000Z",
      },
    ],
    attachments: [
      {
        id: "88888888-8888-4888-8888-888888888888",
        originalFilename: "leak-photo.jpg",
        mimeType: "image/jpeg",
        byteSize: 20480,
        verifiedAt: "2026-11-25T09:05:00.000Z",
      },
    ],
  };
}

describe("Phase 4 — Server-Side Role Guarding & Redirection", () => {
  it("redirects unauthenticated callers to /login", async () => {
    const mockContainerFactory = async () =>
      ({
        resolveCallerIdentity: async () => {
          throw new ApplicationError(
            "UNAUTHENTICATED",
            "Authentication required",
            401
          );
        },
      }) as unknown as RequestContainerType;

    const result = await resolveRoleGuard("Student", mockContainerFactory);
    expect(result).toEqual({ authorized: false, redirectTo: "/login" });

    redirectMock.mockClear();
    await expect(
      requireRoleAccess("Student", mockContainerFactory)
    ).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("redirects pending_approval / suspended / deactivated users to /pending-approval", async () => {
    const mockContainerFactory = async () =>
      ({
        resolveCallerIdentity: async () => {
          throw new DomainError(
            "FORBIDDEN",
            "Account is pending approval or inactive."
          );
        },
      }) as unknown as RequestContainerType;

    const result = await resolveRoleGuard("HOD", mockContainerFactory);
    expect(result).toEqual({
      authorized: false,
      redirectTo: "/pending-approval",
    });

    redirectMock.mockClear();
    await expect(
      requireRoleAccess("HOD", mockContainerFactory)
    ).rejects.toThrow("NEXT_REDIRECT:/pending-approval");
  });

  it("redirects cross-role callers strictly to their own authorized portal", async () => {
    const cases: Array<[CampusRole, CampusRole, string]> = [
      ["Student", "Director", "/student"],
      ["Faculty", "HOD", "/faculty"],
      ["HOD", "Institutional Management", "/hod"],
      ["Director", "Student", "/director"],
      ["Institutional Management", "Faculty", "/management"],
    ];

    for (const [actualRole, requestedRole, expectedPath] of cases) {
      const result = await resolveRoleGuard(requestedRole, async () =>
        ({
          resolveCallerIdentity: async () => makeActor(actualRole),
        }) as unknown as RequestContainerType
      );
      expect(result).toEqual({ authorized: false, redirectTo: expectedPath });
    }
  });

  it("authorizes matching active role callers without redirection", async () => {
    const actor = makeActor("Director", "active", null);
    const result = await resolveRoleGuard("Director", async () =>
      ({
        resolveCallerIdentity: async () => actor,
      }) as unknown as RequestContainerType
    );
    expect(result.authorized).toBe(true);
    if (result.authorized) {
      expect(result.actor.role).toBe("Director");
    }
  });
});

describe("Phase 4 — Closed Complaint Immutability & Student Redaction in UI", () => {
  const sampleTransitions: readonly AllowedTransitionView[] = [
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
      toStatus: "In progress",
      allowedRole: "Student",
      requiresReason: true,
      requiresAssignee: false,
      requiresTargetDepartment: false,
      requiresResolutionSummary: false,
      disputeWindowHours: 72,
      isActive: true,
    },
  ];

  it("disables all mutation forms and renders Report Recurrence on Closed complaint for Student", () => {
    const closedDto = redactComplaintDetailForRole(
      makeRawComplaint("Closed"),
      "Student"
    );

    const html = renderToStaticMarkup(
      React.createElement(ComplaintDetailWorkspace, {
        role: "Student",
        backHref: "/student/complaints",
        initialDetail: closedDto,
        taxonomy: SAMPLE_TAXONOMY,
        allowedTransitions: sampleTransitions,
      })
    );

    expect(html).toContain("Closed complaint — read-only record");
    expect(html).toContain("Report Recurrence");
    expect(html).toContain(
      "/student/submit?recurrenceOf=44444444-4444-4444-8444-444444444444&amp;ref=CMP-2026-PHASE4TEST"
    );
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain("Send Response");
    expect(html).not.toContain("Workflow Actions");
  });

  it("never leaks internal notes, internal timeline events, or SLA telemetry in Student detail UI (TC-08)", () => {
    const activeDto = redactComplaintDetailForRole(
      makeRawComplaint("In progress"),
      "Student"
    );

    const studentHtml = renderToStaticMarkup(
      React.createElement(ComplaintDetailWorkspace, {
        role: "Student",
        backHref: "/student/complaints",
        initialDetail: activeDto,
        taxonomy: SAMPLE_TAXONOMY,
        allowedTransitions: [],
      })
    );

    expect(studentHtml).toContain("Technician dispatched for inspection.");
    expect(studentHtml).toContain("Which bay number in the lab is leaking?");
    expect(studentHtml).toContain("Clarification replies open automatically");
    expect(studentHtml).not.toContain("Send Response");
    expect(studentHtml).not.toContain(
      "CONFIDENTIAL_INTERNAL_MEMO_DO_NOT_SHOW_STUDENT"
    );
    expect(studentHtml).not.toContain("INTERNAL_HANDLERS_ONLY_NOTE_BUDGET_CONCERN");
    expect(studentHtml).not.toContain("SLA Target");
    expect(studentHtml).toContain("Workflow Progression");
    expect(studentHtml).not.toContain("Confidential Internal Note");
    expect(studentHtml).not.toContain("Escalation Level");
    expect(studentHtml).not.toContain("Handlers only");

    // Verify Student in Awaiting information sees active Send Response form
    const awaitingDto = redactComplaintDetailForRole(
      makeRawComplaint("Awaiting information"),
      "Student"
    );
    const awaitingHtml = renderToStaticMarkup(
      React.createElement(ComplaintDetailWorkspace, {
        role: "Student",
        backHref: "/student/complaints",
        initialDetail: awaitingDto,
        taxonomy: SAMPLE_TAXONOMY,
        allowedTransitions: sampleTransitions,
      })
    );
    expect(awaitingHtml).toContain("Send Response");
    expect(awaitingHtml).toContain("Reply Requested");

    // Verify Faculty DOES receive internal telemetry and internal notes
    const facultyDto = redactComplaintDetailForRole(
      makeRawComplaint("In progress"),
      "Faculty"
    );
    const facultyHtml = renderToStaticMarkup(
      React.createElement(ComplaintDetailWorkspace, {
        role: "Faculty",
        backHref: "/faculty",
        initialDetail: facultyDto,
        taxonomy: SAMPLE_TAXONOMY,
        allowedTransitions: sampleTransitions,
      })
    );
    expect(facultyHtml).toContain("Workflow Progression");
    expect(facultyHtml).toContain("Confidential Internal Note");
    expect(facultyHtml).toContain("INTERNAL_HANDLERS_ONLY_NOTE_BUDGET_CONCERN");
    expect(facultyHtml).toContain("SLA Target");
    expect(facultyHtml).toContain("Mark as Resolved");
    expect(facultyHtml).toContain("Workflow Status Updated");

    // Verify Action Taken on Resolved Student view + Reporter & Escalations on HOD/Director view
    const resolvedStudentDto = redactComplaintDetailForRole(
      {
        ...makeRawComplaint("Resolved"),
        resolutionSummary: "Replaced faulty lab projector cable.",
        resolvedAt: "2026-12-01T09:00:00Z",
        resolvedByRole: "Faculty",
        reporter: {
          fullName: "Satyam Student",
          email: "satyam21@gmail.com",
          institutionalCode: "STU-IT-2026",
          departmentId: "11111111-1111-4111-8111-111111111111",
        },
        escalations: [
          {
            id: "esc-ui-1",
            escalationLevel: 1,
            triggerType: "manual",
            targetRoleCode: "HOD",
            targetDepartmentId: "11111111-1111-4111-8111-111111111111",
            reason: "Needs department budget approval",
            status: "open",
            triggeredByName: "Krushna Patil",
            triggeredByRole: "Faculty",
            createdAt: "2026-12-01T08:00:00Z",
          },
        ],
      },
      "Student"
    );
    const resolvedStudentHtml = renderToStaticMarkup(
      React.createElement(ComplaintDetailWorkspace, {
        role: "Student",
        backHref: "/student/complaints",
        initialDetail: resolvedStudentDto,
        taxonomy: SAMPLE_TAXONOMY,
        allowedTransitions: [],
      })
    );
    expect(resolvedStudentHtml).toContain("Action Taken on Your Complaint");
    expect(resolvedStudentHtml).toContain("Replaced faulty lab projector cable.");
    expect(resolvedStudentHtml).toContain("Resolved By: Faculty");
    expect(resolvedStudentHtml).not.toContain("Needs department budget approval");
    expect(resolvedStudentHtml).not.toContain("STU-IT-2026");

    const directorEscalatedDto = redactComplaintDetailForRole(
      {
        ...makeRawComplaint("Escalated"),
        reporter: {
          fullName: "Satyam Student",
          email: "satyam21@gmail.com",
          institutionalCode: "STU-IT-2026",
          departmentId: "11111111-1111-4111-8111-111111111111",
        },
        escalations: [
          {
            id: "esc-ui-1",
            escalationLevel: 1,
            triggerType: "manual",
            targetRoleCode: "HOD",
            targetDepartmentId: "11111111-1111-4111-8111-111111111111",
            reason: "Needs department budget approval",
            status: "open",
            triggeredByName: "Krushna Patil",
            triggeredByRole: "Faculty",
            createdAt: "2026-12-01T08:00:00Z",
          },
          {
            id: "esc-ui-2",
            escalationLevel: 2,
            triggerType: "manual",
            targetRoleCode: "Director",
            targetDepartmentId: null,
            reason: "Needs institutional capital approval",
            status: "open",
            triggeredByName: "Soham",
            triggeredByRole: "HOD",
            createdAt: "2026-12-01T08:30:00Z",
          },
        ],
      },
      "Director"
    );
    const directorHtml = renderToStaticMarkup(
      React.createElement(ComplaintDetailWorkspace, {
        role: "Director",
        backHref: "/director/complaints",
        initialDetail: directorEscalatedDto,
        taxonomy: SAMPLE_TAXONOMY,
        allowedTransitions: sampleTransitions,
      })
    );
    expect(directorHtml).toContain("Submitted By (Student Reporter)");
    expect(directorHtml).toContain("STU-IT-2026");
    expect(directorHtml).toContain("satyam21@gmail.com");
    expect(directorHtml).toContain("Escalation History &amp; Reasons (2)");
    expect(directorHtml).toContain("Needs department budget approval");
    expect(directorHtml).toContain("Needs institutional capital approval");

    // Verify reusable ComplaintTimeline & ComplaintWorkflowBriefing rendering
    const timelineHtml = renderToStaticMarkup(
      React.createElement(MotionProvider, null,
        React.createElement(ComplaintTimeline, {
          events: [
            {
              id: 1,
              actionType: "RESOLUTION_DISPUTED",
              fromStatus: "Resolved",
              toStatus: "In progress",
              summary: "Projector still flickers.",
              actorRole: "Student",
              createdAt: "2026-12-01T10:00:00Z",
            },
          ],
          isStudent: true,
          attachmentCount: 2,
        })
      )
    );
    expect(timelineHtml).toContain("Resolution Disputed (Reopened for Review)");
    expect(timelineHtml).toContain("Reopened Stage");
    expect(timelineHtml).not.toContain("Confidential Notes");

    const briefingHtml = renderToStaticMarkup(
      React.createElement(ComplaintWorkflowBriefing, {
        role: "Director",
        status: "Escalated",
        hasAssignee: true,
        currentAssigneeLabel: "Dr. Lab Coordinator (Faculty)",
        slaDueAtLabel: "02 Dec 2026, 10:30 pm",
        slaUrgencyLabel: "Overdue",
        escalationLevel: 2,
        wasReopened: true,
        wasReassigned: true,
        lastEvent: null,
        latestEscalationEvent: {
          id: 9,
          actionType: "COMPLAINT_ESCALATED",
          fromStatus: "In progress",
          toStatus: "Escalated",
          summary: "Requires hardware replacement approval.",
          actorRole: "HOD",
          createdAt: "2026-12-01T12:00:00Z",
        },
      })
    );
    expect(briefingHtml).toContain("SLA Overdue");
    expect(briefingHtml).toContain("Reopened after Dispute");
    expect(briefingHtml).toContain("Handler Reassigned");
    expect(briefingHtml).toContain("Requires hardware replacement approval.");
  });

  it("renders k-anonymity suppression labels accurately in AnalyticsDashboardPanel", () => {
    const html = renderToStaticMarkup(
      React.createElement(AnalyticsDashboardPanel, {
        summary: {
          totalVisibleCount: null,
          openCount: 12,
          escalatedCount: null,
          resolvedCount: 8,
          closedCount: 5,
          categoryBreakdown: [
            {
              key: "INFRA",
              label: "Infrastructure",
              count: null,
              suppressed: true,
            },
          ],
          kAnonymityThresholdApplied: 5,
        },
        heading: "Department Analytics",
        subtitle: "Test summary",
        canExport: true,
      })
    );

    expect(html).toContain("Suppressed (&lt; 5)");
    expect(html).toContain("Export CSV");
    expect(html).toContain("Export JSON");
  });
});

describe("Phase 4 — Administration Taxonomy & Scoped Handler Enumeration Use Cases", () => {
  const adminRepoMock: AdministrationRepositoryPort = {
    upsertDepartment: async () => ({
      id: "1",
      code: "CSE",
      name: "CSE",
      isActive: true,
    }),
    upsertCategory: async () => ({
      id: "1",
      code: "C",
      name: "C",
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
      userId: "1",
      roleCode: "Faculty",
      departmentId: "1",
      grantedAt: "2026-11-29T00:00:00Z",
    }),
    listRoleGovernanceDirectory: async () => ({
      profiles: [],
      activeAssignments: [],
      provisioningRequests: [],
    }),
    updateAccountStatusAndRevokeSessions: async () => ({
      userId: "1",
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
    listAssignableHandlers: async (deptFilter) => [
      {
        userId: "55555555-5555-4555-8555-555555555555",
        fullName: "Dr. Lab Coordinator",
        role: "Faculty",
        departmentId: deptFilter ?? "11111111-1111-4111-8111-111111111111",
      },
    ],
  };

  it("enforces department isolation on ListAssignableHandlersUseCase", async () => {
    const useCase = new ListAssignableHandlersUseCase(adminRepoMock);

    await expect(useCase.execute(makeActor("Student"))).rejects.toThrow(
      "Only HOD, Director, or Institutional Management"
    );
    await expect(useCase.execute(makeActor("Faculty"))).rejects.toThrow(
      "Only HOD, Director, or Institutional Management"
    );

    const hod = makeActor(
      "HOD",
      "active",
      "11111111-1111-4111-8111-111111111111"
    );
    await expect(
      useCase.execute(hod, "22222222-2222-4222-8222-222222222222")
    ).rejects.toThrow("HOD cannot enumerate handlers outside their department");

    const scopedHandlers = await useCase.execute(hod, null);
    expect(scopedHandlers).toHaveLength(1);
    expect(scopedHandlers[0]?.fullName).toBe("Dr. Lab Coordinator");
    expect(scopedHandlers[0]).not.toHaveProperty("email");
  });

  it("returns active taxonomy for active verified actors", async () => {
    const useCase = new ListActiveReferenceTaxonomyUseCase(adminRepoMock);
    const taxonomy = await useCase.execute(makeActor("Student"));
    expect(taxonomy.departments).toHaveLength(2);
    expect(taxonomy.priorities.some((p) => p.studentSelectable)).toBe(true);
  });

  it("enforces NextRequest compatibility cleanly", () => {
    const req = new NextRequest("http://localhost:3000/api/reference-data/active");
    expect(req.nextUrl.pathname).toBe("/api/reference-data/active");
  });

  it("formats UTC timestamps deterministically in Asia/Kolkata without NBSP hydration mismatches", () => {
    const formatted = formatUtcToLocal("2026-12-05T17:06:43.916Z");
    expect(formatted).toBe("05 Dec 2026, 10:36 pm");
    expect(formatted).not.toMatch(/[\u00a0\u202f]/);
    expect(formatUtcToLocal(null)).toBe("—");
  });

  it("renders redesigned AppShell sidebar/canvas and LoginForm password toggle + safe OAuth fallback", async () => {
    const loginHtml = renderToStaticMarkup(
      React.createElement(LoginForm, {
        nextPath: "/student",
        oauthError: "google_oauth_unavailable",
      })
    );
    expect(loginHtml).toContain("Show password");
    expect(loginHtml).toContain("Select Your Role");
    expect(loginHtml).toContain("Forgot Password?");
    expect(loginHtml).toContain("Google SSO unavailable");
    expect(loginHtml).toContain("Google SSO is not enabled in this environment");
    expect(loginHtml).not.toContain("/api/auth/oauth/google");

    const registerHtml = renderToStaticMarkup(
      React.createElement(RegisterForm, {
        initialRole: "Faculty",
        initialDepartments: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            code: "COMP",
            name: "Computer Engineering",
          },
        ],
      })
    );
    expect(registerHtml).toContain("Select Your Institutional Role");
    expect(registerHtml).toContain("Faculty / Employee ID");
    expect(registerHtml).toContain("Computer Engineering (COMP)");
    expect(registerHtml).toContain("Password strength:");
    expect(registerHtml).toContain("Terms of Service");
    expect(registerHtml).toContain("Verification Required (Faculty)");

    const registerPageElement = await RegisterPage({
      searchParams: Promise.resolve({ role: "HOD" }),
    });
    const registerPageHtml = renderToStaticMarkup(registerPageElement);
    expect(registerPageHtml).toContain("Create Your Campus Plus Account");
    expect(registerPageHtml).toContain("Computer Engineering (COMP)");
    expect(registerPageHtml).toContain("Back to Login");
    expect(registerPageHtml).toContain("Verification Required (HOD)");

    const shellProps: Omit<React.ComponentProps<typeof AppShell>, "children"> = {
      role: "Student",
      userFullName: "Test Student",
      navItems: [
        { href: "/student", label: "Overview", icon: "overview" },
        { href: "/student/submit", label: "Submit Complaint", icon: "submit" },
      ],
      notificationsHref: "/student/notifications",
    };
    const shellHtml = renderToStaticMarkup(
      React.createElement(
        AppShell as React.ComponentType<typeof shellProps>,
        shellProps,
        React.createElement("div", null, "Portal body")
      )
    );
    expect(shellHtml).toContain("w-64");
    expect(shellHtml).toContain("max-w-7xl");
    expect(shellHtml).toContain("Overview");
    expect(shellHtml).toContain("Submit Complaint");
    expect(shellHtml).toContain("<svg");
    expect(shellHtml).toContain("#0f2e24");
    expect(shellHtml).toContain("Campus Complaint &amp; Resolution System");

    expect(getRoleTheme("Student").sidebarBgHex).toBe("#0f2e24");
    expect(getRoleTheme("Faculty").sidebarBgHex).toBe("#0c1f3f");
    expect(getRoleTheme("Faculty").accentName).toBe("Deep Navy / Blue");
    expect(getRoleTheme("HOD").sidebarBgHex).toBe("#1e163b");
    expect(getRoleTheme("Director").sidebarBgHex).toBe("#2b1d14");
    expect(getRoleTheme("Director").accentName).toBe("Deep Espresso / Orange");
    expect(getRoleTheme("Institutional Management").sidebarBgHex).toBe("#092e36");

    const donutHtml = renderToStaticMarkup(
      React.createElement(DonutChartCard, {
        title: "Complaints by Category",
        centerLabel: "Total",
        totalCount: 12,
        kThreshold: 5,
        items: [
          { key: "infra", label: "Infrastructure", count: 8, color: "#2563eb" },
          { key: "hostel", label: "Hostel", count: null, suppressed: true, color: "#10b981" },
        ],
      })
    );
    expect(donutHtml).toContain("Complaints by Category");
    expect(donutHtml).toContain("Infrastructure");
    expect(donutHtml).toContain("Privacy k=5");

    const trendHtml = renderToStaticMarkup(
      React.createElement(TrendLineChartCard, {
        title: "Complaints Trend (Last 6 Months)",
        kThreshold: 5,
        points: [
          {
            monthKey: "2026-11",
            monthLabel: "Nov",
            submittedCount: 6,
            resolvedCount: 5,
          },
        ],
      })
    );
    expect(trendHtml).toContain("Complaints Trend (Last 6 Months)");
    expect(trendHtml).toContain("Submitted");
    expect(trendHtml).toContain("Resolved");

    const profileHtml = renderToStaticMarkup(
      React.createElement(
        ToastProvider,
        null,
        React.createElement(ProfileSettingsView, {
          mode: "profile",
          initialProfile: {
            userId: "u-1",
            email: "student@rcpit.ac.in",
            fullName: "Ananya Sharma",
            institutionalCode: "STU-101",
            departmentName: "Computer Engineering",
            departmentCode: "COMP",
            courseProgram: "B.Tech",
            academicYear: "TY",
            role: "Student",
            activeRoles: ["Student"],
            accountStatus: "active",
            createdAt: "2026-12-01T00:00:00.000Z",
            notificationPreferences: {
              inAppEnabled: true,
              emailEnabled: true,
              channels: [],
            },
          },
        })
      )
    );
    expect(profileHtml).toContain("Profile &amp; Settings");
    expect(profileHtml).toContain("Personal Display Information");
    expect(profileHtml).toContain("Notification Delivery Preferences");
    expect(profileHtml).toContain("Password &amp; Security Recovery");
    expect(profileHtml).toContain("Ananya Sharma");
    expect(profileHtml).toContain("STU-101");

    const faqHtml = renderToStaticMarkup(React.createElement(StudentFaqClient));
    expect(faqHtml).toContain("Help &amp; Frequently Asked Questions");
    expect(faqHtml).toContain("Quick Guide: How to File &amp; Track a Complaint");
    expect(faqHtml).toContain("Frequently Asked Questions");
    expect(faqHtml).not.toContain("/student/knowledge-base");

    const notesHtml = renderToStaticMarkup(
      React.createElement(HandlerNotesView, {
        detailBasePath: "/faculty/complaints",
        initialNotes: [
          {
            id: "n-1",
            complaintId: "c-1",
            trackingRef: "CMP-2026-N1",
            complaintTitle: "Broken projector",
            complaintStatus: "In progress",
            departmentId: "d-1",
            body: "Checked VGA input port.",
            authorId: "f-1",
            authorRoleSnapshot: "Faculty",
            createdAt: "2026-12-01T10:00:00.000Z",
          },
        ],
      })
    );
    expect(notesHtml).toContain("CMP-2026-N1");
    expect(notesHtml).toContain("Checked VGA input port.");

    const uiHtml = renderToStaticMarkup(
      React.createElement(
        MotionProvider,
        null,
        React.createElement(
          ToastProvider,
          null,
          React.createElement(
            "div",
            null,
            React.createElement(KpiCard, {
              label: "Total Cases",
              value: 42,
              tone: "accent",
              roleAccent: "HOD",
            }),
            React.createElement(LifecycleStepper, {
              status: "Escalated",
              escalationLevel: 2,
              timelineStatuses: ["Submitted", "Under review", "Assigned", "Escalated"],
            })
          )
        )
      )
    );
    expect(uiHtml).toContain("42");
    expect(uiHtml).toContain("Escalated · L2");
    expect(uiHtml).toContain("Workflow Progression");

    const bannerHtml = renderToStaticMarkup(
      React.createElement(ActionRequiredBanner, {
        resolvedCount: 2,
        firstResolvedId: "res-1",
        awaitingInfoCount: 1,
        firstAwaitingInfoId: "aw-1",
      })
    );
    expect(bannerHtml).toContain("Action Required (3 complaints)");
    expect(bannerHtml).toContain("/student/complaints/aw-1");
    expect(bannerHtml).toContain("/student/complaints/res-1");

    expect(getRoleNavItems("HOD")?.some((n) => n.href === "/hod/analytics")).toBe(true);
    expect(getRoleNavItems("HOD")?.some((n) => n.href === "/hod/assign")).toBe(true);
    expect(getRoleNavItems("HOD")?.some((n) => n.href === "/hod/workload")).toBe(true);
    expect(getRoleNavItems("Student")?.some((n) => n.href === "/student/knowledge-base")).toBe(false);
    expect(
      getRoleNavItems("Student")?.some(
        (n) => n.href === "/student/faq" && n.label === "Help & FAQ"
      )
    ).toBe(true);
    for (const [role, slug] of [
      ["Student", "student"],
      ["Faculty", "faculty"],
      ["HOD", "hod"],
      ["Director", "director"],
      ["Institutional Management", "management"],
    ] as const) {
      const items = getRoleNavItems(role) ?? [];
      expect(
        items.some(
          (n) => n.href === `/${slug}/profile` && n.label === "Profile & Settings"
        )
      ).toBe(true);
      expect(items.some((n) => n.href.endsWith("/settings"))).toBe(false);
    }
    expect(getRoleNavItems("Faculty")?.some((n) => n.href === "/faculty/notes")).toBe(true);
    expect(getRoleNavItems("Director")?.some((n) => n.href === "/director/departments")).toBe(true);
    expect(getRoleNavItems("Management" as CampusRole)).toBeUndefined();
    expect(
      getRoleNavItems("Institutional Management")?.some(
        (n) => n.href === "/management/audit-logs"
      )
    ).toBe(true);
    expect(
      getRoleNavItems("Institutional Management")?.some(
        (n) => n.href === "/management/sla"
      )
    ).toBe(true);
    expect(
      renderToStaticMarkup(
        React.createElement(MotionProvider, null,
          React.createElement(ConflictModal, {
            open: true,
            expectedVersion: 4,
            onCancel: () => undefined,
            onReload: () => undefined,
          })
        )
      )
    ).toContain("v4");
    expect(
      renderToStaticMarkup(React.createElement(Breadcrumbs))
    ).toBe("");

    const roleConsoleHtml = renderToStaticMarkup(
      React.createElement(
        ToastProvider,
        null,
        React.createElement(RoleGovernanceConsole, {
          departments: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              code: "IT",
              name: "Information Technology",
            },
          ],
          initialDirectory: {
            profiles: [
              {
                id: "u-hod-approved",
                email: "soham21@gmail.com",
                full_name: "Soham",
                primary_department_id: "11111111-1111-4111-8111-111111111111",
                account_status: "active",
                created_at: "2026-12-07T10:57:42.000Z",
              },
              {
                id: "u-pending-faculty",
                email: "newfaculty@rcpit.ac.in",
                full_name: "Prof. Meera",
                primary_department_id: "11111111-1111-4111-8111-111111111111",
                account_status: "pending_approval",
                created_at: "2026-12-07T11:00:00.000Z",
              },
              {
                id: "u-zero-role-noreq",
                email: "orphan@rcpit.ac.in",
                full_name: "Orphan Staff",
                primary_department_id: "11111111-1111-4111-8111-111111111111",
                account_status: "pending_approval",
                created_at: "2026-12-07T11:05:00.000Z",
              },
            ],
            activeAssignments: [
              {
                id: "assign-1",
                user_id: "u-hod-approved",
                role_id: "role-hod",
                role_code: "HOD",
                department_id: "11111111-1111-4111-8111-111111111111",
                department_code: "IT",
                department_name: "Information Technology",
              },
            ],
            provisioningRequests: [
              {
                id: "req-2",
                target_user_id: "u-pending-faculty",
                target_email: "newfaculty@rcpit.ac.in",
                requested_role_id: "role-faculty",
                requested_role_code: "Faculty",
                department_id: "11111111-1111-4111-8111-111111111111",
                department_code: "IT",
                department_name: "Information Technology",
                status: "pending",
                created_at: "2026-12-07T11:00:00.000Z",
              },
            ],
          },
        })
      )
    );
    expect(roleConsoleHtml).toContain("Active Role(s)");
    expect(roleConsoleHtml).toContain("Pending Request");
    expect(roleConsoleHtml).toContain("HOD · Information Technology");
    expect(roleConsoleHtml).toContain("No role assigned");
    expect(roleConsoleHtml).toContain("Requested: Faculty · IT");
    expect(roleConsoleHtml).toContain("Approve Faculty");
    expect(roleConsoleHtml).toContain("Select");
    expect(roleConsoleHtml).toContain("Assign Role");
    expect(roleConsoleHtml).not.toContain("Set active for Prof. Meera");
    expect(roleConsoleHtml).not.toContain("Set active for Orphan Staff");
  });

  it("enforces hard-navigation logout to / on AppShell & PendingApprovalActions, hard redirect on LoginForm, and public / render when unauthenticated", async () => {
    const landingHtml = renderToStaticMarkup(await HomePage());
    expect(landingHtml).toContain("Your Campus.");
    expect(landingHtml).toContain("Submit a Complaint");

    const pendingActionsHtml = renderToStaticMarkup(
      React.createElement(PendingApprovalActions)
    );
    expect(pendingActionsHtml).toContain("Sign out");
    expect(pendingActionsHtml).toContain("Back to sign in");

    const appShellSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/presentation/components/AppShell.tsx"),
      "utf8"
    );
    expect(appShellSource).toContain('fetch("/api/auth/signout"');
    expect(appShellSource).toContain('credentials: "include"');
    expect(appShellSource).toContain('cache: "no-store"');
    expect(appShellSource).toContain('sessionStorage.removeItem("cp_just_logged_in")');
    expect(appShellSource).toContain('window.location.assign("/")');
    expect(appShellSource).not.toContain('router.replace("/login")');

    const pendingSource = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/identity/presentation/PendingApprovalActions.tsx"
      ),
      "utf8"
    );
    expect(pendingSource).toContain('fetch("/api/auth/signout"');
    expect(pendingSource).toContain('credentials: "include"');
    expect(pendingSource).toContain('window.location.assign("/")');
    expect(pendingSource).not.toContain('router.replace("/login")');

    const loginSource = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/identity/presentation/LoginForm.tsx"
      ),
      "utf8"
    );
    expect(loginSource).toContain("window.location.assign(target)");
  });
});

describe("Phase 4 — Presentation Boundary Integrity Scan", () => {
  it("verifies ZERO @supabase/*, infrastructure, or server-only imports across presentation files", () => {
    const roots = [
      path.resolve(process.cwd(), "src/app"),
      path.resolve(process.cwd(), "src/presentation"),
      path.resolve(process.cwd(), "src/modules/identity/presentation"),
      path.resolve(process.cwd(), "src/modules/complaints/presentation"),
      path.resolve(process.cwd(), "src/modules/analytics/presentation"),
      path.resolve(process.cwd(), "src/modules/notifications/presentation"),
      path.resolve(process.cwd(), "src/modules/administration/presentation"),
    ];

    const files: string[] = [];
    function walk(dir: string) {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          files.push(full);
        }
      }
    }
    for (const root of roots) walk(root);

    expect(files.length).toBeGreaterThan(20);

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toMatch(/from\s+["']@supabase\//);
      expect(content).not.toMatch(/from\s+["']server-only["']/);
      expect(content).not.toMatch(/\/infrastructure(\/index)?["']/);
      expect(content).not.toContain("createServiceRoleClient");
    }
  });
});
