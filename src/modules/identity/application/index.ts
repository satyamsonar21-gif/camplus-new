import { z } from "zod";
import { ApplicationError } from "@/shared/application";
import { CAMPUS_ROLES, type CampusRole } from "@/shared/domain";
import {
  assertEligibleIdentity,
  assertSafeInternalRedirect,
  evaluatePasswordStrength,
  type VerifiedIdentityContext,
} from "../domain";

export interface IdentityRepositoryPort {
  findVerifiedIdentityByUserId(
    userId: string
  ): Promise<VerifiedIdentityContext | null>;
}

export interface AuthenticatedAuthUser {
  readonly id: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly displayName: string;
}

export interface OnboardingOutcome {
  readonly userId: string;
  readonly accountStatus: "pending_approval" | "active" | "suspended" | "deactivated";
  readonly provisionedRole: string | null;
}

export interface PublicDepartmentOption {
  readonly id: string;
  readonly code: string;
  readonly name: string;
}

export interface ValidatedRegisterAccountInput {
  readonly requestedRole: CampusRole;
  readonly fullName: string;
  readonly institutionalCode: string;
  readonly email: string;
  readonly departmentId: string | null;
  readonly courseProgram: string | null;
  readonly academicYear: string | null;
  readonly password: string;
}

export interface RegistrationOutcome {
  readonly status: "active" | "pending_approval";
  readonly roleStatus:
    | "activated_student_domain"
    | "activated_preapproved_invite"
    | "pending_domain_verification"
    | "pending_admin_approval";
  readonly message: string;
}

export interface OAuthOnboardingPort {
  exchangeCodeForVerifiedUser(code: string): Promise<AuthenticatedAuthUser>;
  ensureServerOnboardedProfile(
    user: AuthenticatedAuthUser
  ): Promise<OnboardingOutcome>;
  signInWithPassword(
    email: string,
    password: string
  ): Promise<AuthenticatedAuthUser>;
  getGoogleOAuthStartUrl(redirectTo: string): Promise<string>;
  signOutCurrentSession(): Promise<void>;
  listActiveDepartments(): Promise<readonly PublicDepartmentOption[]>;
  registerUserWithOnboarding(
    input: ValidatedRegisterAccountInput
  ): Promise<RegistrationOutcome>;
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
}

export const passwordSignInSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6).max(256),
  selectedRole: z.enum(CAMPUS_ROLES).optional().nullable(),
  rememberMe: z.boolean().optional(),
});

export const registerAccountSchema = z.object({
  requestedRole: z.enum(CAMPUS_ROLES),
  fullName: z.string().trim().min(2).max(120),
  institutionalCode: z.string().trim().min(2).max(64),
  email: z.string().trim().toLowerCase().email().max(255),
  departmentId: z
    .union([z.string().uuid(), z.literal(""), z.null()])
    .optional()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v : null)),
  courseProgram: z.string().trim().max(120).optional().nullable(),
  academicYear: z.string().trim().max(60).optional().nullable(),
  password: z.string().min(8).max(256),
  acceptedTerms: z.literal(true),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
});

export const NOTIFICATION_PREF_EVENT_TYPES = [
  "status_changed",
  "assigned",
  "clarification_requested",
  "escalated",
  "resolved",
] as const;

export type NotificationPrefEventType =
  (typeof NOTIFICATION_PREF_EVENT_TYPES)[number];

export interface NotificationPreferenceChannelDto {
  readonly eventType: NotificationPrefEventType;
  readonly label: string;
  readonly inAppEnabled: boolean;
  readonly emailEnabled: boolean;
}

