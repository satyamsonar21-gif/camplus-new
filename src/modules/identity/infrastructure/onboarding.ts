/**
 * Campus Plus — OAuth Exchange & Idempotent Server Onboarding Adapter (ADR-002)
 *
 * Uses @supabase/ssr for PKCE code exchange & sign-out, and strictly isolated
 * service_role ONLY for controlled initial profile/domain/roster synchronization.
 * NEVER trusts client-supplied roles, departments, or user_metadata.
 */

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApplicationError } from "@/shared/application";
import type { CampusRole } from "@/shared/domain";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
import { pickHighestPrecedenceRole } from "../domain";
import type {
  AuthenticatedAuthUser,
  OAuthOnboardingPort,
  OnboardingOutcome,
} from "../application";

export class SupabaseOAuthOnboardingAdapter implements OAuthOnboardingPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async exchangeCodeForVerifiedUser(
    code: string
  ): Promise<AuthenticatedAuthUser> {
    const { error: exchangeError } =
      await this.supabase.auth.exchangeCodeForSession(code);

    if (exchangeError) {
      throw new ApplicationError(
        "UNAUTHENTICATED",
        "OAuth authorization code exchange failed.",
        401
      );
    }

    const { data, error: userError } = await this.supabase.auth.getUser();
    if (userError || !data.user || !data.user.email) {
      throw new ApplicationError(
        "UNAUTHENTICATED",
        "Unable to verify authenticated user identity.",
        401
      );
    }

    const rawName = data.user.user_metadata?.full_name;
    const displayName =
      typeof rawName === "string" && rawName.trim().length > 0
        ? rawName.trim().slice(0, 120)
        : data.user.email.split("@")[0] ?? "Campus User";

    return {
      id: data.user.id,
      email: data.user.email.toLowerCase(),
      emailVerified: Boolean(data.user.email_confirmed_at),
      displayName,
    };
  }

  async ensureServerOnboardedProfile(
    user: AuthenticatedAuthUser
  ): Promise<OnboardingOutcome> {
    const admin = createServiceRoleClient();

    // 1. Check existing profile first (idempotent)
    const { data: existingProfile, error: existingErr } = await admin
      .from("user_profiles")
      .select("id, account_status")
      .eq("id", user.id)
      .maybeSingle();

    if (existingErr) {
      throw mapSupabaseError(existingErr, "Failed to verify user profile.");
    }

    if (existingProfile) {
      let provisionedRole: CampusRole | null = null;
      if (existingProfile.account_status === "active") {
        const { data: assignments, error: roleAssignErr } = await admin
          .from("user_role_assignments")
          .select("role_id")
          .eq("user_id", existingProfile.id)
          .is("revoked_at", null);

        if (roleAssignErr) {
          throw mapSupabaseError(
            roleAssignErr,
            "Failed to resolve active user role assignments."
          );
        }

        const roleIds = (assignments ?? []).map((a) => a.role_id);
        if (roleIds.length > 0) {
          const { data: roleRows, error: rolesErr } = await admin
            .from("roles")
            .select("id, code")
            .in("id", roleIds);

          if (rolesErr) {
            throw mapSupabaseError(
              rolesErr,
              "Failed to look up active role definitions."
            );
          }

          provisionedRole = pickHighestPrecedenceRole(
            (roleRows ?? []).map((r) => r.code as CampusRole)
          );
        }
      }

      return {
        userId: existingProfile.id,
        accountStatus: existingProfile.account_status,
        provisionedRole,
      };
    }

    // 2. Create initial pending_approval profile (zero privileges by default)
    const { error: insertProfileErr } = await admin
      .from("user_profiles")
      .insert({
        id: user.id,
        email: user.email,
        full_name: user.displayName,
        account_status: "pending_approval",
      });

    if (insertProfileErr) {
      throw mapSupabaseError(insertProfileErr, "Failed to initialize profile.");
    }

    // 3. Check pre-approved institutional role provisioning request (OD-PRD-06)
    const { data: pendingInvite, error: inviteErr } = await admin
      .from("role_provisioning_requests")
      .select("id, requested_role_id, department_id, reviewed_by")
      .ilike("target_email", user.email)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (inviteErr) {
      throw mapSupabaseError(inviteErr);
    }

    if (pendingInvite && pendingInvite.reviewed_by) {
      const { error: grantErr } = await admin
        .from("user_role_assignments")
        .insert({
          user_id: user.id,
          role_id: pendingInvite.requested_role_id,
          department_id: pendingInvite.department_id,
          granted_by: pendingInvite.reviewed_by,
          is_bootstrap_student: false,
          approval_reference: `invite:${pendingInvite.id}`,
        });

      if (grantErr) throw mapSupabaseError(grantErr);

      await admin
        .from("user_profiles")
        .update({
          account_status: "active",
          primary_department_id: pendingInvite.department_id,
        })
        .eq("id", user.id);

      await admin
        .from("role_provisioning_requests")
        .update({ status: "consumed", target_user_id: user.id })
        .eq("id", pendingInvite.id);

      return {
        userId: user.id,
        accountStatus: "active",
        provisionedRole: pendingInvite.requested_role_id,
      };
    }

    // 4. Check DB-configured Student eligibility domain rule (TRD Sec 10)
    if (user.emailVerified) {
      const domain = (user.email.split("@")[1] ?? "").trim().toLowerCase();
      if (domain) {
        const { data: domainMatch, error: domainErr } = await admin
          .from("approved_identity_domains")
          .select("auto_approve_role_id")
          .eq("email_domain", domain)
          .eq("is_active", true)
          .maybeSingle();

        if (domainErr) throw mapSupabaseError(domainErr);

        if (domainMatch) {
          const { data: roleRow } = await admin
            .from("roles")
            .select("id, code")
            .eq("id", domainMatch.auto_approve_role_id)
            .maybeSingle();

          // Guard: Auto-domain eligibility NEVER grants privileged roles
          if (roleRow && roleRow.code === "Student") {
            const { error: stuGrantErr } = await admin
              .from("user_role_assignments")
              .insert({
                user_id: user.id,
                role_id: roleRow.id,
                department_id: null,
                granted_by: null,
                is_bootstrap_student: true,
                approval_reference: `domain:${domain}`,
              });
            if (stuGrantErr) throw mapSupabaseError(stuGrantErr);

            await admin
              .from("user_profiles")
              .update({ account_status: "active" })
              .eq("id", user.id);

            return {
              userId: user.id,
              accountStatus: "active",
              provisionedRole: "Student",
            };
          }
        }
      }
    }

    // 5. Fallback: remain pending_approval with zero active roles
    return {
      userId: user.id,
      accountStatus: "pending_approval",
      provisionedRole: null,
    };
  }

  async signInWithPassword(
    email: string,
    password: string
  ): Promise<AuthenticatedAuthUser> {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: email.toLowerCase(),
      password,
    });

    if (error || !data.user || !data.user.email) {
      throw new ApplicationError(
        "UNAUTHENTICATED",
        "Invalid email or password.",
        401
      );
    }

    const rawName = data.user.user_metadata?.full_name;
    const displayName =
      typeof rawName === "string" && rawName.trim().length > 0
        ? rawName.trim().slice(0, 120)
        : data.user.email.split("@")[0] ?? "Campus User";

    return {
      id: data.user.id,
      email: data.user.email.toLowerCase(),
      emailVerified: Boolean(data.user.email_confirmed_at),
      displayName,
    };
  }

  async getGoogleOAuthStartUrl(redirectTo: string): Promise<string> {
    const { data, error } = await this.supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });

    if (error || !data.url) {
      throw new ApplicationError(
        "INTERNAL_ERROR",
        "Google sign-in is not currently available.",
        500
      );
    }

    return data.url;
  }

  async signOutCurrentSession(): Promise<void> {
    await this.supabase.auth.signOut();
  }
}
