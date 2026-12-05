import { z } from "zod";
import { ApplicationError } from "@/shared/application";
import {
  assertEligibleIdentity,
  assertSafeInternalRedirect,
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
}

export const passwordSignInSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(256),
});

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

    return { outcome };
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
