-- =============================================================================
-- Campus Plus — Idempotent Institutional Baseline Seed
-- Institution: R. C. Patel Institute of Technology (RCPIT), Shirpur
-- Reference: PRD Section 7–13 & TRD Open Decisions (OD-PRD-01 .. OD-PRD-12)
--
-- IMPORTANT:
-- All records below are initial operator-configurable institutional defaults
-- stored strictly in PostgreSQL tables (zero hardcoded policies in src/).
-- Institutional Management can modify every department, category, SLA,
-- business-hour, holiday, escalation, workflow, and analytics setting via UI.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Canonical Roles Safety Check (seeded by 20261129000600)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT pg_catalog.count(*) FROM public.roles) < 5 THEN
    RAISE EXCEPTION 'SEED_PRECONDITION_FAILED: Canonical 5 roles must exist before applying institutional baseline seed.';
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Institutional Departments (OD-PRD-01)
-- -----------------------------------------------------------------------------
INSERT INTO public.departments (code, name, is_active)
VALUES
  ('COMP', 'Computer Engineering', true),
  ('IT', 'Information Technology', true),
  ('ENTC', 'Electronics & Telecommunication', true),
  ('MECH', 'Mechanical Engineering', true),
  ('CIVIL', 'Civil Engineering', true),
  ('ADMIN', 'Academics & Administration', true),
  ('HOSTEL', 'Hostel & Campus Facilities', true)
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  is_active = EXCLUDED.is_active,
  updated_at = pg_catalog.now()
WHERE public.departments.name IS DISTINCT FROM EXCLUDED.name
   OR public.departments.is_active IS DISTINCT FROM EXCLUDED.is_active;

-- -----------------------------------------------------------------------------
-- 3. Complaint Categories mapped to Default Departments (OD-PRD-01)
-- -----------------------------------------------------------------------------
INSERT INTO public.complaint_categories (
  code,
  name,
  default_department_id,
  is_sensitive_default,
  is_active
)
SELECT
  v.code,
  v.name,
  d.id,
  v.is_sensitive_default,
  true
FROM (
  VALUES
    ('ACAD_TEACH', 'Academic & Teaching', 'ADMIN', false),
    ('LAB_INFRA', 'Lab & Infrastructure', 'COMP', false),
    ('HOSTEL_MESS', 'Hostel & Mess', 'HOSTEL', false),
    ('LIB_IT', 'Library & IT Services', 'IT', false),
    ('ADMIN_DOC', 'Administration & Documentation', 'ADMIN', false),
    ('CAMPUS_SAFETY', 'Campus Safety & Facilities', 'HOSTEL', true)
) AS v(code, name, dept_code, is_sensitive_default)
JOIN public.departments d ON d.code = v.dept_code
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  default_department_id = EXCLUDED.default_department_id,
  is_sensitive_default = EXCLUDED.is_sensitive_default,
  is_active = EXCLUDED.is_active,
  updated_at = pg_catalog.now()
WHERE public.complaint_categories.name IS DISTINCT FROM EXCLUDED.name
   OR public.complaint_categories.default_department_id IS DISTINCT FROM EXCLUDED.default_department_id
   OR public.complaint_categories.is_sensitive_default IS DISTINCT FROM EXCLUDED.is_sensitive_default
   OR public.complaint_categories.is_active IS DISTINCT FROM EXCLUDED.is_active;

-- -----------------------------------------------------------------------------
-- 4. Approved Student Onboarding Domain (TRD Section 10, ADR-002)
-- -----------------------------------------------------------------------------
INSERT INTO public.approved_identity_domains (
  email_domain,
  auto_approve_role_id,
  is_active
)
SELECT
  'gmail.com',
  r.id,
  true
FROM public.roles r
WHERE r.code = 'Student'
ON CONFLICT (email_domain) DO UPDATE
SET
  auto_approve_role_id = EXCLUDED.auto_approve_role_id,
  is_active = EXCLUDED.is_active,
  updated_at = pg_catalog.now()
