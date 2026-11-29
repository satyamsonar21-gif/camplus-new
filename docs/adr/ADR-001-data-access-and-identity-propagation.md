# ADR-001: Data Access Architecture & RLS Identity Strategy

- **Decision ID:** `OD-TRD-01` (with `OD-TRD-03`, `OD-TRD-04`)
- **Status:** **APPROVED** *(Live Supabase schema/function reconciliation must still run read-only before applying additive migrations to production per TRD Sec 13)*
- **Deciders:** Principal Full-Stack Systems Architect, Application Security Engineer, Product Owner
- **Date:** 2026-11-29
- **Consulted Specifications:** `Campus_Plus_PRD_v1.0.docx`, `Campus_Plus_TRD_v1.0.docx` (Sec 1, 2, 5, 6, 12, 13, 15, 21)

---

## 1. Context & Problem Statement

Campus Plus enforces access control across five distinct roles (**Student**, **Faculty**, **HOD**, **Director**, **Institutional Management**) both on the server and at the PostgreSQL Row Level Security (RLS) layer. User-scoped queries must never leak identity across pooled database connections (`TC-10`), never silently bypass RLS via superuser/table-owner connections, and never fall back to ephemeral PGlite or in-memory databases in production (`TC-09`).

## 2. Options Evaluated

1. **Option A — Raw PostgreSQL (`pg` / `DATABASE_URL`) with Transaction-Scoped JWT Claims:**
   - Requires every query to run inside an explicit `BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = ...; ... COMMIT;` wrapper over Supavisor port 6543.
   - **Rejected Risk:** Any missing transaction block or accidental `SET` without `LOCAL` leaks User A's identity to User B on socket reuse. In addition, `DATABASE_URL` typically connects as `postgres` (table owner/`BYPASSRLS`), making accidental RLS bypass catastrophic.
2. **Option B — Supabase PostgREST (`@supabase/ssr`) with SSR JWT Propagation + `SECURITY INVOKER` RPCs:**
   - Next.js server boundaries validate the caller via `supabase.auth.getUser()` (never trusting unverified cookies alone) and forward the verified user JWT to PostgREST.
   - PostgREST natively switches to `authenticator`, starts a transaction, executes `SET LOCAL ROLE authenticated` + `request.jwt.claims`, and resets transaction state before returning the pooler connection.

## 3. Binding Decision

- **Selected Strategy:** **Option B — Supabase PostgREST (`@supabase/ssr`) + `SECURITY INVOKER` PostgreSQL RPCs**.
- **No Hybrid Path:** Raw SQL drivers (`pg`, `postgres`) and direct `DATABASE_URL` queries are strictly prohibited in all application modules.
- **Atomic Multi-Step Transactions:** Multi-table operations (e.g., complaint submission + non-guessable `tracking_ref` + idempotency + initial audit + outbox) execute inside PL/pgSQL functions declared **`SECURITY INVOKER`** with `SET search_path = ''` and fully schema-qualified names, invoked via `supabase.rpc(...)`.
- **Tamper-Resistant Audit & Outbox Side Effects:** Direct `INSERT`/`UPDATE`/`DELETE` on `complaint_audit_history`, `admin_audit_history`, and `notification_outbox` are revoked from `anon` and `authenticated`; triggers in the non-exposed `private` schema (`SECURITY DEFINER`, `SET search_path = ''`) populate audit and outbox rows atomically.
- **Strict `SUPABASE_SERVICE_ROLE_KEY` Isolation:**
  - Guarded by `import "server-only"`, runtime `typeof window !== "undefined"` check, and ESLint boundary rules.
  - Never exposed in `NEXT_PUBLIC_*` variables or user-facing complaint reads/writes.
  - Permitted exclusively for: (1) `CRON_SECRET`-authenticated SLA escalation & notification outbox workers, (2) controlled account/role sync & Auth session revocation, (3) attachment magic-byte inspection & orphan cleanup, and (4) approved retention purge jobs.
- **Production Fail-Fast (`TC-09`):** Missing/placeholder Supabase config or ephemeral URLs (`pglite://`, `memory://`, `idb://`, `file://`) fail immediately at boot/invocation.
