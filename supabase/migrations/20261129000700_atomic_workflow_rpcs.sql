-- Campus Plus Migration 000700: Atomic SECURITY INVOKER Workflow RPCs & Column Mutation Guard
-- Implements ADR-001 Option B atomic multi-table operations without bypassing RLS.
-- Every RPC uses SECURITY INVOKER, SET search_path = '', and fully schema-qualified references.

-- =============================================================================
-- 1. Defense-in-Depth Column Mutation Guard on public.complaints
--    Prevents direct PostgREST PATCH bypasses from altering restricted fields.
-- =============================================================================

CREATE OR REPLACE FUNCTION private.fn_guard_complaint_field_mutations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_is_director boolean;
  v_is_hod_current boolean;
BEGIN
  IF current_user = 'service_role' THEN
    RETURN NEW;
  END IF;

  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.can_mutate_complaint(OLD.id) THEN
    RAISE EXCEPTION 'UNAUTHENTICATED_COMPLAINT_MUTATION'
      USING ERRCODE = '42501';
  END IF;

  -- Core content, sensitivity, recurrence provenance, SLA target, and optimistic version
  -- are immutable for all authenticated clients after complaint submission.
  IF NEW.title IS DISTINCT FROM OLD.title
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.sensitivity_level IS DISTINCT FROM OLD.sensitivity_level
     OR NEW.recurrence_of_complaint_id IS DISTINCT FROM OLD.recurrence_of_complaint_id
     OR NEW.sla_due_at IS DISTINCT FROM OLD.sla_due_at
     OR NEW.version IS DISTINCT FROM OLD.version THEN
    RAISE EXCEPTION 'COMPLAINT_IMMUTABLE_ATTRIBUTE_FORBIDDEN: Protected complaint fields cannot be modified.'
      USING ERRCODE = '42501';
  END IF;

  v_is_director := private.has_role('Director');
  v_is_hod_current := private.has_department_role('HOD', OLD.department_id);

  -- Only Director or current-department HOD may alter category or override priority
  IF NEW.priority IS DISTINCT FROM OLD.priority
     OR NEW.priority_source IS DISTINCT FROM OLD.priority_source
     OR NEW.category_id IS DISTINCT FROM OLD.category_id THEN
    IF NOT (v_is_director OR v_is_hod_current) THEN
      RAISE EXCEPTION 'COMPLAINT_CLASSIFICATION_MUTATION_FORBIDDEN: Only Director or department HOD may alter priority or category.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.priority IS DISTINCT FROM OLD.priority THEN
      IF NEW.priority_source <> 'authority_override'
         OR NOT EXISTS (
           SELECT 1
           FROM public.priority_policies pp
           WHERE pp.priority_code = NEW.priority
             AND pp.is_active = true
             AND (
               (v_is_director AND 'Director' = ANY(pp.override_role_codes))
               OR (v_is_hod_current AND 'HOD' = ANY(pp.override_role_codes))
             )
         ) THEN
        RAISE EXCEPTION 'COMPLAINT_PRIORITY_OVERRIDE_FORBIDDEN: Priority override is not authorized by active policy.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF NEW.category_id IS DISTINCT FROM OLD.category_id THEN
      IF NOT EXISTS (
        SELECT 1
        FROM public.complaint_categories c
        WHERE c.id = NEW.category_id
          AND c.is_active = true
      ) THEN
        RAISE EXCEPTION 'VALIDATION_ERROR: Target category is inactive or does not exist.'
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  -- Department changes are strictly coupled to a verified Forwarded transition
  IF NEW.department_id IS DISTINCT FROM OLD.department_id THEN
    IF NEW.status <> 'Forwarded'::public.complaint_status_enum
       OR NEW.status IS NOT DISTINCT FROM OLD.status
       OR NEW.current_assignee_id IS NOT NULL
       OR NOT EXISTS (
         SELECT 1
         FROM public.complaint_forwards cf
         WHERE cf.complaint_id = OLD.id
           AND cf.from_department_id = OLD.department_id
           AND cf.to_department_id = NEW.department_id
           AND cf.forwarded_by = v_uid
           AND cf.forwarded_at >= pg_catalog.now() - interval '1 minute'
       ) THEN
      RAISE EXCEPTION 'COMPLAINT_DEPARTMENT_MUTATION_FORBIDDEN: Department transfers require the atomic forwarding workflow.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Assignee changes are strictly coupled to active assignment or clearing during forward
  IF NEW.current_assignee_id IS DISTINCT FROM OLD.current_assignee_id THEN
    IF NOT (
      (
        NEW.status = 'Forwarded'::public.complaint_status_enum
        AND NEW.current_assignee_id IS NULL
        AND NEW.department_id IS DISTINCT FROM OLD.department_id
      )
      OR (
        NEW.status = 'Assigned'::public.complaint_status_enum
        AND NEW.current_assignee_id IS NOT NULL
        AND (v_is_director OR v_is_hod_current)
        AND EXISTS (
          SELECT 1
          FROM public.complaint_assignments ca
          WHERE ca.complaint_id = OLD.id
            AND ca.is_current = true
            AND ca.assigned_to = NEW.current_assignee_id
            AND ca.assigned_by = v_uid
        )
      )
    ) THEN
      RAISE EXCEPTION 'COMPLAINT_ASSIGNEE_MUTATION_FORBIDDEN: Assignee changes require the atomic assignment workflow.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Escalation level changes are strictly coupled to an inserted manual escalation event
  IF NEW.escalation_level IS DISTINCT FROM OLD.escalation_level THEN
    IF NEW.status <> 'Escalated'::public.complaint_status_enum
       OR NEW.escalation_level <> (OLD.escalation_level + 1)
       OR NOT EXISTS (
         SELECT 1
         FROM public.complaint_escalations ce
         WHERE ce.complaint_id = OLD.id
           AND ce.escalation_level = NEW.escalation_level
           AND ce.trigger_type = 'manual'
           AND ce.triggered_by = v_uid
       ) THEN
      RAISE EXCEPTION 'COMPLAINT_ESCALATION_MUTATION_FORBIDDEN: Escalation level cannot be mutated outside the escalation workflow.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Resolution fields may only be set on Resolved transition by a handler/authority or cleared on dispute
  IF NEW.resolved_at IS DISTINCT FROM OLD.resolved_at
     OR NEW.resolved_by IS DISTINCT FROM OLD.resolved_by
     OR NEW.resolution_summary IS DISTINCT FROM OLD.resolution_summary THEN
    IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'COMPLAINT_RESOLUTION_MUTATION_FORBIDDEN: Resolution metadata cannot be edited without an authorized status transition.'
        USING ERRCODE = '42501';
    END IF;

    IF NOT (
      (
        NEW.status = 'Resolved'::public.complaint_status_enum
        AND private.is_handler_or_authority()
        AND NEW.resolved_by = v_uid
        AND NEW.resolved_at IS NOT NULL
      )
      OR (
        OLD.status = 'Resolved'::public.complaint_status_enum
        AND NEW.status IN ('In progress'::public.complaint_status_enum, 'Under review'::public.complaint_status_enum)
        AND NEW.resolved_at IS NULL
        AND NEW.resolved_by IS NULL
        AND NEW.resolution_summary IS NULL
      )
    ) THEN
      RAISE EXCEPTION 'COMPLAINT_RESOLUTION_MUTATION_FORBIDDEN: Invalid resolution field update.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Closure metadata may only be set when transitioning to Closed
  IF NEW.closed_by IS DISTINCT FROM OLD.closed_by
     OR NEW.closed_at IS DISTINCT FROM OLD.closed_at THEN
    IF NEW.status <> 'Closed'::public.complaint_status_enum
       OR NEW.status IS NOT DISTINCT FROM OLD.status
       OR NEW.closed_by IS DISTINCT FROM v_uid
       OR NEW.closed_at IS NULL THEN
      RAISE EXCEPTION 'COMPLAINT_CLOSURE_MUTATION_FORBIDDEN: Closure fields require transitioning to Closed.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- SLA pause timers may only advance as part of a status change
  IF NEW.sla_paused_at IS DISTINCT FROM OLD.sla_paused_at
     OR NEW.sla_paused_total_seconds IS DISTINCT FROM OLD.sla_paused_total_seconds THEN
    IF NEW.status IS NOT DISTINCT FROM OLD.status
       OR NEW.sla_paused_total_seconds < OLD.sla_paused_total_seconds THEN
      RAISE EXCEPTION 'COMPLAINT_SLA_MUTATION_FORBIDDEN: SLA pause timers cannot be directly tampered.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.fn_guard_complaint_field_mutations() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_complaints_guard_field_mutations ON public.complaints;