WHERE public.approved_identity_domains.auto_approve_role_id IS DISTINCT FROM EXCLUDED.auto_approve_role_id
   OR public.approved_identity_domains.is_active IS DISTINCT FROM EXCLUDED.is_active;

-- -----------------------------------------------------------------------------
-- 5. Priority Policies (OD-PRD-02, BR-011)
--    Single active default ('Medium'); authority override reserved for HOD/Director
-- -----------------------------------------------------------------------------
INSERT INTO public.priority_policies (
  priority_code,
  display_label,
  sort_order,
  student_selectable,
  is_default,
  override_role_codes,
  is_active
)
VALUES
  ('Low', 'Low', 1, true, false, ARRAY['HOD', 'Director']::text[], true),
  ('Medium', 'Medium', 2, true, true, ARRAY['HOD', 'Director']::text[], true),
  ('High', 'High', 3, true, false, ARRAY['HOD', 'Director']::text[], true),
  ('Urgent', 'Urgent', 4, false, false, ARRAY['HOD', 'Director']::text[], true)
ON CONFLICT (priority_code) DO UPDATE
SET
  display_label = EXCLUDED.display_label,
  sort_order = EXCLUDED.sort_order,
  student_selectable = EXCLUDED.student_selectable,
  is_default = EXCLUDED.is_default,
  override_role_codes = EXCLUDED.override_role_codes,
  is_active = EXCLUDED.is_active,
  updated_at = pg_catalog.now()
WHERE public.priority_policies.display_label IS DISTINCT FROM EXCLUDED.display_label
   OR public.priority_policies.sort_order IS DISTINCT FROM EXCLUDED.sort_order
   OR public.priority_policies.student_selectable IS DISTINCT FROM EXCLUDED.student_selectable
   OR public.priority_policies.is_default IS DISTINCT FROM EXCLUDED.is_default
   OR public.priority_policies.override_role_codes IS DISTINCT FROM EXCLUDED.override_role_codes
   OR public.priority_policies.is_active IS DISTINCT FROM EXCLUDED.is_active;

-- -----------------------------------------------------------------------------
-- 6. Workflow Transition Policies (OD-PRD-03, OD-PRD-10)
--    Covers 9-state matrix across Student, Faculty, HOD, and Director.
--    Note: Closed has zero outgoing transitions (BR-018/BR-019);
--          Submitted -> Closed shortcut is strictly excluded.
-- -----------------------------------------------------------------------------
INSERT INTO public.workflow_transition_policies (
  from_status,
  to_status,
  allowed_role_id,
  requires_reason,
  requires_assignee,
  requires_target_department,
  requires_resolution_summary,
  dispute_window_hours,
  is_active
)
SELECT
  v.from_status::public.complaint_status_enum,
  v.to_status::public.complaint_status_enum,
  r.id,
  v.requires_reason,
  v.requires_assignee,
  v.requires_target_department,
  v.requires_resolution_summary,
  v.dispute_window_hours,
  true
