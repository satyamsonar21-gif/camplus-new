/**
 * Campus Plus — Canonical Supabase Database Type Contract
 * Covers all 14 TRD Section 5.2 logical entities and 7 atomic SECURITY INVOKER RPCs.
 */

import type { AccountStatus, CampusRole, ComplaintStatus } from "@/shared/domain";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      departments: TableDef<
        {
          id: string;
          code: string;
          name: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        },
        { id?: string; code: string; name: string; is_active?: boolean },
        { code?: string; name?: string; is_active?: boolean; updated_at?: string }
      >;
      roles: TableDef<
        {
          id: string;
          code: CampusRole;
          display_name: string;
          description: string;
          created_at: string;
        },
        { id?: string; code: CampusRole; display_name: string; description: string },
        { display_name?: string; description?: string }
      >;
      user_profiles: TableDef<
        {
          id: string;
          email: string;
          full_name: string;
          institutional_code: string | null;
          primary_department_id: string | null;
          course_program: string | null;
          academic_year: string | null;
          account_status: AccountStatus;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          email: string;
          full_name: string;
          institutional_code?: string | null;
          primary_department_id?: string | null;
          course_program?: string | null;
          academic_year?: string | null;
          account_status?: AccountStatus;
        },
        {
          full_name?: string;
          institutional_code?: string | null;
          primary_department_id?: string | null;
          course_program?: string | null;
          academic_year?: string | null;
          account_status?: AccountStatus;
          updated_at?: string;
        }
      >;
      user_role_assignments: TableDef<{
        id: string;
        user_id: string;
        role_id: string;
        department_id: string | null;
        granted_by: string | null;
        is_bootstrap_student: boolean;
        approval_reference: string | null;
        granted_at: string;
        revoked_at: string | null;
        revoked_by: string | null;
        revocation_reason: string | null;
      }>;
      role_provisioning_requests: TableDef<{
        id: string;
        target_email: string;
        target_user_id: string | null;
        requested_role_id: string;
        department_id: string | null;
        status: "pending" | "approved" | "rejected" | "cancelled" | "consumed";
        requested_by: string | null;
        reviewed_by: string | null;
        review_note: string | null;
        created_at: string;
        reviewed_at: string | null;
      }>;
      approved_identity_domains: TableDef<{
        id: string;
        email_domain: string;
        auto_approve_role_id: string;
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      retention_policies: TableDef<{
        id: string;
        policy_name: string;
        retention_days: number;
        archive_after_days: number | null;
        legal_hold_enabled: boolean;
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      complaint_categories: TableDef<{
        id: string;
        code: string;
        name: string;
        parent_category_id: string | null;
        default_department_id: string | null;
        is_sensitive_default: boolean;
        is_active: boolean;
        created_at: string;
        updated_at: string;
      }>;
      workflow_transition_policies: TableDef<{
        id: string;
        from_status: ComplaintStatus;
        to_status: ComplaintStatus;
        allowed_role_id: string;
        requires_reason: boolean;
        requires_assignee: boolean;
        requires_target_department: boolean;
        requires_resolution_summary: boolean;
        dispute_window_hours: number | null;
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      sla_policies: TableDef<{
        id: string;
        category_id: string | null;
        priority_code: string;
        first_response_minutes: number;
        resolution_target_minutes: number;
        pause_on_statuses: ComplaintStatus[];
        is_active: boolean;
        effective_from: string;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      institutional_business_hours: TableDef<{
        id: string;
        day_of_week: number;
        is_working_day: boolean;
        start_time_local: string;
        end_time_local: string;
        timezone: string;
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      institutional_holidays: TableDef<{
        id: string;
        holiday_date: string;
        name: string;
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      escalation_policies: TableDef<{
        id: string;
        escalation_level: number;
        category_id: string | null;
        priority_code: string | null;
        trigger_on_status: ComplaintStatus | null;
        trigger_after_minutes: number;
        target_role_id: string;
        target_department_id: string | null;
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      analytics_policy_configs: TableDef<{
        id: string;
        config_key: string;
        min_aggregation_threshold: number;
        auto_close_after_hours: number | null;
        timezone: string;
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      priority_policies: TableDef<{
        id: string;
        priority_code: string;
        display_label: string;
        sort_order: number;
        student_selectable: boolean;
        is_default: boolean;
        override_role_codes: string[];
        is_active: boolean;
        updated_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      complaints: TableDef<{
        id: string;
        tracking_ref: string;
        creator_id: string;
        department_id: string;
        category_id: string;
        title: string;
        description: string;
        status: ComplaintStatus;
        priority: string;
        priority_source: string;
        sensitivity_level: "standard" | "sensitive" | "restricted_confidential";
        current_assignee_id: string | null;
        recurrence_of_complaint_id: string | null;
        sla_due_at: string | null;
        sla_paused_at: string | null;
        sla_paused_total_seconds: number;
        escalation_level: number;
        resolution_summary: string | null;
        resolved_by: string | null;
        resolved_at: string | null;
        closed_by: string | null;
        closed_at: string | null;
        version: number;
        created_at: string;
        updated_at: string;
      }>;
      complaint_assignments: TableDef<{
        id: string;
        complaint_id: string;
        assigned_by: string;
        assigned_to: string;
        previous_assignee_id: string | null;
        department_id: string;
        reason: string;
        is_current: boolean;
        assigned_at: string;
      }>;
      complaint_forwards: TableDef<{
        id: string;
        complaint_id: string;
        from_department_id: string;
        to_department_id: string;
        forwarded_by: string;
        reason: string;
        forwarded_at: string;
      }>;
      complaint_escalations: TableDef<{
        id: string;
        complaint_id: string;
        escalation_policy_id: string | null;
        escalation_level: number;
        trigger_type: "automated_sla" | "manual";
        triggered_by: string | null;
        target_role_id: string;
        target_department_id: string | null;
        reason: string;
        status: "open" | "acknowledged" | "resolved";
        created_at: string;
        acknowledged_at: string | null;
      }>;
      complaint_attachments: TableDef<
        {
          id: string;
          complaint_id: string;
          uploaded_by: string;
          storage_bucket: string;
          storage_path: string;
          original_filename: string;
          declared_mime_type: "image/jpeg" | "image/png" | "application/pdf";
          sniffed_mime_type: "image/jpeg" | "image/png" | "application/pdf" | null;
          byte_size: number;
          sha256_checksum: string | null;
          upload_status: "pending_verification" | "verified" | "rejected";
          intent_expires_at: string | null;
          verified_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          complaint_id: string;
          uploaded_by: string;
          storage_bucket: string;
          storage_path: string;
          original_filename: string;
          declared_mime_type: "image/jpeg" | "image/png" | "application/pdf";
          byte_size: number;
          upload_status?: "pending_verification" | "verified" | "rejected";
          intent_expires_at?: string | null;
        },
        {
          sniffed_mime_type?: "image/jpeg" | "image/png" | "application/pdf" | null;
          sha256_checksum?: string | null;
          upload_status?: "pending_verification" | "verified" | "rejected";
          verified_at?: string | null;
        }
      >;
      complaint_clarifications: TableDef<{
        id: string;
        complaint_id: string;
        author_id: string;
        author_role_snapshot: string;
        message_type: "request" | "response" | "handler_note";
        visibility: "complainant_and_handlers" | "handlers_only";
        body: string;
        in_reply_to_id: string | null;
        created_at: string;
      }>;
      complaint_audit_history: TableDef<{
        id: number;
        complaint_id: string;
        actor_id: string | null;
        actor_role_snapshot: string;
        action_type: string;
        from_status: ComplaintStatus | null;
        to_status: ComplaintStatus | null;
        is_internal: boolean;
        public_summary: string | null;
        metadata: Json;
        correlation_id: string;
        prev_event_hash: string | null;
        event_hash: string | null;
        created_at: string;
      }>;
      admin_audit_history: TableDef<{
        id: number;
        actor_id: string | null;
        actor_role_snapshot: string;
        entity_name: string;
        entity_id: string;
        action_type: string;
        before_snapshot: Json | null;
        after_snapshot: Json | null;
        correlation_id: string;
        created_at: string;
      }>;
      notification_outbox: TableDef<
        {
          id: number;
          recipient_id: string;
          complaint_id: string | null;
          event_type: string;
          channel: "in_app" | "email";
          payload_sanitized: Json;
          delivery_status: "pending" | "processing" | "sent" | "failed" | "dead_letter";
          attempt_count: number;
          next_attempt_at: string;
          read_at: string | null;
          created_at: string;
        },
        never,
        {
          read_at?: string | null;
          delivery_status?: "pending" | "processing" | "sent" | "failed" | "dead_letter";
          attempt_count?: number;
          next_attempt_at?: string;
        }
      >;
      user_notification_preferences: TableDef<
        {
          user_id: string;
          event_type: string;
          channel: "in_app" | "email";
          enabled: boolean;
          updated_at: string;
        },
        {
          user_id: string;
          event_type: string;
          channel: "in_app" | "email";
          enabled?: boolean;
          updated_at?: string;
        },
        {
          enabled?: boolean;
          updated_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      rpc_submit_complaint: {
        Args: {
          p_title: string;
          p_description: string;
          p_category_id: string;
          p_department_id: string;
          p_suggested_priority?: string | null;
          p_recurrence_of_complaint_id?: string | null;
          p_idempotency_key?: string | null;
          p_request_payload_hash?: string | null;
        };
        Returns: Json;
      };
      rpc_transition_complaint_status: {
        Args: {
          p_complaint_id: string;
          p_to_status: ComplaintStatus;
          p_expected_version: number;
          p_reason?: string | null;
          p_resolution_summary?: string | null;
          p_internal_note?: string | null;
        };
        Returns: Json;
      };
      rpc_assign_complaint: {
        Args: {
          p_complaint_id: string;
          p_target_assignee_id: string;
          p_reason: string;
          p_expected_version: number;
        };
        Returns: Json;
      };
      rpc_forward_complaint: {
        Args: {
          p_complaint_id: string;
          p_to_department_id: string;
          p_reason: string;
          p_expected_version: number;
        };
        Returns: Json;
      };
      rpc_escalate_complaint: {
        Args: {
          p_complaint_id: string;
          p_target_role_code: string;
          p_reason: string;
          p_expected_version: number;
          p_target_department_id?: string | null;
        };
        Returns: Json;
      };
      rpc_submit_clarification: {
        Args: {
          p_complaint_id: string;
          p_message_type: "request" | "response" | "handler_note";
          p_visibility: "complainant_and_handlers" | "handlers_only";
          p_body: string;
          p_in_reply_to_id?: string | null;
          p_expected_version?: number | null;
        };
        Returns: Json;
      };
      rpc_provision_user_role: {
        Args: {
          p_target_user_id: string;
          p_role_code: CampusRole;
          p_department_id?: string | null;
          p_approval_reference?: string | null;
          p_request_id?: string | null;
        };
        Returns: Json;
      };
    };
    Enums: {
      complaint_status_enum: ComplaintStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}
