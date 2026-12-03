# Campus Plus — Assumptions & Decision Ledger

This ledger records all architectural, product, and institutional decisions for **Campus Plus**. Each entry identifies the decision, its source or reason, and whether product, architecture, or institutional review is required.

---

## 1. Confirmed Project Baseline (Source: PRD & TRD v1.0)

| ID | Topic | Confirmed Decision | Source / Reason | Review Required | Status |
|---|---|---|---|---|---|
| **ASM-BASE-01** | Core Architecture | Next.js App Router with TypeScript as a modular monolith. | TRD Section 2, PRD Section 7 | None (Established baseline) | Confirmed |
| **ASM-BASE-02** | Primary Roles | Five distinct role experiences: Student, Faculty, HOD, Director, Institutional Management. | PRD Section 5 & 7, TRD Section 7 | Product / Institutional (for exact permission matrix) | Confirmed |
| **ASM-BASE-03** | Attachment Policy | Maximum 3 files per complaint, max 5 MiB (5,242,880 bytes) each. Allowed types: JPEG, PNG, PDF only. Stored in private Supabase storage. | PRD Section 7 (BR-012..015), TRD Section 9 | Architecture (storage bucket naming & TTL) | Confirmed |
| **ASM-BASE-04** | Closed Complaint Immutability | A closed complaint record is strictly immutable. Recurrence after closure is recorded as a new linked complaint. | PRD Section 7 (BR-018, BR-019), TRD Section 5.3 | Product / Architecture | Confirmed |
| **ASM-BASE-05** | Production Database Protection | The existing live Supabase PostgreSQL project must be preserved. No blind resets, re-creations, or uncontrolled DDL migrations are permitted. | TRD Section 1, 5, 13 | Architecture / DevOps | Confirmed |
| **ASM-BASE-06** | Identity Context Enforcement | User-scoped database operations must execute with verified identity context. Raw connection pool reuse must never leak claims across transactions. | TRD Section 1, 6 | Architecture | Confirmed |
| **ASM-BASE-07** | Scope of Phase 1 | Foundation setup only: tooling, linting, type-checking, minimal accessible landing/verification page, safe environment template, and modular structure. | User Request / Phase 1 Boundary | Product / Architecture | Confirmed |
| **ASM-BASE-08** | Production Fail-Fast & TC-09 Enforcement | Production must fail fast when required database configuration is missing or contains placeholder values. Ephemeral PGlite/in-memory database fallback is strictly prohibited in production. | TRD Section 1, 12, 16 & TC-09 | Architecture / Security | Confirmed (Implemented in `env.ts` & verified by tests) |

---

## 2. Open Technical Decisions (Source: TRD Section 21)

| ID | Question / Decision | Proposed Direction / Options | Reason / Impact | Owner / Review Required | Status |
|---|---|---|---|---|---|
| **OD-TRD-01** | Data Access Architecture | **Recommended Direction**: Option B (Supabase PostgREST for user-scoped operations with PostgreSQL RPC functions for atomic multi-table operations). Evaluated against Option A (Raw PostgreSQL with transaction-scoped JWT claims). | Comprehensive evaluation completed in `ADR-001`. Raw PG introduces high risk of connection pool claim leakage on port 6543 and table-owner RLS bypass unless `FORCE RLS` is applied. PostgREST natively propagates JWTs and isolates transactions. Multi-table write atomicity is achieved via `SECURITY INVOKER` stored functions (`rpc`). Decision is conditionally open pending live schema reconciliation. | Architecture Review (Backend Architect) | **CONDITIONALLY OPEN** (ADR-001 Completed; Awaiting Live Schema Reconciliation in Phase 09B-2) |
| **OD-TRD-02** | Canonical Source of Role & Department | Determine exact schema and authoritative store for profile, department association, and privileged role grants. | Client-side claims are untrusted. Role onboarding must be server-controlled and audited. | Product & Institutional Admin Review | **OPEN** (Deferred to Phase 09C) |
| **OD-TRD-03** | Production Connection / Pooler Mode | Determine exact connection string format (Transaction vs. Session pooler on port 6543/5432) for Vercel serverless deployment. | Port 6543 (transaction mode) is required for serverless scalability. Port 5432 session mode risks connection exhaustion. | DevOps & Architecture Review | **OPEN** (Deferred to Phase 09B-2) |
| **OD-TRD-04** | RLS Policy Matrix & FORCE RLS | Formulate exact table-by-table RLS policies and whether `FORCE ROW LEVEL SECURITY` is applied to table owners. | Ensures zero bypass even by privileged database roles where restricted. Detailed policy matrix specified in `ADR-001`. | Architecture & Security Review | **OPEN** (Deferred to Phase 09B-2) |
| **OD-TRD-05** | Canonical Migration Tracking | Determine reconciliation mechanism between repository migration files, custom migration ledger, and Supabase platform history. | TRD states mismatch does not authorize replay. A forward-only additive migration strategy is required. | Architecture & DevOps Review | **OPEN** (Deferred to Phase 09B-2) |
| **OD-TRD-06** | Storage Bucket Conventions & Signed URL TTL | Finalize private bucket naming (e.g., `complaint-attachments`), path hashing structure, and signed URL expiration duration. | Prevents object URL guessing and unauthorized access. | Architecture & Security Review | **OPEN** (Deferred to Phase 09B-3) |
| **OD-TRD-07** | Notification Provider & Durable Delivery | Select notification delivery provider (Email/In-App) and transactional outbox strategy. | Notifications must survive request failure without being authoritative complaint record. | Architecture Review | **OPEN** (Deferred to Later Phase) |
| **OD-TRD-08** | SLA Calendar & Escalation Engine | Structure of institutional working-hours calendar, holiday schedule, and background escalation checks. | Escalation thresholds must not be hardcoded in application logic. | Institutional & Architecture Review | **OPEN** (Deferred to Later Phase) |
| **OD-TRD-09** | Audit Retention, Privacy & Backup Objectives | Define RPO, RTO, legal hold, data retention, and export requirements. | Required for compliance and operational governance. | Institutional Governance Review | **OPEN** (Deferred to Phase 09E) |