FROM (
  VALUES
    -- Student transitions (clarification reply & pre-closure dispute window)
    ('Awaiting information', 'In progress', 'Student', false, false, false, false, NULL::integer),
    ('Awaiting information', 'Under review', 'Student', false, false, false, false, NULL::integer),
    ('Resolved', 'In progress', 'Student', true, false, false, false, 48),
    ('Resolved', 'Under review', 'Student', true, false, false, false, 48),

    -- Faculty transitions
    ('Submitted', 'Under review', 'Faculty', false, false, false, false, NULL::integer),
    ('Under review', 'In progress', 'Faculty', false, false, false, false, NULL::integer),
    ('Assigned', 'In progress', 'Faculty', false, false, false, false, NULL::integer),
    ('Forwarded', 'In progress', 'Faculty', false, false, false, false, NULL::integer),
    ('Escalated', 'In progress', 'Faculty', false, false, false, false, NULL::integer),
    ('Under review', 'Awaiting information', 'Faculty', true, false, false, false, NULL::integer),
    ('Assigned', 'Awaiting information', 'Faculty', true, false, false, false, NULL::integer),
    ('In progress', 'Awaiting information', 'Faculty', true, false, false, false, NULL::integer),
    ('Forwarded', 'Awaiting information', 'Faculty', true, false, false, false, NULL::integer),
    ('Escalated', 'Awaiting information', 'Faculty', true, false, false, false, NULL::integer),
    ('Submitted', 'Forwarded', 'Faculty', true, false, true, false, NULL::integer),
    ('Under review', 'Forwarded', 'Faculty', true, false, true, false, NULL::integer),
    ('Assigned', 'Forwarded', 'Faculty', true, false, true, false, NULL::integer),
    ('In progress', 'Forwarded', 'Faculty', true, false, true, false, NULL::integer),
    ('Awaiting information', 'Forwarded', 'Faculty', true, false, true, false, NULL::integer),
    ('Submitted', 'Escalated', 'Faculty', true, false, false, false, NULL::integer),
    ('Under review', 'Escalated', 'Faculty', true, false, false, false, NULL::integer),
    ('Assigned', 'Escalated', 'Faculty', true, false, false, false, NULL::integer),
    ('In progress', 'Escalated', 'Faculty', true, false, false, false, NULL::integer),
    ('Awaiting information', 'Escalated', 'Faculty', true, false, false, false, NULL::integer),
    ('Forwarded', 'Escalated', 'Faculty', true, false, false, false, NULL::integer),
    ('Under review', 'Resolved', 'Faculty', false, false, false, true, NULL::integer),
    ('Assigned', 'Resolved', 'Faculty', false, false, false, true, NULL::integer),
    ('In progress', 'Resolved', 'Faculty', false, false, false, true, NULL::integer),
    ('Awaiting information', 'Resolved', 'Faculty', false, false, false, true, NULL::integer),

    -- HOD transitions
    ('Submitted', 'Under review', 'HOD', false, false, false, false, NULL::integer),
    ('Forwarded', 'Under review', 'HOD', false, false, false, false, NULL::integer),
    ('Escalated', 'Under review', 'HOD', false, false, false, false, NULL::integer),
    ('Awaiting information', 'Under review', 'HOD', false, false, false, false, NULL::integer),
    ('Submitted', 'Assigned', 'HOD', true, true, false, false, NULL::integer),
    ('Under review', 'Assigned', 'HOD', true, true, false, false, NULL::integer),
    ('Assigned', 'Assigned', 'HOD', true, true, false, false, NULL::integer),
    ('In progress', 'Assigned', 'HOD', true, true, false, false, NULL::integer),
    ('Awaiting information', 'Assigned', 'HOD', true, true, false, false, NULL::integer),
    ('Forwarded', 'Assigned', 'HOD', true, true, false, false, NULL::integer),
    ('Escalated', 'Assigned', 'HOD', true, true, false, false, NULL::integer),
    ('Under review', 'In progress', 'HOD', false, false, false, false, NULL::integer),
    ('Assigned', 'In progress', 'HOD', false, false, false, false, NULL::integer),
    ('Forwarded', 'In progress', 'HOD', false, false, false, false, NULL::integer),
    ('Escalated', 'In progress', 'HOD', false, false, false, false, NULL::integer),
    ('Under review', 'Awaiting information', 'HOD', true, false, false, false, NULL::integer),
    ('Assigned', 'Awaiting information', 'HOD', true, false, false, false, NULL::integer),
    ('In progress', 'Awaiting information', 'HOD', true, false, false, false, NULL::integer),
    ('Forwarded', 'Awaiting information', 'HOD', true, false, false, false, NULL::integer),
    ('Escalated', 'Awaiting information', 'HOD', true, false, false, false, NULL::integer),
    ('Submitted', 'Forwarded', 'HOD', true, false, true, false, NULL::integer),
    ('Under review', 'Forwarded', 'HOD', true, false, true, false, NULL::integer),
    ('Assigned', 'Forwarded', 'HOD', true, false, true, false, NULL::integer),
    ('In progress', 'Forwarded', 'HOD', true, false, true, false, NULL::integer),
    ('Awaiting information', 'Forwarded', 'HOD', true, false, true, false, NULL::integer),
    ('Forwarded', 'Forwarded', 'HOD', true, false, true, false, NULL::integer),
    ('Escalated', 'Forwarded', 'HOD', true, false, true, false, NULL::integer),
    ('Submitted', 'Escalated', 'HOD', true, false, false, false, NULL::integer),
    ('Under review', 'Escalated', 'HOD', true, false, false, false, NULL::integer),
    ('Assigned', 'Escalated', 'HOD', true, false, false, false, NULL::integer),
    ('In progress', 'Escalated', 'HOD', true, false, false, false, NULL::integer),
    ('Awaiting information', 'Escalated', 'HOD', true, false, false, false, NULL::integer),
    ('Forwarded', 'Escalated', 'HOD', true, false, false, false, NULL::integer),
    ('Escalated', 'Escalated', 'HOD', true, false, false, false, NULL::integer),
    ('Under review', 'Resolved', 'HOD', false, false, false, true, NULL::integer),
    ('Assigned', 'Resolved', 'HOD', false, false, false, true, NULL::integer),
    ('In progress', 'Resolved', 'HOD', false, false, false, true, NULL::integer),
    ('Awaiting information', 'Resolved', 'HOD', false, false, false, true, NULL::integer),
    ('Forwarded', 'Resolved', 'HOD', false, false, false, true, NULL::integer),
    ('Escalated', 'Resolved', 'HOD', false, false, false, true, NULL::integer),
    ('Resolved', 'Closed', 'HOD', false, false, false, false, NULL::integer),

    -- Director transitions
    ('Submitted', 'Under review', 'Director', false, false, false, false, NULL::integer),
    ('Forwarded', 'Under review', 'Director', false, false, false, false, NULL::integer),
    ('Escalated', 'Under review', 'Director', false, false, false, false, NULL::integer),
    ('Awaiting information', 'Under review', 'Director', false, false, false, false, NULL::integer),
    ('Submitted', 'Assigned', 'Director', true, true, false, false, NULL::integer),
    ('Under review', 'Assigned', 'Director', true, true, false, false, NULL::integer),
    ('Assigned', 'Assigned', 'Director', true, true, false, false, NULL::integer),
    ('In progress', 'Assigned', 'Director', true, true, false, false, NULL::integer),
    ('Awaiting information', 'Assigned', 'Director', true, true, false, false, NULL::integer),
    ('Forwarded', 'Assigned', 'Director', true, true, false, false, NULL::integer),
    ('Escalated', 'Assigned', 'Director', true, true, false, false, NULL::integer),
    ('Under review', 'In progress', 'Director', false, false, false, false, NULL::integer),
    ('Assigned', 'In progress', 'Director', false, false, false, false, NULL::integer),
    ('Forwarded', 'In progress', 'Director', false, false, false, false, NULL::integer),
    ('Escalated', 'In progress', 'Director', false, false, false, false, NULL::integer),
    ('Under review', 'Awaiting information', 'Director', true, false, false, false, NULL::integer),
    ('Assigned', 'Awaiting information', 'Director', true, false, false, false, NULL::integer),
    ('In progress', 'Awaiting information', 'Director', true, false, false, false, NULL::integer),
    ('Forwarded', 'Awaiting information', 'Director', true, false, false, false, NULL::integer),
    ('Escalated', 'Awaiting information', 'Director', true, false, false, false, NULL::integer),
    ('Submitted', 'Forwarded', 'Director', true, false, true, false, NULL::integer),
    ('Under review', 'Forwarded', 'Director', true, false, true, false, NULL::integer),
    ('Assigned', 'Forwarded', 'Director', true, false, true, false, NULL::integer),
    ('In progress', 'Forwarded', 'Director', true, false, true, false, NULL::integer),
    ('Awaiting information', 'Forwarded', 'Director', true, false, true, false, NULL::integer),
    ('Forwarded', 'Forwarded', 'Director', true, false, true, false, NULL::integer),
    ('Escalated', 'Forwarded', 'Director', true, false, true, false, NULL::integer),
    ('Submitted', 'Escalated', 'Director', true, false, false, false, NULL::integer),
    ('Under review', 'Escalated', 'Director', true, false, false, false, NULL::integer),
    ('Assigned', 'Escalated', 'Director', true, false, false, false, NULL::integer),
    ('In progress', 'Escalated', 'Director', true, false, false, false, NULL::integer),
    ('Awaiting information', 'Escalated', 'Director', true, false, false, false, NULL::integer),
    ('Forwarded', 'Escalated', 'Director', true, false, false, false, NULL::integer),
    ('Escalated', 'Escalated', 'Director', true, false, false, false, NULL::integer),
    ('Under review', 'Resolved', 'Director', false, false, false, true, NULL::integer),
    ('Assigned', 'Resolved', 'Director', false, false, false, true, NULL::integer),
    ('In progress', 'Resolved', 'Director', false, false, false, true, NULL::integer),
    ('Awaiting information', 'Resolved', 'Director', false, false, false, true, NULL::integer),
    ('Forwarded', 'Resolved', 'Director', false, false, false, true, NULL::integer),
    ('Escalated', 'Resolved', 'Director', false, false, false, true, NULL::integer),
    ('Resolved', 'Closed', 'Director', false, false, false, false, NULL::integer)
) AS v(
  from_status,
  to_status,
  role_code,
  requires_reason,
  requires_assignee,
  requires_target_department,
  requires_resolution_summary,
  dispute_window_hours
)
JOIN public.roles r ON r.code = v.role_code
ON CONFLICT (from_status, to_status, allowed_role_id) WHERE is_active = true
DO UPDATE
SET
  requires_reason = EXCLUDED.requires_reason,
  requires_assignee = EXCLUDED.requires_assignee,
  requires_target_department = EXCLUDED.requires_target_department,
  requires_resolution_summary = EXCLUDED.requires_resolution_summary,
  dispute_window_hours = EXCLUDED.dispute_window_hours,
  updated_at = pg_catalog.now()
