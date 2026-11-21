# ADR-001: Evaluation of Database Access Architecture and RLS Identity Context Propagation

- **Decision ID**: `OD-TRD-01`
- **Status**: **CONDITIONALLY OPEN (Recommended Direction Formulated; Pending Live Schema Reconciliation)**
- **Deciders**: Backend Architect, Security Engineer, Product Lead
- **Date**: 2026-11-21
- **Phase**: TRD Phase 09B-1 (Database Access & Authorization Architecture Review)
- **Consulted Specifications**:
  - `Campus_Plus_PRD_v1.0.docx` (Sections 5, 6, 7, 10, 11, 15, 16)
  - `Campus_Plus_TRD_v1.0.docx` (Sections 1, 2, 6, 12, 13, 15, 21)
  - Supabase Official Architecture Documentation (Auth, PostgREST, Connection Pooling, RLS)

---

## 1. Context and Problem Statement

**Campus Plus** is a centralized, role-based grievance resolution system supporting five distinct role experiences: **Student**, **Faculty**, **HOD**, **Director**, and **Institutional Management**. Access control must be enforced server-side and at the database layer using PostgreSQL Row Level Security (RLS). UI-only hiding or client-supplied role claims are strictly untrusted (`PRD BR-001..003`, `TRD Section 1`).

The live Supabase database already exists as provisioned persistent production infrastructure and must be preserved (`TRD Section 1 & 13`). Mismatches between repository code and live database state do not authorize blind destructive replays or reprovisioning.

When users authenticate via Supabase Auth (e.g., Google OAuth or email), Supabase issues a cryptographically signed JSON Web Token (JWT). The database must evaluate Row Level Security policies using helper functions like `auth.uid()` (the complainant's/handler's UUID) and `auth.role()` (`'authenticated'`).

However, **a standard direct database connection does not automatically inherit or propagate the incoming HTTP request's verified Supabase JWT**. The application architecture must define how verified identity is bridged to the database without introducing:
1. Cross-request or cross-user connection pool contamination.
2. Silent bypass of Row Level Security due to superuser/table-owner privileges.
3. Silent ephemeral in-memory database fallbacks (PGlite) in production.
4. Loss of ACID transactionality during multi-table complaint lifecycle operations.

This ADR addresses **OD-TRD-01** by comparing **Option A (Raw PostgreSQL with transaction-scoped JWT claims)** versus **Option B (Supabase PostgREST for user-scoped operations)**, evaluating RLS assumptions, reviewing connection pooling constraints, verifying code against official documentation, and detailing the exact evidence required before final binding closure.

---

## 2. Technical Trace: How Identity Flows to Database Access Controls

### 2.1 The Supabase Identity Context Model
In Supabase PostgreSQL, Row Level Security policies rely on Grand Unified Configuration (GUC) parameters set in the session/transaction:
- `request.jwt.claims`: A serialized JSON string containing all verified token claims (e.g. `{"sub": "user-uuid", "role": "authenticated", "email": "...", "app_metadata": {...}}`).
- `request.jwt.claim.sub`: The specific subject UUID claim.
- `request.jwt.claim.role`: The role claim (`authenticated` or `anon`).

PostgreSQL helper functions in the `auth` schema inspect these GUCs:
```sql
-- Standard Supabase auth.uid() definition:
create or replace function auth.uid() returns uuid as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$ language sql stable;

-- Newer Supabase auth.uid() definition (JSON extraction):
create or replace function auth.uid() returns uuid as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), ''))::jsonb ->> 'sub'
    ),
    ''
  )::uuid;
$$ language sql stable;
```

---

### 2.2 Trace under Option A: Raw PostgreSQL Direct Connection
1. **Client Request**: Browser sends request with session cookies to Next.js server.
2. **Server Verification**: Next.js server validates the session token via Supabase Auth server SDK.
3. **Database Connection**: Next.js connects via PostgreSQL wire protocol to Supavisor/PgBouncer pooler (`DATABASE_URL`, port 6543).
4. **Transaction Initialization**: The application client MUST explicitly start a transaction:
   ```sql
   BEGIN;
   SET LOCAL ROLE authenticated;
   SET LOCAL request.jwt.claims = '{"sub":"usr_123","role":"authenticated",...}';
   SET LOCAL request.jwt.claim.sub = 'usr_123';
   SET LOCAL request.jwt.claim.role = 'authenticated';
   ```
