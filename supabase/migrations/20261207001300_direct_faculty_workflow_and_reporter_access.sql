-- Campus Plus Migration 001300: Direct Student->Faculty->HOD->Director Workflow,
-- Scoped Reporter Visibility, Resolution/Escalation Notifications & Faculty Self-Claim

-- =============================================================================
-- 1. Update private.can_mutate_complaint to permit department Faculty direct
--    intake & action on unassigned standard department complaints while still
--    preventing cross-handler hijacking when already assigned to another handler.
-- =============================================================================

CREATE OR REPLACE FUNCTION private.can_mutate_complaint(p_complaint_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_active_account()
    AND EXISTS (
      SELECT 1
      FROM public.complaints c
      WHERE c.id = p_complaint_id
        AND c.status <> 'Closed'::public.complaint_status_enum
        AND NOT private.has_role('Institutional Management')
        AND (
          c.creator_id = (select auth.uid())
          OR c.current_assignee_id = (select auth.uid())
          OR (
            c.current_assignee_id IS NULL
            AND c.sensitivity_level = 'standard'
            AND private.has_department_role('Faculty', c.department_id)
          )
          OR (
            c.sensitivity_level <> 'restricted_confidential'
            AND private.has_department_role('HOD', c.department_id)
          )
          OR private.has_role('Director')
        )
    );
$$;

REVOKE ALL ON FUNCTION private.can_mutate_complaint(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_mutate_complaint(uuid) TO authenticated;

-- =============================================================================
-- 2. Scoped Reporter & Case Participant Profile Access for Faculty/HOD/Director
--    (Zero leakage to Students or unrelated departments)
-- =============================================================================

CREATE OR REPLACE FUNCTION private.can_view_complaint_participant_profile(
  p_profile_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_handler_or_authority()
    AND p_profile_id IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.complaints c
        WHERE (
          c.creator_id = p_profile_id
          OR c.current_assignee_id = p_profile_id
          OR c.resolved_by = p_profile_id
        )
          AND private.can_read_complaint(c.id)
      )
      OR EXISTS (
        SELECT 1
        FROM public.complaint_escalations ce
        WHERE ce.triggered_by = p_profile_id
          AND private.can_read_complaint(ce.complaint_id)
      )
    );
$$;

REVOKE ALL ON FUNCTION private.can_view_complaint_participant_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_view_complaint_participant_profile(uuid) TO authenticated;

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
          (primary_department_id IS NOT NULL AND (select private.has_department_role('HOD', primary_department_id)))
          OR EXISTS (
            SELECT 1
            FROM public.user_role_assignments ura
            JOIN public.roles r ON r.id = ura.role_id
            WHERE ura.user_id = public.user_profiles.id
              AND ura.revoked_at IS NULL
              AND ura.department_id IS NOT NULL
              AND r.code IN ('Faculty', 'HOD', 'Director')
              AND (select private.has_department_role('HOD', ura.department_id))
          )
        )
      )
      OR (select private.can_view_complaint_participant_profile(id))
    )
  );

-- =============================================================================
-- 3. Enable Direct Submitted -> In progress & Submitted -> Resolved Policies
--    for Faculty, HOD, and Director (Students remain restricted from both).
-- =============================================================================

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
  false,
  false,
  false,
  v.requires_resolution_summary,
  NULL,
  true
FROM (
  VALUES
    ('Submitted', 'In progress', false, 'Faculty'),
    ('Submitted', 'In progress', false, 'HOD'),
    ('Submitted', 'In progress', false, 'Director'),
    ('Submitted', 'Resolved', true, 'Faculty'),
    ('Submitted', 'Resolved', true, 'HOD'),
    ('Submitted', 'Resolved', true, 'Director')
) AS v(from_status, to_status, requires_resolution_summary, role_code)
JOIN public.roles r
  ON r.code = v.role_code
ON CONFLICT (from_status, to_status, allowed_role_id) WHERE (is_active = true) DO NOTHING;

