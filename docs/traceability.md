# Campus Plus — Phase 1 Requirements Traceability & Deferred Scope

This traceability note maps the requirements from **Campus Plus PRD v1.0** and **TRD v1.0** against **Phase 1** deliverables and explicitly records all items intentionally deferred to later implementation phases.

---

## 1. Phase 1 Deliverables Traceability

| Requirement | Phase 1 Implementation | Verification Method |
|---|---|---|
| **Reproducible Project Baseline** (TRD Sec 2 & 3) | Next.js App Router, React 19, TypeScript with strict compilation. | `npm run build`, `npm run type-check` |
| **Strict Type Checking** (TRD Sec 3) | `tsconfig.json` with strict mode enabled (`strict: true`, `noImplicitAny: true`, etc.). | `npm run type-check` (`tsc --noEmit`) |
| **Code Quality & Linting** (TRD Sec 14) | ESLint with `eslint-config-next` (`next/core-web-vitals`). | `npm run lint` |
| **Deterministic Testing** (TRD Sec 14) | Vitest unit test suite covering foundation setup and modular exports with zero network calls. | `npm run test` |
| **Safe Configuration Template** (TRD Sec 4) | Safe `.env.example` containing placeholders only, isolating server-only keys and documenting deployment phases. | File inspection & foundation tests |
| **Modular Monolith Boundaries** (TRD Sec 2.2) | Established module directories (`src/modules/*`) mapped to TRD functional domains. | Directory structure & exports check |
| **Minimal Accessible Setup Page** (PRD FR-031, FR-038, FR-039) | Accessible semantic landing page proving Next.js App Router boots without fake features. | Next.js development/build verification |

---

## 2. Requirements Intentionally Deferred to Later Phases

All functional requirements below remain the authoritative product requirements and will be implemented in subsequent phases per the implementation sequence outlined in TRD Section 19.

### A. Authentication & Identity (Deferred to Phase 09C)
- **FR-001**: Role-specific entry and onboarding for Student, Faculty, HOD, Director, and Institutional Management.
- **FR-002**: Server-side authentication gating for protected routes.
- **FR-003**: Google OAuth integration with state validation and redirect security.
- **FR-004**: Server-controlled user profile and approved role resolution.
- **FR-005**: Controlled account provisioning and privilege assignment workflows.
- **FR-037**: Session sign-out and expiry handling.
- **BR-001, BR-003**: Server-side role authorization enforcement.

### B. Complaints Intake & Lifecycle (Deferred to Phase 09D)
- **FR-006**: Student complaint creation with structured validation.
- **FR-007**: Unique, non-guessable complaint tracking reference generation.
- **FR-008**: Association of complaints with creator and department.
- **FR-009**: Institution-approved complaint category taxonomy selection.
- **FR-010**: Complaint priority assignment per approved institutional policy.
- **FR-011**: Input length and field validation.
- **FR-015**: Complainant-only read access to personal complaints.
- **FR-020**: Lifecycle state transition engine (Submitted -> Under Review -> Assigned -> In Progress -> Resolved -> Closed).
- **FR-021**: Progress update recording.
- **FR-022**: Closed complaint immutability enforcement.
- **FR-032**: Write endpoint idempotency.
- **FR-034**: Clarification request and response threads.
- **BR-008..011, BR-017..020**: Core business rules for complaint data, priority, transitions, and immutability.

### C. Handlers, Queues & Escalations (Deferred to Phase 09D)
- **FR-016**: Authorized complaint queues for Faculty, HOD, and Director.
- **FR-017**: Assignment and reassignment workflows with actor audit.
- **FR-018**: Complaint forwarding across departments/units.
- **FR-019**: Policy-driven automated and manual escalation workflows.
- **FR-033**: Typed responsibility transition events.
- **BR-004..007, BR-016, BR-021, BR-022**: Role boundaries, attribution, SLA, and escalation thresholds.

### D. Attachments & Private Storage (Deferred to Phase 09B-3)
- **FR-012**: Enforce maximum 3 attachments per complaint, max 5 MiB each.
- **FR-013**: Enforce allowed MIME types: JPEG, PNG, and PDF only.
- **FR-014**: Private Supabase storage bucket configuration with time-limited signed download URLs.
- **BR-012..015**: Attachment constraints and authorization checks.

### E. History, Audit & Notifications (Deferred to Phase 09B-1 / 09D)
- **FR-023**: Chronological immutable action and audit history.
- **FR-027**: Multi-channel notification dispatch on lifecycle events.
- **FR-028**: Redaction of confidential internal notes from student views.
- **FR-036**: Administrative audit log inspection.
- **BR-020, BR-024**: Redaction and administrative auditability.

### F. Dashboards & Analytics (Deferred to Phase 09D / 09E)
- **FR-024**: Role-appropriate dashboards and summary metrics.
- **FR-025**: Search, filtering, and sorting within authorized scopes.
- **FR-026**: Aging, SLA, overdue, and recurring-issue indicators.
- **FR-030**: Authorized institutional reporting and exports.
- **FR-035**: Recurring-issue pattern analysis.
- **BR-023**: Scoped metric calculations.

### G. Database & Infrastructure Architecture Status
- **OD-TRD-01 ADR (Phase 09B-1)**: **COMPLETED** (`ADR-001`). Evaluated Option A (Raw PG + `SET LOCAL`) vs. Option B (PostgREST + RPC functions). Status: **CONDITIONALLY OPEN** pending live schema reconciliation.
- **TC-09 Fail-Fast Guard (Phase 09B-1)**: **COMPLETED**. Implemented `assertProductionDatabaseConfig()` in `src/shared/config/env.ts` and verified by 5 unit tests in `tests/foundation.test.ts`. Strictly prohibits ephemeral PGlite/in-memory fallback in production.
- **Database Reconciliation (Deferred to Phase 09B-2)**: Read-only comparison of existing live Supabase schema against repository migrations.
- **Row-Level Security (RLS) Verification (Deferred to Phase 09B-2)**: Implementation and integration testing of table-level RLS policies and `auth.uid()` claim propagation against staging Supabase instance.
- **TC-01..08, TC-10..12 (Deferred to Phases 09C, 09D, 09E)**: Full end-to-end acceptance test execution in staging/production-like environments.

