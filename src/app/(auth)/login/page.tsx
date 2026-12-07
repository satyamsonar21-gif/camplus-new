import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { CAMPUS_ROLES, DomainError, type CampusRole } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import { hasSupabaseAuthSessionCookie } from "../../_lib/session-cookie";
import {
  ArrowLeftIcon,
  AwardIcon,
  ClockIcon,
  ShieldCheckIcon,
  getRoleHomePath,
} from "@/presentation";
import { LoginForm } from "@/modules/identity/presentation";

export const dynamic = "force-dynamic";

const LOGIN_VALUE_ROWS = [
  {
    title: "Secure & Private",
    detail:
      "Role-scoped PostgreSQL RLS policies, private verified evidence storage, and redacted internal notes.",
    Icon: ShieldCheckIcon,
    iconTone: "bg-blue-100 text-blue-700",
  },
  {
    title: "Track in Real-Time",
    detail:
      "Live status updates, clarification alerts, business-hours SLA clocks, and instant tracking references.",
    Icon: ClockIcon,
    iconTone: "bg-emerald-100 text-emerald-700",
  },
  {
    title: "Better Campus, Better Tomorrow",
    detail:
      "Collaborative accountability across Students, Faculty, HODs, the Director, and Campus Management.",
    Icon: AwardIcon,
    iconTone: "bg-indigo-100 text-indigo-700",
  },
] as const;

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
      tabIndex={-1}
      className="grid min-h-screen bg-white lg:grid-cols-2"
    >
      {/* Left Panel: Soft Ice-Blue Institutional Showcase */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-blue-100 bg-gradient-to-br from-[#f4f7fe] via-[#eef4ff] to-[#f8fbff] p-10 text-slate-900 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-blue-200/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-indigo-200/35 blur-3xl"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm shadow-blue-600/25"
            >
              <ShieldCheckIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-base font-extrabold tracking-tight text-slate-900">
                Campus Plus
              </p>
              <p className="text-xs font-medium text-slate-600">
                R. C. Patel Institute of Technology, Shirpur
              </p>
            </div>
          </Link>
        </div>

        <div className="relative z-10 my-auto max-w-lg py-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-2xs">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-500"
            />
            Welcome Back!
          </span>

          <h2 className="font-display mt-4 text-3xl font-extrabold tracking-tight text-slate-950 xl:text-4xl">
            Sign in to continue your journey with{" "}
            <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              Campus Plus
            </span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 xl:text-base">
            Access your verified institutional workspace to file grievances,
            coordinate department investigations, and track SLA resolution
            progress.
          </p>

          <ul className="mt-7 space-y-3">
            {LOGIN_VALUE_ROWS.map((row) => {
              const Icon = row.Icon;
              return (
                <li
                  key={row.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-blue-100/90 bg-white/95 p-4 shadow-xs transition-all hover:border-blue-200 hover:shadow-sm"
                >
                  <span
                    className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${row.iconTone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      {row.title}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {row.detail}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Clean Institutional Campus Architectural Illustration */}
        <div className="relative z-10 mt-2 rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-xs">
          <svg
            aria-hidden="true"
            viewBox="0 0 420 96"
            className="h-20 w-full text-blue-600"
            fill="none"
          >
            <rect x="24" y="40" width="84" height="44" rx="4" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1.5" />
            <rect x="132" y="18" width="156" height="66" rx="6" fill="#ffffff" stroke="#93c5fd" strokeWidth="1.8" />
            <rect x="312" y="40" width="84" height="44" rx="4" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1.5" />
            <path d="M122 18 L210 4 L298 18 Z" fill="#2563eb" />
            <rect x="194" y="54" width="32" height="30" rx="3" fill="#dbeafe" stroke="#3b82f6" strokeWidth="1.5" />
            <rect x="150" y="34" width="18" height="14" rx="2" fill="#dbeafe" />
            <rect x="178" y="34" width="18" height="14" rx="2" fill="#dbeafe" />
            <rect x="224" y="34" width="18" height="14" rx="2" fill="#dbeafe" />
            <rect x="252" y="34" width="18" height="14" rx="2" fill="#dbeafe" />
            <rect x="42" y="52" width="16" height="14" rx="2" fill="#bfdbfe" />
            <rect x="70" y="52" width="16" height="14" rx="2" fill="#bfdbfe" />
            <rect x="332" y="52" width="16" height="14" rx="2" fill="#bfdbfe" />
            <rect x="360" y="52" width="16" height="14" rx="2" fill="#bfdbfe" />
            <line x1="12" y1="84" x2="408" y2="84" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <p className="mt-2 text-center text-[11px] font-semibold text-slate-600">
            Verified Institutional Identity &middot; 5 Scoped Campus Workspaces
          </p>
        </div>
      </aside>

      {/* Right Panel: Elevated White Sign-In Form Card */}
      <div className="flex min-h-screen flex-col justify-between bg-[#fafcff] px-4 py-6 sm:px-8 lg:bg-white lg:px-14 lg:py-8">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>

          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white"
            >
              <ShieldCheckIcon className="h-4 w-4" />
            </span>
            <span className="font-display text-xs font-bold text-slate-900">
              Campus Plus
            </span>
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-6">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-blue-950/5 sm:p-8">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Welcome Back
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Sign in to continue managing your campus experience.
              </p>
            </div>

            <LoginForm
              nextPath={params?.next ?? null}
              oauthError={params?.error ?? null}
              initialRole={initialRole}
            />
          </div>
        </div>

        <p className="text-center text-xs text-slate-500">
          Need help?{" "}
          <Link href="/help" className="font-semibold text-blue-600 hover:underline">
            Support Center
          </Link>{" "}
          &middot;{" "}
          <Link href="/privacy" className="hover:underline">
            Privacy
          </Link>{" "}
          &middot;{" "}
          <Link href="/terms" className="hover:underline">
            Terms
          </Link>
        </p>
      </div>
    </main>
  );
}
