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
import { CAMPUS_ROLES, type CampusRole } from "@/shared/domain";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
import { pickHighestPrecedenceRole } from "../domain";
import type {
  AuthenticatedAuthUser,
  OAuthOnboardingPort,
  OnboardingOutcome,
  PublicDepartmentOption,
  RegistrationOutcome,
  ValidatedRegisterAccountInput,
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
        const [
          { data: assignments, error: roleAssignErr },
          { data: roleRows, error: rolesErr },
        ] = await Promise.all([
          admin
            .from("user_role_assignments")
            .select("role_id")
            .eq("user_id", existingProfile.id)
            .is("revoked_at", null),
          admin
            .from("roles")
            .select("id, code")
            .in("code", [...CAMPUS_ROLES]),
        ]);

        if (roleAssignErr) {
          throw mapSupabaseError(
            roleAssignErr,
            "Failed to resolve active user role assignments."
          );
        }

        const assignedIds = new Set((assignments ?? []).map((a) => a.role_id));
        if (assignedIds.size > 0) {
          if (rolesErr) {
            throw mapSupabaseError(
              rolesErr,
              "Failed to look up active role definitions."
            );
          }

          provisionedRole = pickHighestPrecedenceRole(
            (roleRows ?? [])
              .filter((r) => assignedIds.has(r.id))
              .map((r) => r.code as CampusRole)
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

      const { data: inviteRoleRow } = await admin
        .from("roles")
        .select("code")
        .eq("id", pendingInvite.requested_role_id)
        .maybeSingle();

      return {
        userId: user.id,
        accountStatus: "active",
        provisionedRole: (inviteRoleRow?.code as CampusRole | undefined) ?? null,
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
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: normalizedEmail,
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

  async listActiveDepartments(): Promise<readonly PublicDepartmentOption[]> {
    const admin = createServiceRoleClient();
    const { data, error } = await admin
      .from("departments")
      .select("id, code, name")
      .eq("is_active", true)
      .order("name", { ascending: true });

    if (error) {
      throw mapSupabaseError(error, "Failed to load active departments.");
    }

    return (data ?? []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
    }));
  }

  async registerUserWithOnboarding(
    input: ValidatedRegisterAccountInput
  ): Promise<RegistrationOutcome> {
    const admin = createServiceRoleClient();
    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedCode = input.institutionalCode.trim();
    const requiresDepartment =
      input.requestedRole === "Student" ||
      input.requestedRole === "Faculty" ||
      input.requestedRole === "HOD";
    const effectiveDepartmentId =
      input.requestedRole === "Director" ||
      input.requestedRole === "Institutional Management"
        ? null
        : input.departmentId;

    // 1. Validate department is active whenever required / provided before touching auth
    if (requiresDepartment && !effectiveDepartmentId) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        `Please select an active department for ${input.requestedRole} registration.`,
        422
      );
    }

    if (effectiveDepartmentId) {
      const { data: deptRow, error: deptErr } = await admin
        .from("departments")
        .select("id, is_active")
        .eq("id", effectiveDepartmentId)
        .maybeSingle();

      if (deptErr) {
        throw mapSupabaseError(deptErr, "Failed to validate department.");
      }
      if (!deptRow || !deptRow.is_active) {
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "Selected department is inactive or does not exist.",
          422
        );
      }
    }

    // 2. Reject duplicate email / institutional code cleanly with 409 Conflict
    const { data: existingByEmail, error: emailLookupErr } = await admin
      .from("user_profiles")
      .select("id")
      .ilike("email", normalizedEmail)
      .maybeSingle();

    if (emailLookupErr) {
      throw mapSupabaseError(emailLookupErr, "Failed to check existing email.");
    }
    if (existingByEmail) {
      throw new ApplicationError(
        "CONFLICT",
        "An account with this email address is already registered.",
        409
      );
    }

    const { data: existingByCode, error: codeLookupErr } = await admin
      .from("user_profiles")
      .select("id")
      .ilike("institutional_code", normalizedCode)
      .maybeSingle();

    if (codeLookupErr) {
      throw mapSupabaseError(
        codeLookupErr,
        "Failed to check institutional ID uniqueness."
      );
    }
    if (existingByCode) {
      throw new ApplicationError(
        "CONFLICT",
        "This Student ID / Employee ID is already registered to another account.",
        409
      );
    }

    // 3. Create Supabase Auth identity cleanly with email_confirm: true
    const { data: createdAuth, error: createAuthErr } =
      await admin.auth.admin.createUser({
        email: normalizedEmail,
        password: input.password,
        email_confirm: true,
        user_metadata: {
          full_name: input.fullName,
          institutional_code: normalizedCode,
        },
      });

    if (createAuthErr || !createdAuth.user) {
      const msg = (createAuthErr?.message ?? "").toLowerCase();
      if (
        msg.includes("already") ||
        msg.includes("exists") ||
        createAuthErr?.status === 422
      ) {
        throw new ApplicationError(
          "CONFLICT",
          "An account with this email address is already registered.",
          409
        );
      }
      throw new ApplicationError(
        "INTERNAL_ERROR",
        "Unable to create user authentication account.",
        500
      );
    }

    const userId = createdAuth.user.id;

    try {
      const { data: roleRows, error: rolesErr } = await admin
        .from("roles")
        .select("id, code");

      if (rolesErr || !roleRows) {
        throw mapSupabaseError(
          rolesErr ?? { message: "Role definitions missing" },
          "Unable to load institutional role definitions."
        );
      }

      const roleIdByCode = new Map<string, string>(
        roleRows.map((r) => [r.code, r.id])
      );
      const requestedRoleId = roleIdByCode.get(input.requestedRole);
      if (!requestedRoleId) {
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "Requested institutional role is not recognized.",
          422
        );
      }

      // 4A. Controlled Student domain eligibility check (never auto-grants staff/admin roles)
      if (input.requestedRole === "Student") {
        const domain = (normalizedEmail.split("@")[1] ?? "").trim().toLowerCase();
        let isEligibleStudentDomain = false;

        if (domain) {
          const { data: domainMatch, error: domainErr } = await admin
            .from("approved_identity_domains")
            .select("auto_approve_role_id")
            .eq("email_domain", domain)
            .eq("is_active", true)
            .maybeSingle();

          if (domainErr) throw mapSupabaseError(domainErr);

          if (
            domainMatch &&
            domainMatch.auto_approve_role_id === roleIdByCode.get("Student")
          ) {
            isEligibleStudentDomain = true;
          }
        }

        const { error: profileErr } = await admin
          .from("user_profiles")
          .insert({
            id: userId,
            email: normalizedEmail,
            full_name: input.fullName,
            institutional_code: normalizedCode,
            primary_department_id: effectiveDepartmentId,
            course_program: input.courseProgram,
            academic_year: input.academicYear,
            account_status: isEligibleStudentDomain
              ? "active"
              : "pending_approval",
          });

        if (profileErr) {
          throw mapSupabaseError(
            profileErr,
            "Unable to save institutional profile."
          );
        }

        if (isEligibleStudentDomain) {
          const { error: assignErr } = await admin
            .from("user_role_assignments")
            .insert({
              user_id: userId,
              role_id: requestedRoleId,
              department_id: null,
              granted_by: null,
              is_bootstrap_student: true,
              approval_reference: `domain:${domain}`,
            });

          if (assignErr) {
            throw mapSupabaseError(
              assignErr,
              "Unable to activate verified Student role."
            );
          }

          return {
            status: "active",
            roleStatus: "activated_student_domain",
            message:
              "Your Student account has been verified against institutional domain policies and is now active.",
          };
        }

        await admin.from("admin_audit_history").insert({
          actor_id: userId,
          actor_role_snapshot: "SELF_REGISTRATION",
          entity_name: "user_profiles",
          entity_id: userId,
          action_type: "STUDENT_REGISTRATION_PENDING_DOMAIN",
          after_snapshot: {
            email: input.email,
            department_id: input.departmentId,
          },
        });

        return {
          status: "pending_approval",
          roleStatus: "pending_domain_verification",
          message:
            "Your account was created and saved as pending verification because this email domain is not pre-approved for automatic Student activation.",
        };
      }

      // 4B. Privileged role path (Faculty / HOD / Director / Institutional Management):
      // NEVER self-granted. Activate ONLY when a matching pre-approved request exists.
      const scopedDepartmentId =
        input.requestedRole === "Faculty" || input.requestedRole === "HOD"
          ? effectiveDepartmentId
          : null;

      const { data: approvedInvite, error: inviteErr } = await admin
        .from("role_provisioning_requests")
        .select("id, requested_role_id, department_id, reviewed_by")
        .ilike("target_email", normalizedEmail)
        .eq("requested_role_id", requestedRoleId)
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (inviteErr) {
        throw mapSupabaseError(
          inviteErr,
          "Failed to check pre-approved role provisioning requests."
        );
      }

      const departmentMatchesInvite =
        !approvedInvite?.department_id ||
        !scopedDepartmentId ||
        approvedInvite.department_id === scopedDepartmentId;

      if (
        approvedInvite &&
        approvedInvite.reviewed_by &&
        approvedInvite.reviewed_by !== userId &&
        departmentMatchesInvite
      ) {
        const resolvedDept =
          scopedDepartmentId === null
            ? null
            : approvedInvite.department_id ?? scopedDepartmentId;

        const { error: profileErr } = await admin
          .from("user_profiles")
          .insert({
            id: userId,
            email: normalizedEmail,
            full_name: input.fullName,
            institutional_code: normalizedCode,
            primary_department_id: resolvedDept,
            course_program: input.courseProgram,
            academic_year: input.academicYear,
            account_status: "active",
          });

        if (profileErr) {
          throw mapSupabaseError(
            profileErr,
            "Unable to save verified staff profile."
          );
        }

        const { error: grantErr } = await admin
          .from("user_role_assignments")
          .insert({
            user_id: userId,
            role_id: requestedRoleId,
            department_id: resolvedDept,
            granted_by: approvedInvite.reviewed_by,
            is_bootstrap_student: false,
            approval_reference: `invite:${approvedInvite.id}`,
          });

        if (grantErr) {
          throw mapSupabaseError(
            grantErr,
            "Unable to bind pre-approved institutional role."
          );
        }

        await admin
          .from("role_provisioning_requests")
          .update({ status: "consumed", target_user_id: userId })
          .eq("id", approvedInvite.id);

        return {
          status: "active",
          roleStatus: "activated_preapproved_invite",
          message: `Your ${input.requestedRole} account matched institutional pre-approval and is active.`,
        };
      }

      // No pre-approved invite: enforce pending_approval + zero active role assignments
      const { error: pendingProfileErr } = await admin
        .from("user_profiles")
        .insert({
          id: userId,
          email: normalizedEmail,
          full_name: input.fullName,
          institutional_code: normalizedCode,
          primary_department_id: scopedDepartmentId,
          course_program: input.courseProgram,
          academic_year: input.academicYear,
          account_status: "pending_approval",
        });

      if (pendingProfileErr) {
        throw mapSupabaseError(
          pendingProfileErr,
          "Unable to save pending institutional profile."
        );
      }

      const { data: reqRow, error: reqInsertErr } = await admin
        .from("role_provisioning_requests")
        .insert({
          target_email: normalizedEmail,
          target_user_id: userId,
          requested_role_id: requestedRoleId,
          department_id: scopedDepartmentId,
          status: "pending",
          requested_by: userId,
          review_note:
            "Self-registered via /register portal; awaiting Institutional Management verification.",
        })
        .select("id")
        .single();

      if (reqInsertErr || !reqRow) {
        throw mapSupabaseError(
          reqInsertErr ?? { message: "Role request failed" },
          "Unable to queue institutional role verification request."
        );
      }

      await admin.from("admin_audit_history").insert({
        actor_id: userId,
        actor_role_snapshot: "SELF_REGISTRATION",
        entity_name: "role_provisioning_requests",
        entity_id: reqRow.id,
        action_type: "PRIVILEGED_REGISTRATION_REQUESTED",
        after_snapshot: {
          target_email: normalizedEmail,
          requested_role: input.requestedRole,
          department_id: scopedDepartmentId,
        },
      });

      return {
        status: "pending_approval",
        roleStatus: "pending_admin_approval",
        message: `Your account has been submitted for Institutional Management review before ${input.requestedRole} portal access is activated.`,
      };
    } catch (err) {
      // Atomic cleanup: remove newly created Auth user if DB profile/provisioning fails
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
      throw err;
    }
  }

  async requestPasswordReset(email: string, redirectTo: string): Promise<void> {
    try {
      await this.supabase.auth.resetPasswordForEmail(email.toLowerCase(), {
        redirectTo,
      });
    } catch {
      // Suppress lookup/delivery errors to prevent account enumeration
    }
  }
}
