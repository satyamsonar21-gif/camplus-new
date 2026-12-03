# Supabase Auth and Protected Routes Plan

## Objective

Close the OAuth callback state-validation gap in the existing Campus Plus Auth flow, preserve its server-side role protections, and document the Supabase configuration needed to run it. Scope follows PRD FR-002, FR-003, FR-004, FR-005, FR-037 and TRD Sections 6, 7, 10, 13, and 16.

## Baseline findings

- The app already has Supabase SSR clients, email/password sign-in, Google OAuth, profile onboarding, sign-out, session refresh, five server-guarded role layouts, and authenticated API handlers.
- The callback compares OAuth state only when a cookie exists, but no code sets that cookie. A callback without the cookie therefore bypasses the app-level state check.
- The workspace has no `.env.local`; the checked-in `.env.example` contains placeholders.
- The supplied Supabase screenshot shows `campus-plus new` as healthy and linked to `satyamsonar21-gif/campus-new`. The current workspace `origin` is `satyamsonar21-gif/camplus-new`, so confirm the GitHub source is the intended repository. The Supabase connector lists different projects and rejects the screenshot reference, so live Auth settings, keys, schema, and migration history cannot be inspected through it.
- The screenshot reports no recorded migrations. Per the TRD, this does not authorize applying repository migrations; the live schema must first be inspected and reconciled.

## Files to change

- `src/app/api/auth/oauth/google/route.ts`: create an unpredictable one-time app state value, put it in the callback URL, and set a short-lived HttpOnly/SameSite cookie.
- `src/app/api/auth/_lib/oauth-state.ts`: centralize state-cookie name, lifetime, flags, and clearing.
- `src/app/(auth)/auth/callback/route.ts`: require the callback state and matching cookie, then clear the cookie on every callback response.
- `src/modules/identity/application/index.ts`: fail closed if state is missing or mismatched.
- `src/shared/infrastructure/env.ts` and `.env.example`: support and document Supabase publishable-key configuration while preserving legacy anon-key compatibility.
- `tests/phase3-api-routes.test.ts` and focused environment tests: cover missing, mismatched, and valid OAuth state plus publishable-key handling.
- `README.md` and new `docs/supabase-auth-setup.md`: document local secrets, Auth redirect allowlists, Google provider setup, and verification steps.
- `docs/plan.md` and `docs/assumptions.md`: record scope, decisions, risks, and verification.

## Data model and API contracts

- Data model changes: none.
- Public login API changes: none.
- OAuth callback contract: the app callback URL carries an `app_state` nonce and must receive the matching `campus_oauth_state` cookie. Supabase's own PKCE code exchange remains in place.

## Migration steps

- No migration is needed for this code-only state validation change.
- Do not run any repository migration on the hosted project in this task. Inspect tables and reconcile the repository migrations with the hosted schema/history before proposing database changes, as required by TRD Section 13.

## Test strategy

- Add deterministic route tests for state-cookie creation and callback rejection/acceptance.
- Keep existing server-side role-guard tests for unauthenticated users, pending/suspended users, and cross-role access.
- Run `npm run type-check`, `npm run lint`, `npm run test`, and `npm run build`; run `npm audit` and record its result.
- Live sign-in and hosted RLS verification require valid project credentials and an inspectable target project; they are not claimed from local tests.

## Risks and constraints

- No project credentials are present in `.env.local`; the Auth flow cannot connect from this workspace yet.
- The Supabase connector cannot currently resolve the project shown in the screenshot, so it cannot verify provider settings, obtain the publishable key, or inspect database state.
- Google sign-in remains conditional on enabling Google in Supabase Auth and registering the Supabase provider callback with Google.
- Profile onboarding uses a server-only service-role key and existing application tables. Never expose that key, and do not apply schema migrations before live schema reconciliation.
