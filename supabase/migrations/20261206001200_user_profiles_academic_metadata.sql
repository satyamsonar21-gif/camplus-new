-- Campus Plus Migration 001200: Optional Academic Metadata on User Profiles
-- Forward-only migration (TRD Section 13); 000100-001100 remain untouched.
--
-- Stores optional course/program and academic year submitted during account registration
-- on public.user_profiles without altering existing RLS policies or grants.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS course_program text NULL,
  ADD COLUMN IF NOT EXISTS academic_year text NULL;
