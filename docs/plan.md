# Campus Plus — Phase 1 Implementation Plan

## 1. Objective & Scope
The objective of Phase 1 is to prepare a clean, reproducible project foundation for **Campus Plus** (Campus Complaint and Grievance Resolution System). This phase establishes the development environment, tooling, type safety, quality gates, configuration template, and modular directory boundaries without implementing product features, database migrations, or live integrations.

Per the explicit constraints:
- **Phase 1 Only**: Do not build the Campus Plus application, dashboards, workflows, authentication flows, or database schemas in this run.
- **Data-Model Changes**: **None**. No tables, enums, triggers, or database structures will be created or altered in this phase.
- **API Changes**: **None**. No application or REST/RPC endpoints are implemented in this phase.
- **Migration Approach**: **No database migration will be performed in this phase**. Per the TRD, the live Supabase PostgreSQL database is persistent production infrastructure that must be preserved and reconciled before any future migration.

---

## 2. Workspace & Baseline Assessment
- **Repository State**: Fresh repository workspace (`D:\Deparment Project\department project`) initialized on Git branch `feat/environment-foundation`.
- **Untracked User Files**: Existing source documents (`Campus Complaint t and Grievance Resolution System.pdf`, `Campus_Plus_PRD_v1.0.docx`, `Campus_Plus_TRD_v1.0.docx`) are preserved untouched.
- **Technology Baseline** (grounded in TRD Section 2 & 3):
  - Framework: Next.js (App Router)
  - Language: TypeScript with strict compiler settings
  - Styling: Standard responsive CSS
  - Testing: Vitest for deterministic foundation tests (pure TypeScript unit testing, zero network calls)
  - Linter: ESLint with Next.js core web vitals configuration
  - Package Manager: npm with generated `package-lock.json`

---

## 3. Files to Create in Phase 1

