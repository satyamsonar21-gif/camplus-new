-- Campus Plus Migration 000500: Row Level Security (ENABLE + FORCE) & Private Storage Bucket
-- Implements Artifact 4.3, ADR-001, ADR-003, and TRD Section 6 & 9.

-- =============================================================================
-- 1. Least-Privilege ACL Baseline & Mandatory ENABLE + FORCE RLS on ALL 27 public tables
-- =============================================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon;

-- Explicit minimal table grants for authenticated users (RLS constrains row visibility/mutation)
GRANT SELECT ON TABLE
  public.departments,
  public.roles,
  public.complaint_categories,
  public.approved_identity_domains,
  public.priority_policies,
  public.workflow_transition_policies,
  public.sla_policies,
  public.institutional_business_hours,
  public.institutional_holidays,
  public.escalation_policies,
  public.notification_templates,
  public.analytics_policy_configs,
  public.retention_policies,
  public.complaint_audit_history,
  public.admin_audit_history
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.user_profiles,
  public.user_role_assignments,
  public.role_provisioning_requests,
  public.complaints,
  public.complaint_assignments,
  public.complaint_escalations,
  public.user_notification_preferences
TO authenticated;

GRANT INSERT, UPDATE ON TABLE
  public.departments,
  public.complaint_categories,
  public.approved_identity_domains,
  public.priority_policies,
  public.workflow_transition_policies,
  public.sla_policies,
  public.institutional_business_hours,
  public.institutional_holidays,
  public.escalation_policies,
  public.notification_templates,
  public.analytics_policy_configs,
  public.retention_policies
TO authenticated;

GRANT SELECT, INSERT ON TABLE
  public.complaint_forwards,
  public.complaint_attachments,
  public.complaint_clarifications,
  public.idempotency_keys
TO authenticated;

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.complaint_attachments FROM authenticated;

GRANT USAGE ON SEQUENCE public.idempotency_keys_id_seq TO authenticated;

GRANT SELECT, UPDATE ON TABLE
  public.notification_outbox
TO authenticated;

-- Enable AND Force RLS on EVERY table in public (no table-owner bypass)
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_role_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.role_provisioning_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_provisioning_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.approved_identity_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approved_identity_domains FORCE ROW LEVEL SECURITY;
ALTER TABLE public.priority_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.priority_policies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_transition_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_transition_policies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sla_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sla_policies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_business_hours FORCE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutional_holidays FORCE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_policies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_policy_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_policy_configs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.retention_policies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_forwards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_forwards FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_escalations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_attachments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_clarifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_clarifications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_audit_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_audit_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notification_preferences FORCE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys FORCE ROW LEVEL SECURITY;

-- =============================================================================
-- 2. Identity & Role Governance Policies
-- =============================================================================

DROP POLICY IF EXISTS "roles_select_authenticated" ON public.roles;
CREATE POLICY "roles_select_authenticated"
  ON public.roles FOR SELECT TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "user_profiles_select" ON public.user_profiles;
