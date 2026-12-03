# Supabase Auth Setup

Campus Plus already uses Supabase Auth through `@supabase/ssr`. The login page supports email/password and Google OAuth, the callback exchanges the authorization code, the proxy refreshes sessions, role layouts verify the user's active server-side role, and API handlers resolve the authenticated identity before running protected use cases.

## Connection status

The Supabase dashboard screenshot supplied for this task shows a healthy project named `campus-plus new` and a GitHub integration. The current workspace has no `.env.local`, so this local app cannot authenticate against that project yet. The screenshot's GitHub repository label appears as `satyamsonar21-gif/campus-new`; this workspace's `origin` is `https://github.com/satyamsonar21-gif/camplus-new.git`, so verify that those are intended to be the same source before relying on automatic GitHub deployments.

The Supabase connector available to this workspace lists different projects and does not accept the reference visible in the screenshot. It therefore could not inspect the project's Auth provider settings, retrieve its keys, or query its schema. The screenshot also reports no recorded migrations. Treat that as a signal to inspect the live schema and migration history before any DDL; it does not prove the database is empty.

## Local environment

1. In the Supabase dashboard, open the intended project and copy its Project URL and publishable API key.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_URL` to the Project URL.
4. Set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_ANON_KEY` to the publishable key. `SUPABASE_ANON_KEY` is a server-side variable name retained by the app; it may contain the same publishable key.
5. Set `SUPABASE_SERVICE_ROLE_KEY` to the project’s server-only service-role key. The identity onboarding adapter uses it for controlled profile and role provisioning. Never expose it through a `NEXT_PUBLIC_` variable or commit it.
6. Keep `NEXT_PUBLIC_APP_URL=http://localhost:3000` for local development. Use the exact deployed HTTPS origin in each hosted environment.

Legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` configuration is still accepted by the environment resolver, but new setup should use the publishable key.

## Supabase Auth URL configuration

In **Authentication → URL Configuration**:

- Set the Site URL to the current `NEXT_PUBLIC_APP_URL`.
- Add `http://localhost:3000/auth/callback` to the redirect URL allow list for local development.
- Add the exact production callback URL, such as `https://<your-app-host>/auth/callback`, and set the production Site URL to the deployed origin.
- Add preview URLs only when needed; prefer exact production redirect paths.

Supabase validates the app's `redirectTo` against this allow list. The app also uses a one-time `app_state` value in the callback URL and a matching HttpOnly, SameSite=Lax cookie, while Supabase's PKCE exchange validates the authorization code.

## Optional Google sign-in

Email/password sign-in does not require Google provider setup. To enable the Google button:

1. In **Authentication → Providers → Google**, enable Google and enter the OAuth Client ID and Client Secret from Google Cloud.
2. Copy the Supabase callback URL shown on that provider page and register it as the Google OAuth client's **Authorized redirect URI**. It is the Supabase Auth URL, usually `https://<project-ref>.supabase.co/auth/v1/callback`; it is different from the app callback URL above.
3. Add `http://localhost:3000` and the production site origin to Google's **Authorized JavaScript origins**.
4. Save both provider configurations and test the app callback at `/auth/callback`.

Do not enable Google in the app until the provider credentials and redirect URLs are configured.

## Protected route behavior

- Anonymous requests to role pages are redirected to `/login` by the server-side role guard.
- Authenticated accounts without an active approved profile go to `/pending-approval`.
- A user with a different approved role is redirected to their own portal.
- Protected API handlers resolve identity server-side and return an authentication/authorization error when access is denied.
- Role membership comes from application profile and role-assignment tables, never user-editable Auth metadata.

## Database prerequisite and verification

The hosted dashboard screenshot reports no recorded migrations, while this repository contains application schema migrations. Do not replay them or reset the project. First inspect the hosted tables, policies, and migration history using the read-only reconciliation steps in [the operational runbook](OPERATIONAL_RUNBOOK.md). Apply a forward migration only after the live schema is understood and the change is approved.

After adding valid local secrets and configuring Auth URLs, run `npm run dev` and verify:

1. `/login` loads.
2. A signed-out request to `/student` redirects to `/login`.
3. An approved Student session can enter `/student`; another role is redirected to its own portal.
4. Google sign-in completes only if the provider is enabled and configured.
5. Sign-out clears the Supabase session, and protected API requests without a session return 401.

Automated checks cover deterministic callback-state validation and role guards. They do not replace a live sign-in and RLS check against the hosted project.