WHERE public.workflow_transition_policies.requires_reason IS DISTINCT FROM EXCLUDED.requires_reason
   OR public.workflow_transition_policies.requires_assignee IS DISTINCT FROM EXCLUDED.requires_assignee
   OR public.workflow_transition_policies.requires_target_department IS DISTINCT FROM EXCLUDED.requires_target_department
   OR public.workflow_transition_policies.requires_resolution_summary IS DISTINCT FROM EXCLUDED.requires_resolution_summary
   OR public.workflow_transition_policies.dispute_window_hours IS DISTINCT FROM EXCLUDED.dispute_window_hours;

-- -----------------------------------------------------------------------------
-- 7. Initial SLA Policies per Priority (OD-PRD-04, OD-TRD-08)
-- -----------------------------------------------------------------------------
INSERT INTO public.sla_policies (
  category_id,
  priority_code,
  first_response_minutes,
  resolution_target_minutes,
  pause_on_statuses,
  is_active
)
VALUES
  (NULL::uuid, 'Low', 480, 4320, ARRAY['Awaiting information']::public.complaint_status_enum[], true),
  (NULL::uuid, 'Medium', 240, 2400, ARRAY['Awaiting information']::public.complaint_status_enum[], true),
  (NULL::uuid, 'High', 120, 1440, ARRAY['Awaiting information']::public.complaint_status_enum[], true),
  (NULL::uuid, 'Urgent', 60, 480, ARRAY['Awaiting information']::public.complaint_status_enum[], true)