CREATE POLICY "user_profiles_select"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (
      id = (select auth.uid())
      OR (select private.has_role('Institutional Management'))
      OR (select private.has_role('Director'))
      OR (
        account_status = 'active'
        AND (
          (
            primary_department_id IS NOT NULL
            AND (select private.has_department_role('HOD', primary_department_id))
          )
          OR EXISTS (
            SELECT 1
            FROM public.user_role_assignments ura
            JOIN public.roles r
              ON r.id = ura.role_id
            WHERE ura.user_id = user_profiles.id
              AND ura.revoked_at IS NULL
              AND ura.department_id IS NOT NULL
              AND r.code IN ('Faculty', 'HOD', 'Director')
              AND (select private.has_department_role('HOD', ura.department_id))
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS "user_profiles_update" ON public.user_profiles;
CREATE POLICY "user_profiles_update"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (
      (id = (select auth.uid()) AND account_status = 'active')
      OR (select private.has_role('Institutional Management'))
    )
  )
  WITH CHECK (
    (select auth.uid()) IS NOT NULL
    AND (
      (id = (select auth.uid()) AND account_status = 'active')
      OR (select private.has_role('Institutional Management'))
    )
  );

DROP POLICY IF EXISTS "role_assignments_select" ON public.user_role_assignments;
CREATE POLICY "role_assignments_select"
  ON public.user_role_assignments FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (
      user_id = (select auth.uid())
      OR (select private.has_role('Institutional Management'))
      OR (select private.has_role('Director'))
      OR (
        revoked_at IS NULL
        AND department_id IS NOT NULL
        AND (select private.has_department_role('HOD', department_id))
        AND EXISTS (
          SELECT 1
          FROM public.roles r
          WHERE r.id = role_id
            AND r.code IN ('Faculty', 'HOD', 'Director')
        )
      )
    )
  );

DROP POLICY IF EXISTS "role_assignments_admin_insert" ON public.user_role_assignments;
CREATE POLICY "role_assignments_admin_insert"
  ON public.user_role_assignments FOR INSERT TO authenticated
  WITH CHECK (
    (select private.has_role('Institutional Management'))
    AND user_id <> (select auth.uid())
    AND granted_by = (select auth.uid())
    AND is_bootstrap_student = false
  );

DROP POLICY IF EXISTS "role_assignments_admin_update" ON public.user_role_assignments;
CREATE POLICY "role_assignments_admin_update"
  ON public.user_role_assignments FOR UPDATE TO authenticated
  USING (
    (select private.has_role('Institutional Management'))
    AND user_id <> (select auth.uid())
  )
  WITH CHECK (
    (select private.has_role('Institutional Management'))
    AND user_id <> (select auth.uid())
  );

DROP POLICY IF EXISTS "role_provisioning_select" ON public.role_provisioning_requests;
CREATE POLICY "role_provisioning_select"
  ON public.role_provisioning_requests FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (
      target_user_id = (select auth.uid())
      OR (select private.has_role('Institutional Management'))
    )
  );

DROP POLICY IF EXISTS "role_provisioning_admin_write" ON public.role_provisioning_requests;
CREATE POLICY "role_provisioning_admin_write"
  ON public.role_provisioning_requests FOR ALL TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK (
    (select private.has_role('Institutional Management'))
    AND (target_user_id IS NULL OR target_user_id <> (select auth.uid()))
  );

-- =============================================================================
-- 3. Reference & Policy Configuration Tables (Admin-Managed, Active-Readable)
-- =============================================================================

DROP POLICY IF EXISTS "departments_select" ON public.departments;
CREATE POLICY "departments_select"
  ON public.departments FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (is_active = true OR (select private.has_role('Institutional Management')) OR (select private.has_role('Director')))
  );

DROP POLICY IF EXISTS "departments_admin_insert" ON public.departments;
CREATE POLICY "departments_admin_insert"
  ON public.departments FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "departments_admin_update" ON public.departments;
CREATE POLICY "departments_admin_update"
  ON public.departments FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "categories_select" ON public.complaint_categories;
CREATE POLICY "categories_select"
  ON public.complaint_categories FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (is_active = true OR (select private.has_role('Institutional Management')) OR (select private.has_role('Director')))
  );

DROP POLICY IF EXISTS "categories_admin_insert" ON public.complaint_categories;
CREATE POLICY "categories_admin_insert"
  ON public.complaint_categories FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "categories_admin_update" ON public.complaint_categories;
CREATE POLICY "categories_admin_update"
  ON public.complaint_categories FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "approved_domains_admin_all" ON public.approved_identity_domains;
CREATE POLICY "approved_domains_admin_all"
  ON public.approved_identity_domains FOR ALL TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "priority_policies_select" ON public.priority_policies;
CREATE POLICY "priority_policies_select"
  ON public.priority_policies FOR SELECT TO authenticated
  USING ((select private.is_active_account()) AND (is_active = true OR (select private.has_role('Institutional Management'))));

DROP POLICY IF EXISTS "priority_policies_admin_write" ON public.priority_policies;
CREATE POLICY "priority_policies_admin_write"
  ON public.priority_policies FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "priority_policies_admin_update" ON public.priority_policies;
