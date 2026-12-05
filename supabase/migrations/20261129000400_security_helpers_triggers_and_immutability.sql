-- Campus Plus Migration 000400: Hardened Security Helpers, Immutability Triggers & Tamper-Resistant Audit
-- Implements TRD Section 5.3, 6, 11, BR-018/019/020/024, and Phase 0 Adjustment #2.

-- =============================================================================
-- 1. Hardened RLS Helper Functions (private schema, SECURITY DEFINER, SET search_path = '')
-- =============================================================================

CREATE OR REPLACE FUNCTION private.is_active_account()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (select auth.uid()) IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.user_profiles up
      JOIN public.user_role_assignments ura
        ON ura.user_id = up.id
      WHERE up.id = (select auth.uid())
        AND up.account_status = 'active'
        AND ura.revoked_at IS NULL
    );
$$;

CREATE OR REPLACE FUNCTION private.has_role(p_role_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_active_account()
    AND EXISTS (
      SELECT 1
      FROM public.user_role_assignments ura
      JOIN public.roles r ON r.id = ura.role_id
      WHERE ura.user_id = (select auth.uid())
        AND ura.revoked_at IS NULL
        AND r.code = p_role_code
    );
$$;

CREATE OR REPLACE FUNCTION private.has_department_role(p_role_code text, p_department_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_active_account()
    AND p_department_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.user_role_assignments ura
      JOIN public.roles r ON r.id = ura.role_id
      WHERE ura.user_id = (select auth.uid())
        AND ura.revoked_at IS NULL
        AND r.code = p_role_code
        AND ura.department_id = p_department_id
    );
$$;

CREATE OR REPLACE FUNCTION private.is_handler_or_authority()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_active_account()
    AND EXISTS (
      SELECT 1
      FROM public.user_role_assignments ura
      JOIN public.roles r ON r.id = ura.role_id
      WHERE ura.user_id = (select auth.uid())
        AND ura.revoked_at IS NULL
        AND r.code IN ('Faculty', 'HOD', 'Director')
    );
$$;

CREATE OR REPLACE FUNCTION private.can_read_complaint(p_complaint_id uuid)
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
        AND (
          c.creator_id = (select auth.uid())
          OR c.current_assignee_id = (select auth.uid())
          OR (
            c.sensitivity_level = 'standard'
            AND private.has_department_role('Faculty', c.department_id)
          )
          OR (
            c.sensitivity_level <> 'restricted_confidential'
            AND (
              private.has_department_role('HOD', c.department_id)
              OR EXISTS (
                SELECT 1
                FROM public.complaint_forwards cf
                WHERE cf.complaint_id = c.id
                  AND (
                    private.has_department_role('HOD', cf.from_department_id)
                    OR private.has_department_role('HOD', cf.to_department_id)
                  )
              )
            )
          )
          OR private.has_role('Director')
          OR (
            private.has_role('Institutional Management')
            AND c.sensitivity_level <> 'restricted_confidential'
          )
        )
    );
$$;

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
            c.sensitivity_level = 'standard'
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

