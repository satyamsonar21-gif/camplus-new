/**
 * Campus Plus — Auth & Identity Pure Domain Rules
 * Grounded in PRD Section 5, FR-001..005, BR-001..007, TRD Section 7 & 10.
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 */

import {
  DomainError,
  type AccountStatus,
  type CampusRole,
} from "@/shared/domain";

export interface VerifiedIdentityContext {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: CampusRole;
  readonly departmentId: string | null;
  readonly accountStatus: AccountStatus;
  readonly activeRoles: readonly CampusRole[];
}

/** Compatibility alias for Phase 1 consumers */
export type VerifiedIdentity = VerifiedIdentityContext;

export interface ComplaintScopeSubject {
  readonly creatorId: string;
  readonly departmentId: string;
  readonly currentAssigneeId: string | null;
  readonly sensitivityLevel: "standard" | "sensitive" | "restricted_confidential";
}

export interface RoleEligibilityResult {
  readonly eligible: boolean;
  readonly reason?: string;
}

export function evaluateRoleEligibility(
  accountStatus: AccountStatus,
  activeRoles: readonly CampusRole[]
): RoleEligibilityResult {
  if (accountStatus === "pending_approval") {
    return {
      eligible: false,
      reason: "Account is awaiting institutional approval.",
    };
  }
  if (accountStatus === "suspended") {
    return {
      eligible: false,
      reason: "Account is suspended and denied protected access.",
    };
  }
  if (accountStatus === "deactivated") {
    return {
      eligible: false,
      reason: "Account is deactivated and denied protected access.",
    };
  }
  if (activeRoles.length === 0) {
    return {
      eligible: false,
      reason: "Account has no active institutional role assignments.",
    };
  }
  return { eligible: true };
}

export function isIdentityEligibleForProtectedAccess(
  identity: Pick<VerifiedIdentityContext, "accountStatus" | "activeRoles">
): boolean {
  return evaluateRoleEligibility(identity.accountStatus, identity.activeRoles)
    .eligible;
}

export function assertEligibleIdentity(
  identity: Pick<VerifiedIdentityContext, "accountStatus" | "activeRoles">
): void {
  const verdict = evaluateRoleEligibility(
    identity.accountStatus,
    identity.activeRoles
  );
  if (!verdict.eligible) {
    throw new DomainError(
      "FORBIDDEN",
      verdict.reason ?? "Account is not eligible for protected access."
    );
  }
}

export function canAccessStudentOwnedRecord(
  identity: VerifiedIdentityContext,
  creatorId: string
): boolean {
  if (!isIdentityEligibleForProtectedAccess(identity)) return false;
  return identity.role === "Student" && identity.userId === creatorId;
}

export function canAccessFacultyRecord(
  identity: VerifiedIdentityContext,
  complaint: ComplaintScopeSubject
): boolean {
  if (!isIdentityEligibleForProtectedAccess(identity)) return false;
  if (identity.role !== "Faculty") return false;
  if (complaint.currentAssigneeId === identity.userId) return true;
  return (
    identity.departmentId !== null &&
    identity.departmentId === complaint.departmentId &&
    complaint.sensitivityLevel === "standard"
  );
}

export function canAccessHodRecord(
  identity: VerifiedIdentityContext,
  complaint: ComplaintScopeSubject,
  forwardedDepartmentIds: readonly string[] = []
): boolean {
  if (!isIdentityEligibleForProtectedAccess(identity)) return false;
  if (identity.role !== "HOD" || identity.departmentId === null) return false;
  if (complaint.sensitivityLevel === "restricted_confidential") return false;
  if (complaint.departmentId === identity.departmentId) return true;
  return forwardedDepartmentIds.includes(identity.departmentId);
}

export function canAccessDirectorRecord(
  identity: VerifiedIdentityContext
): boolean {
  if (!isIdentityEligibleForProtectedAccess(identity)) return false;
  return identity.role === "Director";
}

export function canAccessManagementRecord(
  identity: VerifiedIdentityContext,
  sensitivityLevel: ComplaintScopeSubject["sensitivityLevel"]
): boolean {
  if (!isIdentityEligibleForProtectedAccess(identity)) return false;
  return (
    identity.role === "Institutional Management" &&
    sensitivityLevel !== "restricted_confidential"
  );
}

export function evaluateComplaintReadScope(
  identity: VerifiedIdentityContext,
  complaint: ComplaintScopeSubject,
  forwardedDepartmentIds: readonly string[] = []
): boolean {
  if (!isIdentityEligibleForProtectedAccess(identity)) return false;

  if (identity.userId === complaint.creatorId) {
    return true;
  }

  switch (identity.role) {
    case "Student":
      return canAccessStudentOwnedRecord(identity, complaint.creatorId);
    case "Faculty":
      return canAccessFacultyRecord(identity, complaint);
    case "HOD":
      return canAccessHodRecord(identity, complaint, forwardedDepartmentIds);
    case "Director":
      return canAccessDirectorRecord(identity);
    case "Institutional Management":
      return canAccessManagementRecord(identity, complaint.sensitivityLevel);
  }
}

/**
 * Pure open-redirect guard for OAuth callback `next` / `redirect_to` parameters (FR-003).
 * Accepts strictly relative single-slash internal paths (e.g. "/student/dashboard").
 * Rejects protocol-relative ("//"), external schemes ("https://", "javascript:"),
 * backslashes ("\\"), control characters, and encoded double slashes.
 */
export function assertSafeInternalRedirect(
  rawNext: string | null | undefined,
  canonicalOrigin: string,
  defaultPath = "/"
): string {
  if (rawNext === null || rawNext === undefined || rawNext.trim() === "") {
    return defaultPath;
  }

  const candidate = rawNext.trim();

  if (
    /[\x00-\x1f\x7f]/.test(candidate) ||
    candidate.includes("\\") ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//")
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Invalid redirect destination: only relative internal paths are permitted."
    );
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    throw new DomainError("VALIDATION_ERROR", "Malformed redirect path.");
  }

  if (
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded)
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Invalid redirect destination: external protocols are prohibited."
    );
  }

  let resolved: URL;
  try {
    resolved = new URL(candidate, canonicalOrigin);
  } catch {
    throw new DomainError("VALIDATION_ERROR", "Invalid redirect URL.");
  }

  if (resolved.origin !== canonicalOrigin) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Cross-origin redirect destination is forbidden."
    );
  }

  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

export const CAMPUS_ROLE_PRECEDENCE: Record<CampusRole, number> = {
  "Institutional Management": 5,
  Director: 4,
  HOD: 3,
  Faculty: 2,
  Student: 1,
};

export function pickHighestPrecedenceRole(
  roles: readonly CampusRole[]
): CampusRole | null {
  if (roles.length === 0) return null;
  return [...roles].sort(
    (a, b) => CAMPUS_ROLE_PRECEDENCE[b] - CAMPUS_ROLE_PRECEDENCE[a]
  )[0] ?? null;
}
