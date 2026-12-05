# Campus Plus — Campus Complaint & Grievance Resolution System

**Campus Plus** is a full-stack institutional complaint and grievance management platform built with Next.js App Router, strict TypeScript, Tailwind CSS, Supabase PostgREST + Row-Level Security (RLS), and `@supabase/ssr`.

It delivers five strictly server-gated role experiences (`Student`, `Faculty`, `HOD`, `Director`, and `Institutional Management`) in strict conformance with `Campus_Plus_PRD_v1.0.docx` and `Campus_Plus_TRD_v1.0.docx` (explicitly excluding anonymous complaints, fee collection/payments, attendance, academic exams, and placement workflows).

---

## Architecture Highlights

- **4-Layer Modular Monolith (`eslint-plugin-boundaries` + ESLint import guards):**
  - `src/modules/<module>/domain/` — 100% pure TypeScript domain rules (zero `next/*`, `react`, `@supabase/*`, or `zod` imports).
  - `src/modules/<module>/application/` — Zod-validated use cases and repository ports.
  - `src/modules/<module>/infrastructure/` — `@supabase/ssr` repositories, `SECURITY INVOKER` RPC adapters, private Storage magic-byte verifier, and isolated `service_role` background workers.
  - `src/modules/<module>/presentation/` & `src/presentation/` — Accessible, responsive UI primitives and Client Components calling authenticated `/api/*` endpoints.
- **ADR-001 Data Access Strategy (`docs/adr/ADR-001-data-access-and-identity-propagation.md`):** Uses `@supabase/ssr` JWT propagation + PostgreSQL `SECURITY INVOKER` RPCs (`SET search_path = ''`) for zero connection-pool identity leakage (`TC-10`) and full RLS defense-in-depth. Zero raw `pg` or PGlite runtime dependencies.
- **ADR-002 Identity & Anti-Self-Elevation (`docs/adr/ADR-002-auth-and-controlled-role-provisioning.md`):** Auth verified via `supabase.auth.getUser()`; roles and statuses resolved exclusively from server tables (`user_profiles`, `user_role_assignments`).
- **ADR-003 Private Storage (`docs/adr/ADR-003-private-attachment-storage.md`):** Quarantine intent reservation + magic-byte validation (`JPEG`, `PNG`, `PDF`, `<= 3` files, `<= 5 MiB` each) into private `complaint-attachments` bucket (`public = false`) with 60-second ephemeral download URLs (`TC-11`).
- **Zero Hardcoded Policies:** Categories, departments, priorities, workflow transitions, SLA durations, business hours, holidays, escalation rules, retention policies, and analytics `k`-anonymity thresholds live in database tables configured by `Institutional Management`.

---

## Directory Structure

```text
.
├── .env.example                 # Safe TRD Sec 4 environment variable template
├── vercel.json                  # Scheduled Vercel Cron triggers (/api/internal/cron/*)
├── next.config.mjs              # Security headers (nosniff, DENY, Referrer-Policy, Permissions-Policy)
├── eslint.config.mjs            # 4-layer & acyclic module DAG boundary enforcement
├── supabase/migrations/         # Forward-only PostgreSQL schema, RLS, triggers, seeds & RPCs
├── docs/
│   ├── adr/                     # ADR-001, ADR-002, ADR-003
│   ├── TRACEABILITY_MATRIX.md   # FR-001..FR-040 & TC-01..TC-12 traceability
│   └── OPERATIONAL_RUNBOOK.md   # Live DB reconciliation, backups, key rotation & OD-PRD ledger
├── src/
│   ├── app/                     # Next.js App Router landing, (auth), (roles) portals & /api/* routes
│   ├── modules/                 # Modular domain boundaries (identity, complaints, assignments, etc.)
│   ├── presentation/            # Shared accessible UI primitives & formatting helpers
│   ├── proxy.ts                 # SSR session refresh proxy with no-store cache headers
│   └── shared/                  # Shared domain/app contracts, env validators & composition root
└── tests/
    ├── foundation.test.ts
    ├── phase1-architecture.test.ts
    ├── phase2-domain-and-rpcs.test.ts
    ├── phase3-api-routes.test.ts
    ├── phase4-ui-and-routing.test.ts
    └── phase5-acceptance-tc01-to-tc12.test.ts
```

---

## Local Setup & Development

### 1. Prerequisites
- Node.js `v20+` (`v24+` recommended)
- npm `v10+`
- Existing Supabase project (for live Auth/DB execution)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Local Environment
Copy `.env.example` to `.env.local` (never commit `.env.local`) and fill in your Supabase project URL, publishable key, server-only `SUPABASE_SERVICE_ROLE_KEY`, strong `APP_SECRET` (`>= 32` chars), and `CRON_SECRET` (`>= 24` chars). For the Auth dashboard and Google OAuth setup, follow [the Supabase Auth setup guide](docs/supabase-auth-setup.md).

> Note: Production (`NODE_ENV=production`) fails fast on any missing, placeholder, or ephemeral (`pglite://`, `memory://`) database configuration (`TC-09`).

### 4. Reconcile Database Before Running Migrations
Follow `docs/OPERATIONAL_RUNBOOK.md` to inspect live schema/RLS first, then execute forward-only migrations in `supabase/migrations/` (`20261129000100` through `20261129000700`). Never reset or auto-migrate production databases from application code or builds.

### 5. Run Verification Commands
```bash
npm run type-check   # Strict TypeScript compilation (tsc --noEmit)
npm run lint         # ESLint + 4-layer architecture boundary rules
npm run test         # Vitest unit, integration, UI & TC-01..TC-12 acceptance suites
npm run build        # Production Next.js build (next build)
```

### 6. Start Development Server
```bash
npm run dev
```

---

## Deployment & Scheduled Cron Workers

Deploy on Vercel with all required environment variables from `.env.example` configured in Vercel Project Settings. `vercel.json` schedules:
- `GET /api/internal/cron/escalations` (`*/15 * * * *`)
- `GET /api/internal/cron/notifications` (`*/5 * * * *`)
- `GET /api/internal/cron/storage-cleanup` (`0 2 * * *`)

Set `CRON_SECRET` in Vercel Environment Variables so Vercel sends `Authorization: Bearer <CRON_SECRET>`, validated using constant-time SHA-256 comparison (`assertValidCronSecret`).