CREATE POLICY "priority_policies_admin_update"
  ON public.priority_policies FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "workflow_policies_select" ON public.workflow_transition_policies;
CREATE POLICY "workflow_policies_select"
  ON public.workflow_transition_policies FOR SELECT TO authenticated
  USING ((select private.is_active_account()) AND (is_active = true OR (select private.has_role('Institutional Management'))));

DROP POLICY IF EXISTS "workflow_policies_admin_write" ON public.workflow_transition_policies;
CREATE POLICY "workflow_policies_admin_write"
  ON public.workflow_transition_policies FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "workflow_policies_admin_update" ON public.workflow_transition_policies;
CREATE POLICY "workflow_policies_admin_update"
  ON public.workflow_transition_policies FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "sla_policies_select" ON public.sla_policies;
CREATE POLICY "sla_policies_select"
  ON public.sla_policies FOR SELECT TO authenticated
  USING ((select private.is_active_account()) AND (is_active = true OR (select private.has_role('Institutional Management'))));

DROP POLICY IF EXISTS "sla_policies_admin_write" ON public.sla_policies;
CREATE POLICY "sla_policies_admin_write"
  ON public.sla_policies FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "sla_policies_admin_update" ON public.sla_policies;
CREATE POLICY "sla_policies_admin_update"
  ON public.sla_policies FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "business_hours_select" ON public.institutional_business_hours;
CREATE POLICY "business_hours_select"
  ON public.institutional_business_hours FOR SELECT TO authenticated
  USING ((select private.is_active_account()));

DROP POLICY IF EXISTS "business_hours_admin_insert" ON public.institutional_business_hours;
CREATE POLICY "business_hours_admin_insert"
  ON public.institutional_business_hours FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "business_hours_admin_update" ON public.institutional_business_hours;
CREATE POLICY "business_hours_admin_update"
  ON public.institutional_business_hours FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "holidays_select" ON public.institutional_holidays;
CREATE POLICY "holidays_select"
  ON public.institutional_holidays FOR SELECT TO authenticated
  USING ((select private.is_active_account()));

DROP POLICY IF EXISTS "holidays_admin_insert" ON public.institutional_holidays;
CREATE POLICY "holidays_admin_insert"
  ON public.institutional_holidays FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "holidays_admin_update" ON public.institutional_holidays;
CREATE POLICY "holidays_admin_update"
  ON public.institutional_holidays FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "escalation_policies_select" ON public.escalation_policies;
CREATE POLICY "escalation_policies_select"
  ON public.escalation_policies FOR SELECT TO authenticated
  USING ((select private.is_active_account()));

DROP POLICY IF EXISTS "escalation_policies_admin_insert" ON public.escalation_policies;
CREATE POLICY "escalation_policies_admin_insert"
  ON public.escalation_policies FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')) OR (select private.has_role('Director')));

DROP POLICY IF EXISTS "escalation_policies_admin_update" ON public.escalation_policies;
CREATE POLICY "escalation_policies_admin_update"
  ON public.escalation_policies FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')) OR (select private.has_role('Director')))
  WITH CHECK ((select private.has_role('Institutional Management')) OR (select private.has_role('Director')));

DROP POLICY IF EXISTS "notification_templates_select" ON public.notification_templates;
CREATE POLICY "notification_templates_select"
  ON public.notification_templates FOR SELECT TO authenticated
  USING ((select private.has_role('Institutional Management')) OR (select private.has_role('Director')));

DROP POLICY IF EXISTS "notification_templates_admin_insert" ON public.notification_templates;
CREATE POLICY "notification_templates_admin_insert"
  ON public.notification_templates FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "notification_templates_admin_update" ON public.notification_templates;
CREATE POLICY "notification_templates_admin_update"
  ON public.notification_templates FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "analytics_configs_select" ON public.analytics_policy_configs;
CREATE POLICY "analytics_configs_select"
  ON public.analytics_policy_configs FOR SELECT TO authenticated
  USING ((select private.is_active_account()));