5. **Execution**: The query is executed. PostgreSQL RLS evaluates policies against the transaction-local role and claims.
6. **Finalization**: `COMMIT;` or `ROLLBACK;`. The `SET LOCAL` variables are discarded, reverting connection state before returning the connection to the pool.

---

### 2.3 Trace under Option B: Supabase PostgREST
1. **Client Request**: Browser sends request to Next.js server actions or route handlers.
2. **Server Verification**: The `@supabase/ssr` client extracts the verified session token.
3. **PostgREST Call**: Client calls PostgREST REST API (`https://<project-ref>.supabase.co/rest/v1/...`) with `Authorization: Bearer <user_jwt>`.
4. **PostgREST Dispatch**: PostgREST receives the verified token, switches to the `authenticator` role, starts a transaction, executes `SET LOCAL ROLE authenticated`, injects `request.jwt.claims`, and runs the query within that isolated transaction.
5. **Connection Reset**: PostgREST automatically commits/aborts and issues a connection reset (`DISCARD ALL` or transaction-safe reset) before returning the socket to its internal pool.

---

## 3. Detailed Review of Architectural Options

### 3.1 Option A: Raw PostgreSQL with Transaction-Scoped JWT Context

#### Architectural Advantages:
- **ACID Multi-Table Transactions**: Native support for complex, atomic multi-table operations (e.g. creating a complaint, generating an unambiguous tracking reference, logging an immutable audit event, and linking attachment records in a single `BEGIN...COMMIT` block).
- **Expressive Querying**: Direct SQL querying without REST projection restrictions.

#### Critical Security & Architectural Risks:
1. **Connection Pool Contamination (P0 Risk)**:
   - Next.js on Vercel runs in serverless execution environments. Serverless functions cannot maintain long-lived stateful sessions and must connect through Supabase's transaction pooler (Supavisor, port 6543).
   - In transaction pooling mode, a single physical database connection is shared among many concurrent requests.
   - If an engineer accidentally executes `SET request.jwt.claim.sub = ...` (without `LOCAL`), or if a query runs outside an explicit transaction block, the setting **persists on the physical socket**.
   - The pooler then hands that socket to a subsequent request from **User B**, who would inadvertently execute queries with **User A's permissions**.
2. **Table-Owner RLS Bypass (P0 Risk)**:
   - Standard Supabase `DATABASE_URL` connects as user `postgres`.
   - In PostgreSQL, superusers and table owners **bypass Row Level Security by default**.
   - If `SET LOCAL ROLE authenticated` is omitted or fails, queries run with superuser privileges, completely disabling tenant isolation unless `ALTER TABLE ... FORCE ROW LEVEL SECURITY` has been explicitly executed on every single table.
3. **Claim Format Divergence (P1 Risk)**:
   - Setting `request.jwt.claim.sub` manually creates tight coupling to Supabase's internal GUC naming. If Supabase upgrades its internal `auth.uid()` function to parse only `request.jwt.claims::jsonb ->> 'sub'`, raw PG queries with older GUC formats silently evaluate `auth.uid()` as `NULL`.
4. **Implementation Fragility (P1 Risk)**:
   - Every single repository method must wrap queries in a custom transaction abstraction. A single forgotten wrapper results in severe authorization leakage or query failures.

---

### 3.2 Option B: Supabase PostgREST for User-Scoped Operations

#### Architectural Advantages:
- **Native Security Boundary**: PostgREST is the officially supported, battle-tested gateway for Supabase RLS. It eliminates all manual GUC string injection and custom role-switching code.
- **Zero Pool Leakage**: Token extraction, transaction isolation, and connection resets are managed natively by the PostgREST server. No possibility of application-level connection pool contamination.
- **Type Generation**: Enables end-to-end type safety directly from database schema definitions via `supabase gen types typescript`.
- **Least Privilege**: Queries execute strictly under role `authenticated` or `anon`, preventing accidental superuser privilege escalation.