CREATE OR REPLACE FUNCTION private.is_active_handler_in_department(
  p_user_id uuid,
  p_department_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_active_account()
    AND p_user_id IS NOT NULL
    AND p_department_id IS NOT NULL
    AND (
      private.has_role('Director')
      OR private.has_department_role('HOD', p_department_id)
    )
    AND EXISTS (
      SELECT 1
      FROM public.user_profiles up
      JOIN public.user_role_assignments ura
        ON ura.user_id = up.id
      JOIN public.roles r
        ON r.id = ura.role_id
      WHERE up.id = p_user_id
        AND up.account_status = 'active'
        AND ura.revoked_at IS NULL
        AND ura.department_id = p_department_id
        AND r.code IN ('Faculty', 'HOD', 'Director')
    );
$$;

REVOKE ALL ON FUNCTION private.is_active_account() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.has_role(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.has_department_role(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_handler_or_authority() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_read_complaint(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_mutate_complaint(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_active_handler_in_department(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_active_account() TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_department_role(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_handler_or_authority() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_read_complaint(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_mutate_complaint(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_active_handler_in_department(uuid, uuid) TO authenticated;

-- =============================================================================
-- 2. Complaint Tracking Ref, Recurrence & Immutability Triggers
-- =============================================================================

CREATE OR REPLACE FUNCTION private.fn_generate_tracking_ref()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_year text;
  v_token text;
BEGIN
  v_year := pg_catalog.to_char(pg_catalog.now() AT TIME ZONE 'UTC', 'YYYY');
  v_token := pg_catalog.upper(
    pg_catalog.substring(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 10)
  );
  NEW.tracking_ref := 'CMP-' || v_year || '-' || v_token;
  NEW.status := 'Submitted'::public.complaint_status_enum;
  NEW.version := 1;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_validate_recurrence_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_parent record;
BEGIN
  IF NEW.recurrence_of_complaint_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT status, creator_id
  INTO v_parent
  FROM public.complaints
  WHERE id = NEW.recurrence_of_complaint_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_RECURRENCE_LINK: Referenced parent complaint does not exist.'
      USING ERRCODE = '23503';
  END IF;

  IF v_parent.status <> 'Closed'::public.complaint_status_enum THEN
    RAISE EXCEPTION 'INVALID_RECURRENCE_LINK: Recurrence linkage is only permitted against Closed complaints (BR-019).'
      USING ERRCODE = '23514';
  END IF;

  IF v_parent.creator_id IS DISTINCT FROM NEW.creator_id THEN
    RAISE EXCEPTION 'INVALID_RECURRENCE_LINK: Recurrence linkage requires matching complainant ownership.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_enforce_complaint_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'COMPLAINT_DELETE_FORBIDDEN: Complaint records cannot be deleted.'
      USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'Closed'::public.complaint_status_enum THEN
    RAISE EXCEPTION 'IMMUTABLE_CLOSED_COMPLAINT: Closed complaint % cannot be modified; recurrence must create a new complaint.', OLD.tracking_ref
      USING ERRCODE = '23514';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.tracking_ref IS DISTINCT FROM OLD.tracking_ref
     OR NEW.creator_id IS DISTINCT FROM OLD.creator_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'IMMUTABLE_FIELD_VIOLATION: Core complaint identity columns cannot be mutated.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

-- Enforces workflow_transition_policies (OD-PRD-03) and Phase 0 Adjustment #2
CREATE OR REPLACE FUNCTION private.fn_enforce_complaint_lifecycle_invariants()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_policy record;
BEGIN
  v_uid := (select auth.uid());

  IF current_user <> 'service_role' THEN
    IF v_uid IS NULL OR NOT private.can_mutate_complaint(OLD.id) THEN
      RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Caller lacks mutation scope in current complaint department.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'Submitted'::public.complaint_status_enum
       AND NEW.status = 'Closed'::public.complaint_status_enum THEN
      RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Cannot jump directly from Submitted to Closed.'
        USING ERRCODE = '23514';
    END IF;

    IF current_user <> 'service_role' THEN
      IF NEW.status = 'Assigned'::public.complaint_status_enum THEN
        IF NEW.current_assignee_id IS NULL
           OR NOT (
             private.has_role('Director')
             OR private.has_department_role('HOD', OLD.department_id)
           )
           OR NOT EXISTS (
             SELECT 1
             FROM public.complaint_assignments ca
             WHERE ca.complaint_id = OLD.id
               AND ca.is_current = true
               AND ca.assigned_to = NEW.current_assignee_id
               AND ca.assigned_by = v_uid
           ) THEN
          RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Assigned status requires a valid active assignment workflow record.'
            USING ERRCODE = '42501';
        END IF;
      ELSIF NEW.status = 'Forwarded'::public.complaint_status_enum THEN
        IF NEW.department_id IS NOT DISTINCT FROM OLD.department_id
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
          RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Forwarded status requires a valid forwarding workflow record.'
            USING ERRCODE = '42501';
        END IF;
      ELSIF NEW.status = 'Escalated'::public.complaint_status_enum THEN
        IF NEW.escalation_level <> (OLD.escalation_level + 1)
           OR NOT EXISTS (
             SELECT 1
             FROM public.complaint_escalations ce
             WHERE ce.complaint_id = OLD.id
               AND ce.escalation_level = NEW.escalation_level
               AND ce.trigger_type = 'manual'
               AND ce.triggered_by = v_uid
           ) THEN
          RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Escalated status requires a valid escalation workflow record.'
            USING ERRCODE = '42501';
        END IF;
      END IF;

      SELECT wtp.*, r.code AS role_code
      INTO v_policy
      FROM public.workflow_transition_policies wtp
      JOIN public.roles r
        ON r.id = wtp.allowed_role_id
      JOIN public.user_role_assignments ura
        ON ura.role_id = wtp.allowed_role_id
      JOIN public.user_profiles up
        ON up.id = ura.user_id
      WHERE ura.user_id = v_uid
        AND ura.revoked_at IS NULL
        AND up.account_status = 'active'
        AND wtp.is_active = true
        AND wtp.from_status = OLD.status
        AND wtp.to_status = NEW.status
        AND r.code <> 'Institutional Management'
        AND (
          r.code <> 'Student'
          OR OLD.creator_id = v_uid
        )
        AND (
          r.code <> 'HOD'
          OR ura.department_id = OLD.department_id
        )
        AND (
          r.code <> 'Faculty'
          OR OLD.current_assignee_id = v_uid
          OR (
            OLD.sensitivity_level = 'standard'
            AND ura.department_id = OLD.department_id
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
        RAISE EXCEPTION 'WORKFLOW_TRANSITION_NOT_PERMITTED: Transition from % to % is not authorized under active policy.', OLD.status, NEW.status
          USING ERRCODE = '42501';
      END IF;

      IF v_policy.requires_resolution_summary
         AND (
           NEW.resolution_summary IS NULL
           OR pg_catalog.length(pg_catalog.btrim(NEW.resolution_summary)) = 0
         ) THEN
        RAISE EXCEPTION 'VALIDATION_ERROR: Transition to % requires a non-empty resolution summary.', NEW.status
          USING ERRCODE = '23514';
      END IF;

      IF OLD.status = 'Resolved'::public.complaint_status_enum
         AND NEW.status IN ('In progress'::public.complaint_status_enum, 'Under review'::public.complaint_status_enum)
         AND v_policy.role_code = 'Student'
         AND v_policy.dispute_window_hours IS NOT NULL THEN
        IF OLD.resolved_at IS NULL
           OR pg_catalog.now() > (OLD.resolved_at + pg_catalog.make_interval(hours => v_policy.dispute_window_hours)) THEN
          RAISE EXCEPTION 'DISPUTE_WINDOW_EXPIRED: Pre-closure dispute window has expired.'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;

    -- Phase 0 Adjustment #2: Clear active resolution fields on pre-closure dispute
    -- while preserving the earlier COMPLAINT_RESOLVED event in complaint_audit_history.
    IF OLD.status = 'Resolved'::public.complaint_status_enum
       AND NEW.status IN ('In progress'::public.complaint_status_enum, 'Under review'::public.complaint_status_enum) THEN
      NEW.resolved_at := NULL;
      NEW.resolved_by := NULL;
      NEW.resolution_summary := NULL;
    END IF;
  END IF;

  NEW.version := OLD.version + 1;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_block_child_mutation_when_closed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_complaint_id uuid;
  v_status public.complaint_status_enum;
BEGIN
  v_complaint_id := COALESCE(NEW.complaint_id, OLD.complaint_id);

  SELECT status INTO v_status
  FROM public.complaints
  WHERE id = v_complaint_id;

  IF v_status = 'Closed'::public.complaint_status_enum THEN
    RAISE EXCEPTION 'IMMUTABLE_CLOSED_COMPLAINT_CHILD: Cannot mutate child records for closed complaint %.', v_complaint_id
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_enforce_max_attachments()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  PERFORM 1
  FROM public.complaints
  WHERE id = NEW.complaint_id
  FOR UPDATE;

  SELECT pg_catalog.count(*)::integer
  INTO v_count
  FROM public.complaint_attachments
  WHERE complaint_id = NEW.complaint_id
    AND upload_status <> 'rejected';

  IF v_count >= 3 THEN
    RAISE EXCEPTION 'ATTACHMENT_LIMIT_EXCEEDED: Maximum 3 attachments permitted per complaint (BR-012).'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

-- =============================================================================
-- 3. Tamper-Resistant Audit & Safe Outbox Triggers
-- =============================================================================

CREATE OR REPLACE FUNCTION private.fn_prevent_audit_tampering()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_TAMPER_BLOCKED: % is strictly prohibited on append-only audit table %.', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_append_complaint_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_action text;
  v_summary text;
BEGIN
  v_uid := (select auth.uid());

  IF v_uid IS NOT NULL THEN
    SELECT r.code INTO v_role
    FROM public.user_role_assignments ura
    JOIN public.roles r ON r.id = ura.role_id
    WHERE ura.user_id = v_uid
      AND ura.revoked_at IS NULL
    ORDER BY ura.granted_at DESC
    LIMIT 1;
  END IF;

  v_role := COALESCE(v_role, CASE WHEN current_user = 'service_role' THEN 'SYSTEM' ELSE 'AUTHENTICATED' END);

  IF TG_OP = 'INSERT' THEN
    v_action := 'COMPLAINT_SUBMITTED';
    v_summary := 'Complaint submitted with tracking reference ' || NEW.tracking_ref;

    INSERT INTO public.complaint_audit_history (
      complaint_id, actor_id, actor_role_snapshot, action_type,
      from_status, to_status, is_internal, public_summary, metadata
    ) VALUES (
      NEW.id, COALESCE(v_uid, NEW.creator_id), v_role, v_action,
      NULL, NEW.status, false, v_summary,
      pg_catalog.jsonb_build_object('tracking_ref', NEW.tracking_ref, 'category_id', NEW.category_id, 'department_id', NEW.department_id)
    );
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_action := CASE
      WHEN OLD.status = 'Resolved'::public.complaint_status_enum
           AND NEW.status IN ('In progress'::public.complaint_status_enum, 'Under review'::public.complaint_status_enum)
        THEN 'RESOLUTION_DISPUTED'
      WHEN NEW.status = 'Resolved'::public.complaint_status_enum THEN 'COMPLAINT_RESOLVED'
      WHEN NEW.status = 'Closed'::public.complaint_status_enum THEN 'COMPLAINT_CLOSED'
      ELSE 'STATUS_CHANGED'
    END;
    v_summary := 'Status updated from ' || OLD.status::text || ' to ' || NEW.status::text;

    INSERT INTO public.complaint_audit_history (
      complaint_id, actor_id, actor_role_snapshot, action_type,
      from_status, to_status, is_internal, public_summary, metadata
    ) VALUES (
      NEW.id, v_uid, v_role, v_action,
      OLD.status, NEW.status, false, v_summary,
      pg_catalog.jsonb_build_object('version', NEW.version)
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_append_child_workflow_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_action text;
  v_is_internal boolean;
  v_summary text;
BEGIN
  v_uid := (select auth.uid());

  IF v_uid IS NOT NULL THEN
    SELECT r.code INTO v_role
    FROM public.user_role_assignments ura
    JOIN public.roles r ON r.id = ura.role_id
    WHERE ura.user_id = v_uid
      AND ura.revoked_at IS NULL
    ORDER BY ura.granted_at DESC
    LIMIT 1;
  END IF;

  v_role := COALESCE(v_role, CASE WHEN current_user = 'service_role' THEN 'SYSTEM' ELSE 'AUTHENTICATED' END);

  IF TG_TABLE_NAME = 'complaint_assignments' THEN
    v_action := CASE WHEN NEW.previous_assignee_id IS NULL THEN 'COMPLAINT_ASSIGNED' ELSE 'COMPLAINT_REASSIGNED' END;
    v_is_internal := false;
    v_summary := 'Complaint handler assignment updated.';
    INSERT INTO public.complaint_audit_history (
      complaint_id, actor_id, actor_role_snapshot, action_type, is_internal, public_summary, metadata
    ) VALUES (
      NEW.complaint_id, COALESCE(v_uid, NEW.assigned_by), v_role, v_action, v_is_internal, v_summary,
      pg_catalog.jsonb_build_object('assigned_to', NEW.assigned_to, 'department_id', NEW.department_id)
    );
  ELSIF TG_TABLE_NAME = 'complaint_forwards' THEN
    v_action := 'COMPLAINT_FORWARDED';
    v_is_internal := false;
    v_summary := 'Complaint forwarded to another department.';
    INSERT INTO public.complaint_audit_history (
      complaint_id, actor_id, actor_role_snapshot, action_type, is_internal, public_summary, metadata
    ) VALUES (
      NEW.complaint_id, COALESCE(v_uid, NEW.forwarded_by), v_role, v_action, v_is_internal, v_summary,
      pg_catalog.jsonb_build_object('from_department_id', NEW.from_department_id, 'to_department_id', NEW.to_department_id)
    );
  ELSIF TG_TABLE_NAME = 'complaint_escalations' THEN
    v_action := 'COMPLAINT_ESCALATED';
    v_is_internal := false;
    v_summary := 'Complaint escalated to level ' || NEW.escalation_level::text || '.';
    INSERT INTO public.complaint_audit_history (
      complaint_id, actor_id, actor_role_snapshot, action_type, is_internal, public_summary, metadata
    ) VALUES (
      NEW.complaint_id, COALESCE(v_uid, NEW.triggered_by), v_role, v_action, v_is_internal, v_summary,
      pg_catalog.jsonb_build_object('escalation_level', NEW.escalation_level, 'trigger_type', NEW.trigger_type)
    );
  ELSIF TG_TABLE_NAME = 'complaint_clarifications' THEN
    v_action := CASE
      WHEN NEW.message_type = 'request' THEN 'CLARIFICATION_REQUESTED'
      WHEN NEW.message_type = 'response' THEN 'CLARIFICATION_RESPONDED'
      ELSE 'INTERNAL_NOTE_ADDED'
    END;
    v_is_internal := (NEW.visibility = 'handlers_only');
    v_summary := CASE WHEN v_is_internal THEN NULL ELSE 'Clarification thread updated.' END;
    INSERT INTO public.complaint_audit_history (
      complaint_id, actor_id, actor_role_snapshot, action_type, is_internal, public_summary, metadata
    ) VALUES (
      NEW.complaint_id, COALESCE(v_uid, NEW.author_id), v_role, v_action, v_is_internal, v_summary,
      pg_catalog.jsonb_build_object('clarification_id', NEW.id, 'visibility', NEW.visibility)
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_enqueue_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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
        'status', NEW.status::text
      )
    );
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.notification_outbox (
      recipient_id, complaint_id, event_type, channel, payload_sanitized
    ) VALUES (
      NEW.creator_id,
      NEW.id,
      'STATUS_CHANGED',
      'in_app',
      pg_catalog.jsonb_build_object(
        'tracking_ref', NEW.tracking_ref,
        'status', NEW.status::text
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_append_admin_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_entity_id text;
BEGIN
  v_uid := (select auth.uid());

  IF v_uid IS NOT NULL THEN
    SELECT r.code INTO v_role
    FROM public.user_role_assignments ura
    JOIN public.roles r ON r.id = ura.role_id
    WHERE ura.user_id = v_uid
      AND ura.revoked_at IS NULL
    ORDER BY ura.granted_at DESC
    LIMIT 1;
  END IF;

  v_role := COALESCE(v_role, CASE WHEN current_user = 'service_role' THEN 'SYSTEM' ELSE 'AUTHENTICATED' END);
  v_entity_id := COALESCE((pg_catalog.to_jsonb(NEW) ->> 'id'), (pg_catalog.to_jsonb(OLD) ->> 'id'), 'unknown');

  INSERT INTO public.admin_audit_history (
    actor_id, actor_role_snapshot, entity_name, entity_id, action_type, before_snapshot, after_snapshot
  ) VALUES (
    v_uid,
    v_role,
    TG_TABLE_NAME,
    v_entity_id,
    TG_OP,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN pg_catalog.to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN pg_catalog.to_jsonb(NEW) ELSE NULL END
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_guard_notification_read_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user <> 'service_role' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.recipient_id IS DISTINCT FROM OLD.recipient_id
       OR NEW.complaint_id IS DISTINCT FROM OLD.complaint_id
       OR NEW.event_type IS DISTINCT FROM OLD.event_type
       OR NEW.channel IS DISTINCT FROM OLD.channel
       OR NEW.payload_sanitized IS DISTINCT FROM OLD.payload_sanitized
       OR NEW.delivery_status IS DISTINCT FROM OLD.delivery_status
       OR NEW.attempt_count IS DISTINCT FROM OLD.attempt_count
       OR NEW.next_attempt_at IS DISTINCT FROM OLD.next_attempt_at
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'NOTIFICATION_FIELD_IMMUTABLE: Recipients may only update read_at.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.fn_guard_profile_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_user <> 'service_role' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'PROFILE_IMMUTABLE_IDENTITY_FIELD: Profile id and created_at cannot be modified.'
        USING ERRCODE = '23514';
    END IF;

    IF NOT private.has_role('Institutional Management') THEN
      IF NEW.email IS DISTINCT FROM OLD.email
         OR NEW.account_status IS DISTINCT FROM OLD.account_status
         OR NEW.primary_department_id IS DISTINCT FROM OLD.primary_department_id
         OR NEW.institutional_code IS DISTINCT FROM OLD.institutional_code THEN
        RAISE EXCEPTION 'PROFILE_PRIVILEGE_FIELD_PROTECTED: Only Institutional Management may alter account status or department.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

-- Revoke direct execution of all trigger functions from PUBLIC, anon, authenticated
REVOKE ALL ON FUNCTION private.fn_generate_tracking_ref() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_validate_recurrence_link() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_enforce_complaint_immutability() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_enforce_complaint_lifecycle_invariants() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_block_child_mutation_when_closed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_enforce_max_attachments() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_prevent_audit_tampering() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_append_complaint_audit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_append_child_workflow_audit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_enqueue_notification() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_append_admin_audit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_guard_notification_read_only() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.fn_guard_profile_self_update() FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- 4. Bind Triggers Idempotently
-- =============================================================================

DROP TRIGGER IF EXISTS trg_complaints_generate_tracking_ref ON public.complaints;
CREATE TRIGGER trg_complaints_generate_tracking_ref
  BEFORE INSERT ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION private.fn_generate_tracking_ref();

DROP TRIGGER IF EXISTS trg_complaints_validate_recurrence ON public.complaints;
CREATE TRIGGER trg_complaints_validate_recurrence
  BEFORE INSERT ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION private.fn_validate_recurrence_link();

DROP TRIGGER IF EXISTS trg_complaints_enforce_immutability ON public.complaints;
CREATE TRIGGER trg_complaints_enforce_immutability
  BEFORE UPDATE OR DELETE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION private.fn_enforce_complaint_immutability();

DROP TRIGGER IF EXISTS trg_complaints_lifecycle_invariants ON public.complaints;
CREATE TRIGGER trg_complaints_lifecycle_invariants
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION private.fn_enforce_complaint_lifecycle_invariants();

DROP TRIGGER IF EXISTS trg_complaints_audit ON public.complaints;
CREATE TRIGGER trg_complaints_audit
  AFTER INSERT OR UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_complaint_audit();

DROP TRIGGER IF EXISTS trg_complaints_notify ON public.complaints;
CREATE TRIGGER trg_complaints_notify
  AFTER INSERT OR UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION private.fn_enqueue_notification();

-- Child closed-immutability + audit triggers
DROP TRIGGER IF EXISTS trg_assignments_closed_guard ON public.complaint_assignments;
CREATE TRIGGER trg_assignments_closed_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.complaint_assignments
  FOR EACH ROW EXECUTE FUNCTION private.fn_block_child_mutation_when_closed();

DROP TRIGGER IF EXISTS trg_assignments_audit ON public.complaint_assignments;
CREATE TRIGGER trg_assignments_audit
  AFTER INSERT ON public.complaint_assignments
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_child_workflow_audit();

DROP TRIGGER IF EXISTS trg_forwards_closed_guard ON public.complaint_forwards;
CREATE TRIGGER trg_forwards_closed_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.complaint_forwards
  FOR EACH ROW EXECUTE FUNCTION private.fn_block_child_mutation_when_closed();

DROP TRIGGER IF EXISTS trg_forwards_audit ON public.complaint_forwards;
CREATE TRIGGER trg_forwards_audit
  AFTER INSERT ON public.complaint_forwards
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_child_workflow_audit();

DROP TRIGGER IF EXISTS trg_escalations_closed_guard ON public.complaint_escalations;
CREATE TRIGGER trg_escalations_closed_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.complaint_escalations
  FOR EACH ROW EXECUTE FUNCTION private.fn_block_child_mutation_when_closed();

DROP TRIGGER IF EXISTS trg_escalations_audit ON public.complaint_escalations;
CREATE TRIGGER trg_escalations_audit
  AFTER INSERT ON public.complaint_escalations
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_child_workflow_audit();

DROP TRIGGER IF EXISTS trg_clarifications_closed_guard ON public.complaint_clarifications;
CREATE TRIGGER trg_clarifications_closed_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.complaint_clarifications
  FOR EACH ROW EXECUTE FUNCTION private.fn_block_child_mutation_when_closed();

DROP TRIGGER IF EXISTS trg_clarifications_audit ON public.complaint_clarifications;
CREATE TRIGGER trg_clarifications_audit
  AFTER INSERT ON public.complaint_clarifications
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_child_workflow_audit();

DROP TRIGGER IF EXISTS trg_attachments_closed_guard ON public.complaint_attachments;
CREATE TRIGGER trg_attachments_closed_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.complaint_attachments
  FOR EACH ROW EXECUTE FUNCTION private.fn_block_child_mutation_when_closed();

DROP TRIGGER IF EXISTS trg_attachments_max_count ON public.complaint_attachments;
CREATE TRIGGER trg_attachments_max_count
  BEFORE INSERT ON public.complaint_attachments
  FOR EACH ROW EXECUTE FUNCTION private.fn_enforce_max_attachments();

-- Audit table tamper resistance (row + statement truncate)
DROP TRIGGER IF EXISTS trg_complaint_audit_tamper_row ON public.complaint_audit_history;
CREATE TRIGGER trg_complaint_audit_tamper_row
  BEFORE UPDATE OR DELETE ON public.complaint_audit_history
  FOR EACH ROW EXECUTE FUNCTION private.fn_prevent_audit_tampering();

DROP TRIGGER IF EXISTS trg_complaint_audit_tamper_truncate ON public.complaint_audit_history;
CREATE TRIGGER trg_complaint_audit_tamper_truncate
  BEFORE TRUNCATE ON public.complaint_audit_history
  FOR EACH STATEMENT EXECUTE FUNCTION private.fn_prevent_audit_tampering();

DROP TRIGGER IF EXISTS trg_admin_audit_tamper_row ON public.admin_audit_history;
CREATE TRIGGER trg_admin_audit_tamper_row
  BEFORE UPDATE OR DELETE ON public.admin_audit_history
  FOR EACH ROW EXECUTE FUNCTION private.fn_prevent_audit_tampering();

DROP TRIGGER IF EXISTS trg_admin_audit_tamper_truncate ON public.admin_audit_history;
CREATE TRIGGER trg_admin_audit_tamper_truncate
  BEFORE TRUNCATE ON public.admin_audit_history
  FOR EACH STATEMENT EXECUTE FUNCTION private.fn_prevent_audit_tampering();

-- Governance audit triggers
DROP TRIGGER IF EXISTS trg_role_assignments_admin_audit ON public.user_role_assignments;
CREATE TRIGGER trg_role_assignments_admin_audit
  AFTER INSERT OR UPDATE ON public.user_role_assignments
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_admin_audit();

DROP TRIGGER IF EXISTS trg_departments_admin_audit ON public.departments;
CREATE TRIGGER trg_departments_admin_audit
  AFTER INSERT OR UPDATE ON public.departments
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_admin_audit();

DROP TRIGGER IF EXISTS trg_categories_admin_audit ON public.complaint_categories;
CREATE TRIGGER trg_categories_admin_audit
  AFTER INSERT OR UPDATE ON public.complaint_categories
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_admin_audit();

DROP TRIGGER IF EXISTS trg_sla_policies_admin_audit ON public.sla_policies;
CREATE TRIGGER trg_sla_policies_admin_audit
  AFTER INSERT OR UPDATE ON public.sla_policies
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_admin_audit();

DROP TRIGGER IF EXISTS trg_escalation_policies_admin_audit ON public.escalation_policies;
CREATE TRIGGER trg_escalation_policies_admin_audit
  AFTER INSERT OR UPDATE ON public.escalation_policies
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_admin_audit();

DROP TRIGGER IF EXISTS trg_workflow_policies_admin_audit ON public.workflow_transition_policies;
CREATE TRIGGER trg_workflow_policies_admin_audit
  AFTER INSERT OR UPDATE ON public.workflow_transition_policies
  FOR EACH ROW EXECUTE FUNCTION private.fn_append_admin_audit();

-- Notification & profile update guards
DROP TRIGGER IF EXISTS trg_notification_outbox_read_only ON public.notification_outbox;
CREATE TRIGGER trg_notification_outbox_read_only
  BEFORE UPDATE ON public.notification_outbox
  FOR EACH ROW EXECUTE FUNCTION private.fn_guard_notification_read_only();

DROP TRIGGER IF EXISTS trg_user_profiles_guard_self_update ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_guard_self_update
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION private.fn_guard_profile_self_update();
