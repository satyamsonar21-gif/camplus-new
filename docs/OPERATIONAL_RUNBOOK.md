# Campus Plus — Production Operational Runbook (TRD Sec 13, 16, 17)

This runbook governs safe live database management, forward-only schema reconciliation, credential rotation, session revocation, background worker operations, and institutional configuration sign-off for **Campus Plus**.

---

## 1. Non-Negotiable Database Protection Rules (TRD Sec 13 & 16)

1. **NEVER execute destructive resets against live Supabase:** `supabase db reset`, `DROP SCHEMA public`, `TRUNCATE`, or re-provisioning the project are strictly prohibited.
2. **NEVER run auto-migrations inside `next build`, `next start`, SSR pages, or `/api/*` handlers.**
3. **All schema changes MUST be forward-only additive migrations** applied manually or through gated CI/CD after read-only live schema reconciliation.

---

## 2. Live Supabase Reconciliation & Forward-Only Migration Procedure

### Step A — Read-Only Live Schema Reconciliation (Before Any Migration)
Connect to the target Supabase database using read-only credentials (`psql` / Supabase SQL Editor) and inspect current state:
```sql
-- 1. Check applied migrations in Supabase history
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;

-- 2. Verify existing public tables and RLS status
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname IN ('public', 'private')
ORDER BY schemaname, tablename;

-- 3. Verify private storage bucket existence and visibility
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'complaint-attachments';
```

### Step B — Apply Forward-Only Additive Migrations in Strict Order
Only after pre-flight backup verification and reviewing any drift found in Step A, apply repository migrations from `supabase/migrations/`:
1. `20261129000100_private_schema_and_types.sql` (`private` schema + canonical enums)
2. `20261129000200_core_identity_and_reference_tables.sql` (departments, roles, profiles, policies)
3. `20261129000300_complaints_workflow_and_audit_tables.sql` (complaints, assignments, forwards, escalations, attachments, clarifications, audit, outbox, idempotency)
4. `20261129000400_security_helpers_triggers_and_immutability.sql` (RLS helpers, tracking_ref generator, closed-case immutability, anti-tampering triggers)
5. `20261129000500_rls_policies_and_private_storage.sql` (table RLS + `complaint-attachments` private bucket + deny-all Storage policy)
6. `20261129000600_seed_canonical_roles.sql` (seed exact 5 canonical PRD roles)
7. `20261129000700_atomic_workflow_rpcs.sql` (`SECURITY INVOKER` atomic workflow RPCs)

### Step C — Post-Migration Verification Checklist
- Confirm `rowsecurity = true` on every `public.*` table.
- Confirm `anon` and `authenticated` cannot `INSERT`/`UPDATE`/`DELETE` `complaint_audit_history`, `admin_audit_history`, or `notification_outbox`.
- Confirm initial **Institutional Management** bootstrap operator and baseline policy rows (`analytics_policy_configs`, `workflow_transition_policies`, `sla_policies`, `priority_policies`, `approved_identity_domains`) are seeded via `/management/reference-data` or audited SQL before opening traffic.

---

## 3. Backup, PITR & Restore Approval Checklist

| Gate | Requirement | Owner |
|---|---|---|
| **1. Pre-Deploy Snapshot** | Take an on-demand Supabase backup / verify Point-in-Time Recovery (PITR) window is healthy prior to applying migrations. | DevOps / Institutional IT |
| **2. Dual Approval for Restore** | Any restore to production requires written sign-off from **Institutional Management Owner** and **Lead Infrastructure Engineer**. | Institutional Management + IT |
| **3. Staging Rehearsal First** | Restore backup into an isolated staging branch first; verify row counts, `complaint_audit_history` checksums, and `complaint-attachments` object parity before production recovery. | Infrastructure Engineer |
| **4. Post-Restore Smoke Test** | Verify `GET /api/reference-data/active`, Student isolation (`TC-03`), and `Closed` immutability (`TC-06`). | Security / QA |

---

## 4. Credential Rotation & Emergency Session Revocation