#### Architectural Constraints & Mitigations:
1. **Multi-Table Write Transactions**:
   - Standard PostgREST REST calls operate per table. Chained REST calls from the client or server are not atomic.
   - *Mitigation*: Multi-table atomic operations (e.g., Complaint Submission + Tracking Reference Generation + Action Audit Log per `PRD FR-006, FR-007, FR-023`) must be encapsulated inside **PostgreSQL stored functions (`rpc()`)** configured with `SECURITY INVOKER`.
   - The application invokes `supabase.rpc('submit_complaint', {...})`, executing the entire multi-table sequence inside a single ACID database transaction while preserving the caller's `auth.uid()`.
2. **Complex Queries / Aggregations**:
   - Scoped dashboard summaries (`PRD FR-024`) can be implemented via secure database views (`SECURITY INVOKER`) or stored procedures.

---

## 4. Review of RLS Assumptions & Policies

A comprehensive review of the PRD and TRD identifies the following mandatory RLS rules:

| Entity | Primary Actor | RLS USING Condition | RLS WITH CHECK Condition | Security Caveats |
|---|---|---|---|---|
| `complaints` | Student | `auth.uid() = creator_id` | `auth.uid() = creator_id` | Must ensure `auth.uid() IS NOT NULL`. Reject updates when `status = 'closed'`. |
| `complaints` | Faculty | `assigned_to = auth.uid() OR department_id = (SELECT department_id FROM profiles WHERE id = auth.uid())` | Permitted status & internal update allowlist | Must verify server-side department scoping. |
| `complaints` | HOD | `department_id = (SELECT department_id FROM profiles WHERE id = auth.uid())` | Department-scoped transitions | Cross-department mutation strictly forbidden. |
| `complaints` | Director | Authorized institution-wide policy condition | Escalation review & authorized intervention | High-privilege access must be logged in audit table. |
| `complaint_attachments` | All Roles | Access permitted only if user has read permission on parent complaint | Max 3 files per complaint; metadata only | Signed URLs generated via private storage API; no public URLs. |
| `complaint_action_history`| All Roles | Permitted read scope based on parent complaint & `is_internal` flag | Append-only; `UPDATE` and `DELETE` strictly forbidden | Student cannot read records where `is_internal = TRUE` (`PRD FR-028, TRD TC-08`). |

### Critical RLS Invariants:
1. **`FORCE ROW LEVEL SECURITY`**: All tables must have `ALTER TABLE <table_name> FORCE ROW LEVEL SECURITY` to prevent accidental bypass by table owners or background services.
2. **Null Safety**: All policies checking `auth.uid() = field` must explicitly assert `auth.uid() IS NOT NULL` to avoid edge-case evaluation errors.
3. **Internal Note Redaction**: Student-facing queries must enforce `is_internal = FALSE` at both the RLS level and the API response DTO projection (`PRD BR-020, TRD TC-08`).

---

## 5. Review of Connection Pooling (PgBouncer / Supavisor)

- **Port 5432 (Session Mode)**:
  - Binds client connections to physical database processes.
  - **Unsuitable for Next.js on Vercel**: Serverless invocations scale rapidly, quickly exceeding PostgreSQL's maximum connection limit (`max_connections`) and triggering connection exhaustion.
- **Port 6543 (Transaction Mode)**:
  - Uses Supavisor/PgBouncer to pool connections at the transaction level.
  - Mandatory if connecting via raw PostgreSQL from serverless functions.
  - **Constraint**: Session-level features (prepared statements, session variables, temporary tables) are unsupported. Any GUC parameter set without `LOCAL` causes connection state bleeding across transactions.
  - Therefore, if Option A were ever used, every query without exception would require strict `BEGIN; SET LOCAL ... COMMIT;` scoping.

---

## 6. Review of PGlite and Fail-Fast Enforcement

- **TRD Grounding**:
  - `TRD Section 1`: "Production must fail fast when required infrastructure configuration is missing; no silent ephemeral database fallback."
  - `TRD Section 12`: "Do not use ephemeral PGlite as a production persistence fallback."
  - `TRD Section 15 (TC-09)`: "Production missing DATABASE_URL fails fast; no PGlite fallback."
