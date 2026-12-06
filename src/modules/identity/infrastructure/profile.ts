import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApplicationError } from "@/shared/application";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import type { VerifiedIdentityContext } from "../domain";
import {
  NOTIFICATION_PREF_EVENT_TYPES,
  type NotificationPrefEventType,
  type NotificationPreferenceChannelDto,
  type ProfileRepositoryPort,
  type UpdateProfileInput,
  type UserProfileDetailsDto,
} from "../application";

const EVENT_LABELS: Record<NotificationPrefEventType, string> = {
  status_changed: "Complaint Status Updates",
  assigned: "Case Assignment Notices",
  clarification_requested: "Clarification Requests & Replies",
  escalated: "SLA & Escalation Alerts",
  resolved: "Resolution & Closure Updates",
};

export class SupabaseProfileRepository implements ProfileRepositoryPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async getProfileWithPreferences(
    actor: VerifiedIdentityContext
  ): Promise<UserProfileDetailsDto> {
    const [profileRes, prefsRes] = await Promise.all([
      this.supabase
        .from("user_profiles")
        .select(
          "id, email, full_name, institutional_code, primary_department_id, course_program, academic_year, account_status, created_at"
        )
        .eq("id", actor.userId)
        .maybeSingle(),
      this.supabase
        .from("user_notification_preferences")
        .select("event_type, channel, enabled")
        .eq("user_id", actor.userId),
    ]);

    if (profileRes.error) {
      throw mapSupabaseError(profileRes.error, "Failed to load user profile.");
    }
    if (!profileRes.data) {
      throw new ApplicationError("NOT_FOUND", "User profile not found.", 404);
    }
    if (prefsRes.error) {
      throw mapSupabaseError(
        prefsRes.error,
        "Failed to load notification preferences."
      );
    }

    const p = profileRes.data;
    const deptId = p.primary_department_id ?? actor.departmentId ?? null;
    let departmentName: string | null = null;
    let departmentCode: string | null = null;

    if (deptId) {
      const { data: dept, error: deptErr } = await this.supabase
        .from("departments")
        .select("code, name")
        .eq("id", deptId)
        .maybeSingle();
      if (deptErr) {
        throw mapSupabaseError(deptErr, "Failed to resolve department.");
      }
      if (dept) {
        departmentName = dept.name;
        departmentCode = dept.code;
      }
    }

    const prefMap = new Map<string, boolean>();
    for (const row of prefsRes.data ?? []) {
      prefMap.set(`${row.event_type}:${row.channel}`, row.enabled);
    }

    const channels: NotificationPreferenceChannelDto[] =
      NOTIFICATION_PREF_EVENT_TYPES.map((eventType) => ({
        eventType,
        label: EVENT_LABELS[eventType],
        inAppEnabled: prefMap.get(`${eventType}:in_app`) ?? true,
        emailEnabled: prefMap.get(`${eventType}:email`) ?? true,
      }));

    return {
      userId: p.id,
      email: p.email,
      fullName: p.full_name,
      institutionalCode: p.institutional_code,
      primaryDepartmentId: deptId,
      departmentName,
      departmentCode,
      courseProgram: p.course_program,
      academicYear: p.academic_year,
      role: actor.role,
      activeRoles: actor.activeRoles,
      accountStatus: p.account_status,
      createdAt: p.created_at,
      notificationPreferences: {
        inAppEnabled: channels.some((c) => c.inAppEnabled),
        emailEnabled: channels.some((c) => c.emailEnabled),
        channels,
      },
    };
  }

  async updateSafeProfileAndPreferences(
    actor: VerifiedIdentityContext,
    input: UpdateProfileInput
  ): Promise<UserProfileDetailsDto> {
    const profilePatch: Database["public"]["Tables"]["user_profiles"]["Update"] =
      {};
    let hasProfileUpdate = false;

    if (input.fullName !== undefined) {
      profilePatch.full_name = input.fullName;
      hasProfileUpdate = true;
    }
    if (input.courseProgram !== undefined) {
      profilePatch.course_program =
        input.courseProgram?.trim() ? input.courseProgram.trim() : null;
      hasProfileUpdate = true;
    }
    if (input.academicYear !== undefined) {
      profilePatch.academic_year =
        input.academicYear?.trim() ? input.academicYear.trim() : null;
      hasProfileUpdate = true;
    }

    if (hasProfileUpdate) {
      const { error: updateErr } = await this.supabase
        .from("user_profiles")
        .update(profilePatch)
        .eq("id", actor.userId);
      if (updateErr) {
        throw mapSupabaseError(updateErr, "Failed to update profile details.");
      }
    }

    if (input.notificationPreferences) {
      const nowIso = new Date().toISOString();
      const rows: Database["public"]["Tables"]["user_notification_preferences"]["Insert"][] =
        [];

      if (input.notificationPreferences.channels) {
        for (const ch of input.notificationPreferences.channels) {
          rows.push(
            {
              user_id: actor.userId,
              event_type: ch.eventType,
              channel: "in_app",
              enabled: ch.inAppEnabled,
              updated_at: nowIso,
            },
            {
              user_id: actor.userId,
              event_type: ch.eventType,
              channel: "email",
              enabled: ch.emailEnabled,
              updated_at: nowIso,
            }
          );
        }
      } else {
        for (const eventType of NOTIFICATION_PREF_EVENT_TYPES) {
          if (input.notificationPreferences.inAppEnabled !== undefined) {
            rows.push({
              user_id: actor.userId,
              event_type: eventType,
              channel: "in_app",
              enabled: input.notificationPreferences.inAppEnabled,
              updated_at: nowIso,
            });
          }
          if (input.notificationPreferences.emailEnabled !== undefined) {
            rows.push({
              user_id: actor.userId,
              event_type: eventType,
              channel: "email",
              enabled: input.notificationPreferences.emailEnabled,
              updated_at: nowIso,
            });
          }
        }
      }

      if (rows.length > 0) {
        const { error: prefErr } = await this.supabase
          .from("user_notification_preferences")
          .upsert(rows, { onConflict: "user_id,event_type,channel" });
        if (prefErr) {
          throw mapSupabaseError(
            prefErr,
            "Failed to save notification preferences."
          );
        }
      }
    }

    return this.getProfileWithPreferences(actor);
  }
}
