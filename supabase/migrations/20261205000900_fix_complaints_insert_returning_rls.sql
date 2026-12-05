-- Campus Plus Migration 000900: Fix INSERT ... RETURNING RLS Evaluation on public.complaints
-- Forward-only corrective migration (TRD Section 13); 000100-000800 remain untouched.
--
-- Root cause:
-- During INSERT ... RETURNING inside public.rpc_submit_complaint(), PostgreSQL evaluates
-- complaints_select_scoped on the newly inserted row. Because private.can_read_complaint(id)
-- is STABLE SECURITY DEFINER and queries FROM public.complaints, MVCC CommandId visibility
-- prevents the STABLE snapshot from seeing the uncommitted row of the outer INSERT, returning
-- false and triggering SQLSTATE 42501.
--
-- Fix:
-- Check active creator ownership directly on the outer row before falling back to
-- private.can_read_complaint(id), preserving InitPlan (select ...) evaluation for advisors.

DROP POLICY IF EXISTS "complaints_select_scoped" ON public.complaints;
CREATE POLICY "complaints_select_scoped"
  ON public.complaints FOR SELECT TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND (
      (
        creator_id = (select auth.uid())
        AND (select private.is_active_account())
      )
      OR (select private.can_read_complaint(id))
    )
  );