1. **`package.json` & `package-lock.json`**:
   - Package manifest declaring name (`campus-plus`), version (`0.1.0`), private repository, scripts (`dev`, `build`, `start`, `lint`, `type-check`, `test`), runtime dependencies (`next`, `react`, `react-dom`), and development dependencies (`typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `eslint`, `eslint-config-next`, `vitest`).
   - Every dependency is justified and documented; no premature or speculative SDKs (e.g., Supabase SDKs, PGlite, or charting libraries) are added in Phase 1 per grounding rules.

2. **`tsconfig.json`**:
   - Strict TypeScript configuration (`strict: true`, `noImplicitAny: true`, `strictNullChecks: true`, `target: ES2022`, module resolution, and path alias `@/*` mapped to `./src/*`).

3. **`next.config.mjs` / `next.config.ts`**:
   - Minimal Next.js configuration adhering to App Router baseline.

4. **`eslint.config.mjs` or `.eslintrc.json`**:
   - Standard ESLint configuration extending `next/core-web-vitals`.

5. **`vitest.config.ts`**:
   - Test runner configuration targeting node/jsdom environment for deterministic unit tests.

6. **`.gitignore`**:
   - Excludes `node_modules`, `.next`, `out`, build artifacts, `.env`, `.env.local`, `.env.*.local`, test coverage, and OS generated files. Protects untracked source docx/pdf files.

7. **`.env.example`**:
   - Safe template containing placeholders only for TRD-specified environment variables.
   - Categorizes variables by operational scope (public browser-safe vs. server-only) and documents the future phase requiring each variable. Real secrets are never placed in `.env.example`.

8. **`src/` Directory Structure**:
   - Following TRD Section 2.2 modular boundaries:
     - `src/app/`: Next.js App Router root layout, global styles, and minimal accessible setup verification page.
     - `src/modules/identity/`: Foundation boundary for Auth & Identity.
     - `src/modules/complaints/`: Foundation boundary for Complaints lifecycle.
     - `src/modules/assignments/`: Foundation boundary for Handler assignments.
     - `src/modules/escalations/`: Foundation boundary for Policy-driven escalations.
     - `src/modules/attachments/`: Foundation boundary for Private attachment handling.
     - `src/modules/notifications/`: Foundation boundary for Lifecycle event notifications.
     - `src/modules/analytics/`: Foundation boundary for Permission-scoped reporting.
     - `src/modules/administration/`: Foundation boundary for Reference data & institutional admin.
     - `src/shared/`: Shared domain contracts, utilities, and environment config parser.

9. **`src/app/page.tsx` & `src/app/layout.tsx`**:
   - Minimal, accessible landing/setup verification page proving the application starts.
   - Displays static environment status without simulating false database, authentication, or workflow connectivity.

10. **`tests/foundation.test.ts`**:
    - Deterministic unit tests verifying environment configuration structure and module boundary exports without external network or database calls.

11. **Documentation Deliverables**:
    - `docs/plan.md`: This implementation plan.
    - `docs/assumptions.md`: Comprehensive assumption ledger mapping open product and technical decisions.
    - `docs/traceability.md`: Traceability note mapping PRD/TRD requirements deferred to later phases.
    - `README.md`: Local setup guide, commands, and architecture overview.

---

## 4. Migration & Database Strategy
- **Phase 1 Approach**: **Strictly no database connection or migration**.
- No DDL scripts will be executed against any live Supabase instance or local container.
- Existing live Supabase database state must be preserved untouched until Phase 09B-1 / 09B-2 when schema reconciliation and an evidence-backed ADR are completed.

---

## 5. Verification Strategy & Quality Gates
Phase 1 verification executes the following quality commands in sequence:
1. `npm install`: Clean installation producing a deterministic `package-lock.json`.
2. `npm run lint`: ESLint check passing with zero errors.
3. `npm run type-check`: TypeScript strict compilation check (`tsc --noEmit`) passing with zero errors.
4. `npm run test`: Vitest executing unit foundation tests deterministically.
5. `npm run build`: Next.js production build (`next build`) generating production App Router artifacts successfully.
6. `npm audit`: Dependency vulnerability scan; any advisory will be reviewed and recorded.

---

## 6. Risks & Mitigation
- **Risk 1: Accidental Scope Creep**: Implementing mock database calls or fake dashboards violates Phase 1 boundaries.
  - *Mitigation*: Strictly omit Supabase client initializations, database queries, and role dashboards. Landing page strictly acts as an accessible setup status display.
- **Risk 2: Secret Exposure**: Leaking sensitive API keys in `.env.example` or logs.
  - *Mitigation*: Use explicit placeholder strings (`your-project-ref`, `placeholder-key-do-not-use-in-prod`) and enforce server-only isolation.
- **Risk 3: Unresolved Institutional Policies**: Guessing SLA values, escalation levels, or category lists.
  - *Mitigation*: Record all open decisions explicitly in `docs/assumptions.md` as open items (OD-PRD-01 to OD-PRD-12, OD-TRD-01 to OD-TRD-09).

---

## 7. Phase 09B-1: Database Access and Authorization Architecture Review

### 7.1 Scope & Objective
Phase 09B-1 performs an evidence-based technical review of the database access and authorization architecture grounded in PRD v1.0 and TRD v1.0 Section 6 and Section 21.

Key constraints respected:
- **No Live Database Alteration**: No live Supabase connection, schema alteration, migration execution, data seeding, or reset was attempted. The existing live database remains untouched.
- **No App Feature Construction**: No user authentication, UI screens, or complaint workflows were built.
- **No PGlite Production Fallback**: Strict enforcement of fail-fast behavior in production per TRD Section 1, 12, 16, and TC-09.

### 7.2 Deliverables Created & Modified
1. **`docs/adr/ADR-001-data-access-and-identity-propagation.md`**:
   - Comprehensive evidence-based ADR evaluating Option A (Raw PostgreSQL with transaction-scoped JWT context) vs. Option B (Supabase PostgREST with RPC functions).
   - Formulates recommended direction (Option B) while classifying the decision as **CONDITIONALLY OPEN** pending live database schema reconciliation.
   - Lists exact missing evidence required before final binding decision in Phase 09B-2.
2. **`src/shared/types/database.ts`**:
   - Type definitions for Supabase JWT claims, verified server-side identity context, transaction-local GUC parameters, and database access modes.
3. **`src/shared/config/env.ts`**:
   - Implemented `assertProductionDatabaseConfig()` to enforce TRD Section 1, 12, and TC-09 fail-fast validation in production without leaking secrets.
4. **`tests/foundation.test.ts`**:
   - Added deterministic unit tests verifying TC-09 fail-fast rules, rejection of placeholder configuration, rejection of in-memory/PGlite fallback in production, and safe validation.
5. **Documentation Updates**:
   - Updated `docs/plan.md`, `docs/assumptions.md`, and `docs/traceability.md`.