### Rotating Runtime Secrets
Rotate secrets in Vercel Environment Variables **and** Supabase Project Settings during a coordinated rollout:
1. **`CRON_SECRET`**: Generate a new `>= 24` char cryptographically random token (`openssl rand -hex 32`). Update Vercel `CRON_SECRET` and redeploy so `vercel.json` scheduled invocations use the updated bearer secret.
2. **`APP_SECRET`**: Generate a new `>= 32` char random secret. Update Vercel `APP_SECRET` and redeploy.
3. **`SUPABASE_SERVICE_ROLE_KEY` / Anon Key**: Rotate in Supabase Dashboard under *Settings -> API*, update Vercel server-only variables (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and redeploy immediately.
4. **Google OAuth Secrets**: Rotate client secret inside Google Cloud Console and Supabase Auth Providers simultaneously.

### Emergency Account Suspension & Session Revocation
- **UI Workflow:** Sign in as `Institutional Management` -> navigate to `/management/roles` -> select target account -> click **Set suspended** (or **Set deactivated**) and confirm.
- **What Happens Atomically:**
  1. `ManageRoleGovernanceUseCase.updateStatusOrRevoke` sets `user_profiles.account_status = 'suspended'` (or `'deactivated'`).
  2. Active `user_role_assignments` rows are stamped with `revoked_at`, `revoked_by`, and `revocation_reason`.
  3. Server invokes `createServiceRoleClient().auth.admin.signOut(targetUserId)` immediately terminating active Supabase Auth sessions.
  4. RLS helper `private.is_active_account()` immediately rejects any lingering JWT until expiry.
  5. Event is permanently logged in `admin_audit_history`.

---

## 5. Scheduled Background Workers (`vercel.json`)

All three workers are triggered via Vercel Cron (`GET` with `Authorization: Bearer <CRON_SECRET>` validated via timing-safe SHA-256 comparison in `assertValidCronSecret`):

| Endpoint | Default Schedule | Purpose |
|---|---|---|
| `/api/internal/cron/escalations` | `*/15 * * * *` | Evaluates active `escalation_policies` against business hours (`institutional_business_hours`), `institutional_holidays`, and paused windows; records automatic escalations. |
| `/api/internal/cron/notifications` | `*/5 * * * *` | Dispatches pending `notification_outbox` records cleanly with retry/status tracking. |
| `/api/internal/cron/storage-cleanup` | `0 2 * * *` | Purges expired `pending_verification` attachment rows and orphaned objects in private `complaint-attachments` storage. |

---

## 6. Institutional Open Decisions Sign-Off Table (`OD-PRD-01` to `OD-PRD-12` & `OD-TRD-*`)

Zero institutional policies are hardcoded in application TypeScript. Institutional stakeholders configure and approve these decisions in PostgreSQL reference tables (editable via `/management/reference-data` and `/management/roles`):

| Open Decision | Policy / Governance Question | Database Backing Table / Module | Stakeholder Sign-Off Owner |
|---|---|---|---|
| **OD-PRD-01** | Final complaint categories & subcategories | `public.complaint_categories` (`/management/reference-data`) | Institutional Management / HODs |
| **OD-PRD-02** | Priority assignment & override authority | `public.priority_policies` (`student_selectable`, `override_role_codes`) | Institutional Management |
| **OD-PRD-03** | Exact status transition matrix & reopening rules | `public.workflow_transition_policies` | Product Owner + Authorities |
| **OD-PRD-04** | SLA durations, business hours, holidays & pause statuses | `public.sla_policies`, `institutional_business_hours`, `institutional_holidays` | Institutional Management |
| **OD-PRD-05** | Escalation thresholds, levels & target roles | `public.escalation_policies` | Director / Institutional Management |
| **OD-PRD-06** / **OD-TRD-02** | Privileged account provisioning & approval workflow | `public.role_provisioning_requests`, `public.approved_identity_domains`, `rpc_provision_user_role` (`/management/roles`) | Institutional IT / Management |
| **OD-PRD-07** | Sensitive/restricted category defaults (note: anonymous complaints explicitly excluded per PRD Sec 12) | `public.complaint_categories.is_sensitive_default`, `complaints.sensitivity_level` | Institutional Policy Owner |
| **OD-PRD-08** / **OD-TRD-07** | Notification channels, templates & preferences | `public.notification_templates`, `user_notification_preferences`, `notification_outbox` | Project Owner / IT |
| **OD-PRD-09** / **OD-TRD-09** | Retention, archival, legal hold & export rules | `public.retention_policies`, `ExportScopedAnalyticsUseCase` | Institutional Policy Owner |
| **OD-PRD-10** | Student pre-closure resolution dispute window | `public.workflow_transition_policies.dispute_window_hours` | Institutional Management |
| **OD-PRD-11** | Reporting access & minimum `k`-anonymity threshold | `public.analytics_policy_configs.min_aggregation_threshold` | Director / Institutional Management |
| **OD-PRD-12** | Production support, incident response & backup ownership | Documented in Sections 2–5 of this Runbook | Institutional IT / Project Owner |
| **OD-TRD-01 / 03 / 04 / 05** | Data access path, pooler mode, RLS, forward-only migrations | Locked in `ADR-001`; `@supabase/ssr` + PostgREST + `SECURITY INVOKER` RPCs | Architecture / DevOps |
| **OD-TRD-06** | Storage bucket, opaque keys, magic-byte verify & 60s signed URLs | Locked in `ADR-003`; `complaint-attachments` private bucket | Architecture / Security |
| **OD-TRD-08** | Database-driven SLA calendar & escalation engine | `src/modules/escalations/domain/` + `institutional_business_hours`/`holidays` | Architecture / Management |
