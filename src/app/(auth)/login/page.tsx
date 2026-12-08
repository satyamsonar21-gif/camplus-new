import Link from "next/link";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { CAMPUS_ROLES, DomainError, type CampusRole } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import { hasSupabaseAuthSessionCookie } from "../../_lib/session-cookie";
import {
  ArrowLeftIcon,
  ClockIcon,
  LockIcon,
  ShieldCheckIcon,
  getRoleHomePath,
} from "@/presentation";
import { LoginForm } from "@/modules/identity/presentation";

export const dynamic = "force-dynamic";

function parseRoleParam(rawRole?: string): CampusRole | null {
  if (!rawRole) return null;
  const trimmed = rawRole.trim();
  const matched = CAMPUS_ROLES.find(
    (r) => r.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ?? null;
}

export default async function LoginPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ next?: string; error?: string; role?: string }>;
}) {
  const params = await searchParams;
  let redirectTarget: string | null = null;

  if (await hasSupabaseAuthSessionCookie()) {
    try {
      const container = await createRequestContainer();
      const actor = await container.resolveCallerIdentity();
      redirectTarget = getRoleHomePath(actor.role);
    } catch (error) {
      if (error instanceof DomainError && error.code === "FORBIDDEN") {
        redirectTarget = "/pending-approval";
      } else if (error instanceof ApplicationError) {
        if (error.code === "FORBIDDEN") {
          redirectTarget = "/pending-approval";
        } else if (error.code !== "UNAUTHENTICATED") {
          throw error;
        }
      } else if (
        !isProductionEnvironment() &&
        error instanceof Error &&
        (error.message.includes("CONFIG_ERROR") ||
          error.message.includes("Supabase"))
      ) {
        // Non-production local build without Supabase renders sign-in UI cleanly
      } else {
        throw error;
      }
    }
  }

  if (redirectTarget) {
    redirect(redirectTarget);
  }

  const initialRole = parseRoleParam(params?.role);

  return (
    <main
      id="main-content"
      className="relative min-h-screen overflow-hidden bg-[#0f2d5c]"
    >
      {/* Full-Viewport Campus Colonnade Backdrop */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/rcpit-campus-login.png"
        alt="R. C. Patel Institute of Technology, Shirpur main entrance colonnade"
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Atmospheric Overlay Scrims */}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/40 to-slate-950/25" />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/45 via-transparent to-slate-950/20" />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-between px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        {/* Top-Left Frosted Back Pill */}
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/15 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Center 2-Column Frosted Glass Composition */}
        <div className="my-auto grid items-center gap-8 py-6 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Mid-Left Info Card + Bottom-Left Greeting */}
          <div className="hidden min-h-[540px] flex-col justify-between lg:col-span-6 lg:flex">
            <div className="mt-10 max-w-sm rounded-2xl border border-white/20 bg-slate-900/45 p-6 text-white shadow-xl backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-sky-200">
                  <ShieldCheckIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold tracking-tight text-white">
                    Campus Plus
                  </p>
                  <p className="text-[11px] font-medium text-sky-200">
                    RCPIT Official Portal
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-emerald-300">
                    <ShieldCheckIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Secure &amp; Encrypted
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                      Role-isolated case handling, encrypted evidence storage, and
                      verified institutional access.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sky-300">
                    <ClockIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Real-Time Tracking
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                      Monitor every review step across Faculty, HOD, and Director
                      leadership in real time.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-8">
              <h1 className="text-4xl font-extrabold tracking-tight text-white xl:text-[2.75rem] xl:leading-[1.1]">
                Welcome Back
                <span className="block text-sky-200">to RCPIT Campus Plus!</span>
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200">
                R. C. Patel Institute of Technology, Shirpur — Unified digital
                grievance resolution and institutional accountability portal.
              </p>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/45 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                  <LockIcon className="h-3.5 w-3.5 text-sky-300" />
                  <span>Encrypted &amp; Secure</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/45 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                  <ClockIcon className="h-3.5 w-3.5 text-emerald-300" />
                  <span>Instant Updates</span>
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Floating Frosted Glass Sign-In Card */}
          <div className="flex flex-col items-center lg:col-span-6 lg:items-end">
            <div
              style={{ "--cp-vt-name": "cp-login-entry" } as CSSProperties}
              className="cp-vt-always w-full max-w-[29rem] rounded-2xl border border-white/50 bg-white/80 p-6 shadow-2xl shadow-slate-950/35 backdrop-blur-xl sm:p-7"
            >
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#0f2d5c]/10 px-3 py-1 text-[11px] font-bold text-[#0f2d5c] lg:hidden">
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                <span>RCPIT Campus Plus</span>
              </div>

              <h2 className="text-2xl font-extrabold tracking-tight text-[#0f2d5c] sm:text-[1.75rem]">
                Welcome Back
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Sign in with your RCPIT credentials to continue to your Campus Plus
                dashboard.
              </p>

              <div className="mt-5">
                <LoginForm
                  nextPath={params?.next ?? null}
                  oauthError={params?.error ?? null}
                  initialRole={initialRole}
                />
              </div>
            </div>

            <div className="mt-4 flex w-full max-w-md justify-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/55 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md">
                <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-300" />
                <span>Secured with enterprise-grade encryption</span>
              </span>
            </div>
          </div>
        </div>

        {/* Subtle Spacer Footer on Desktop */}
        <p className="text-center text-[11px] font-medium text-slate-300/80 lg:text-left">
          R. C. Patel Institute of Technology, Shirpur · Campus Plus Portal
        </p>
      </div>
    </main>
  );
}
