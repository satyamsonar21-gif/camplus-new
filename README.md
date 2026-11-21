# Campus Plus — Campus Complaint & Grievance Resolution System

## Overview
**Campus Plus** is a centralized, role-based complaint and grievance resolution system designed for transparent, accountable campus problem management. It supports five primary role experiences: **Student**, **Faculty**, **HOD**, **Director**, and **Institutional Management**.

This repository contains the verified **Phase 1: Environment Foundation** baseline.

---

## Technical Stack & Architecture Baseline
- **Framework**: Next.js (App Router)
- **Language**: TypeScript (Strict Mode)
- **Architecture**: Modular Monolith (TRD Section 2.2)
- **Testing**: Vitest (Deterministic Foundation Unit Tests)
- **Linting**: ESLint (`next/core-web-vitals`, `next/typescript`)
- **Package Manager**: npm

---

## Directory Layout
```text
.
├── .env.example             # Safe environment configuration template (placeholders only)
├── .gitignore               # Ignored build outputs, dependencies, and local env files
├── docs/
│   ├── assumptions.md       # Confirmed baseline & open decisions ledger (OD-PRD, OD-TRD)
│   ├── plan.md              # Phase 1 implementation & verification plan
│   └── traceability.md      # PRD/TRD requirement mapping and deferred scope list
├── src/
│   ├── app/                 # Next.js App Router root layout, page, and globals.css
│   ├── modules/             # Modular monolith boundaries (TRD Section 2.2)
│   │   ├── administration/  # Reference data & authorized account workflows
│   │   ├── analytics/       # Scoped reporting & metrics
│   │   ├── assignments/     # Complaint routing & handler assignments
│   │   ├── attachments/     # Private attachment metadata & signed URLs
│   │   ├── complaints/      # Complaint submission, lifecycle, & immutability
│   │   ├── escalations/     # Policy-driven escalation handling
│   │   ├── identity/        # Session validation & server-controlled profile/roles
│   │   └── notifications/   # Lifecycle event notifications
│   └── shared/              # Shared types, constraints, and safe environment helpers
├── tests/
│   └── foundation.test.ts   # Deterministic foundation tests
├── next.config.mjs          # Next.js runtime configuration
├── package.json             # Project dependencies & scripts
├── tsconfig.json            # Strict TypeScript configuration
└── vitest.config.ts         # Vitest test configuration
```

---

## Getting Started

### Prerequisites
- Node.js: `v20+` or `v24+` (verified on Node v24.13.0)
- npm: `v10+` or `v11+` (verified on npm 11.6.2)

### 1. Installation
Clone the repository and install dependencies cleanly:
```bash
npm install
```

### 2. Environment Configuration
Copy the template configuration file:
```bash
cp .env.example .env.local
```
> **Security Notice**: `.env.example` contains placeholders only. Never commit real credentials, service-role keys, or database connection strings.

### 3. Verification Commands
Run the configured quality gates:
```bash
# Linting
npm run lint

# Strict TypeScript type check
npm run type-check

# Deterministic unit tests
npm run test

# Production build
npm run build
```

### 4. Running the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser to view the accessible setup verification page.

---

## Phase Status & Scope Boundaries

### Ready in Phase 1
- Next.js App Router + TypeScript strict foundation.
- Configured quality commands: `lint`, `type-check`, `test`, `build`.
- Accessible landing/verification page confirming boot and environment presence.
- Module boundaries aligned with TRD Section 2.2.
- Traceability and assumptions ledger capturing confirmed baseline and open institutional decisions.

### Intentionally Deferred to Later Phases
- **Phase 09B-1 / 09B-2**: Live Supabase database reconciliation, ADR OD-TRD-01 (raw PostgreSQL vs PostgREST), RLS policies, connection pooler configuration.
- **Phase 09B-3**: Private Supabase Storage bucket (`complaint-attachments`) and signed URL generation.
- **Phase 09C**: Real authentication, Google OAuth callback validation, and server-controlled role onboarding.
- **Phase 09D**: Complaint creation, tracking references, handler queues, forwarding, escalations, immutability on closure, and role dashboards.
- **Phase 09E**: Full end-to-end acceptance testing (TC-01..12), performance validation, and production deployment.