-- =============================================================================
-- 4. Update Field Mutation Guard & Workflow RPCs for Direct Faculty Intake +
--    3-Tier Escalation Ladder (Faculty -> HOD -> Director)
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

  -- Assignee changes require verified assignment, forward clearing, or direct Faculty self-claim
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
      OR (
        OLD.current_assignee_id IS NULL
        AND NEW.current_assignee_id = v_uid
        AND OLD.sensitivity_level = 'standard'
        AND private.has_department_role('Faculty', OLD.department_id)
        AND NEW.status IN (
          'Under review'::public.complaint_status_enum,
          'In progress'::public.complaint_status_enum,
          'Resolved'::public.complaint_status_enum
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
  v_next_assignee_id uuid;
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
        v_complaint.current_assignee_id IS NULL
        AND v_complaint.sensitivity_level = 'standard'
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
  v_next_assignee_id := v_complaint.current_assignee_id;

  IF v_policy.role_code = 'Faculty'
     AND v_next_assignee_id IS NULL
     AND p_to_status IN (
       'Under review'::public.complaint_status_enum,
       'In progress'::public.complaint_status_enum,
       'Resolved'::public.complaint_status_enum
     ) THEN
    v_next_assignee_id := v_uid;
  END IF;

  IF p_to_status = 'Resolved'::public.complaint_status_enum THEN
    v_resolved_summary := pg_catalog.btrim(p_resolution_summary);
    v_resolved_by := v_uid;
    v_resolved_at := pg_catalog.now();
  ELSIF p_to_status = 'Closed'::public.complaint_status_enum THEN
    v_closed_by := v_uid;
    v_closed_at := pg_catalog.now();
  ELSIF v_complaint.status = 'Resolved'::public.complaint_status_enum
        AND p_to_status IN ('In progress'::public.complaint_status_enum, 'Under review'::public.complaint_status_enum) THEN
    v_resolved_summary := NULL;
    v_resolved_by := NULL;
    v_resolved_at := NULL;
  END IF;

  UPDATE public.complaints
  SET
    status = p_to_status,
    current_assignee_id = v_next_assignee_id,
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

REVOKE ALL ON FUNCTION public.rpc_transition_complaint_status(uuid, public.complaint_status_enum, bigint, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_transition_complaint_status(uuid, public.complaint_status_enum, bigint, text, text, text) TO authenticated;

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
  v_policy record;
  v_effective_department_id uuid;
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
    AND wtp.to_status = 'Escalated'::public.complaint_status_enum
    AND r.code IN ('Director', 'HOD', 'Faculty')
    AND (
      r.code <> 'HOD'
      OR ura.department_id = v_complaint.department_id
    )
    AND (
      r.code <> 'Faculty'
      OR v_complaint.current_assignee_id = v_uid
      OR (
        v_complaint.current_assignee_id IS NULL
        AND v_complaint.sensitivity_level = 'standard'
        AND ura.department_id = v_complaint.department_id
      )
    )
  ORDER BY
    CASE r.code
      WHEN 'Director' THEN 1
      WHEN 'HOD' THEN 2
      WHEN 'Faculty' THEN 3
      ELSE 4
    END
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Escalating from % is not authorized for caller role.', v_complaint.status
      USING ERRCODE = '42501';
  END IF;

  IF v_policy.role_code = 'Faculty' AND p_target_role_code <> 'HOD' THEN
    RAISE EXCEPTION 'FORBIDDEN: Faculty escalations must target the department HOD.'
      USING ERRCODE = '42501';
  END IF;

  IF v_policy.role_code = 'HOD' AND p_target_role_code <> 'Director' THEN
    RAISE EXCEPTION 'FORBIDDEN: HOD escalations must target the Director.'
      USING ERRCODE = '42501';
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

  IF v_target_role.code = 'HOD' THEN
    v_effective_department_id := COALESCE(p_target_department_id, v_complaint.department_id);
  ELSE
    v_effective_department_id := NULL;
  END IF;

  IF v_effective_department_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.departments d
    WHERE d.id = v_effective_department_id
      AND d.is_active = true
  ) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Escalation target department is inactive or does not exist.'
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
    v_effective_department_id,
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

REVOKE ALL ON FUNCTION public.rpc_escalate_complaint(uuid, text, text, bigint, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_escalate_complaint(uuid, text, text, bigint, uuid) TO authenticated;

-- =============================================================================
-- 5. Sanitized In-App Notifications for Intake, Action Taken Resolution & Escalations
-- =============================================================================

CREATE OR REPLACE FUNCTION private.fn_enqueue_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_actor_role text;
  v_resolved_summary_safe text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notification_outbox (
      recipient_id, complaint_id, event_type, channel, payload_sanitized
    ) VALUES (
      NEW.creator_id,
      NEW.id,
      'COMPLAINT_SUBMITTED',
      'in_app',
      pg_catalog.jsonb_build_object(
        'tracking_ref', NEW.tracking_ref,
        'status', NEW.status::text,
        'summary', 'Complaint ' || NEW.tracking_ref || ' submitted for departmental review.'
      )
    );

    -- Notify active department Faculty directly on standard unassigned intake
    IF NEW.sensitivity_level = 'standard' THEN
      INSERT INTO public.notification_outbox (
        recipient_id, complaint_id, event_type, channel, payload_sanitized
      )
      SELECT DISTINCT
        up.id,
        NEW.id,
        'COMPLAINT_SUBMITTED',
        'in_app',
        pg_catalog.jsonb_build_object(
          'tracking_ref', NEW.tracking_ref,
          'status', NEW.status::text,
          'summary', 'New department complaint ' || NEW.tracking_ref || ' awaiting Faculty review.'
        )
      FROM public.user_role_assignments ura
      JOIN public.roles r ON r.id = ura.role_id
      JOIN public.user_profiles up ON up.id = ura.user_id
      WHERE r.code = 'Faculty'
        AND ura.department_id = NEW.department_id
        AND ura.revoked_at IS NULL
        AND up.account_status = 'active'
        AND up.id IS DISTINCT FROM NEW.creator_id;
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_uid := (select auth.uid());
    IF v_uid IS NOT NULL THEN
      SELECT r.code INTO v_actor_role
      FROM public.user_role_assignments ura
      JOIN public.roles r ON r.id = ura.role_id
      WHERE ura.user_id = v_uid
        AND ura.revoked_at IS NULL
      ORDER BY ura.granted_at DESC
      LIMIT 1;
    END IF;
    v_actor_role := COALESCE(v_actor_role, 'Campus Authority');

    IF NEW.status = 'Resolved'::public.complaint_status_enum THEN
      v_resolved_summary_safe := pg_catalog.regexp_replace(
        COALESCE(NEW.resolution_summary, 'Complaint resolved.'),
        '(token=|x-amz-signature|/storage/v1/object/sign)',
        '[redacted]',
        'gi'
      );

      INSERT INTO public.notification_outbox (
        recipient_id, complaint_id, event_type, channel, payload_sanitized
      ) VALUES (
        NEW.creator_id,
        NEW.id,
        'COMPLAINT_RESOLVED',
        'in_app',
        pg_catalog.jsonb_build_object(
          'tracking_ref', NEW.tracking_ref,
          'status', NEW.status::text,
          'resolved_by_role', v_actor_role,
          'summary', 'Action Taken (' || v_actor_role || '): ' || pg_catalog.left(v_resolved_summary_safe, 260)
        )
      );
    ELSE
      INSERT INTO public.notification_outbox (
        recipient_id, complaint_id, event_type, channel, payload_sanitized
      ) VALUES (
        NEW.creator_id,
        NEW.id,
        'STATUS_CHANGED',
        'in_app',
        pg_catalog.jsonb_build_object(
          'tracking_ref', NEW.tracking_ref,
          'status', NEW.status::text,
          'summary', 'Complaint ' || NEW.tracking_ref || ' status updated to ' || NEW.status::text || '.'
        )
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_enqueue_escalation_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_comp record;
  v_target_role text;
  v_reason_safe text;
  v_effective_dept uuid;
BEGIN
  SELECT tracking_ref, department_id, sensitivity_level
  INTO v_comp
  FROM public.complaints
  WHERE id = NEW.complaint_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT code INTO v_target_role
  FROM public.roles
  WHERE id = NEW.target_role_id;

  IF v_target_role IS NULL THEN
    RETURN NEW;
  END IF;

  v_reason_safe := pg_catalog.regexp_replace(
    COALESCE(NEW.reason, 'Supervisory review requested.'),
    '(token=|x-amz-signature|/storage/v1/object/sign)',
    '[redacted]',
    'gi'
  );

  IF v_target_role = 'HOD' AND v_comp.sensitivity_level <> 'restricted_confidential' THEN
    v_effective_dept := COALESCE(NEW.target_department_id, v_comp.department_id);
    INSERT INTO public.notification_outbox (
      recipient_id, complaint_id, event_type, channel, payload_sanitized
    )
    SELECT DISTINCT
      up.id,
      NEW.complaint_id,
      'COMPLAINT_ESCALATED',
      'in_app',
      pg_catalog.jsonb_build_object(
        'tracking_ref', v_comp.tracking_ref,
        'status', 'Escalated',
        'escalation_level', NEW.escalation_level,
        'target_role', v_target_role,
        'summary', 'Escalated (Level ' || NEW.escalation_level::text || ') ' || v_comp.tracking_ref || ': ' || pg_catalog.left(v_reason_safe, 200)
      )
    FROM public.user_role_assignments ura
    JOIN public.roles r ON r.id = ura.role_id
    JOIN public.user_profiles up ON up.id = ura.user_id
    WHERE r.code = 'HOD'
      AND ura.department_id = v_effective_dept
      AND ura.revoked_at IS NULL
      AND up.account_status = 'active'
      AND up.id IS DISTINCT FROM NEW.triggered_by;
  ELSIF v_target_role = 'Director' THEN
    INSERT INTO public.notification_outbox (
      recipient_id, complaint_id, event_type, channel, payload_sanitized
    )
    SELECT DISTINCT
      up.id,
      NEW.complaint_id,
      'COMPLAINT_ESCALATED',
      'in_app',
      pg_catalog.jsonb_build_object(
        'tracking_ref', v_comp.tracking_ref,
        'status', 'Escalated',
        'escalation_level', NEW.escalation_level,
        'target_role', v_target_role,
        'summary', 'Escalated (Level ' || NEW.escalation_level::text || ') ' || v_comp.tracking_ref || ': ' || pg_catalog.left(v_reason_safe, 200)
      )
    FROM public.user_role_assignments ura
    JOIN public.roles r ON r.id = ura.role_id
    JOIN public.user_profiles up ON up.id = ura.user_id
    WHERE r.code = 'Director'
      AND ura.revoked_at IS NULL
      AND up.account_status = 'active'
      AND up.id IS DISTINCT FROM NEW.triggered_by;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.fn_enqueue_notification() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_enqueue_escalation_notification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_escalations_notify ON public.complaint_escalations;
CREATE TRIGGER trg_escalations_notify
  AFTER INSERT ON public.complaint_escalations
  FOR EACH ROW EXECUTE FUNCTION private.fn_enqueue_escalation_notification();