DROP POLICY IF EXISTS "analytics_configs_admin_insert" ON public.analytics_policy_configs;
CREATE POLICY "analytics_configs_admin_insert"
  ON public.analytics_policy_configs FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "analytics_configs_admin_update" ON public.analytics_policy_configs;
CREATE POLICY "analytics_configs_admin_update"
  ON public.analytics_policy_configs FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "retention_policies_select" ON public.retention_policies;
CREATE POLICY "retention_policies_select"
  ON public.retention_policies FOR SELECT TO authenticated
  USING ((select private.has_role('Institutional Management')) OR (select private.has_role('Director')));

DROP POLICY IF EXISTS "retention_policies_admin_insert" ON public.retention_policies;
CREATE POLICY "retention_policies_admin_insert"
  ON public.retention_policies FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role('Institutional Management')));

DROP POLICY IF EXISTS "retention_policies_admin_update" ON public.retention_policies;
CREATE POLICY "retention_policies_admin_update"
  ON public.retention_policies FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK ((select private.has_role('Institutional Management')));

-- =============================================================================
-- 4. Complaints & Workflow Tables Policies
-- =============================================================================

DROP POLICY IF EXISTS "complaints_select_scoped" ON public.complaints;
CREATE POLICY "complaints_select_scoped"
  ON public.complaints FOR SELECT TO authenticated
  USING ((select private.can_read_complaint(id)));

DROP POLICY IF EXISTS "complaints_insert_student" ON public.complaints;
CREATE POLICY "complaints_insert_student"
  ON public.complaints FOR INSERT TO authenticated
  WITH CHECK (
    (select private.has_role('Student'))
    AND creator_id = (select auth.uid())
    AND status = 'Submitted'::public.complaint_status_enum
    AND current_assignee_id IS NULL
    AND escalation_level = 0
    AND resolved_by IS NULL
    AND resolved_at IS NULL
    AND closed_by IS NULL
    AND closed_at IS NULL
    AND sla_paused_at IS NULL
    AND sla_paused_total_seconds = 0
    AND priority_source IN ('system_policy', 'student_suggested')
    AND EXISTS (
      SELECT 1
      FROM public.departments d
      WHERE d.id = department_id
        AND d.is_active = true
    )
    AND EXISTS (
      SELECT 1
      FROM public.complaint_categories c
      WHERE c.id = category_id
        AND c.is_active = true
    )
    AND EXISTS (
      SELECT 1
      FROM public.priority_policies pp
      WHERE pp.priority_code = priority
        AND pp.is_active = true
        AND (pp.student_selectable = true OR pp.is_default = true)
    )
  );

DROP POLICY IF EXISTS "complaints_update_scoped_non_closed" ON public.complaints;
CREATE POLICY "complaints_update_scoped_non_closed"
  ON public.complaints FOR UPDATE TO authenticated
  USING (
    status <> 'Closed'::public.complaint_status_enum
    AND (select private.can_mutate_complaint(id))
    AND NOT (select private.has_role('Institutional Management'))
  )
  WITH CHECK (
    (select private.can_mutate_complaint(id))
    AND NOT (select private.has_role('Institutional Management'))
  );

DROP POLICY IF EXISTS "assignments_select" ON public.complaint_assignments;
CREATE POLICY "assignments_select"
  ON public.complaint_assignments FOR SELECT TO authenticated
  USING ((select private.can_read_complaint(complaint_id)));

DROP POLICY IF EXISTS "assignments_insert_authorized" ON public.complaint_assignments;
CREATE POLICY "assignments_insert_authorized"
  ON public.complaint_assignments FOR INSERT TO authenticated
  WITH CHECK (
    assigned_by = (select auth.uid())
    AND (select private.can_mutate_complaint(complaint_id))
    AND EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = complaint_id
        AND c.department_id = department_id
    )
    AND (
      (select private.has_role('Director'))
      OR (select private.has_department_role('HOD', department_id))
    )
  );