ON CONFLICT (
  COALESCE(category_id, '00000000-0000-0000-0000-000000000000'::uuid),
  priority_code
) WHERE is_active = true
DO UPDATE
SET
  first_response_minutes = EXCLUDED.first_response_minutes,
  resolution_target_minutes = EXCLUDED.resolution_target_minutes,
  pause_on_statuses = EXCLUDED.pause_on_statuses,
  updated_at = pg_catalog.now()
WHERE public.sla_policies.first_response_minutes IS DISTINCT FROM EXCLUDED.first_response_minutes
   OR public.sla_policies.resolution_target_minutes IS DISTINCT FROM EXCLUDED.resolution_target_minutes
   OR public.sla_policies.pause_on_statuses IS DISTINCT FROM EXCLUDED.pause_on_statuses;

-- -----------------------------------------------------------------------------
-- 8. Institutional Business Hours: Mon-Sat Working Days (Asia/Kolkata)
--    0 = Sunday (non-working), 1..6 = Monday..Saturday (09:00 - 17:00 IST)
-- -----------------------------------------------------------------------------
INSERT INTO public.institutional_business_hours (
  day_of_week,
  is_working_day,
  start_time_local,
  end_time_local,
  timezone,
  is_active
)
VALUES
  (0, false, '09:00:00'::time, '17:00:00'::time, 'Asia/Kolkata', true),
  (1, true, '09:00:00'::time, '17:00:00'::time, 'Asia/Kolkata', true),
  (2, true, '09:00:00'::time, '17:00:00'::time, 'Asia/Kolkata', true),
  (3, true, '09:00:00'::time, '17:00:00'::time, 'Asia/Kolkata', true),
  (4, true, '09:00:00'::time, '17:00:00'::time, 'Asia/Kolkata', true),
  (5, true, '09:00:00'::time, '17:00:00'::time, 'Asia/Kolkata', true),
  (6, true, '09:00:00'::time, '17:00:00'::time, 'Asia/Kolkata', true)
