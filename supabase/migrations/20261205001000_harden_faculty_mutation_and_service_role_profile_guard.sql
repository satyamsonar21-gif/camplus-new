-- Campus Plus Migration 001000: Tighten Faculty Mutation Scope & Allow service_role Profile Guard
-- Forward-only corrective migration (TRD Section 13); 000100-000900 remain untouched.
--
-- Fixes verified in live E2E run:
-- 1. Enforce strict assignment ownership for Faculty complaint mutations inside
--    private.can_mutate_complaint(uuid): Faculty may only mutate/transition/resolve
--    complaints directly assigned to them (c.current_assignee_id = (select auth.uid())).
--    Read visibility (private.can_read_complaint) remains unchanged for departmental oversight.
-- 2. Allow trusted service_role / administrative SQL calls inside SECURITY DEFINER trigger
--    private.fn_guard_profile_self_update() where current_user resolves to function owner
--    'postgres' rather than 'service_role'.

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
            c.sensitivity_level <> 'restricted_confidential'
            AND private.has_department_role('HOD', c.department_id)
          )
          OR private.has_role('Director')
        )
    );
$$;

CREATE OR REPLACE FUNCTION private.fn_guard_profile_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (
    COALESCE(pg_catalog.current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR (select auth.uid()) IS NULL
  ) THEN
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