DROP POLICY IF EXISTS "assignments_update_authorized" ON public.complaint_assignments;
CREATE POLICY "assignments_update_authorized"
  ON public.complaint_assignments FOR UPDATE TO authenticated
  USING (
    (select private.can_mutate_complaint(complaint_id))
    AND (
      (select private.has_role('Director'))
      OR (select private.has_department_role('HOD', department_id))
    )
  )
  WITH CHECK (
    (select private.can_mutate_complaint(complaint_id))
    AND (
      (select private.has_role('Director'))
      OR (select private.has_department_role('HOD', department_id))
    )
  );

DROP POLICY IF EXISTS "forwards_select" ON public.complaint_forwards;
CREATE POLICY "forwards_select"
  ON public.complaint_forwards FOR SELECT TO authenticated
  USING ((select private.can_read_complaint(complaint_id)));

DROP POLICY IF EXISTS "forwards_insert_authorized" ON public.complaint_forwards;
CREATE POLICY "forwards_insert_authorized"
  ON public.complaint_forwards FOR INSERT TO authenticated
  WITH CHECK (
    forwarded_by = (select auth.uid())
    AND (select private.can_mutate_complaint(complaint_id))
    AND EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = complaint_id
        AND c.department_id = from_department_id
    )
    AND (
      (select private.has_role('Director'))
      OR (select private.has_department_role('HOD', from_department_id))
      OR (
        (select private.has_department_role('Faculty', from_department_id))
        AND EXISTS (
          SELECT 1
          FROM public.complaints c
          JOIN public.workflow_transition_policies wtp
            ON wtp.from_status = c.status
           AND wtp.to_status = 'Forwarded'::public.complaint_status_enum
           AND wtp.is_active = true
          JOIN public.roles r
            ON r.id = wtp.allowed_role_id
           AND r.code = 'Faculty'
          WHERE c.id = complaint_id
            AND c.department_id = from_department_id
        )
      )
    )
  );

DROP POLICY IF EXISTS "escalations_select" ON public.complaint_escalations;
CREATE POLICY "escalations_select"
  ON public.complaint_escalations FOR SELECT TO authenticated
  USING ((select private.can_read_complaint(complaint_id)));

DROP POLICY IF EXISTS "escalations_insert_authorized" ON public.complaint_escalations;
CREATE POLICY "escalations_insert_authorized"
  ON public.complaint_escalations FOR INSERT TO authenticated
  WITH CHECK (
    trigger_type = 'manual'
    AND triggered_by = (select auth.uid())
    AND (select private.can_mutate_complaint(complaint_id))
    AND (select private.is_handler_or_authority())
    AND EXISTS (
      SELECT 1
      FROM public.roles r
      WHERE r.id = target_role_id
        AND r.code IN ('HOD', 'Director')
    )
  );

DROP POLICY IF EXISTS "escalations_update_authorized" ON public.complaint_escalations;
CREATE POLICY "escalations_update_authorized"
  ON public.complaint_escalations FOR UPDATE TO authenticated
  USING (
    (select private.can_mutate_complaint(complaint_id))
    AND (
      (select private.has_role('Director'))
      OR (
        EXISTS (
          SELECT 1
          FROM public.roles r
          WHERE r.id = target_role_id
            AND r.code = 'HOD'
        )
        AND (
          target_department_id IS NULL
          OR (select private.has_department_role('HOD', target_department_id))
        )
      )
    )
  )
  WITH CHECK (
    (select private.can_mutate_complaint(complaint_id))
    AND (
      (select private.has_role('Director'))
      OR (
        EXISTS (
          SELECT 1
          FROM public.roles r
          WHERE r.id = target_role_id
            AND r.code = 'HOD'
        )
        AND (
          target_department_id IS NULL
          OR (select private.has_department_role('HOD', target_department_id))
        )
      )
    )
  );

DROP POLICY IF EXISTS "attachments_select_scoped" ON public.complaint_attachments;
CREATE POLICY "attachments_select_scoped"
  ON public.complaint_attachments FOR SELECT TO authenticated
  USING (
    (select private.can_read_complaint(complaint_id))
    AND NOT (select private.has_role('Institutional Management'))
  );