ON CONFLICT (day_of_week) WHERE is_active = true
DO UPDATE
SET
  is_working_day = EXCLUDED.is_working_day,
  start_time_local = EXCLUDED.start_time_local,
  end_time_local = EXCLUDED.end_time_local,
  timezone = EXCLUDED.timezone,
  updated_at = pg_catalog.now()
WHERE public.institutional_business_hours.is_working_day IS DISTINCT FROM EXCLUDED.is_working_day
   OR public.institutional_business_hours.start_time_local IS DISTINCT FROM EXCLUDED.start_time_local
   OR public.institutional_business_hours.end_time_local IS DISTINCT FROM EXCLUDED.end_time_local
   OR public.institutional_business_hours.timezone IS DISTINCT FROM EXCLUDED.timezone;

-- -----------------------------------------------------------------------------
-- 9. Initial Escalation Policies (Level 1 -> HOD, Level 2 -> Director)
-- -----------------------------------------------------------------------------
INSERT INTO public.escalation_policies (
  escalation_level,
  category_id,
  priority_code,
  trigger_on_status,
  trigger_after_minutes,
  target_role_id,
  target_department_id,
  is_active
)
SELECT
  v.escalation_level,
  NULL::uuid,
  NULL::text,
  NULL::public.complaint_status_enum,
  v.trigger_after_minutes,
  r.id,
  NULL::uuid,
  true
FROM (
  VALUES
    (1, 1440, 'HOD'),
    (2, 2880, 'Director')
) AS v(escalation_level, trigger_after_minutes, target_role_code)
JOIN public.roles r ON r.code = v.target_role_code
WHERE NOT EXISTS (
  SELECT 1
  FROM public.escalation_policies ep
  WHERE ep.is_active = true
    AND ep.escalation_level = v.escalation_level
    AND ep.category_id IS NULL
    AND ep.priority_code IS NULL
    AND ep.trigger_on_status IS NULL
    AND ep.target_role_id = r.id
);

-- -----------------------------------------------------------------------------
-- 10. Analytics k-Anonymity & Auto-Close Policy (OD-PRD-10, OD-PRD-11)
-- -----------------------------------------------------------------------------
INSERT INTO public.analytics_policy_configs (
  config_key,
  min_aggregation_threshold,
  auto_close_after_hours,
  timezone,
  is_active
)
VALUES
  ('default', 5, 72, 'Asia/Kolkata', true)
ON CONFLICT (config_key) DO UPDATE
SET
  min_aggregation_threshold = EXCLUDED.min_aggregation_threshold,
  auto_close_after_hours = EXCLUDED.auto_close_after_hours,
  timezone = EXCLUDED.timezone,
  is_active = EXCLUDED.is_active,
  updated_at = pg_catalog.now()
