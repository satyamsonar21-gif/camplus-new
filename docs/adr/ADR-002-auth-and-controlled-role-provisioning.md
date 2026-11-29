# ADR-002: Authentication & Controlled Role Provisioning

- **Decision ID:** `OD-TRD-02` (with `OD-PRD-06`)
- **Status:** **APPROVED**
- **Deciders:** Principal Full-Stack Systems Architect, Application Security Engineer, Product Owner
- **Date:** 2026-11-29
- **Consulted Specifications:** `Campus_Plus_PRD_v1.0.docx` (FR-001..005, FR-037, BR-001..003), `Campus_Plus_TRD_v1.0.docx` (Sec 7, 10, 18, 21)

---

## 1. Context & Problem Statement

Campus Plus supports five primary role experiences (**Student**, **Faculty**, **HOD**, **Director**, **Institutional Management**). Supabase Auth handles identity verification (including Google OAuth with validated `state` and exact redirect allowlists), while application authorization requires server-controlled role and department membership with zero self-service privilege elevation.

## 2. Binding Decision

1. **Authoritative Store Separation:**
   - `auth.users` stores authentication credentials and OAuth provider identities only.
   - `public.user_profiles` (`id` FK → `auth.users.id`, `account_status`, `primary_department_id`) and `public.user_role_assignments` + `public.roles` are the **single source of truth** for active status, role, and department membership.
   - **`auth.users.raw_user_meta_data` (`user_metadata`) MUST NEVER be used for authorization**, as users can mutate it directly.
   - JWT `app_metadata` is treated only as optional non-authoritative metadata; server and RLS policies evaluate live DB membership so revocations and suspensions take effect immediately without stale JWT windows.
2. **Server-Side Identity Resolution (`identity` module):**
   - Requests validate sessions via `supabase.auth.getUser()` (server Auth verification; never `getSession()` alone) and resolve `VerifiedIdentityContext` from `user_profiles` + `user_role_assignments`.
   - Proxy session refresh (`@supabase/ssr`) applies `Cache-Control: private, no-cache, no-store, must-revalidate, max-age=0` headers when cookies are refreshed.
3. **Zero Self-Service Privilege Elevation:**
   - First sign-in triggers idempotent profile creation. Auto-activation as `Student` occurs **only** if the verified email matches DB-configured `approved_identity_domains` (or pre-approved roster); otherwise the account remains `pending_approval` with zero roles (`403` on protected routes).
   - `Faculty`, `HOD`, `Director`, and `Institutional Management` roles can **only** be granted via pre-approved `role_provisioning_requests` or explicit `Institutional Management` server-side approval.
   - Client-supplied `role`, `department_id`, or `account_status` fields on signup/profile updates are rejected.
   - **Anti-Self-Elevation:** Both Application logic and DB constraints/triggers enforce `target_user_id <> granted_by` for privileged grants/approvals.
4. **Account Suspension & Revocation:**
   - Suspending/deactivating an account or revoking a role immediately blocks RLS (`private.is_active_account()`), logs to `admin_audit_history`, and invokes `service_role` `auth.admin.signOut(userId)` to terminate active sessions.