---

## 3. Open Product & Institutional Policy Decisions (Source: PRD Section 18)

| ID | Decision Item | Context | Impacted Stakeholder | Status |
|---|---|---|---|---|
| **OD-PRD-01** | Final complaint categories & subcategories | Needs formal institutional taxonomy for campus grievances. | Institutional Management / HODs | **OPEN** |
| **OD-PRD-02** | Authority to set or override complaint priority | Can students self-select priority or does system/handler assign it? | Institutional Management | **OPEN** |
| **OD-PRD-03** | Exact state transition matrix & reopening rules | Permitted lifecycle transitions and whether closed complaints can be reopened. | Product Owner + Authorities | **OPEN** |
| **OD-PRD-04** | SLA durations, business hours, and pause rules | Resolution targets per category/priority; clock pause on "Awaiting Information". | Institutional Management | **OPEN** |
| **OD-PRD-05** | Escalation thresholds, levels, and recipients | Auto-escalation trigger conditions and recipient hierarchy. | Director / Institutional Management | **OPEN** |
| **OD-PRD-06** | Provisioning/approval authority for privileged roles | Process to approve Faculty, HOD, Director, and Management accounts. | Institutional IT / Management | **OPEN** |
| **OD-PRD-07** | Confidential, sensitive, and anonymous complaint policies | Handling of sensitive allegations and whistleblower safeguards. | Institutional Policy Owner | **OPEN** |
| **OD-PRD-08** | Notification channels, templates, and user preferences | In-app vs. email notifications and student communication policies. | Project Owner / IT | **OPEN** |
| **OD-PRD-09** | Retention, archival, deletion, and export policies | Legal retention period for resolved student complaints. | Institutional Policy Owner | **OPEN** |
| **OD-PRD-10** | Student reopening request eligibility and time window | Permitted time window for students to dispute a resolution. | Institutional Management | **OPEN** |
| **OD-PRD-11** | Reporting access & minimum aggregation thresholds | Anonymization threshold (k-anonymity) to prevent inferring identity in analytics. | Director / Institutional Management | **OPEN** |
| **OD-PRD-12** | Production support, incident response, and backup ownership | Institutional IT roles for database maintenance and incident response. | Institutional IT / Project Owner | **OPEN** |

---

## 4. Engineering Assumptions & Required Evidence

| ID | Decision | Reason | Review Required | Status |
|---|---|---|---|---|
| **ASM-ENG-01** | Package Manager: npm | Standard Node.js package manager with deterministic `package-lock.json`. Compatible with Node v24 runtime. | Architecture | Confirmed |
| **ASM-ENG-02** | Database SDKs Scope | Supabase SDKs and DB connectivity are deferred until Phase 09B-2 following live database reconciliation. | Architecture | Confirmed |
| **ASM-ENG-03** | No PGlite in Production | Repository does not contain PGlite. PGlite must never be used as a production persistence fallback; production config strictly enforces fail-fast. | Architecture | Confirmed |
| **ASM-ENG-04** | Minimal Accessible Landing Page | The initial route (`/`) serves as a verifiable setup status view confirming application boots cleanly, without simulating mock auth or false database status. | Product | Confirmed |
| **ASM-ENG-05** | Evidence Required for Final OD-TRD-01 Closure | 1. Read-only dump of existing live database schema.<br>2. Live definition of `auth.uid()` function.<br>3. Verification of `FORCE ROW LEVEL SECURITY` on existing tables.<br>4. Verification of stored procedures for atomic workflows. | Architecture / DevOps | Open |

## 5. Supabase Auth and Protected Routes

| ID | Decision | Reason | Review Required |
|---|---|---|---|
| **A-01** | Add a cryptographically random, short-lived app-state nonce to the Google OAuth callback and require an exact match with an HttpOnly, SameSite=Lax cookie; continue using Supabase PKCE for the authorization-code exchange. | PRD FR-003 and TRD Section 10 require callback state validation and secure session handling. | No; security implementation detail |
| **A-02** | Treat the `campus-plus new` Supabase project shown in the user's screenshot as the intended hosted target. | The Supabase connector lists other projects and rejects the screenshot's displayed reference, so the hosted target cannot be queried from this connector session. | Yes; verify connector/project access before hosted configuration |
| **A-03** | Do not apply the repository migrations to the hosted project in this task. | The TRD requires read-only schema and migration-history reconciliation first; the screenshot's “No migrations” status alone does not establish the live schema. | Yes; architecture/database review before any hosted DDL |
| **A-04** | The GitHub repository shown by the Supabase dashboard (`satyamsonar21-gif/campus-new`) is assumed to be the intended deployment source, but this workspace's Git `origin` is `satyamsonar21-gif/camplus-new`. | The repository names differ; deployment linkage cannot be claimed until the intended source repository is verified. | Yes; verify with the project owner |