WHERE public.analytics_policy_configs.min_aggregation_threshold IS DISTINCT FROM EXCLUDED.min_aggregation_threshold
   OR public.analytics_policy_configs.auto_close_after_hours IS DISTINCT FROM EXCLUDED.auto_close_after_hours
   OR public.analytics_policy_configs.timezone IS DISTINCT FROM EXCLUDED.timezone
   OR public.analytics_policy_configs.is_active IS DISTINCT FROM EXCLUDED.is_active;

-- -----------------------------------------------------------------------------
-- 11. Sanitized Notification Templates (OD-PRD-08, BR-020: strip_internal_notes = true)
-- -----------------------------------------------------------------------------
INSERT INTO public.notification_templates (
  event_type,
  channel,
  recipient_kind,
  subject_template,
  body_template,
  strip_internal_notes,
  is_active
)
VALUES
  (
    'submitted',
    'in_app',
    'default',
    'Complaint {{tracking_ref}} received',
    'Your complaint {{tracking_ref}} has been submitted and queued for review.',
    true,
    true
  ),
  (
    'assigned',
    'in_app',
    'default',
    'Complaint {{tracking_ref}} assigned',
    'Complaint {{tracking_ref}} has been assigned to an authorized handler.',
    true,
    true
  ),
  (
    'clarification_requested',
    'in_app',
    'default',
    'Clarification requested for {{tracking_ref}}',
    'An authorized handler requested additional information on complaint {{tracking_ref}}.',
    true,
    true
  ),
  (
    'status_changed',
    'in_app',
    'default',
    'Status updated for {{tracking_ref}}',
    'Complaint {{tracking_ref}} status is now {{status}}.',
    true,
    true
  ),
  (
    'forwarded',
    'in_app',
    'default',
    'Complaint {{tracking_ref}} forwarded',
    'Complaint {{tracking_ref}} was forwarded to the responsible department for action.',
    true,
    true
  ),
  (
    'escalated',
    'in_app',
    'default',
    'Complaint {{tracking_ref}} escalated',
    'Complaint {{tracking_ref}} has been escalated for supervisory oversight.',
    true,
    true
  ),
  (
    'resolved',
    'in_app',
    'default',
    'Complaint {{tracking_ref}} resolved',
    'Complaint {{tracking_ref}} was marked Resolved. You may review the summary or raise a pre-closure dispute if needed.',
    true,
    true
  ),
  (
    'closed',
    'in_app',
    'default',
    'Complaint {{tracking_ref}} closed',
    'Complaint {{tracking_ref}} is now Closed and permanently locked for auditability.',
    true,
    true
  )
ON CONFLICT (event_type, channel, recipient_kind) WHERE is_active = true
DO UPDATE
SET
  subject_template = EXCLUDED.subject_template,
  body_template = EXCLUDED.body_template,
  strip_internal_notes = EXCLUDED.strip_internal_notes,
  updated_at = pg_catalog.now()
WHERE public.notification_templates.subject_template IS DISTINCT FROM EXCLUDED.subject_template
   OR public.notification_templates.body_template IS DISTINCT FROM EXCLUDED.body_template;

-- -----------------------------------------------------------------------------
-- 12. First Institutional Management Admin Pre-Registration (ADR-002)
-- -----------------------------------------------------------------------------
INSERT INTO public.role_provisioning_requests (
  target_email,
  target_user_id,
  requested_role_id,
  department_id,
  status,
  requested_by,
  reviewed_by,
  review_note
)
SELECT
  'satyamsonar21@gmail.com',
  NULL::uuid,
  r.id,
  NULL::uuid,
  'pending',
  NULL::uuid,
  NULL::uuid,
  'Initial Institutional Management admin pre-registration for RCPIT Shirpur bootstrap'
FROM public.roles r
WHERE r.code = 'Institutional Management'
  AND NOT EXISTS (
    SELECT 1
    FROM public.role_provisioning_requests rpr
    WHERE pg_catalog.lower(pg_catalog.btrim(rpr.target_email)) = 'satyamsonar21@gmail.com'
      AND rpr.requested_role_id = r.id
      AND rpr.status IN ('pending', 'approved', 'consumed')
  );

COMMIT;
