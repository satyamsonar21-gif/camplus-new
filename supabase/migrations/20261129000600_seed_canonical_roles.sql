-- Campus Plus Migration 000600: Minimal Canonical Reference Seed (5 Roles Only)
-- Zero hardcoded SLA durations, business hours, holidays, escalation thresholds, categories, or k-anonymity values.

INSERT INTO public.roles (code, display_name, description)
VALUES
  ('Student', 'Student', 'Authenticated student complainant able to raise and track personal complaints.'),
  ('Faculty', 'Faculty', 'Authorized handler able to process assigned and permitted departmental complaints.'),
  ('HOD', 'Head of Department', 'Departmental supervisor able to triage, assign, forward, escalate, and monitor department workload.'),
  ('Director', 'Director', 'Institution-level authority overseeing escalations, cross-department interventions, and analytics.'),
  ('Institutional Management', 'Institutional Management', 'Governance administrator managing reference data, controlled role provisioning, and institutional reporting.')
ON CONFLICT (code) DO UPDATE
SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description;
