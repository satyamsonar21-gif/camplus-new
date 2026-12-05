-- Campus Plus Migration 000200: Core Identity, Roles, Departments, Categories & DB-Driven Policies
-- Covers TRD Section 5.2 entities #1, #2, #3, #5, #14.
-- Zero hardcoded SLA durations, business hours, holidays, escalation thresholds, or categories.

-- Entity #3: Department
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT departments_code_unique UNIQUE (code),
  CONSTRAINT departments_name_unique UNIQUE (name)
);

CREATE INDEX IF NOT EXISTS idx_departments_active_name
  ON public.departments (is_active, name);

-- Entity #2a: Canonical Role definitions
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code text NOT NULL,
  display_name text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT roles_code_unique UNIQUE (code),
  CONSTRAINT roles_code_check CHECK (
    code IN ('Student', 'Faculty', 'HOD', 'Director', 'Institutional Management')
  )
);

-- Entity #1: User profile (distinct from auth.users; authoritative account status & department)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  email text NOT NULL,
  full_name text NOT NULL,
  institutional_code text NULL,
  primary_department_id uuid NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  account_status text NOT NULL DEFAULT 'pending_approval',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT user_profiles_email_unique UNIQUE (email),
  CONSTRAINT user_profiles_status_check CHECK (
    account_status IN ('pending_approval', 'active', 'suspended', 'deactivated')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_institutional_code_unique
  ON public.user_profiles (institutional_code)
  WHERE institutional_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_profiles_primary_department_id
  ON public.user_profiles (primary_department_id);

CREATE INDEX IF NOT EXISTS idx_user_profiles_account_status
  ON public.user_profiles (account_status);

-- Entity #2b: Controlled Role Assignments (no self-service privilege elevation)
CREATE TABLE IF NOT EXISTS public.user_role_assignments (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  department_id uuid NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  granted_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  is_bootstrap_student boolean NOT NULL DEFAULT false,
  approval_reference text NULL,
  granted_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  revoked_at timestamptz NULL,
  revoked_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  revocation_reason text NULL,
  CONSTRAINT user_role_assignments_no_self_grant CHECK (
    is_bootstrap_student = true OR (granted_by IS NOT NULL AND user_id <> granted_by)
  ),
  CONSTRAINT user_role_assignments_revocation_consistent CHECK (
    (revoked_at IS NULL AND revoked_by IS NULL) OR (revoked_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_role_assignments_active_unique
  ON public.user_role_assignments (
    user_id,
    role_id,
    COALESCE(department_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_role_assignments_rls_covering
  ON public.user_role_assignments (user_id)
  INCLUDE (role_id, department_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_role_assignments_dept_role
  ON public.user_role_assignments (department_id, role_id)
  WHERE revoked_at IS NULL;

-- Entity #2c: Controlled Privileged Role Provisioning Requests (OD-PRD-06, OD-TRD-02)
CREATE TABLE IF NOT EXISTS public.role_provisioning_requests (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  target_email text NOT NULL,
  target_user_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  requested_role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  department_id uuid NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending',
  requested_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  reviewed_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  review_note text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  reviewed_at timestamptz NULL,
  CONSTRAINT role_provisioning_requests_status_check CHECK (
    status IN ('pending', 'approved', 'rejected', 'cancelled', 'consumed')
  ),
  CONSTRAINT role_provisioning_requests_no_self_approval CHECK (
    target_user_id IS NULL OR reviewed_by IS NULL OR target_user_id <> reviewed_by
  )
);

CREATE INDEX IF NOT EXISTS idx_role_provisioning_requests_email_status
  ON public.role_provisioning_requests (target_email, status);

CREATE INDEX IF NOT EXISTS idx_role_provisioning_requests_target_user
  ON public.role_provisioning_requests (target_user_id)
  WHERE target_user_id IS NOT NULL;

-- Entity #5: Complaint Category taxonomy (OD-PRD-01)
CREATE TABLE IF NOT EXISTS public.complaint_categories (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  parent_category_id uuid NULL REFERENCES public.complaint_categories(id) ON DELETE RESTRICT,
  default_department_id uuid NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  is_sensitive_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT complaint_categories_code_unique UNIQUE (code)
);

CREATE INDEX IF NOT EXISTS idx_complaint_categories_active_parent
  ON public.complaint_categories (is_active, parent_category_id);

CREATE INDEX IF NOT EXISTS idx_complaint_categories_default_dept
  ON public.complaint_categories (default_department_id);

-- Entity #14: Reference / Configuration Data Tables (DB-driven institutional Open Decisions)

-- Student eligibility domains for controlled onboarding (TRD Sec 10)
CREATE TABLE IF NOT EXISTS public.approved_identity_domains (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  email_domain text NOT NULL,
  auto_approve_role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT approved_identity_domains_domain_unique UNIQUE (email_domain),
  CONSTRAINT approved_identity_domains_lowercase_check CHECK (
    email_domain = pg_catalog.lower(pg_catalog.btrim(email_domain))
    AND pg_catalog.char_length(email_domain) > 0
  )
);

-- Priority policy configuration (OD-PRD-02, BR-011)
CREATE TABLE IF NOT EXISTS public.priority_policies (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  priority_code text NOT NULL,
  display_label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  student_selectable boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  override_role_codes text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT priority_policies_code_unique UNIQUE (priority_code)
);

CREATE INDEX IF NOT EXISTS idx_priority_policies_active
  ON public.priority_policies (is_active, sort_order);

CREATE UNIQUE INDEX IF NOT EXISTS idx_priority_policies_single_default
  ON public.priority_policies (is_default)
  WHERE is_default = true AND is_active = true;

-- Workflow transition policy configuration (OD-PRD-03, OD-PRD-10)
CREATE TABLE IF NOT EXISTS public.workflow_transition_policies (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  from_status public.complaint_status_enum NOT NULL,
  to_status public.complaint_status_enum NOT NULL,
  allowed_role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  requires_reason boolean NOT NULL DEFAULT false,
  requires_assignee boolean NOT NULL DEFAULT false,
  requires_target_department boolean NOT NULL DEFAULT false,
  requires_resolution_summary boolean NOT NULL DEFAULT false,
  dispute_window_hours integer NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT workflow_transition_policies_never_from_closed CHECK (
    from_status <> 'Closed'::public.complaint_status_enum
  ),
  CONSTRAINT workflow_transition_policies_dispute_window_check CHECK (
    dispute_window_hours IS NULL OR dispute_window_hours >= 0
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_workflow_transition_policies_active_unique
  ON public.workflow_transition_policies (from_status, to_status, allowed_role_id)
  WHERE is_active = true;

-- SLA policy configuration (OD-PRD-04, OD-TRD-08)
CREATE TABLE IF NOT EXISTS public.sla_policies (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  category_id uuid NULL REFERENCES public.complaint_categories(id) ON DELETE RESTRICT,
  priority_code text NOT NULL,
  first_response_minutes integer NOT NULL CHECK (first_response_minutes > 0),
  resolution_target_minutes integer NOT NULL CHECK (resolution_target_minutes > 0),
  pause_on_statuses public.complaint_status_enum[] NOT NULL DEFAULT ARRAY['Awaiting information']::public.complaint_status_enum[],
  is_active boolean NOT NULL DEFAULT true,
  effective_from timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sla_policies_active_unique
  ON public.sla_policies (
    COALESCE(category_id, '00000000-0000-0000-0000-000000000000'::uuid),
    priority_code
  )
  WHERE is_active = true;

-- Institutional working hours (OD-PRD-04, OD-TRD-08)
CREATE TABLE IF NOT EXISTS public.institutional_business_hours (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  is_working_day boolean NOT NULL DEFAULT true,
  start_time_local time NOT NULL,
  end_time_local time NOT NULL,
  timezone text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT institutional_business_hours_window_check CHECK (end_time_local > start_time_local)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_institutional_business_hours_active_day
  ON public.institutional_business_hours (day_of_week)
  WHERE is_active = true;

-- Institutional holiday calendar (OD-PRD-04, OD-TRD-08)
CREATE TABLE IF NOT EXISTS public.institutional_holidays (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  holiday_date date NOT NULL,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT institutional_holidays_date_unique UNIQUE (holiday_date)
);

CREATE INDEX IF NOT EXISTS idx_institutional_holidays_active_date
  ON public.institutional_holidays (is_active, holiday_date);

-- Escalation policy rules (OD-PRD-05, OD-TRD-08)
CREATE TABLE IF NOT EXISTS public.escalation_policies (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  escalation_level integer NOT NULL CHECK (escalation_level >= 1),
  category_id uuid NULL REFERENCES public.complaint_categories(id) ON DELETE RESTRICT,
  priority_code text NULL,
  trigger_on_status public.complaint_status_enum NULL,
  trigger_after_minutes integer NOT NULL CHECK (trigger_after_minutes > 0),
  target_role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  target_department_id uuid NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_escalation_policies_active_level
  ON public.escalation_policies (is_active, escalation_level);

-- Notification templates & channel configuration (OD-PRD-08, OD-TRD-07)
CREATE TABLE IF NOT EXISTS public.notification_templates (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  event_type text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email')),
  recipient_kind text NOT NULL,
  subject_template text NOT NULL,
  body_template text NOT NULL,
  strip_internal_notes boolean NOT NULL DEFAULT true CHECK (strip_internal_notes = true),
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_templates_active_unique
  ON public.notification_templates (event_type, channel, recipient_kind)
  WHERE is_active = true;

-- Analytics k-anonymity & closure configuration (OD-PRD-11, OD-PRD-10)
CREATE TABLE IF NOT EXISTS public.analytics_policy_configs (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  config_key text NOT NULL,
  min_aggregation_threshold integer NOT NULL CHECK (min_aggregation_threshold >= 1),
  auto_close_after_hours integer NULL CHECK (auto_close_after_hours IS NULL OR auto_close_after_hours >= 0),
  timezone text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT analytics_policy_configs_key_unique UNIQUE (config_key)
);

-- Retention & legal hold policies (OD-PRD-09, OD-TRD-09)
CREATE TABLE IF NOT EXISTS public.retention_policies (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  policy_name text NOT NULL,
  retention_days integer NOT NULL CHECK (retention_days > 0),
  archive_after_days integer NULL CHECK (archive_after_days IS NULL OR archive_after_days >= 0),
  legal_hold_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT retention_policies_name_unique UNIQUE (policy_name)
);
