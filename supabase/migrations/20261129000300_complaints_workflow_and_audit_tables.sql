-- Campus Plus Migration 000300: Complaints, Workflow Transitions, Attachments, Clarifications, Audit & Outbox
-- Covers TRD Section 5.2 entities #4, #6, #7, #8, #9, #10, #11, #12, #13.

-- Entity #4: Complaint (Primary case record)
CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tracking_ref text NOT NULL,
  creator_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.complaint_categories(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text NOT NULL,
  status public.complaint_status_enum NOT NULL DEFAULT 'Submitted',
  priority text NOT NULL,
  priority_source text NOT NULL,
  sensitivity_level text NOT NULL DEFAULT 'standard',
  current_assignee_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  recurrence_of_complaint_id uuid NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  sla_due_at timestamptz NULL,
  sla_paused_at timestamptz NULL,
  sla_paused_total_seconds bigint NOT NULL DEFAULT 0,
  escalation_level integer NOT NULL DEFAULT 0,
  resolution_summary text NULL,
  resolved_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  resolved_at timestamptz NULL,
  closed_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  closed_at timestamptz NULL,
  version bigint NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT complaints_tracking_ref_unique UNIQUE (tracking_ref),
  CONSTRAINT complaints_title_length_check CHECK (pg_catalog.char_length(title) BETWEEN 5 AND 200),
  CONSTRAINT complaints_description_length_check CHECK (pg_catalog.char_length(description) BETWEEN 20 AND 5000),
  CONSTRAINT complaints_sensitivity_check CHECK (
    sensitivity_level IN ('standard', 'sensitive', 'restricted_confidential')
  ),
  CONSTRAINT complaints_priority_source_check CHECK (
    priority_source IN ('system_policy', 'student_suggested', 'authority_override')
  ),
  CONSTRAINT complaints_no_self_recurrence CHECK (
    recurrence_of_complaint_id IS DISTINCT FROM id
  ),
  CONSTRAINT complaints_sla_paused_seconds_check CHECK (sla_paused_total_seconds >= 0),
  CONSTRAINT complaints_escalation_level_check CHECK (escalation_level >= 0),
  CONSTRAINT complaints_version_check CHECK (version >= 1)
);