export interface UserProfileDetailsDto {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly institutionalCode: string | null;
  readonly primaryDepartmentId: string | null;
  readonly departmentName: string | null;
  readonly departmentCode: string | null;
  readonly courseProgram: string | null;
  readonly academicYear: string | null;
  readonly role: CampusRole;
  readonly activeRoles: readonly CampusRole[];
  readonly accountStatus: "pending_approval" | "active" | "suspended" | "deactivated";
  readonly createdAt: string;
  readonly notificationPreferences: {
    readonly inAppEnabled: boolean;
    readonly emailEnabled: boolean;
    readonly channels: readonly NotificationPreferenceChannelDto[];
  };
}

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    courseProgram: z.string().trim().max(120).optional().nullable(),
    academicYear: z.string().trim().max(60).optional().nullable(),
    notificationPreferences: z
      .object({
        inAppEnabled: z.boolean().optional(),
        emailEnabled: z.boolean().optional(),
        channels: z
          .array(
            z
              .object({
                eventType: z.enum(NOTIFICATION_PREF_EVENT_TYPES),
                inAppEnabled: z.boolean(),
                emailEnabled: z.boolean(),
              })
              .strict()
          )
          .max(10)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export interface ProfileRepositoryPort {
  getProfileWithPreferences(
    actor: VerifiedIdentityContext
  ): Promise<UserProfileDetailsDto>;
  updateSafeProfileAndPreferences(
    actor: VerifiedIdentityContext,
    input: UpdateProfileInput
  ): Promise<UserProfileDetailsDto>;
}

const RESTRICTED_PROFILE_PATCH_FIELDS = [
  "role",
  "activeRoles",
  "departmentId",
  "primaryDepartmentId",
  "accountStatus",
  "email",
  "institutionalCode",
  "userId",
  "id",
] as const;

export class GetMyProfileUseCase {
  constructor(private readonly profileRepo: ProfileRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext
  ): Promise<UserProfileDetailsDto> {
    return this.profileRepo.getProfileWithPreferences(actor);
  }
}

export class UpdateMyProfileUseCase {
  constructor(private readonly profileRepo: ProfileRepositoryPort) {}

  async execute(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<UserProfileDetailsDto> {
    if (rawInput !== null && typeof rawInput === "object") {
      const obj = rawInput as Record<string, unknown>;
      for (const restrictedField of RESTRICTED_PROFILE_PATCH_FIELDS) {
        if (restrictedField in obj) {
          throw new ApplicationError(
            "FORBIDDEN",
            "Self-service edits to role, department, email, institutional ID, or account status are strictly forbidden.",
            403
          );
        }
      }
    }

    const parsed = updateProfileSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ||
          "Invalid profile or notification preference payload.",
        422
      );
    }

    return this.profileRepo.updateSafeProfileAndPreferences(actor, parsed.data);
  }
}

export const oauthCallbackQuerySchema = z.object({
  code: z.string().trim().min(1),
  next: z.string().nullable().optional(),
  appState: z.string().trim().min(1),
  expectedAppState: z.string().trim().min(1),
});

export class ResolveVerifiedIdentityUseCase {
  constructor(private readonly identityRepo: IdentityRepositoryPort) {}

  async execute(userId: string | null): Promise<VerifiedIdentityContext> {
    if (!userId) {
      throw new ApplicationError(
        "UNAUTHENTICATED",
        "Authentication is required.",
        401
      );
    }

    const identity = await this.identityRepo.findVerifiedIdentityByUserId(userId);
    if (!identity) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Authenticated user does not have a provisioned application profile.",
        403
      );
    }

    assertEligibleIdentity(identity);
    return identity;
  }
}

export class CompleteOAuthCallbackUseCase {
  constructor(private readonly oauthPort: OAuthOnboardingPort) {}

  async execute(input: {
    readonly code: string | null;
    readonly next: string | null;
    readonly appState: string | null;
    readonly expectedAppState: string | null;
    readonly canonicalOrigin: string;
  }): Promise<{
    readonly redirectPath: string;
    readonly outcome: OnboardingOutcome;
  }> {
    // Validate open-redirect BEFORE doing any work
    const safeRedirect = assertSafeInternalRedirect(
      input.next,
      input.canonicalOrigin,
      "/"
    );

    if (
      !input.appState ||
      !input.expectedAppState ||
      input.appState !== input.expectedAppState
    ) {
      throw new ApplicationError(
        "FORBIDDEN",
        "OAuth state validation failed.",
        403
      );
    }

    const parsed = oauthCallbackQuerySchema.safeParse({
      code: input.code ?? "",
      next: input.next,
      appState: input.appState,
      expectedAppState: input.expectedAppState,
    });
    if (!parsed.success) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Missing or invalid OAuth authorization code.",
        400
      );
    }

    const user = await this.oauthPort.exchangeCodeForVerifiedUser(
      parsed.data.code
    );
    const outcome = await this.oauthPort.ensureServerOnboardedProfile(user);

    if (
      outcome.accountStatus === "suspended" ||
      outcome.accountStatus === "deactivated"
    ) {
      await this.oauthPort.signOutCurrentSession();
      throw new ApplicationError(
        "FORBIDDEN",
        "Your institutional account is suspended or deactivated.",
        403
      );
    }

    const finalPath =
      outcome.accountStatus === "pending_approval"
        ? "/pending-approval"
        : safeRedirect;

    return {
      redirectPath: finalPath,
      outcome,
    };
  }
}