CREATE TRIGGER trg_complaints_guard_field_mutations
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION private.fn_guard_complaint_field_mutations();

-- =============================================================================
-- 2. rpc_submit_complaint (Atomic Intake + Tracking Ref + Audit + Idempotency)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_submit_complaint(
  p_title text,
  p_description text,
  p_category_id uuid,
  p_department_id uuid,
  p_suggested_priority text DEFAULT NULL,
  p_recurrence_of_complaint_id uuid DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL,
  p_request_payload_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_existing_idem record;
  v_category record;
  v_department record;
  v_priority_row record;
  v_chosen_priority text;
  v_priority_source text;
  v_sensitivity text;
  v_inserted record;
  v_response jsonb;
BEGIN
  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.has_role('Student') THEN
    RAISE EXCEPTION 'FORBIDDEN: Only active Students may submit complaints.'
      USING ERRCODE = '42501';
  END IF;

  IF p_idempotency_key IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) > 0 THEN
    SELECT request_payload_hash, response_body, expires_at
    INTO v_existing_idem
    FROM public.idempotency_keys
    WHERE actor_id = v_uid
      AND operation_name = 'submit_complaint'
      AND idempotency_key = p_idempotency_key
      AND expires_at > pg_catalog.now();

    IF FOUND THEN
      IF p_request_payload_hash IS NOT NULL
         AND v_existing_idem.request_payload_hash IS DISTINCT FROM p_request_payload_hash THEN
        RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Idempotency key reused with different payload.'
          USING ERRCODE = '23505';
      END IF;
      RETURN v_existing_idem.response_body || pg_catalog.jsonb_build_object('replayed', true);
    END IF;
  END IF;

  SELECT id, is_active, is_sensitive_default
  INTO v_category
  FROM public.complaint_categories
  WHERE id = p_category_id;

  IF NOT FOUND OR NOT v_category.is_active THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Selected complaint category is inactive or does not exist.'
      USING ERRCODE = '23514';
  END IF;

  SELECT id, is_active
  INTO v_department
  FROM public.departments
  WHERE id = p_department_id;

  IF NOT FOUND OR NOT v_department.is_active THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Selected department is inactive or does not exist.'
      USING ERRCODE = '23514';
  END IF;

  IF p_suggested_priority IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_suggested_priority)) > 0 THEN
    SELECT priority_code, student_selectable
    INTO v_priority_row
    FROM public.priority_policies
    WHERE priority_code = p_suggested_priority
      AND is_active = true
      AND student_selectable = true;
  END IF;

  IF v_priority_row.priority_code IS NOT NULL THEN
    v_chosen_priority := v_priority_row.priority_code;
    v_priority_source := 'student_suggested';
  ELSE
    SELECT priority_code
    INTO v_chosen_priority
    FROM public.priority_policies
    WHERE is_active = true
      AND is_default = true
    ORDER BY sort_order ASC
    LIMIT 1;

    IF v_chosen_priority IS NULL THEN
      RAISE EXCEPTION 'CONFIGURATION_REQUIRED: No active default priority policy is configured.'
        USING ERRCODE = '23514';
    END IF;
    v_priority_source := 'system_policy';
  END IF;

  v_sensitivity := CASE WHEN v_category.is_sensitive_default THEN 'sensitive' ELSE 'standard' END;

  INSERT INTO public.complaints (
    tracking_ref,
    creator_id,
    department_id,
    category_id,
    title,
    description,
    priority,
    priority_source,
    sensitivity_level,
    recurrence_of_complaint_id
  )
  VALUES (
    'PENDING',
    v_uid,
    p_department_id,
    p_category_id,
    pg_catalog.btrim(p_title),
    pg_catalog.btrim(p_description),
    v_chosen_priority,
    v_priority_source,
    v_sensitivity,
    p_recurrence_of_complaint_id
  )
  RETURNING id, tracking_ref, status, priority, priority_source, version, created_at
  INTO v_inserted;

  v_response := pg_catalog.jsonb_build_object(
    'id', v_inserted.id,
    'tracking_ref', v_inserted.tracking_ref,
    'status', v_inserted.status::text,
    'priority', v_inserted.priority,
    'priority_source', v_inserted.priority_source,
    'version', v_inserted.version,
    'created_at', v_inserted.created_at,
    'replayed', false
  );

  IF p_idempotency_key IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) > 0 THEN
    INSERT INTO public.idempotency_keys (
      actor_id,
      operation_name,
      idempotency_key,
      request_payload_hash,
      response_status,
      response_body,
      expires_at
    )
    VALUES (
      v_uid,
      'submit_complaint',
      p_idempotency_key,
      COALESCE(p_request_payload_hash, ''),
      201,
      v_response,
      pg_catalog.now() + interval '24 hours'
    )
    ON CONFLICT (actor_id, operation_name, idempotency_key) DO NOTHING;
  END IF;

  RETURN v_response;
