import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { parse, parsePlPgSQL } from "libpg-query";
import { ATTACHMENT_LIMITS, type CampusRole } from "@/shared/domain";
import {
  evaluateRoleEligibility,
  evaluateComplaintReadScope,
  type VerifiedIdentityContext,
} from "@/modules/identity";
import {
  validateComplaintTransition,
  assertComplaintMutable,
  assertValidRecurrenceLink,
  redactComplaintDetailForRole,
  type WorkflowTransitionPolicyRule,
  type RawComplaintDetailRecord,
} from "@/modules/complaints";
import {
  assertCanAssignComplaint,
  assertCanForwardComplaint,
} from "@/modules/assignments";
import {
  computeElapsedBusinessMinutes,
  computeSlaDueAtIso,
  evaluateEscalationCandidates,
  assertCanManualEscalate,
  type BusinessHoursRule,
  type HolidayRule,
  type EscalationThresholdRule,
} from "@/modules/escalations";
import {
  assertAttachmentMetadataValid,
  validateUploadedFileBytes,
  sanitizeDisplayFilename,
  buildOpaqueStoragePath,
} from "@/modules/attachments";
import {
  buildSanitizedNotificationPayload,
  stripInternalFieldsFromNotification,
} from "@/modules/notifications";
import {
  applyKAnonymitySuppression,
  suppressSmallBuckets,
} from "@/modules/analytics";
import { assertCanProvisionRole } from "@/modules/administration";

const WORKSPACE_ROOT = path.resolve(import.meta.dirname, "..");

const DB_TRANSITION_POLICIES: readonly WorkflowTransitionPolicyRule[] = [
  {
    fromStatus: "Submitted",
    toStatus: "Under review",
    allowedRole: "Faculty",
    requiresReason: false,
    requiresAssignee: false,
    requiresTargetDepartment: false,
    requiresResolutionSummary: false,
    disputeWindowHours: null,
    isActive: true,
  },
  {
    fromStatus: "Submitted",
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
    fromStatus: "Submitted",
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
    fromStatus: "Submitted",
    toStatus: "Resolved",
    allowedRole: "Director",
    requiresReason: false,
    requiresAssignee: false,
    requiresTargetDepartment: false,
    requiresResolutionSummary: true,
    disputeWindowHours: null,
    isActive: true,
  },
  {
    fromStatus: "Submitted",
    toStatus: "Assigned",
    allowedRole: "HOD",
    requiresReason: true,
    requiresAssignee: true,
    requiresTargetDepartment: false,
    requiresResolutionSummary: false,
    disputeWindowHours: null,
    isActive: true,
  },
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
    toStatus: "Awaiting information",
    allowedRole: "Faculty",
    requiresReason: true,
    requiresAssignee: false,
    requiresTargetDepartment: false,
    requiresResolutionSummary: false,
    disputeWindowHours: null,
    isActive: true,
  },
  {
    fromStatus: "Awaiting information",
    toStatus: "In progress",
    allowedRole: "Student",
    requiresReason: false,
    requiresAssignee: false,
    requiresTargetDepartment: false,
    requiresResolutionSummary: false,
    disputeWindowHours: null,
    isActive: true,
  },
  {
    fromStatus: "In progress",
    toStatus: "Forwarded",
    allowedRole: "HOD",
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
    allowedRole: "HOD",
    requiresReason: true,
    requiresAssignee: false,
    requiresTargetDepartment: false,
    requiresResolutionSummary: false,
    disputeWindowHours: null,
    isActive: true,
  },
  {
    fromStatus: "Escalated",
    toStatus: "Resolved",
    allowedRole: "Director",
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
    disputeWindowHours: 48,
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
];

