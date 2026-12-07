/**
 * Campus Plus — Auth & Identity Boundary
 * TRD Section 2.2:
 * - Owns: Session validation, profile lookup, approved role resolution.
 * - Must NOT own: Client-controlled role grants or complaint business rules.
 */

export const IDENTITY_MODULE_INFO = {
  name: "identity",
  phase: "09C",
  status: "deferred",
  description: "Session validation, profile lookup, approved role resolution",
} as const;

export type {
  VerifiedIdentity,
  VerifiedIdentityContext,
  ComplaintScopeSubject,
  RoleEligibilityResult,
} from "./domain";
export {
  evaluateRoleEligibility,
  isIdentityEligibleForProtectedAccess,
  assertEligibleIdentity,
  evaluateComplaintReadScope,
  assertSafeInternalRedirect,
  resolvePostAuthenticationPath,
  evaluatePasswordStrength,
  CAMPUS_ROLE_PRECEDENCE,
  pickHighestPrecedenceRole,
} from "./domain";
export type {
  PasswordStrengthLabel,
  PasswordStrengthResult,
} from "./domain";
export {
  ResolveVerifiedIdentityUseCase,
  CompleteOAuthCallbackUseCase,
  SignOutUseCase,
  SignInWithPasswordUseCase,
  InitiateGoogleOAuthUseCase,
  ListPublicDepartmentsUseCase,
  RegisterAccountUseCase,
  RequestPasswordResetUseCase,
  GetMyProfileUseCase,
  UpdateMyProfileUseCase,
  oauthCallbackQuerySchema,
  passwordSignInSchema,
  registerAccountSchema,
  forgotPasswordSchema,
  updateProfileSchema,
  NOTIFICATION_PREF_EVENT_TYPES,
} from "./application";
export type {
  IdentityRepositoryPort,
  AuthenticatedAuthUser,
  OnboardingOutcome,
  PublicDepartmentOption,
  ValidatedRegisterAccountInput,
  RegistrationOutcome,
  OAuthOnboardingPort,
  NotificationPrefEventType,
  NotificationPreferenceChannelDto,
  UserProfileDetailsDto,
  UpdateProfileInput,
  ProfileRepositoryPort,
} from "./application";