END;
$$;

-- =============================================================================
-- 3. rpc_transition_complaint_status (Policy-Checked Lifecycle + Dispute Clearing)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_transition_complaint_status(
  p_complaint_id uuid,
  p_to_status public.complaint_status_enum,
  p_expected_version bigint,
  p_reason text DEFAULT NULL,
  p_resolution_summary text DEFAULT NULL,
  p_internal_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_complaint record;
  v_policy record;
  v_sla record;
  v_should_pause boolean := false;
  v_paused_at timestamptz;
  v_paused_total bigint;
  v_resolved_summary text;
  v_resolved_by uuid;
  v_resolved_at timestamptz;
  v_closed_by uuid;
  v_closed_at timestamptz;
  v_updated record;
BEGIN
  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.is_active_account() THEN
    RAISE EXCEPTION 'UNAUTHENTICATED: Active authenticated session required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_to_status IN (
    'Assigned'::public.complaint_status_enum,
    'Forwarded'::public.complaint_status_enum,
    'Escalated'::public.complaint_status_enum
  ) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Use dedicated assignment, forwarding, or escalation workflows for % transitions.', p_to_status
      USING ERRCODE = '23514';
  END IF;

  SELECT *
  INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND_OR_FORBIDDEN: Complaint not accessible.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.can_mutate_complaint(p_complaint_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Caller lacks mutation authority in the current complaint department.'
      USING ERRCODE = '42501';
  END IF;

  IF v_complaint.status = 'Closed'::public.complaint_status_enum THEN
    RAISE EXCEPTION 'IMMUTABLE_CLOSED_COMPLAINT: Closed complaints cannot be transitioned.'
      USING ERRCODE = '23514';
  END IF;

  IF v_complaint.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_STALE_VERSION: Expected version %, found %.', p_expected_version, v_complaint.version
      USING ERRCODE = '40001';
  END IF;

  SELECT wtp.*, r.code AS role_code
  INTO v_policy
  FROM public.workflow_transition_policies wtp
  JOIN public.roles r ON r.id = wtp.allowed_role_id
  JOIN public.user_role_assignments ura ON ura.role_id = wtp.allowed_role_id
  JOIN public.user_profiles up ON up.id = ura.user_id
  WHERE ura.user_id = v_uid
    AND ura.revoked_at IS NULL
    AND up.account_status = 'active'
    AND wtp.is_active = true
    AND wtp.from_status = v_complaint.status
    AND wtp.to_status = p_to_status
    AND r.code <> 'Institutional Management'
    AND (
      r.code <> 'Student'
      OR v_complaint.creator_id = v_uid
    )
    AND (
      r.code <> 'HOD'
      OR ura.department_id = v_complaint.department_id
    )
    AND (
      r.code <> 'Faculty'
      OR v_complaint.current_assignee_id = v_uid
      OR (
        v_complaint.sensitivity_level = 'standard'
        AND ura.department_id = v_complaint.department_id
      )
    )
  ORDER BY
    CASE r.code
      WHEN 'Director' THEN 1
      WHEN 'HOD' THEN 2
      WHEN 'Faculty' THEN 3
      WHEN 'Student' THEN 4
      ELSE 5
    END
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Transition from % to % is not authorized.', v_complaint.status, p_to_status
      USING ERRCODE = '42501';
  END IF;

  IF v_policy.requires_reason AND (p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Transition requires a non-empty reason.'
      USING ERRCODE = '23514';
  END IF;

  IF v_policy.requires_resolution_summary AND (p_resolution_summary IS NULL OR pg_catalog.length(pg_catalog.btrim(p_resolution_summary)) = 0) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Resolving a complaint requires a resolution summary.'
      USING ERRCODE = '23514';
  END IF;

  IF v_complaint.status = 'Resolved'::public.complaint_status_enum
     AND p_to_status IN ('In progress'::public.complaint_status_enum, 'Under review'::public.complaint_status_enum)
     AND v_policy.role_code = 'Student'
     AND v_policy.dispute_window_hours IS NOT NULL THEN
    IF v_complaint.resolved_at IS NULL
       OR pg_catalog.now() > (v_complaint.resolved_at + pg_catalog.make_interval(hours => v_policy.dispute_window_hours)) THEN
      RAISE EXCEPTION 'DISPUTE_WINDOW_EXPIRED: Pre-closure dispute window has expired.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT pause_on_statuses
  INTO v_sla
  FROM public.sla_policies
  WHERE is_active = true
    AND priority_code = v_complaint.priority
    AND (category_id = v_complaint.category_id OR category_id IS NULL)
  ORDER BY (category_id IS NULL) ASC
  LIMIT 1;

  IF FOUND AND v_sla.pause_on_statuses IS NOT NULL THEN
    v_should_pause := (p_to_status = ANY(v_sla.pause_on_statuses));
  END IF;

  v_paused_at := v_complaint.sla_paused_at;
  v_paused_total := v_complaint.sla_paused_total_seconds;

  IF v_should_pause AND v_paused_at IS NULL THEN
    v_paused_at := pg_catalog.now();
  ELSIF NOT v_should_pause AND v_paused_at IS NOT NULL THEN
    v_paused_total := v_paused_total + GREATEST(0, pg_catalog.floor(EXTRACT(EPOCH FROM (pg_catalog.now() - v_paused_at)))::bigint);
    v_paused_at := NULL;
  END IF;

  v_resolved_summary := v_complaint.resolution_summary;
  v_resolved_by := v_complaint.resolved_by;
  v_resolved_at := v_complaint.resolved_at;
  v_closed_by := v_complaint.closed_by;
  v_closed_at := v_complaint.closed_at;

  IF p_to_status = 'Resolved'::public.complaint_status_enum THEN
    v_resolved_summary := pg_catalog.btrim(p_resolution_summary);
    v_resolved_by := v_uid;
    v_resolved_at := pg_catalog.now();
  ELSIF p_to_status = 'Closed'::public.complaint_status_enum THEN
    v_closed_by := v_uid;
    v_closed_at := pg_catalog.now();
  ELSIF v_complaint.status = 'Resolved'::public.complaint_status_enum
        AND p_to_status IN ('In progress'::public.complaint_status_enum, 'Under review'::public.complaint_status_enum) THEN
    -- Phase 0 Adjustment #2: clear active resolution metadata on dispute
    v_resolved_summary := NULL;
    v_resolved_by := NULL;
    v_resolved_at := NULL;
  END IF;

  UPDATE public.complaints
  SET
    status = p_to_status,
    sla_paused_at = v_paused_at,
    sla_paused_total_seconds = v_paused_total,
    resolution_summary = v_resolved_summary,
    resolved_by = v_resolved_by,
    resolved_at = v_resolved_at,
    closed_by = v_closed_by,
    closed_at = v_closed_at
  WHERE id = p_complaint_id
  RETURNING id, status, version, updated_at
  INTO v_updated;

  IF p_internal_note IS NOT NULL
     AND pg_catalog.length(pg_catalog.btrim(p_internal_note)) > 0
     AND private.is_handler_or_authority() THEN
    INSERT INTO public.complaint_clarifications (
      complaint_id,
      author_id,
      author_role_snapshot,
      message_type,
      visibility,
      body
    )
    VALUES (
      p_complaint_id,
      v_uid,
      v_policy.role_code,
      'handler_note',
      'handlers_only',
      pg_catalog.btrim(p_internal_note)
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_updated.id,
    'status', v_updated.status::text,
    'version', v_updated.version,
    'updated_at', v_updated.updated_at
  );
END;
$$;

-- =============================================================================
-- 4. rpc_assign_complaint (Atomic Assignment / Reassignment)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_assign_complaint(
  p_complaint_id uuid,
  p_target_assignee_id uuid,
  p_reason text,
  p_expected_version bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_complaint record;
  v_target record;
  v_updated record;
BEGIN
  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.is_active_account() THEN
    RAISE EXCEPTION 'UNAUTHENTICATED: Active authenticated session required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Assignment requires a non-empty reason.'
      USING ERRCODE = '23514';
  END IF;

  SELECT *
  INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND_OR_FORBIDDEN: Complaint not accessible.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.can_mutate_complaint(p_complaint_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Caller lacks mutation authority in the current complaint department.'
      USING ERRCODE = '42501';
  END IF;

  IF v_complaint.status = 'Closed'::public.complaint_status_enum THEN
    RAISE EXCEPTION 'IMMUTABLE_CLOSED_COMPLAINT: Cannot assign closed complaint.'
      USING ERRCODE = '23514';
  END IF;

  IF v_complaint.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_STALE_VERSION: Expected version %, found %.', p_expected_version, v_complaint.version
      USING ERRCODE = '40001';
  END IF;

  IF NOT (
    private.has_role('Director')
    OR private.has_department_role('HOD', v_complaint.department_id)
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: Only Director or department HOD may assign complaints.'
      USING ERRCODE = '42501';
  END IF;

  IF private.has_role('Director') THEN
    SELECT up.id, up.account_status, r.code AS role_code, ura.department_id
    INTO v_target
    FROM public.user_profiles up
    JOIN public.user_role_assignments ura ON ura.user_id = up.id AND ura.revoked_at IS NULL
    JOIN public.roles r ON r.id = ura.role_id
    WHERE up.id = p_target_assignee_id
      AND up.account_status = 'active'
      AND r.code IN ('Faculty', 'HOD', 'Director')
    ORDER BY ura.granted_at DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'VALIDATION_ERROR: Target assignee is not an active authorized handler.'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NOT private.is_active_handler_in_department(p_target_assignee_id, v_complaint.department_id) THEN
      RAISE EXCEPTION 'VALIDATION_ERROR: Target assignee is not an active authorized handler in the complaint department.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  UPDATE public.complaint_assignments
  SET is_current = false
  WHERE complaint_id = p_complaint_id
    AND is_current = true;

  INSERT INTO public.complaint_assignments (
    complaint_id,
    assigned_by,
    assigned_to,
    previous_assignee_id,
    department_id,
    reason,
    is_current
  )
  VALUES (
    p_complaint_id,
    v_uid,
    p_target_assignee_id,
    v_complaint.current_assignee_id,
    v_complaint.department_id,
    pg_catalog.btrim(p_reason),
    true
  );

  UPDATE public.complaints
  SET
    current_assignee_id = p_target_assignee_id,
    status = 'Assigned'::public.complaint_status_enum
  WHERE id = p_complaint_id
  RETURNING id, status, current_assignee_id, version, updated_at
  INTO v_updated;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_updated.id,
    'status', v_updated.status::text,
    'current_assignee_id', v_updated.current_assignee_id,
    'version', v_updated.version,
    'updated_at', v_updated.updated_at
  );
END;
$$;

-- =============================================================================
-- 5. rpc_forward_complaint (Atomic Cross-Department Forwarding)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_forward_complaint(
  p_complaint_id uuid,
  p_to_department_id uuid,
  p_reason text,
  p_expected_version bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_complaint record;
  v_dest_dept record;
  v_updated record;
BEGIN
  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.is_active_account() THEN
    RAISE EXCEPTION 'UNAUTHENTICATED: Active authenticated session required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Forwarding requires a non-empty reason.'
      USING ERRCODE = '23514';
  END IF;

  SELECT *
  INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND_OR_FORBIDDEN: Complaint not accessible.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.can_mutate_complaint(p_complaint_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Caller lacks mutation authority in the current complaint department.'
      USING ERRCODE = '42501';
  END IF;

  IF v_complaint.status = 'Closed'::public.complaint_status_enum THEN
    RAISE EXCEPTION 'IMMUTABLE_CLOSED_COMPLAINT: Cannot forward closed complaint.'
      USING ERRCODE = '23514';
  END IF;

  IF v_complaint.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_STALE_VERSION: Expected version %, found %.', p_expected_version, v_complaint.version
      USING ERRCODE = '40001';
  END IF;

  IF NOT (
    private.has_role('Director')
    OR private.has_department_role('HOD', v_complaint.department_id)
    OR private.has_department_role('Faculty', v_complaint.department_id)
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: Caller is not authorized to forward complaints for this department.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.workflow_transition_policies wtp
    JOIN public.roles r ON r.id = wtp.allowed_role_id
    JOIN public.user_role_assignments ura ON ura.role_id = r.id
    JOIN public.user_profiles up ON up.id = ura.user_id
    WHERE ura.user_id = v_uid
      AND ura.revoked_at IS NULL
      AND up.account_status = 'active'
      AND wtp.is_active = true
      AND wtp.from_status = v_complaint.status
      AND wtp.to_status = 'Forwarded'::public.complaint_status_enum
      AND (
        r.code = 'Director'
        OR (r.code = 'HOD' AND ura.department_id = v_complaint.department_id)
        OR (
          r.code = 'Faculty'
          AND ura.department_id = v_complaint.department_id
          AND (
            v_complaint.current_assignee_id = v_uid
            OR v_complaint.sensitivity_level = 'standard'
          )
        )
      )
  ) THEN
    RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Forwarding from % is not permitted under active institutional workflow policy.', v_complaint.status
      USING ERRCODE = '42501';
  END IF;

  IF v_complaint.department_id = p_to_department_id THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Target department must differ from current department.'
      USING ERRCODE = '23514';
  END IF;

  SELECT id, is_active
  INTO v_dest_dept
  FROM public.departments
  WHERE id = p_to_department_id;

  IF NOT FOUND OR NOT v_dest_dept.is_active THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Destination department is inactive or does not exist.'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.complaint_assignments
  SET is_current = false
  WHERE complaint_id = p_complaint_id
    AND is_current = true;

  INSERT INTO public.complaint_forwards (
    complaint_id,
    from_department_id,
    to_department_id,
    forwarded_by,
    reason
  )
  VALUES (
    p_complaint_id,
    v_complaint.department_id,
    p_to_department_id,
    v_uid,
    pg_catalog.btrim(p_reason)
  );

  UPDATE public.complaints
  SET
    department_id = p_to_department_id,
    current_assignee_id = NULL,
    status = 'Forwarded'::public.complaint_status_enum
  WHERE id = p_complaint_id
  RETURNING id, status, department_id, version, updated_at
  INTO v_updated;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_updated.id,
    'status', v_updated.status::text,
    'department_id', v_updated.department_id,
    'version', v_updated.version,
    'updated_at', v_updated.updated_at
  );
END;
$$;

-- =============================================================================
-- 6. rpc_escalate_complaint (Atomic Manual Escalation)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_escalate_complaint(
  p_complaint_id uuid,
  p_target_role_code text,
  p_reason text,
  p_expected_version bigint,
  p_target_department_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_complaint record;
  v_target_role record;
  v_new_level integer;
  v_updated record;
BEGIN
  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.is_handler_or_authority() THEN
    RAISE EXCEPTION 'FORBIDDEN: Only active handlers or authorities may escalate complaints.'
      USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR pg_catalog.length(pg_catalog.btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Escalation requires a non-empty reason.'
      USING ERRCODE = '23514';
  END IF;

  SELECT *
  INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND_OR_FORBIDDEN: Complaint not accessible.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.can_mutate_complaint(p_complaint_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Caller lacks mutation authority in the current complaint department.'
      USING ERRCODE = '42501';
  END IF;

  IF v_complaint.status IN ('Resolved'::public.complaint_status_enum, 'Closed'::public.complaint_status_enum) THEN
    RAISE EXCEPTION 'INVALID_STATE_TRANSITION: Cannot escalate complaint in % state.', v_complaint.status
      USING ERRCODE = '23514';
  END IF;

  IF v_complaint.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_STALE_VERSION: Expected version %, found %.', p_expected_version, v_complaint.version
      USING ERRCODE = '40001';
  END IF;

  IF p_target_department_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.departments d
    WHERE d.id = p_target_department_id
      AND d.is_active = true
  ) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Escalation target department is inactive or does not exist.'
      USING ERRCODE = '23514';
  END IF;

  SELECT id, code
  INTO v_target_role
  FROM public.roles
  WHERE code = p_target_role_code
    AND code IN ('HOD', 'Director');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Escalation target role must be HOD or Director.'
      USING ERRCODE = '23514';
  END IF;

  v_new_level := v_complaint.escalation_level + 1;

  INSERT INTO public.complaint_escalations (
    complaint_id,
    escalation_level,
    trigger_type,
    triggered_by,
    target_role_id,
    target_department_id,
    reason,
    status
  )
  VALUES (
    p_complaint_id,
    v_new_level,
    'manual',
    v_uid,
    v_target_role.id,
    p_target_department_id,
    pg_catalog.btrim(p_reason),
    'open'
  );

  UPDATE public.complaints
  SET
    escalation_level = v_new_level,
    status = 'Escalated'::public.complaint_status_enum
  WHERE id = p_complaint_id
  RETURNING id, status, escalation_level, version, updated_at
  INTO v_updated;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_updated.id,
    'status', v_updated.status::text,
    'escalation_level', v_updated.escalation_level,
    'version', v_updated.version,
    'updated_at', v_updated.updated_at
  );
END;
$$;

-- =============================================================================
-- 7. rpc_submit_clarification (Clarification Request / Response / Internal Note)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_submit_clarification(
  p_complaint_id uuid,
  p_message_type text,
  p_visibility text,
  p_body text,
  p_in_reply_to_id uuid DEFAULT NULL,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_complaint record;
  v_role_code text;
  v_next_status public.complaint_status_enum;
  v_paused_total bigint;
  v_paused_at timestamptz;
  v_clarification_id uuid;
  v_final_version bigint;
  v_final_status text;
BEGIN
  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.is_active_account() THEN
    RAISE EXCEPTION 'UNAUTHENTICATED: Active authenticated session required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_body IS NULL OR pg_catalog.length(pg_catalog.btrim(p_body)) = 0 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Clarification body cannot be empty.'
      USING ERRCODE = '23514';
  END IF;

  SELECT *
  INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND_OR_FORBIDDEN: Complaint not accessible.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.can_mutate_complaint(p_complaint_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Caller lacks mutation authority in the current complaint department.'
      USING ERRCODE = '42501';
  END IF;

  IF v_complaint.status = 'Closed'::public.complaint_status_enum THEN
    RAISE EXCEPTION 'IMMUTABLE_CLOSED_COMPLAINT: Closed complaints cannot receive clarifications.'
      USING ERRCODE = '23514';
  END IF;

  IF p_expected_version IS NOT NULL AND v_complaint.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_STALE_VERSION: Expected version %, found %.', p_expected_version, v_complaint.version
      USING ERRCODE = '40001';
  END IF;

  IF p_in_reply_to_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.complaint_clarifications cc
      WHERE cc.id = p_in_reply_to_id
        AND cc.complaint_id = p_complaint_id
    ) THEN
      RAISE EXCEPTION 'VALIDATION_ERROR: Referenced parent clarification does not belong to complaint %.', p_complaint_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT r.code
  INTO v_role_code
  FROM public.user_role_assignments ura
  JOIN public.roles r ON r.id = ura.role_id
  JOIN public.user_profiles up ON up.id = ura.user_id
  WHERE ura.user_id = v_uid
    AND ura.revoked_at IS NULL
    AND up.account_status = 'active'
  ORDER BY
    CASE r.code
      WHEN 'Institutional Management' THEN 1
      WHEN 'Director' THEN 2
      WHEN 'HOD' THEN 3
      WHEN 'Faculty' THEN 4
      WHEN 'Student' THEN 5
      ELSE 6
    END,
    ura.granted_at DESC
  LIMIT 1;

  IF v_role_code = 'Student' THEN
    IF v_complaint.creator_id IS DISTINCT FROM v_uid
       OR p_message_type <> 'response'
       OR p_visibility <> 'complainant_and_handlers' THEN
      RAISE EXCEPTION 'FORBIDDEN: Students may only post complainant-visible responses to their own complaints.'
        USING ERRCODE = '42501';
    END IF;
    IF v_complaint.status <> 'Awaiting information'::public.complaint_status_enum THEN
      RAISE EXCEPTION 'INVALID_STATE_TRANSITION: Clarification response requires Awaiting information state.'
        USING ERRCODE = '23514';
    END IF;
    v_next_status := CASE
      WHEN v_complaint.current_assignee_id IS NOT NULL THEN 'In progress'::public.complaint_status_enum
      ELSE 'Under review'::public.complaint_status_enum
    END;
  ELSIF private.is_handler_or_authority() THEN
    IF p_message_type = 'handler_note' AND p_visibility <> 'handlers_only' THEN
      RAISE EXCEPTION 'FORBIDDEN: Handler notes must use handlers_only visibility (BR-020).'
        USING ERRCODE = '42501';
    END IF;
    IF p_message_type = 'request' THEN
      IF p_visibility <> 'complainant_and_handlers' THEN
        RAISE EXCEPTION 'VALIDATION_ERROR: Clarification requests to complainants must be complainant_and_handlers.'
          USING ERRCODE = '23514';
      END IF;
      v_next_status := 'Awaiting information'::public.complaint_status_enum;
    ELSE
      v_next_status := v_complaint.status;
    END IF;
  ELSE
    RAISE EXCEPTION 'FORBIDDEN: Role % cannot participate in complaint clarifications.', v_role_code
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.complaint_clarifications (
    complaint_id,
    author_id,
    author_role_snapshot,
    message_type,
    visibility,
    body,
    in_reply_to_id
  )
  VALUES (
    p_complaint_id,
    v_uid,
    v_role_code,
    p_message_type,
    p_visibility,
    pg_catalog.btrim(p_body),
    p_in_reply_to_id
  )
  RETURNING id INTO v_clarification_id;

  v_final_version := v_complaint.version;
  v_final_status := v_complaint.status::text;

  IF v_next_status IS DISTINCT FROM v_complaint.status THEN
    v_paused_total := v_complaint.sla_paused_total_seconds;
    v_paused_at := v_complaint.sla_paused_at;

    IF v_next_status = 'Awaiting information'::public.complaint_status_enum AND v_paused_at IS NULL THEN
      v_paused_at := pg_catalog.now();
    ELSIF v_complaint.status = 'Awaiting information'::public.complaint_status_enum AND v_paused_at IS NOT NULL THEN
      v_paused_total := v_paused_total + GREATEST(0, pg_catalog.floor(EXTRACT(EPOCH FROM (pg_catalog.now() - v_paused_at)))::bigint);
      v_paused_at := NULL;
    END IF;

    UPDATE public.complaints
    SET
      status = v_next_status,
      sla_paused_at = v_paused_at,
      sla_paused_total_seconds = v_paused_total
    WHERE id = p_complaint_id
    RETURNING version, status::text
    INTO v_final_version, v_final_status;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'clarification_id', v_clarification_id,
    'complaint_id', p_complaint_id,
    'status', v_final_status,
    'version', v_final_version
  );
END;
$$;

-- =============================================================================
-- 8. rpc_provision_user_role (Controlled Role Provisioning, Anti-Self-Elevation)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_provision_user_role(
  p_target_user_id uuid,
  p_role_code text,
  p_department_id uuid DEFAULT NULL,
  p_approval_reference text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_role record;
  v_dept record;
  v_target record;
  v_req record;
  v_granted_at timestamptz;
BEGIN
  v_uid := (select auth.uid());
  IF v_uid IS NULL OR NOT private.has_role('Institutional Management') THEN
    RAISE EXCEPTION 'FORBIDDEN: Only active Institutional Management may provision roles.'
      USING ERRCODE = '42501';
  END IF;

  IF p_target_user_id = v_uid THEN
    RAISE EXCEPTION 'FORBIDDEN: Self-elevation or modifying own role assignment is strictly prohibited (BR-003).'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, code
  INTO v_role
  FROM public.roles
  WHERE code = p_role_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Unknown role %.', p_role_code
      USING ERRCODE = '23514';
  END IF;

  IF p_role_code IN ('Faculty', 'HOD') AND p_department_id IS NULL THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: % provisioning requires a department_id.', p_role_code
      USING ERRCODE = '23514';
  END IF;

  IF p_department_id IS NOT NULL THEN
    SELECT id, is_active
    INTO v_dept
    FROM public.departments
    WHERE id = p_department_id;
    IF NOT FOUND OR NOT v_dept.is_active THEN
      RAISE EXCEPTION 'VALIDATION_ERROR: Target department is inactive or does not exist.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT id, email
  INTO v_target
  FROM public.user_profiles
  WHERE id = p_target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Target user profile does not exist.'
      USING ERRCODE = '23503';
  END IF;

  IF p_request_id IS NOT NULL THEN
    SELECT id, target_email, target_user_id, requested_role_id, department_id, status
    INTO v_req
    FROM public.role_provisioning_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND OR v_req.status <> 'pending' THEN
      RAISE EXCEPTION 'VALIDATION_ERROR: Provisioning request is missing or no longer pending.'
        USING ERRCODE = '23514';
    END IF;

    IF pg_catalog.lower(pg_catalog.btrim(v_req.target_email)) IS DISTINCT FROM pg_catalog.lower(pg_catalog.btrim(v_target.email))
       OR v_req.requested_role_id IS DISTINCT FROM v_role.id
       OR (v_req.target_user_id IS NOT NULL AND v_req.target_user_id IS DISTINCT FROM p_target_user_id)
       OR (v_req.department_id IS NOT NULL AND v_req.department_id IS DISTINCT FROM p_department_id) THEN
      RAISE EXCEPTION 'VALIDATION_ERROR: Provisioning request metadata does not match target user, role, or department.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF p_role_code <> 'Student' THEN
    UPDATE public.user_role_assignments ura
    SET
      revoked_at = pg_catalog.now(),
      revoked_by = v_uid,
      revocation_reason = 'Superseded by privileged institutional role provisioning (' || p_role_code || ')'
    FROM public.roles r
    WHERE ura.role_id = r.id
      AND ura.user_id = p_target_user_id
      AND ura.revoked_at IS NULL
      AND r.code = 'Student'
      AND ura.is_bootstrap_student = true;
  END IF;

  UPDATE public.user_profiles
  SET
    account_status = 'active',
    primary_department_id = COALESCE(p_department_id, primary_department_id)
  WHERE id = p_target_user_id;

  INSERT INTO public.user_role_assignments (
    user_id,
    role_id,
    department_id,
    granted_by,
    is_bootstrap_student,
    approval_reference
  )
  VALUES (
    p_target_user_id,
    v_role.id,
    p_department_id,
    v_uid,
    false,
    p_approval_reference
  )
  RETURNING granted_at INTO v_granted_at;

  IF p_request_id IS NOT NULL THEN
    UPDATE public.role_provisioning_requests
    SET
      status = 'approved',
      target_user_id = p_target_user_id,
      reviewed_by = v_uid,
      reviewed_at = pg_catalog.now()
    WHERE id = p_request_id
      AND status = 'pending';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'user_id', p_target_user_id,
    'role_code', p_role_code,
    'department_id', p_department_id,
    'granted_at', v_granted_at
  );
END;
$$;

-- Least-privilege EXECUTE grants on all 7 workflow RPCs
REVOKE ALL ON FUNCTION public.rpc_submit_complaint(text, text, uuid, uuid, text, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_transition_complaint_status(uuid, public.complaint_status_enum, bigint, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_assign_complaint(uuid, uuid, text, bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_forward_complaint(uuid, uuid, text, bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_escalate_complaint(uuid, text, text, bigint, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_submit_clarification(uuid, text, text, text, uuid, bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_provision_user_role(uuid, text, uuid, text, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.rpc_submit_complaint(text, text, uuid, uuid, text, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_transition_complaint_status(uuid, public.complaint_status_enum, bigint, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_assign_complaint(uuid, uuid, text, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_forward_complaint(uuid, uuid, text, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_escalate_complaint(uuid, text, text, bigint, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_submit_clarification(uuid, text, text, text, uuid, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_provision_user_role(uuid, text, uuid, text, uuid) TO authenticated;