CREATE INDEX IF NOT EXISTS idx_complaints_creator_created
  ON public.complaints (creator_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_dept_status_priority
  ON public.complaints (department_id, status, priority, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_assignee_active
  ON public.complaints (current_assignee_id, status, updated_at DESC)
  WHERE status <> 'Closed'::public.complaint_status_enum;

CREATE INDEX IF NOT EXISTS idx_complaints_sla_scan
  ON public.complaints (status, sla_due_at)
  WHERE status NOT IN ('Resolved'::public.complaint_status_enum, 'Closed'::public.complaint_status_enum)
    AND sla_paused_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_complaints_category_created
  ON public.complaints (category_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_recurrence
  ON public.complaints (recurrence_of_complaint_id)
  WHERE recurrence_of_complaint_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_complaints_resolved_by
  ON public.complaints (resolved_by)
  WHERE resolved_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_complaints_closed_by
  ON public.complaints (closed_by)
  WHERE closed_by IS NOT NULL;

-- Entity #6: Complaint Assignment history
CREATE TABLE IF NOT EXISTS public.complaint_assignments (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  assigned_to uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  previous_assignee_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  is_current boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT complaint_assignments_reason_nonempty CHECK (pg_catalog.char_length(pg_catalog.btrim(reason)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_complaint_assignments_one_current
  ON public.complaint_assignments (complaint_id)
  WHERE is_current = true;

CREATE INDEX IF NOT EXISTS idx_complaint_assignments_complaint_time
  ON public.complaint_assignments (complaint_id, assigned_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaint_assignments_assignee_current
  ON public.complaint_assignments (assigned_to)
  WHERE is_current = true;

CREATE INDEX IF NOT EXISTS idx_complaint_assignments_department_id
  ON public.complaint_assignments (department_id);

-- Entity #7: Complaint Forward history
CREATE TABLE IF NOT EXISTS public.complaint_forwards (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  from_department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  to_department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  forwarded_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  forwarded_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT complaint_forwards_diff_dept CHECK (from_department_id <> to_department_id),
  CONSTRAINT complaint_forwards_reason_nonempty CHECK (pg_catalog.char_length(pg_catalog.btrim(reason)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_complaint_forwards_complaint_time
  ON public.complaint_forwards (complaint_id, forwarded_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaint_forwards_from_dept
  ON public.complaint_forwards (from_department_id, forwarded_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaint_forwards_to_dept
  ON public.complaint_forwards (to_department_id, forwarded_at DESC);

-- Entity #8: Complaint Escalation history
CREATE TABLE IF NOT EXISTS public.complaint_escalations (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  escalation_policy_id uuid NULL REFERENCES public.escalation_policies(id) ON DELETE RESTRICT,
  escalation_level integer NOT NULL CHECK (escalation_level >= 1),
  trigger_type text NOT NULL CHECK (trigger_type IN ('automated_sla', 'manual')),
  triggered_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  target_role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  target_department_id uuid NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  acknowledged_at timestamptz NULL,
  CONSTRAINT complaint_escalations_reason_nonempty CHECK (pg_catalog.char_length(pg_catalog.btrim(reason)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_complaint_escalations_complaint_time
  ON public.complaint_escalations (complaint_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaint_escalations_status_role
  ON public.complaint_escalations (status, target_role_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaint_escalations_policy
  ON public.complaint_escalations (escalation_policy_id)
  WHERE escalation_policy_id IS NOT NULL;

-- Entity #9: Complaint Attachment metadata (private bucket, max 3 files, max 5 MiB, JPEG/PNG/PDF)
CREATE TABLE IF NOT EXISTS public.complaint_attachments (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  uploaded_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  storage_bucket text NOT NULL,
  storage_path text NOT NULL,
  original_filename text NOT NULL,
  declared_mime_type text NOT NULL,
  sniffed_mime_type text NULL,
  byte_size integer NOT NULL,
  sha256_checksum text NULL,
  upload_status text NOT NULL DEFAULT 'pending_verification',
  intent_expires_at timestamptz NULL,
  verified_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT complaint_attachments_storage_unique UNIQUE (storage_bucket, storage_path),
  CONSTRAINT complaint_attachments_mime_check CHECK (
    declared_mime_type IN ('image/jpeg', 'image/png', 'application/pdf')
  ),
  CONSTRAINT complaint_attachments_sniffed_mime_check CHECK (
    sniffed_mime_type IS NULL OR sniffed_mime_type IN ('image/jpeg', 'image/png', 'application/pdf')
  ),
  CONSTRAINT complaint_attachments_size_check CHECK (byte_size BETWEEN 1 AND 5242880),
  CONSTRAINT complaint_attachments_status_check CHECK (
    upload_status IN ('pending_verification', 'verified', 'rejected')
  )
);

CREATE INDEX IF NOT EXISTS idx_complaint_attachments_complaint_status
  ON public.complaint_attachments (complaint_id, upload_status);

CREATE INDEX IF NOT EXISTS idx_complaint_attachments_pending_expiry
  ON public.complaint_attachments (intent_expires_at)
  WHERE upload_status = 'pending_verification';

-- Entity #11: Clarification Thread
CREATE TABLE IF NOT EXISTS public.complaint_clarifications (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  author_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  author_role_snapshot text NOT NULL,
  message_type text NOT NULL CHECK (message_type IN ('request', 'response', 'handler_note')),
  visibility text NOT NULL CHECK (visibility IN ('complainant_and_handlers', 'handlers_only')),
  body text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(body)) BETWEEN 1 AND 3000),
  in_reply_to_id uuid NULL REFERENCES public.complaint_clarifications(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT complaint_clarifications_note_visibility_check CHECK (
    message_type <> 'handler_note' OR visibility = 'handlers_only'
  )
);

CREATE INDEX IF NOT EXISTS idx_complaint_clarifications_complaint_time
  ON public.complaint_clarifications (complaint_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_complaint_clarifications_visibility
  ON public.complaint_clarifications (complaint_id, visibility, created_at ASC);

-- Entity #10: Complaint Action/Audit History (Strictly Append-Only & Tamper-Resistant)
CREATE TABLE IF NOT EXISTS public.complaint_audit_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  actor_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  actor_role_snapshot text NOT NULL,
  action_type text NOT NULL,
  from_status public.complaint_status_enum NULL,
  to_status public.complaint_status_enum NULL,
  is_internal boolean NOT NULL DEFAULT false,
  public_summary text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  correlation_id uuid NOT NULL DEFAULT pg_catalog.gen_random_uuid(),
  prev_event_hash text NULL,
  event_hash text NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_complaint_audit_history_complaint_time
  ON public.complaint_audit_history (complaint_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_complaint_audit_history_external_timeline
  ON public.complaint_audit_history (complaint_id, created_at ASC, id ASC)
  WHERE is_internal = false;

CREATE INDEX IF NOT EXISTS idx_complaint_audit_history_correlation
  ON public.complaint_audit_history (correlation_id);

-- Administrative Audit History (Strictly Append-Only & Tamper-Resistant per BR-024, FR-036)
CREATE TABLE IF NOT EXISTS public.admin_audit_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  actor_role_snapshot text NOT NULL,
  entity_name text NOT NULL,
  entity_id text NOT NULL,
  action_type text NOT NULL,
  before_snapshot jsonb NULL,
  after_snapshot jsonb NULL,
  correlation_id uuid NOT NULL DEFAULT pg_catalog.gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_history_entity_time
  ON public.admin_audit_history (entity_name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_history_actor_time
  ON public.admin_audit_history (actor_id, created_at DESC);

-- Entity #12: Notification Outbox & User Notification Preferences
CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  complaint_id uuid NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  event_type text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email')),
  payload_sanitized jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_status text NOT NULL DEFAULT 'pending' CHECK (
    delivery_status IN ('pending', 'processing', 'sent', 'failed', 'dead_letter')
  ),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_notification_outbox_worker_poll
  ON public.notification_outbox (delivery_status, next_attempt_at)
  WHERE delivery_status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS idx_notification_outbox_recipient_inbox
  ON public.notification_outbox (recipient_id, read_at, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  event_type text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email')),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (user_id, event_type, channel)
);

-- Entity #13: Idempotency Keys (FR-032, TRD Sec 5.3)
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  operation_name text NOT NULL,
  idempotency_key text NOT NULL,
  request_payload_hash text NOT NULL,
  response_status integer NOT NULL,
  response_body jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  expires_at timestamptz NOT NULL,
  CONSTRAINT idempotency_keys_actor_op_key_unique UNIQUE (actor_id, operation_name, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at
  ON public.idempotency_keys (expires_at);
