-- Campus Plus Migration 001100: Fix Unassigned Record Error on Null p_suggested_priority
-- Forward-only corrective migration (TRD Section 13); 000100-001000 remain untouched.
--
-- Root cause:
-- In public.rpc_submit_complaint(), v_priority_row was declared as a PL/pgSQL `record`
-- and only assigned inside `IF p_suggested_priority IS NOT NULL AND ...`. When callers
-- omitted suggestedPriority (p_suggested_priority IS NULL), evaluating
-- `IF v_priority_row.priority_code IS NOT NULL` raised SQLSTATE 55000:
--   `record "v_priority_row" is not assigned yet` (HTTP 500).
--
-- Fix:
-- Replace v_priority_row record usage with a scalar `v_resolved_priority text := NULL;`
-- while preserving SECURITY INVOKER, SET search_path = '', least-privilege grants, and all
-- validation/idempotency/audit behavior.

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
  v_resolved_priority text := NULL;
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
    SELECT priority_code
    INTO v_resolved_priority
    FROM public.priority_policies
    WHERE priority_code = pg_catalog.btrim(p_suggested_priority)
      AND is_active = true
      AND student_selectable = true;
  END IF;

  IF v_resolved_priority IS NOT NULL THEN
    v_chosen_priority := v_resolved_priority;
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

REVOKE ALL ON FUNCTION public.rpc_submit_complaint(text, text, uuid, uuid, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_submit_complaint(text, text, uuid, uuid, text, uuid, text, text) TO authenticated;