DROP POLICY IF EXISTS "attachments_insert_owner" ON public.complaint_attachments;
CREATE POLICY "attachments_insert_owner"
  ON public.complaint_attachments FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = (select auth.uid())
    AND upload_status = 'pending_verification'
    AND (select private.has_role('Student'))
    AND (select private.can_mutate_complaint(complaint_id))
    AND EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = complaint_id
        AND c.creator_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "clarifications_select_scoped" ON public.complaint_clarifications;
CREATE POLICY "clarifications_select_scoped"
  ON public.complaint_clarifications FOR SELECT TO authenticated
  USING (
    (select private.can_read_complaint(complaint_id))
    AND (
      visibility = 'complainant_and_handlers'
      OR (select private.is_handler_or_authority())
    )
  );

DROP POLICY IF EXISTS "clarifications_insert_scoped" ON public.complaint_clarifications;
CREATE POLICY "clarifications_insert_scoped"
  ON public.complaint_clarifications FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (select auth.uid())
    AND (select private.can_mutate_complaint(complaint_id))
    AND (message_type <> 'handler_note' OR visibility = 'handlers_only')
    AND (
      (
        (select private.has_role('Student'))
        AND message_type = 'response'
        AND visibility = 'complainant_and_handlers'
        AND EXISTS (
          SELECT 1
          FROM public.complaints c
          WHERE c.id = complaint_id
            AND c.creator_id = (select auth.uid())
        )
      )
      OR (select private.is_handler_or_authority())
    )
  );

-- Audit history: SELECT only (students never read is_internal = true per FR-028, BR-020, TC-08)
DROP POLICY IF EXISTS "complaint_audit_select_scoped" ON public.complaint_audit_history;
CREATE POLICY "complaint_audit_select_scoped"
  ON public.complaint_audit_history FOR SELECT TO authenticated
  USING (
    (select private.can_read_complaint(complaint_id))
    AND (
      is_internal = false
      OR (select private.is_handler_or_authority())
    )
  );

DROP POLICY IF EXISTS "admin_audit_select_authorized" ON public.admin_audit_history;
CREATE POLICY "admin_audit_select_authorized"
  ON public.admin_audit_history FOR SELECT TO authenticated
  USING (
    (select private.has_role('Institutional Management'))
    OR (select private.has_role('Director'))
  );

DROP POLICY IF EXISTS "notification_outbox_select_own" ON public.notification_outbox;
CREATE POLICY "notification_outbox_select_own"
  ON public.notification_outbox FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND recipient_id = (select auth.uid())
  );

DROP POLICY IF EXISTS "notification_outbox_update_read_own" ON public.notification_outbox;
CREATE POLICY "notification_outbox_update_read_own"
  ON public.notification_outbox FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND recipient_id = (select auth.uid())
  )
  WITH CHECK (
    (select auth.uid()) IS NOT NULL
    AND recipient_id = (select auth.uid())
  );

DROP POLICY IF EXISTS "notification_prefs_own" ON public.user_notification_preferences;
CREATE POLICY "notification_prefs_own"
  ON public.user_notification_preferences FOR ALL TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND user_id = (select auth.uid())
  )
  WITH CHECK (
    (select auth.uid()) IS NOT NULL
    AND user_id = (select auth.uid())
  );

DROP POLICY IF EXISTS "idempotency_keys_select_own" ON public.idempotency_keys;
CREATE POLICY "idempotency_keys_select_own"
  ON public.idempotency_keys FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND actor_id = (select auth.uid())
  );

DROP POLICY IF EXISTS "idempotency_keys_insert_own" ON public.idempotency_keys;
CREATE POLICY "idempotency_keys_insert_own"
  ON public.idempotency_keys FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) IS NOT NULL
    AND actor_id = (select auth.uid())
  );

-- =============================================================================
-- 5. Private Supabase Storage Bucket & Restrictive Object Policy (ADR-003, TC-11)
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'complaint-attachments',
  'complaint-attachments',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "deny_direct_client_access_complaint_attachments" ON storage.objects;
CREATE POLICY "deny_direct_client_access_complaint_attachments"
  ON storage.objects
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (bucket_id <> 'complaint-attachments')
  WITH CHECK (bucket_id <> 'complaint-attachments');
