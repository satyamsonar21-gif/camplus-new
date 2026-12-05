-- Campus Plus Migration 000800: Forward-Only Hardening of Authenticated Table ACLs & Supabase Advisor Cleanups
-- Never alters already-applied 000100-000700 migrations (TRD Section 13).
-- 100% idempotent and non-destructive.

-- =============================================================================
-- 1. Least-Privilege Table & Sequence ACLs for authenticated (Overrides Supabase Default Privileges)
-- =============================================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- Read-only tables for authenticated clients (audit logs & canonical roles)
GRANT SELECT ON TABLE
  public.roles,
  public.complaint_audit_history,
  public.admin_audit_history
TO authenticated;

-- Append-only attachment intents (verification updates strictly via server-side service_role)
GRANT SELECT, INSERT ON TABLE
  public.complaint_forwards,
  public.complaint_attachments,
  public.complaint_clarifications,
  public.idempotency_keys
TO authenticated;

GRANT USAGE ON SEQUENCE public.idempotency_keys_id_seq TO authenticated;

-- Recipient notification inbox (mark read_at only via trigger + RLS)
GRANT SELECT, UPDATE ON TABLE
  public.notification_outbox
TO authenticated;

-- Governance-managed taxonomy & policy tables (zero DELETE / TRUNCATE)
GRANT SELECT, INSERT, UPDATE ON TABLE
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

-- Identity & workflow tables guarded by ENABLE + FORCE RLS & immutability triggers (zero DELETE / TRUNCATE)
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.user_profiles,
  public.user_role_assignments,
  public.role_provisioning_requests,
  public.complaints,
  public.complaint_assignments,
  public.complaint_escalations,
  public.user_notification_preferences
TO authenticated;

-- =============================================================================
-- 2. Eliminate Multiple Permissive SELECT Policies on public.role_provisioning_requests
--    (Clears Supabase Performance Advisor lint 0006_multiple_permissive_policies)
-- =============================================================================

DROP POLICY IF EXISTS "role_provisioning_admin_write" ON public.role_provisioning_requests;

DROP POLICY IF EXISTS "role_provisioning_admin_insert" ON public.role_provisioning_requests;
CREATE POLICY "role_provisioning_admin_insert"
  ON public.role_provisioning_requests FOR INSERT TO authenticated
  WITH CHECK (
    (select private.has_role('Institutional Management'))
    AND (target_user_id IS NULL OR target_user_id <> (select auth.uid()))
  );

DROP POLICY IF EXISTS "role_provisioning_admin_update" ON public.role_provisioning_requests;
CREATE POLICY "role_provisioning_admin_update"
  ON public.role_provisioning_requests FOR UPDATE TO authenticated
  USING ((select private.has_role('Institutional Management')))
  WITH CHECK (
    (select private.has_role('Institutional Management'))
    AND (target_user_id IS NULL OR target_user_id <> (select auth.uid()))
  );

-- =============================================================================
-- 3. Restrict Supabase-Managed public.rls_auto_enable() Event Trigger Helper When Present
--    (Clears Supabase Security Advisor lints 0028 & 0029 portably across local/CI/cloud DBs)
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n
      ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'rls_auto_enable'
      AND pg_catalog.pg_get_function_identity_arguments(p.oid) = ''
  ) THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated';
  END IF;
END
$$;
