-- Campus Plus Migration 000100: Private Schema & Canonical Lifecycle Enum
-- Forward-only additive migration (TRD Section 5, 13; ADR-001).

CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon;
GRANT USAGE ON SCHEMA private TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_type t
    JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'complaint_status_enum'
  ) THEN
    CREATE TYPE public.complaint_status_enum AS ENUM (
      'Submitted',
      'Under review',
      'Assigned',
      'In progress',
      'Awaiting information',
      'Forwarded',
      'Escalated',
      'Resolved',
      'Closed'
    );
  END IF;
END
$$;