describe("Phase 2 — Identity Eligibility & Scope Evaluators", () => {
  it("rejects pending_approval, suspended, deactivated, and empty role sets", () => {
    expect(evaluateRoleEligibility("pending_approval", ["Student"]).eligible).toBe(false);
    expect(evaluateRoleEligibility("suspended", ["Faculty"]).eligible).toBe(false);
    expect(evaluateRoleEligibility("deactivated", ["HOD"]).eligible).toBe(false);
    expect(evaluateRoleEligibility("active", []).eligible).toBe(false);
    expect(evaluateRoleEligibility("active", ["Student"]).eligible).toBe(true);
  });

  it("enforces ABAC complaint read scopes across all 5 roles", () => {
    const baseComplaint = {
      creatorId: "stu-1",
      departmentId: "dept-cs",
      currentAssigneeId: "fac-1",
      sensitivityLevel: "standard" as const,
    };

    const mkUser = (
      userId: string,
      role: CampusRole,
      departmentId: string | null
    ): VerifiedIdentityContext => ({
      userId,
      email: `${userId}@rcpit.ac.in`,
      fullName: userId,
      role,
      departmentId,
      accountStatus: "active",
      activeRoles: [role],
    });

    expect(evaluateComplaintReadScope(mkUser("stu-1", "Student", null), baseComplaint)).toBe(true);
    expect(evaluateComplaintReadScope(mkUser("stu-2", "Student", null), baseComplaint)).toBe(false);
    expect(evaluateComplaintReadScope(mkUser("fac-1", "Faculty", "dept-cs"), baseComplaint)).toBe(true);
    expect(evaluateComplaintReadScope(mkUser("fac-2", "Faculty", "dept-it"), baseComplaint)).toBe(false);
    expect(
      evaluateComplaintReadScope(mkUser("fac-2", "Faculty", "dept-cs"), {
        ...baseComplaint,
        sensitivityLevel: "sensitive",
      })
    ).toBe(false);
    expect(evaluateComplaintReadScope(mkUser("hod-cs", "HOD", "dept-cs"), baseComplaint)).toBe(true);
    expect(
      evaluateComplaintReadScope(mkUser("hod-it", "HOD", "dept-it"), baseComplaint, ["dept-it"])
    ).toBe(true);
    expect(evaluateComplaintReadScope(mkUser("dir-1", "Director", null), baseComplaint)).toBe(true);
    expect(
      evaluateComplaintReadScope(mkUser("mgmt-1", "Institutional Management", null), {
        ...baseComplaint,
        sensitivityLevel: "restricted_confidential",
      })
    ).toBe(false);
  });
});

