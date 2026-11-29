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
  signOutCurrentSession(): Promise<void>;
}

export const oauthCallbackQuerySchema = z.object({
  code: z.string().trim().min(1),
  next: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  expectedState: z.string().nullable().optional(),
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
    readonly state: string | null;
    readonly expectedState: string | null;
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

    if (input.expectedState && input.state !== input.expectedState) {
      throw new ApplicationError(
        "FORBIDDEN",
        "OAuth state validation failed.",
        403
      );
    }

    const parsed = oauthCallbackQuerySchema.safeParse({
      code: input.code ?? "",
      next: input.next,
      state: input.state,
      expectedState: input.expectedState,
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
