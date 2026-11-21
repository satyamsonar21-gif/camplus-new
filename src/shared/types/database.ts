/**
 * Campus Plus — Database & Identity Propagation Types
 * Grounded in TRD Section 6 (Database Connectivity and RLS Identity Context)
 * and TRD Section 21 (OD-TRD-01)
 */

import type { CampusRole } from "./index";

/**
 * Standard Supabase Auth JWT claims format.
 * Used to populate `request.jwt.claims` for PostgreSQL RLS evaluation.
 */
export interface SupabaseJwtClaims {
  /** Subject UUID (mapped to auth.uid() in PostgreSQL) */
  sub: string;
  /** Role string, typically 'authenticated' or 'anon' (mapped to auth.role()) */
  role: string;
  /** Audience claim, typically 'authenticated' */
  aud: string;
  /** Complainant or handler institutional email */
  email?: string;
  /** Application-level metadata controlled by trusted server-side provisioning */
  app_metadata: {
    role?: CampusRole;
    department_id?: string;
    is_active?: boolean;
    provider?: string;
    [key: string]: unknown;
  };
  /** User-provided metadata (untrusted for authorization boundaries) */
  user_metadata?: Record<string, unknown>;
  /** Token issuance timestamp (seconds since epoch) */
  iat?: number;
  /** Token expiration timestamp (seconds since epoch) */
  exp?: number;
}

/**
 * Verified server-side identity context.
 * Resolved from Supabase Auth and trusted database profile before executing use cases.
 */
export interface VerifiedIdentityContext {
  /** Canonical user UUID */
  userId: string;
  /** Verified institutional role (client-side claims are rejected) */
  role: CampusRole;
  /** Institutional department scope (mandatory for Faculty/HOD) */
  departmentId?: string;
  /** User email */
  email: string;
}

/**
 * Transaction-local GUC parameters required when executing raw PostgreSQL queries
 * under transaction pooling (PgBouncer port 6543) per TRD Section 6.1 Option A.
 */
export interface TransactionLocalGucs {
  /** Complete claims JSON string: `SET LOCAL request.jwt.claims = '...'` */
  jwtClaimsJson: string;
  /** Individual subject claim: `SET LOCAL request.jwt.claim.sub = '...'` */
  sub: string;
  /** Individual role claim: `SET LOCAL request.jwt.claim.role = 'authenticated'` */
  role: "authenticated";
}

/**
 * Architectural data access mode evaluating OD-TRD-01.
 */
export type DatabaseAccessMode = "postgrest" | "raw_pg_transaction";