describe("Phase 2 — ComplaintStateMachine & Closed Immutability (TC-06)", () => {
  const nowIso = "2026-11-29T12:00:00.000Z";

  it("permits valid policy-configured transitions across the 9 lifecycle states", () => {
    expect(
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Under review",
        actorRole: "Faculty",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);

    expect(
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Assigned",
        actorRole: "HOD",
        targetAssigneeId: "fac-1",
        reason: "Routing to lab coordinator",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);

    expect(
      validateComplaintTransition({
        fromStatus: "In progress",
        toStatus: "Awaiting information",
        actorRole: "Faculty",
        reason: "Need hostel room number",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);

    expect(
      validateComplaintTransition({
        fromStatus: "Awaiting information",
        toStatus: "In progress",
        actorRole: "Student",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);

    expect(
      validateComplaintTransition({
        fromStatus: "Escalated",
        toStatus: "Resolved",
        actorRole: "Director",
        resolutionSummary: "Replaced defective lab router.",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);

    expect(
      validateComplaintTransition({
        fromStatus: "Resolved",
        toStatus: "Closed",
        actorRole: "Director",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);
  });

  it("clears resolution fields on policy-permitted pre-closure dispute (Phase 0 Adj #2)", () => {
    const result = validateComplaintTransition({
      fromStatus: "Resolved",
      toStatus: "In progress",
      actorRole: "Student",
      reason: "Issue still persists after restart.",
      resolvedAtIso: "2026-11-29T06:00:00.000Z",
      nowIso,
      policies: DB_TRANSITION_POLICIES,
    });

    expect(result.clearResolutionFields).toBe(true);
    expect(result.clearedResolutionSnapshot).toEqual({
      resolvedAt: null,
      resolvedBy: null,
      resolutionSummary: null,
    });

    // Reject if student dispute window (48h) expired
    expect(() =>
      validateComplaintTransition({
        fromStatus: "Resolved",
        toStatus: "In progress",
        actorRole: "Student",
        reason: "Too late",
        resolvedAtIso: "2026-11-25T00:00:00.000Z",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrow(/dispute window has expired/);
  });

  it("rejects ALL transitions from Closed and all forbidden shortcuts (TC-06)", () => {
    expect(() => assertComplaintMutable("Closed")).toThrow(/Closed complaints cannot be modified/);

    // Even if a misconfigured policy tried to allow Closed -> In progress, domain blocks it
    const poisonedPolicy: WorkflowTransitionPolicyRule[] = [
      ...DB_TRANSITION_POLICIES,
      {
        fromStatus: "Closed",
        toStatus: "In progress",
        allowedRole: "Director",
        requiresReason: false,
        requiresAssignee: false,
        requiresTargetDepartment: false,
        requiresResolutionSummary: false,
        disputeWindowHours: null,
        isActive: true,
      },
    ];

    expect(() =>
      validateComplaintTransition({
        fromStatus: "Closed",
        toStatus: "In progress",
        actorRole: "Director",
        nowIso,
        policies: poisonedPolicy,
      })
    ).toThrow(/Closed complaints cannot be modified/);

    // Direct Submitted -> Resolved allowed for same-dept Faculty (unassigned standard) & Director
    expect(
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Resolved",
        actorRole: "Faculty",
        actorUserId: "fac-1",
        actorDepartmentId: "dept-it",
        complaintDepartmentId: "dept-it",
        sensitivityLevel: "standard",
        currentAssigneeId: null,
        resolutionSummary: "Replaced faulty lab projector cable.",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);

    expect(
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Resolved",
        actorRole: "Director",
        resolutionSummary: "Director direct executive resolution.",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      }).allowed
    ).toBe(true);

    // Submitted -> Closed & Assigned -> Closed strictly forbidden
    expect(() =>
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Closed",
        actorRole: "Director",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrow(/Cannot transition directly from Submitted to Closed/);

    expect(() =>
      validateComplaintTransition({
        fromStatus: "Assigned",
        toStatus: "Closed",
        actorRole: "Director",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrow(/must be Resolved first/);

    // Institutional Management forbidden from case transitions
    expect(() =>
      validateComplaintTransition({
        fromStatus: "Resolved",
        toStatus: "Closed",
        actorRole: "Institutional Management",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrow(/cannot perform case-handling lifecycle transitions/);

    // Student cannot self-assign or self-resolve
    expect(() =>
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Assigned",
        actorRole: "Student",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrow(/Students cannot transition/);

    // Defect #4: Role separation & cross-dept / other-assigned Faculty throw FORBIDDEN (403) BEFORE state checks
    expect(() =>
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Resolved",
        actorRole: "Institutional Management",
        resolutionSummary: "Unauthorized attempt",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));

    expect(() =>
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Resolved",
        actorRole: "Faculty",
        actorUserId: "fac-1",
        actorDepartmentId: "dept-cse",
        complaintDepartmentId: "dept-it",
        sensitivityLevel: "standard",
        currentAssigneeId: null,
        resolutionSummary: "Wrong department faculty resolve attempt",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));

    expect(() =>
      validateComplaintTransition({
        fromStatus: "Submitted",
        toStatus: "Resolved",
        actorRole: "Faculty",
        actorUserId: "fac-1",
        currentAssigneeId: null,
        resolutionSummary: "Unverified scope faculty resolve attempt",
        nowIso,
        policies: DB_TRANSITION_POLICIES,
      })
    ).toThrowError(expect.objectContaining({ code: "FORBIDDEN" }));
  });

  it("validates recurrence linkage only against own Closed complaints", () => {
    expect(() =>
      assertValidRecurrenceLink({
        newCreatorId: "stu-1",
        parentComplaint: { id: "c-1", creatorId: "stu-1", status: "Resolved" },
      })
    ).toThrow(/Closed complaint/);

    expect(() =>
      assertValidRecurrenceLink({
        newCreatorId: "stu-2",
        parentComplaint: { id: "c-1", creatorId: "stu-1", status: "Closed" },
      })
    ).toThrow(/same complainant/);

    expect(() =>
      assertValidRecurrenceLink({
        newCreatorId: "stu-1",
        parentComplaint: { id: "c-1", creatorId: "stu-1", status: "Closed" },
      })
    ).not.toThrow();
  });
});

describe("Phase 2 — DTO & Notification Redaction (TC-08, FR-028, BR-020)", () => {
  const sampleRaw: RawComplaintDetailRecord = {
    id: "cmp-1",
    trackingRef: "CMP-2026-ABCD1234EF",
    creatorId: "stu-1",
    departmentId: "dept-1",
    categoryId: "cat-1",
    title: "Broken projector in Seminar Hall",
    description: "Projector fails to power on during morning lectures.",
    status: "In progress",
    priority: "High",
    sensitivityLevel: "standard",
    currentAssigneeId: "fac-1",
    recurrenceOfComplaintId: null,
    slaDueAt: "2026-11-30T11:30:00.000Z",
    slaPausedAt: null,
    escalationLevel: 1,
    resolutionSummary: null,
    resolvedAt: null,
    closedAt: null,
    version: 3,
    createdAt: "2026-11-29T04:00:00.000Z",
    updatedAt: "2026-11-29T08:00:00.000Z",
    auditHistory: [
      {
        id: 1,
        actionType: "COMPLAINT_SUBMITTED",
        fromStatus: null,
        toStatus: "Submitted",
        isInternal: false,
        publicSummary: "Complaint received.",
        actorRoleSnapshot: "Student",
        actorId: "stu-1",
        metadata: { internal_triage_score: 99 },
        correlationId: "corr-secret-1",
        createdAt: "2026-11-29T04:00:00.000Z",
      },
      {
        id: 2,
        actionType: "INTERNAL_NOTE_ADDED",
        fromStatus: "In progress",
        toStatus: "In progress",
        isInternal: true,
        publicSummary: "CONFIDENTIAL: Technician suspects sabotage.",
        actorRoleSnapshot: "Faculty",
        actorId: "fac-1",
        metadata: { suspicion: "internal-only" },
        correlationId: "corr-secret-2",
        createdAt: "2026-11-29T07:00:00.000Z",
      },
    ],
    clarifications: [
      {
        id: "clar-1",
        messageType: "request",
        visibility: "complainant_and_handlers",
        body: "Which hall number?",
        authorId: "fac-1",
        authorRoleSnapshot: "Faculty",
        createdAt: "2026-11-29T05:00:00.000Z",
      },
      {
        id: "clar-2",
        messageType: "handler_note",
        visibility: "handlers_only",
        body: "INTERNAL NOTE: Vendor delayed spare lamp.",
        authorId: "fac-1",
        authorRoleSnapshot: "Faculty",
        createdAt: "2026-11-29T06:00:00.000Z",
      },
    ],
  };

  it("completely strips is_internal notes, handlers_only clarifications, and internal metadata from Student DTOs", () => {
    const studentDto = redactComplaintDetailForRole(sampleRaw, "Student");
    const serialized = JSON.stringify(studentDto);

    expect(studentDto.timeline).toHaveLength(1);
    expect(studentDto.clarifications).toHaveLength(1);
    expect(studentDto.slaDueAt).toBeUndefined();
    expect(studentDto.escalationLevel).toBeUndefined();
    expect(studentDto.currentAssigneeId).toBeUndefined();
    expect(serialized).not.toContain("sabotage");
    expect(serialized).not.toContain("Vendor delayed spare lamp");
    expect(serialized).not.toContain("corr-secret");
    expect(serialized).not.toContain("internal_triage_score");
  });

  it("allows handlers to inspect internal timeline/notes and blocks restricted_confidential for Management", () => {
    const facultyDto = redactComplaintDetailForRole(sampleRaw, "Faculty");
    expect(facultyDto.timeline).toHaveLength(2);
    expect(facultyDto.clarifications).toHaveLength(2);

    expect(() =>
      redactComplaintDetailForRole(
        { ...sampleRaw, sensitivityLevel: "restricted_confidential" },
        "Institutional Management"
      )
    ).toThrow(/restricted/);
  });

  it("exposes full reporter & escalation reasons to Faculty/HOD/Director while stripping escalations from Student", () => {
    const richRaw = {
      ...sampleRaw,
      status: "Resolved" as const,
      resolutionSummary: "Approved institutional replacement order.",
      resolvedAt: "2026-11-29T10:00:00.000Z",
      resolvedByRole: "Director" as const,
      reporter: {
        fullName: "Satyam Student",
        email: "satyam21@gmail.com",
        institutionalCode: "STU-2026-001",
        departmentId: "dept-it",
      },
      escalations: [
        {
          id: "esc-1",
          escalationLevel: 1,
          triggerType: "manual" as const,
          targetRoleCode: "HOD" as const,
          targetDepartmentId: "dept-it",
          reason: "SECRET_ESCALATION_REASON_L1: Needs department budget approval",
          status: "open" as const,
          triggeredByName: "Krushna Patil",
          triggeredByRole: "Faculty" as const,
          createdAt: "2026-11-29T08:00:00.000Z",
        },
      ],
    };

    const studentDto = redactComplaintDetailForRole(richRaw, "Student");
    expect(studentDto.resolutionSummary).toBe(
      "Approved institutional replacement order."
    );
    expect(studentDto.resolvedByRole).toBe("Director");
    expect(studentDto.reporter).toBeUndefined();
    expect(studentDto.escalations).toBeUndefined();
    expect(JSON.stringify(studentDto)).not.toContain("SECRET_ESCALATION_REASON_L1");

    for (const role of ["Faculty", "HOD", "Director"] as const) {
      const handlerDto = redactComplaintDetailForRole(richRaw, role);
      expect(handlerDto.reporter?.email).toBe("satyam21@gmail.com");
      expect(handlerDto.reporter?.institutionalCode).toBe("STU-2026-001");
      expect(handlerDto.escalations).toHaveLength(1);
      expect(handlerDto.escalations?.[0]?.reason).toContain(
        "Needs department budget approval"
      );
      expect(handlerDto.resolvedByRole).toBe("Director");
    }
  });

  it("ensures RecipientRedactionPolicy strips internal notes and forbids signed URLs in notifications", () => {
    const sanitized = buildSanitizedNotificationPayload({
      eventType: "STATUS_CHANGED",
      recipientRole: "Student",
      trackingRef: "CMP-2026-ABCD1234EF",
      status: "In progress",
      publicSummary: "Your complaint is now In progress.",
      internalNote: "SECRET INTERNAL NOTE",
      signedUrl: "https://proj.supabase.co/storage/v1/object/sign/complaint-attachments/x?token=abc",
    });

    expect(JSON.stringify(sanitized)).not.toContain("SECRET INTERNAL NOTE");
    expect(JSON.stringify(sanitized)).not.toContain("token=abc");

    const stripped = stripInternalFieldsFromNotification({
      eventType: "STATUS_CHANGED",
      summary: "Updated",
      internalNotes: "do not leak",
      signedUrl: "https://example.com?token=xyz",
    });
    expect("internalNotes" in stripped).toBe(false);
    expect("signedUrl" in stripped).toBe(false);

    expect(() =>
      buildSanitizedNotificationPayload({
        eventType: "STATUS_CHANGED",
        recipientRole: "Student",
        publicSummary: "Download here: /storage/v1/object/sign/complaint-attachments/abc?token=123",
      })
    ).toThrow(/Signed storage URLs/);
  });
});

describe("Phase 2 — Attachments Constraints & Magic-Byte Validation (TC-02)", () => {
  it("accepts valid JPEG, PNG, and PDF byte signatures", () => {
    expect(
      validateUploadedFileBytes({
        bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
        declaredMime: "image/jpeg",
        actualByteSize: 1024,
      })
    ).toBe("image/jpeg");

    expect(
      validateUploadedFileBytes({
        bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        declaredMime: "image/png",
        actualByteSize: 2048,
      })
    ).toBe("image/png");

    expect(
      validateUploadedFileBytes({
        bytes: new TextEncoder().encode("%PDF-1.7\n1 0 obj\n"),
        declaredMime: "application/pdf",
        actualByteSize: 4096,
      })
    ).toBe("application/pdf");
  });

  it("rejects >3 files, >5 MiB files, mismatched extensions, and spoofed EXE/HTML polyglots", () => {
    expect(() =>
      assertAttachmentMetadataValid({
        existingCount: 3,
        byteSize: 1024,
        declaredMime: "application/pdf",
        originalFilename: "evidence.pdf",
      })
    ).toThrow(/Maximum|more than 3/i);

    expect(() =>
      assertAttachmentMetadataValid({
        existingCount: 0,
        byteSize: ATTACHMENT_LIMITS.MAX_SIZE_BYTES + 1,
        declaredMime: "image/jpeg",
        originalFilename: "photo.jpg",
      })
    ).toThrow(/5242880/);

    expect(() =>
      assertAttachmentMetadataValid({
        existingCount: 0,
        byteSize: 1024,
        declaredMime: "image/jpeg",
        originalFilename: "photo.png",
      })
    ).toThrow(/extension does not match/);

    // Spoofed .jpg containing Windows PE executable header 'MZ'
    expect(() =>
      validateUploadedFileBytes({
        bytes: new Uint8Array([0x4d, 0x5a, 0x90, 0x00]),
        declaredMime: "image/jpeg",
        actualByteSize: 512,
      })
    ).toThrow(/does not match an allowed/);

    // Spoofed .pdf containing <script> polyglot
    expect(() =>
      validateUploadedFileBytes({
        bytes: new TextEncoder().encode("<html><script>alert(1)</script>%PDF-1.4"),
        declaredMime: "application/pdf",
        actualByteSize: 512,
      })
    ).toThrow(/does not match an allowed/);
  });

  it("sanitizes filenames and builds opaque user-free storage paths", () => {
    expect(sanitizeDisplayFilename("../../secret/../../evil<file>.pdf")).toBe("evilfile.pdf");
    expect(buildOpaqueStoragePath("cmp-uuid", "att-uuid")).toBe(
      "complaints/cmp-uuid/att-uuid"
    );
  });
});

describe("Phase 2 — SLA Clock Calculator (Business Hours, Holidays, Pauses) & Escalation Evaluator", () => {
  // Monday–Friday 09:00–17:00 Asia/Kolkata (UTC+05:30)
  const businessHours: readonly BusinessHoursRule[] = [
    { dayOfWeek: 0, isWorkingDay: false, startTimeLocal: "09:00", endTimeLocal: "17:00", timezone: "Asia/Kolkata" },
    { dayOfWeek: 1, isWorkingDay: true, startTimeLocal: "09:00", endTimeLocal: "17:00", timezone: "Asia/Kolkata" },
    { dayOfWeek: 2, isWorkingDay: true, startTimeLocal: "09:00", endTimeLocal: "17:00", timezone: "Asia/Kolkata" },
    { dayOfWeek: 3, isWorkingDay: true, startTimeLocal: "09:00", endTimeLocal: "17:00", timezone: "Asia/Kolkata" },
    { dayOfWeek: 4, isWorkingDay: true, startTimeLocal: "09:00", endTimeLocal: "17:00", timezone: "Asia/Kolkata" },
    { dayOfWeek: 5, isWorkingDay: true, startTimeLocal: "09:00", endTimeLocal: "17:00", timezone: "Asia/Kolkata" },
    { dayOfWeek: 6, isWorkingDay: false, startTimeLocal: "09:00", endTimeLocal: "17:00", timezone: "Asia/Kolkata" },
  ];

  // Tuesday 2026-12-01 is an institutional holiday
  const holidays: readonly HolidayRule[] = [
    { holidayDate: "2026-12-01", isActive: true },
  ];

  it("counts business minutes excluding weekends, holidays, and Awaiting information pauses", () => {
    // Mon 2026-11-30 15:00 IST = 09:30 UTC -> Tue 2026-12-01 (holiday, 0 min) -> Wed 2026-12-02 11:00 IST = 05:30 UTC
    // Mon 15:00..17:00 = 120 min; Wed 09:00..11:00 = 120 min -> total 240 business min
    // With 30-min Awaiting information pause Wed 09:30..10:00 IST (04:00..04:30 UTC) -> net 210 min
    const elapsed = computeElapsedBusinessMinutes({
      startIso: "2026-11-30T09:30:00.000Z",
      endIso: "2026-12-02T05:30:00.000Z",
      businessHours,
      holidays,
      pauseIntervals: [
        {
          pausedAtIso: "2026-12-02T04:00:00.000Z",
          resumedAtIso: "2026-12-02T04:30:00.000Z",
        },
      ],
    });

    expect(elapsed).toBe(210);
  });

  it("projects SLA due date skipping non-working hours and institutional holidays", () => {
    // Mon 2026-11-30 16:00 IST (10:30 UTC) + 180 business min:
    // 60 min on Mon (16:00-17:00) + skip Tue holiday + 120 min on Wed (09:00-11:00 IST = 05:30 UTC)
    const dueIso = computeSlaDueAtIso({
      startIso: "2026-11-30T10:30:00.000Z",
      targetBusinessMinutes: 180,
      businessHours,
      holidays,
    });
    expect(dueIso).toBe("2026-12-02T05:30:00.000Z");
  });

  it("evaluates escalation thresholds from DB rules and blocks Resolved/Closed escalations", () => {
    const rules: readonly EscalationThresholdRule[] = [
      { policyId: "esc-1", escalationLevel: 1, triggerAfterMinutes: 120 },
      { policyId: "esc-2", escalationLevel: 2, triggerAfterMinutes: 240 },
    ];

    const matched = evaluateEscalationCandidates({
      currentStatus: "In progress",
      currentLevel: 0,
      categoryId: "cat-1",
      priorityCode: "High",
      elapsedBusinessMinutes: 250,
      rules,
    });
    expect(matched?.escalationLevel).toBe(2);

    expect(
      evaluateEscalationCandidates({
        currentStatus: "Closed",
        currentLevel: 0,
        categoryId: "cat-1",
        priorityCode: "High",
        elapsedBusinessMinutes: 999,
        rules,
      })
    ).toBeNull();

    expect(() =>
      assertCanManualEscalate({
        actorRole: "Student",
        complaintStatus: "In progress",
        reason: "Take faster action",
        allowFacultyEscalation: false,
      })
    ).toThrow(/not authorized/);
  });
});

describe("Phase 2 — Analytics k-Anonymity, Assignments & Role Provisioning Rules", () => {
  it("suppresses non-zero counts strictly below DB-configured k-anonymity threshold", () => {
    expect(applyKAnonymitySuppression(0, 5)).toBe(0);
    expect(applyKAnonymitySuppression(4, 5)).toBeNull();
    expect(applyKAnonymitySuppression(5, 5)).toBe(5);

    const buckets = suppressSmallBuckets(
      [
        { key: "k1", label: "Hostel", count: 2 },
        { key: "k2", label: "Wi-Fi", count: 8 },
      ],
      5
    );
    expect(buckets).toEqual([
      { key: "k1", label: "Hostel", count: null, suppressed: true },
      { key: "k2", label: "Wi-Fi", count: 8, suppressed: false },
    ]);
  });

  it("enforces anti-self-elevation and department requirement on role provisioning", () => {
    expect(() =>
      assertCanProvisionRole({
        actorUserId: "admin-1",
        actorRole: "Institutional Management",
        targetUserId: "admin-1",
        requestedRole: "Director",
        departmentId: null,
      })
    ).toThrow(/cannot grant or modify their own/);

    expect(() =>
      assertCanProvisionRole({
        actorUserId: "hod-1",
        actorRole: "HOD",
        targetUserId: "usr-2",
        requestedRole: "Faculty",
        departmentId: "dept-1",
      })
    ).toThrow(/Only Institutional Management/);

    expect(() =>
      assertCanProvisionRole({
        actorUserId: "admin-1",
        actorRole: "Institutional Management",
        targetUserId: "usr-2",
        requestedRole: "HOD",
        departmentId: null,
      })
    ).toThrow(/requires an active department/);
  });

  it("enforces assignment & forwarding department invariants", () => {
    expect(() =>
      assertCanAssignComplaint({
        actorRole: "HOD",
        actorDepartmentId: "dept-1",
        complaintStatus: "Under review",
        complaintDepartmentId: "dept-1",
        targetHandler: {
          userId: "fac-2",
          accountStatus: "active",
          role: "Faculty",
          departmentId: "dept-other",
        },
        reason: "Assigning cross-dept",
      })
    ).toThrow(/within the complaint's department/);

    expect(() =>
      assertCanForwardComplaint({
        actorRole: "HOD",
        actorDepartmentId: "dept-1",
        complaintStatus: "Under review",
        fromDepartmentId: "dept-1",
        toDepartmentId: "dept-1",
        toDepartmentIsActive: true,
        allowFacultyForwarding: false,
        reason: "Same dept",
      })
    ).toThrow(/must differ/);
  });
});

describe("Phase 2 — Atomic SECURITY INVOKER RPC SQL Validation (libpg-query)", () => {
  it("parses 20261129000700_atomic_workflow_rpcs.sql cleanly and verifies SECURITY INVOKER + search_path", async () => {
    const rpcPath = path.join(
      WORKSPACE_ROOT,
      "supabase",
      "migrations",
      "20261129000700_atomic_workflow_rpcs.sql"
    );
    const sql = fs.readFileSync(rpcPath, "utf8");

    const parsed = await parse(sql);
    expect(parsed.stmts?.length ?? 0).toBeGreaterThanOrEqual(20);

    const blocks = sql
      .split(/(?=CREATE OR REPLACE FUNCTION)/g)
      .filter((b) => b.includes("LANGUAGE plpgsql"));
    expect(blocks).toHaveLength(8);

    for (const block of blocks) {
      const endIdx = block.indexOf("$$;");
      expect(endIdx).toBeGreaterThan(0);
      const plParsed = await parsePlPgSQL(block.slice(0, endIdx + 3));
      expect(plParsed).toBeDefined();
      expect(block).toContain("SET search_path = ''");
    }

    const rpcNames = [
      "public.rpc_submit_complaint",
      "public.rpc_transition_complaint_status",
      "public.rpc_assign_complaint",
      "public.rpc_forward_complaint",
      "public.rpc_escalate_complaint",
      "public.rpc_submit_clarification",
      "public.rpc_provision_user_role",
    ];
    for (const name of rpcNames) {
      expect(sql).toContain(name);
      const fnSection = sql.slice(sql.indexOf(name), sql.indexOf(name) + 400);
      expect(fnSection).toContain("SECURITY INVOKER");
    }
  });

  it("parses 20261207001300_direct_faculty_workflow_and_reporter_access.sql cleanly and verifies SECURITY INVOKER + search_path", async () => {
    const m001300Path = path.join(
      WORKSPACE_ROOT,
      "supabase",
      "migrations",
      "20261207001300_direct_faculty_workflow_and_reporter_access.sql"
    );
    const sql = fs.readFileSync(m001300Path, "utf8");
    const parsed = await parse(sql);
    expect(parsed.stmts?.length ?? 0).toBeGreaterThanOrEqual(10);

    const blocks = sql
      .split(/(?=CREATE OR REPLACE FUNCTION)/g)
      .filter((b) => b.includes("LANGUAGE plpgsql"));
    expect(blocks.length).toBeGreaterThanOrEqual(5);

    for (const block of blocks) {
      const endIdx = block.indexOf("$$;");
      expect(endIdx).toBeGreaterThan(0);
      const plParsed = await parsePlPgSQL(block.slice(0, endIdx + 3));
      expect(plParsed).toBeDefined();
      expect(block).toContain("SET search_path = ''");
    }

    for (const rpcName of [
      "public.rpc_transition_complaint_status",
      "public.rpc_escalate_complaint",
    ]) {
      const fnSection = sql.slice(
        sql.indexOf(rpcName),
        sql.indexOf(rpcName) + 400
      );
      expect(fnSection).toContain("SECURITY INVOKER");
    }
  });
});