- **Current Repository State**:
  - Neither `pglite` nor `@electric-sql/pglite` is present in `package.json` or installed dependencies.
  - Foundation unit tests (`tests/foundation.test.ts`) are 100% deterministic and execute pure in-memory TypeScript assertions without network calls.
- **Fail-Fast Guard Implementation**:
  - Implemented `assertProductionDatabaseConfig()` in `src/shared/config/env.ts`.
  - When `NEXT_PUBLIC_APP_ENV === 'production'` or `NODE_ENV === 'production'`:
    - Rejects missing database configuration immediately with a sanitized error.
    - Explicitly detects and rejects any ephemeral/in-memory URL protocols (`memory://`, `pglite://`, `idb://`, `sqlite://`).
    - Validates presence without disclosing credentials in error logs.
  - Fully verified by deterministic unit tests matching `TC-09`.

---

## 7. Comparative Assessment Matrix

| Dimension | Option A: Raw PostgreSQL with `SET LOCAL` | Option B: Supabase PostgREST + RPC Functions |
|---|---|---|
| **Identity Propagation Safety** | High Risk: manual GUC string injection; risk of connection pool contamination if `LOCAL` is omitted. | **Zero Risk**: Native JWT handling by PostgREST gateway; automatic role switching. |
| **RLS Policy Compatibility** | Requires `SET LOCAL ROLE authenticated` and `FORCE RLS` on every table to prevent superuser bypass. | **Native**: Automatically executes as `authenticated` or `anon` role; full RLS enforcement. |
| **ACID Transaction Support** | Native `BEGIN...COMMIT` across arbitrary queries. | Handled cleanly via `SECURITY INVOKER` PostgreSQL stored functions (`rpc`). |
| **Connection Pooling (Port 6543)** | Requires pooler-aware client (`?pgbouncer=true`, disable prepared statements); sensitive to connection reuse. | **Native**: PostgREST manages internal pooler connections directly. |
| **Developer Ergonomics & Safety** | Fragile: developers must manually maintain transaction wrappers for every query. | **High**: Standard client SDK calls with autogenerated TypeScript database contracts. |
| **Auditability & Traceability** | Custom logging required for all operations. | Fully auditable via standard PostgreSQL audit triggers. |

---

## 8. Decision Outcome and Status

### Recommendation:
The architectural analysis strongly demonstrates that **Option B (Supabase PostgREST for user-scoped operations, supplemented by PostgreSQL RPC functions for atomic multi-table transactions)** is the superior, secure, and idiomatic architecture for Campus Plus on Next.js App Router and Supabase.

### Formal Status: **CONDITIONALLY OPEN**
In strict compliance with the project instructions ("Verify technical claims against the installed code and relevant official documentation. If the evidence is insufficient, leave the decision open and list exactly what is needed; do not guess"), **this decision is officially classified as CONDITIONALLY OPEN** pending read-only reconciliation of the existing live Supabase database.

### Exact Evidence Required for Final Closure in Phase 09B-2:
1. **Live Schema Inspection (Read-Only)**:
   - Perform a read-only schema dump (`pg_dump --schema-only` or Supabase CLI inspect) of the live production database.
   - Identify existing tables, columns, constraints, and foreign key relationships.
2. **Live RLS Policy & Function Audit**:
   - Inspect existing RLS policies on the live database.
   - Inspect the live database definition of `auth.uid()` to verify whether it reads `request.jwt.claim.sub` or `request.jwt.claims::jsonb ->> 'sub'`.
   - Verify whether `FORCE ROW LEVEL SECURITY` is currently enabled on live tables.
3. **Audit of Existing Stored Procedures**:
   - Check if the live database already contains stored procedures / RPC functions for complaint submission, assignment transitions, or audit logging.
   - If not present, confirm that additive migration permissions exist to deploy `SECURITY INVOKER` functions for atomic write operations.
4. **Integration Test Verification**:
   - Execute test scripts against a representative Supabase staging instance to verify that PostgREST properly propagates `auth.uid()` and isolates user scopes under concurrent load.