export class SignOutUseCase {
  constructor(private readonly oauthPort: OAuthOnboardingPort) {}

  async execute(): Promise<void> {
    await this.oauthPort.signOutCurrentSession();
  }
}

export class SignInWithPasswordUseCase {
  constructor(private readonly oauthPort: OAuthOnboardingPort) {}

  async execute(rawInput: unknown): Promise<{
    readonly outcome: OnboardingOutcome;
    readonly selectedRole: CampusRole | null;
    readonly rememberMe: boolean;
  }> {
    const parsed = passwordSignInSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Please provide a valid institutional email and password.",
        400
      );
    }

    const user = await this.oauthPort.signInWithPassword(
      parsed.data.email,
      parsed.data.password
    );

    const outcome = await this.oauthPort.ensureServerOnboardedProfile(user);
    if (
      outcome.accountStatus === "suspended" ||
      outcome.accountStatus === "deactivated"
    ) {
      await this.oauthPort.signOutCurrentSession();
      throw new ApplicationError(
        "FORBIDDEN",
        "Your institutional account is suspended or deactivated.",
        403
      );
    }

    return {
      outcome,
      selectedRole: parsed.data.selectedRole ?? null,
      rememberMe: parsed.data.rememberMe ?? true,
    };
  }
}

export class ListPublicDepartmentsUseCase {
  constructor(private readonly oauthPort: OAuthOnboardingPort) {}

  async execute(): Promise<readonly PublicDepartmentOption[]> {
    return this.oauthPort.listActiveDepartments();
  }
}

export class RegisterAccountUseCase {
  constructor(private readonly oauthPort: OAuthOnboardingPort) {}

  async execute(rawInput: unknown): Promise<RegistrationOutcome> {
    const parsed = registerAccountSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new ApplicationError(
        "VALIDATION_ERROR",
        firstIssue?.message ||
          "Please verify all registration fields and accept the Terms of Service.",
        422
      );
    }

    const strength = evaluatePasswordStrength(parsed.data.password);
    if (!strength.meetsPolicy) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        strength.reason ??
          "Password does not meet institutional security requirements.",
        422
      );
    }

    const requiresDepartment =
      parsed.data.requestedRole === "Student" ||
      parsed.data.requestedRole === "Faculty" ||
      parsed.data.requestedRole === "HOD";

    const normalizedDepartmentId =
      parsed.data.requestedRole === "Director" ||
      parsed.data.requestedRole === "Institutional Management"
        ? null
        : parsed.data.departmentId ?? null;

    if (requiresDepartment && !normalizedDepartmentId) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        `Please select an active department for ${parsed.data.requestedRole} registration.`,
        422
      );
    }

    return this.oauthPort.registerUserWithOnboarding({
      requestedRole: parsed.data.requestedRole,
      fullName: parsed.data.fullName,
      institutionalCode: parsed.data.institutionalCode,
      email: parsed.data.email.trim().toLowerCase(),
      departmentId: normalizedDepartmentId,
      courseProgram: parsed.data.courseProgram?.trim() || null,
      academicYear: parsed.data.academicYear?.trim() || null,
      password: parsed.data.password,
    });
  }
}

export class RequestPasswordResetUseCase {
  constructor(private readonly oauthPort: OAuthOnboardingPort) {}

  async execute(input: {
    readonly email: unknown;
    readonly canonicalOrigin: string;
  }): Promise<{ readonly message: string }> {
    const parsed = forgotPasswordSchema.safeParse({ email: input.email });
    if (!parsed.success) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Please enter a valid institutional email address.",
        422
      );
    }

    const redirectTo = new URL("/login", input.canonicalOrigin).toString();
    await this.oauthPort.requestPasswordReset(parsed.data.email, redirectTo);

    return {
      message:
        "If an account with that email address exists, password reset instructions have been sent.",
    };
  }
}

export class InitiateGoogleOAuthUseCase {
  constructor(private readonly oauthPort: OAuthOnboardingPort) {}

  async execute(input: {
    readonly next: string | null;
    readonly canonicalOrigin: string;
    readonly appState: string;
  }): Promise<{ readonly url: string }> {
    const safeNext = assertSafeInternalRedirect(
      input.next,
      input.canonicalOrigin,
      "/"
    );
    const callbackUrl = new URL("/auth/callback", input.canonicalOrigin);
    callbackUrl.searchParams.set("next", safeNext);
    callbackUrl.searchParams.set("app_state", input.appState);
    const url = await this.oauthPort.getGoogleOAuthStartUrl(
      callbackUrl.toString()
    );
    return { url };
  }
}
